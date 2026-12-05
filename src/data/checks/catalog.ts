// Checks of the catalogue and its joints (plan, section 12.2): the fields of a record, the way a joint is
// described, and the movable parts. The object in the 3D model is checked by the tests of the model.
import { FIDELITY_ORDER, type ParamId } from '../core/quantity';
import { sources } from '../core/sources';
import { LAYERS, SYSTEMS, type CatalogPart, type Joint } from '../parts/part';
import { problem, type Problem } from './problem';

export interface CatalogInput {
  readonly catalog: readonly CatalogPart[];
  readonly files: Readonly<Record<string, string>>;
  readonly paramIds: ReadonlySet<ParamId>;
}

const fileOf = (input: CatalogInput, id: string): string => input.files[id] ?? 'src/data/parts';

function emptyText(value: string | undefined): boolean {
  return value === undefined || value.trim() === '';
}

function partProblems(input: CatalogInput, item: CatalogPart): Problem[] {
  const file = fileOf(input, item.id);
  const found: Problem[] = [];
  const add = (field: string, what: string, fix: string): void => {
    found.push(problem('DATA007', file, item.id, field, what, fix));
  };
  if (emptyText(item.title)) add('title', 'нет названия.', 'впишите название узла.');
  if (emptyText(item.purpose))
    add('purpose', 'нет назначения.', 'впишите одно или два предложения.');
  if (!(item.system in SYSTEMS))
    add('system', `неизвестная система ${item.system}.`, 'выберите систему из SYSTEMS.');
  if (!(item.layer in LAYERS))
    add('layer', `неизвестный слой ${item.layer}.`, 'выберите слой из LAYERS.');
  if (!FIDELITY_ORDER.includes(item.fidelity))
    add('fidelity', 'неизвестный класс достоверности.', 'впишите один из четырёх классов.');
  if (item.fidelity === 'reconstruction' && emptyText(item.fidelityNote)) {
    add('fidelityNote', 'у реконструкции не сказано, что именно условно.', 'впишите, что условно.');
  }
  if (item.sources.length === 0)
    add('sources', 'нет источников.', 'впишите хотя бы один источник.');
  for (const src of item.sources) {
    if (!(src.source in sources))
      add('sources', `источник ${src.source} не из реестра.`, 'назовите источник из реестра.');
  }
  for (const spec of item.specs) {
    if (!input.paramIds.has(spec))
      add(
        'specs',
        `характеристика ${spec} не найдена в реестре параметров.`,
        'впишите существующий параметр.',
      );
  }
  const moving = (item.joints?.length ?? 0) > 0;
  if (moving !== (item.movable === true)) {
    add(
      'movable',
      'отметка подвижной части не совпадает с наличием сочленений.',
      'у подвижной части должны быть сочленения, у неподвижной их нет.',
    );
  }
  return found;
}

/** DATA007: identifiers are unique and every record has its fields. */
export function checkCatalog(input: CatalogInput): Problem[] {
  const seen = new Set<string>();
  const found: Problem[] = [];
  for (const item of input.catalog) {
    if (seen.has(item.id)) {
      found.push(
        problem(
          'DATA007',
          fileOf(input, item.id),
          item.id,
          'id',
          'идентификатор узла повторяется.',
          'дайте узлам разные идентификаторы.',
        ),
      );
    }
    seen.add(item.id);
    found.push(...partProblems(input, item));
  }
  return found;
}

function jointProblems(
  input: CatalogInput,
  owner: CatalogPart,
  item: Joint,
  ids: ReadonlySet<string>,
): Problem[] {
  const file = fileOf(input, owner.id);
  const found: Problem[] = [];
  const add = (field: string, what: string, fix: string): void => {
    found.push(problem('DATA008', file, item.id, field, what, fix));
  };
  if (!item.id.startsWith(`${owner.id}/`))
    add('id', `идентификатор не начинается с ${owner.id}/.`, 'назовите сочленение <узел>/<имя>.');
  const byAxis = item.axis !== undefined;
  const byPose = item.pose !== undefined;
  if (byAxis === byPose)
    add(
      'axis',
      'сочленение описано не ровно одним способом: нужна ось или функция позы.',
      'оставьте ось с точкой опоры либо функцию позы.',
    );
  if (byAxis && item.kind === 'revolute' && item.pivot === undefined)
    add('pivot', 'у вращения нет точки опоры.', 'впишите pivot.');
  if (item.kind === 'revolute' && item.unit !== 'rad')
    add('unit', 'вращение измеряется в радианах.', 'впишите rad.');
  if (item.kind === 'prismatic' && item.unit !== 'm')
    add('unit', 'сдвиг измеряется в метрах.', 'впишите m.');
  const [low, high] = item.range;
  if (!(low < high) || low > 0 || high < 0)
    add(
      'range',
      'пределы хода пусты или не содержат нуль закрытого положения.',
      'впишите [нижний, верхний] с нулём внутри.',
    );
  if (item.src === undefined && item.fidelity !== 'reconstruction')
    add(
      'src',
      'нет источника и класс не «реконструкция».',
      'впишите источник или класс reconstruction.',
    );
  if (item.parent !== null && !ids.has(item.parent))
    add('parent', `родитель ${item.parent} не найден.`, 'впишите существующее сочленение.');
  if (item.parent === item.id) add('parent', 'сочленение родитель самому себе.', 'уберите цикл.');
  return found;
}

/** DATA008: every joint is described by an axis with a pivot or by a pose, has a range, a unit and a source. */
export function checkJoints(input: CatalogInput): Problem[] {
  const ids = new Set(
    input.catalog.flatMap((item) => (item.joints ?? []).map((entry) => entry.id)),
  );
  const seen = new Set<string>();
  const found: Problem[] = [];
  for (const owner of input.catalog) {
    for (const item of owner.joints ?? []) {
      if (seen.has(item.id))
        found.push(
          problem(
            'DATA008',
            fileOf(input, owner.id),
            item.id,
            'id',
            'идентификатор сочленения повторяется.',
            'дайте сочленениям разные идентификаторы.',
          ),
        );
      seen.add(item.id);
      found.push(...jointProblems(input, owner, item, ids));
    }
  }
  return found;
}
