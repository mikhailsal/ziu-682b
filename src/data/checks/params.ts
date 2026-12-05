// Checks of the register of parameters (plan, section 12.2): origin, class, unit, the rule «вывод не
// выдаётся за факт» for derived values, the kind of a pressure and the list of dimensions.
import { FIDELITY_ORDER, weakestFidelity, type Param, type ParamId } from '../core/quantity';
import { sources } from '../core/sources';
import { UNITS } from '../core/units';
import type { ParamEntry } from '../params';
import type { PressureKind } from '../params/pressure';
import { problem, type Problem } from './problem';

export interface ParamInput {
  readonly entries: readonly ParamEntry[];
  readonly files: Readonly<Record<ParamId, string>>;
  /** Parameters named by open questions. */
  readonly questionParams: ReadonlySet<ParamId>;
  readonly pressureKinds: Readonly<Record<ParamId, PressureKind>>;
}

const ID_PATTERN = /^[a-z0-9]+(-[a-z0-9]+)*\.[a-z0-9]+(-[a-z0-9]+)*$/;

function where(input: ParamInput, id: ParamId): string {
  return input.files[id] ?? 'src/data/params';
}

/** DATA001: identifiers are unique and have the form `<group>.<name>`. */
export function checkParamIds(input: ParamInput): Problem[] {
  const seen = new Set<ParamId>();
  const found: Problem[] = [];
  for (const { param } of input.entries) {
    const file = where(input, param.id);
    if (seen.has(param.id)) {
      found.push(
        problem(
          'DATA001',
          file,
          param.id,
          'id',
          'идентификатор параметра повторяется.',
          'дайте параметрам разные идентификаторы или уберите дубль.',
        ),
      );
    }
    seen.add(param.id);
    if (!ID_PATTERN.test(param.id)) {
      found.push(
        problem(
          'DATA001',
          file,
          param.id,
          'id',
          'идентификатор не имеет вида <группа>.<имя> строчными буквами, цифрами и дефисом.',
          'переименуйте параметр.',
        ),
      );
    }
  }
  return found;
}

/** DATA002: every parameter has a known class of fidelity and a known unit. */
export function checkParamClass(input: ParamInput): Problem[] {
  const found: Problem[] = [];
  for (const { param } of input.entries) {
    const file = where(input, param.id);
    if (!FIDELITY_ORDER.includes(param.fidelity)) {
      found.push(
        problem(
          'DATA002',
          file,
          param.id,
          'fidelity',
          `неизвестный класс достоверности ${param.fidelity}.`,
          'впишите document, drawing, photo или reconstruction.',
        ),
      );
    }
    if (!(param.unit in UNITS)) {
      found.push(
        problem(
          'DATA002',
          file,
          param.id,
          'unit',
          `неизвестная единица ${param.unit}.`,
          'выберите единицу из src/data/core/units.ts.',
        ),
      );
    }
    if (!Number.isFinite(param.value)) {
      found.push(
        problem(
          'DATA002',
          file,
          param.id,
          'value',
          'значение не конечное число.',
          'впишите число.',
        ),
      );
    }
  }
  return found;
}

function originProblems(input: ParamInput, param: Param): Problem[] {
  const file = where(input, param.id);
  const found: Problem[] = [];
  const fix = (field: string, what: string, how: string): void => {
    found.push(problem('DATA003', file, param.id, field, `вид ${param.kind}: ${what}.`, how));
  };
  if (param.kind === 'source') {
    if (!(param.src.source in sources))
      fix(
        'src.source',
        'источник не из реестра',
        'назовите источник из реестра src/data/core/sources.ts',
      );
    if (
      param.src.page === undefined &&
      param.src.figure === undefined &&
      param.src.note === undefined
    ) {
      fix(
        'src',
        'в ссылке нет ни страницы, ни рисунка, ни пояснения',
        'впишите страницу, рисунок или пояснение',
      );
    }
  } else if (param.kind === 'derived') {
    if (param.from.length === 0)
      fix('from', 'нет входов', 'назовите параметры, из которых вычислено значение');
    if (param.formula.trim() === '') fix('formula', 'нет формулы', 'впишите формулу текстом');
    for (const id of param.from) {
      if (!input.entries.some((entry) => entry.param.id === id)) {
        fix('from', `вход ${id} не найден в реестре`, 'впишите существующий параметр');
      }
    }
  } else if (param.kind === 'calibration') {
    if (param.target.trim() === '')
      fix('target', 'нет цели подбора', 'впишите величину, по которой подобрана константа');
    if (param.fidelity !== 'reconstruction')
      fix('fidelity', 'подбор не может быть лучше реконструкции', 'поставьте класс reconstruction');
  } else {
    if (param.date.trim() === '' || param.remark.trim() === '')
      fix('remark', 'нет даты или замечания владельца', 'впишите оба поля');
  }
  return found;
}

/** DATA003: the origin of a parameter by its kind: a source, inputs with a formula, a target, a remark. */
export function checkParamOrigin(input: ParamInput): Problem[] {
  return input.entries.flatMap((entry) => originProblems(input, entry.param));
}

/** DATA004: a derived value whose inputs reach a parameter of an open question is a reconstruction. */
export function checkDerivedChains(input: ParamInput): Problem[] {
  const byId = new Map(input.entries.map((entry) => [entry.param.id, entry.param]));
  const reaches = (id: ParamId, seen: Set<ParamId>): boolean => {
    if (seen.has(id)) return false;
    seen.add(id);
    if (input.questionParams.has(id)) return true;
    const found = byId.get(id);
    return found?.kind === 'derived' && found.from.some((next) => reaches(next, seen));
  };
  const found: Problem[] = [];
  for (const { param } of input.entries) {
    if (param.kind !== 'derived') continue;
    const inputs = param.from.map((id) => byId.get(id)?.fidelity).filter((x) => x !== undefined);
    if (param.from.some((id) => reaches(id, new Set())) && param.fidelity !== 'reconstruction') {
      found.push(
        problem(
          'DATA004',
          where(input, param.id),
          param.id,
          'fidelity',
          'значение выведено из параметра открытого вопроса, но класс выше реконструкции.',
          'поставьте класс reconstruction.',
        ),
      );
    }
    if (
      inputs.length > 0 &&
      FIDELITY_ORDER.indexOf(param.fidelity) < FIDELITY_ORDER.indexOf(weakestFidelity(inputs))
    ) {
      found.push(
        problem(
          'DATA004',
          where(input, param.id),
          param.id,
          'fidelity',
          'производное значение сильнее самого слабого входа.',
          'понизьте класс до класса самого слабого входа.',
        ),
      );
    }
  }
  return found;
}

/** DATA005: a pressure names its kind, gauge or absolute. */
export function checkPressureKinds(input: ParamInput): Problem[] {
  return input.entries
    .filter(
      (entry) =>
        entry.param.unit === 'kgf/cm2' && input.pressureKinds[entry.param.id] === undefined,
    )
    .map((entry) =>
      problem(
        'DATA005',
        where(input, entry.param.id),
        entry.param.id,
        'pressureKind',
        'давление не называет вид: избыточное или абсолютное.',
        'добавьте параметр в таблицу src/data/params/pressure.ts с видом gauge или absolute.',
      ),
    );
}

/** DATA006: the list of dimensions points at existing parameters, without repeats, and only a measurable one is marked so. */
export function checkDimensions(input: ParamInput): Problem[] {
  const found: Problem[] = [];
  const seen = new Set<ParamId>();
  for (const entry of input.entries) {
    if (entry.subject === undefined) continue;
    const id = entry.param.id;
    if (seen.has(id))
      found.push(
        problem(
          'DATA006',
          where(input, id),
          id,
          'subject',
          'размер записан в перечне дважды.',
          'оставьте одну запись.',
        ),
      );
    seen.add(id);
    if (entry.measurable === true && !['mm', 'm', 'deg', 'pcs', 'm2'].includes(entry.param.unit)) {
      found.push(
        problem(
          'DATA006',
          where(input, id),
          id,
          'measurable',
          'измеримый на геометрии размер в единице, которую автотест не сравнивает.',
          'снимите отметку измеримости.',
        ),
      );
    }
  }
  return found;
}
