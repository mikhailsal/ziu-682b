// Checks of the inventory, later modifications, production changes, open questions and aliases
// (plan, section 12.2 and ENG 24).
import { milestoneIndex, milestoneNotAfter, type MilestoneId } from '../core/milestones';
import { FIDELITY_ORDER } from '../core/quantity';
import { sources } from '../core/sources';
import type { inventory as realInventory, InventoryUnit } from '../inventory';
import { INTERNAL_CAPABILITIES } from '../inventory';
import type { LaterMod } from '../laterMods';
import type { OpenQuestion } from '../openQuestions';
import type { Param } from '../core/quantity';
import type { CatalogPart } from '../parts/part';
import type { PlannedNode } from '../plannedNodes';
import type { ProductionChange } from '../productionChanges';
import type { StageManifest } from '../lookManifest';
import { problem, type Problem } from './problem';

type Inventory = typeof realInventory;

export interface InventoryInput {
  readonly inventory: Inventory;
  /** The last closed milestone: everything not later than it must exist. */
  readonly closed: MilestoneId;
  readonly catalogIds: ReadonlySet<string>;
  readonly manifest: readonly StageManifest[];
  /** Identifiers of lessons, scenarios, schematics and experiments that exist in the build. */
  readonly existing: ReadonlySet<string>;
  readonly plannedNodes: Readonly<Record<string, PlannedNode>>;
}

const INVENTORY_FILE = 'src/data/inventory.ts';
const COUNTS = { units: 18, lessons: 18, scenarios: 8, schematics: 6 } as const;

function validMilestone(id: string): boolean {
  try {
    return milestoneIndex(id as MilestoneId) >= 0;
  } catch {
    return false;
  }
}

function unitProblems(input: InventoryInput, unit: InventoryUnit): Problem[] {
  const found: Problem[] = [];
  const add = (field: string, what: string, fix: string): void => {
    found.push(problem('DATA012', INVENTORY_FILE, unit.id, field, what, fix));
  };
  for (const capability of INTERNAL_CAPABILITIES) {
    if (unit.capabilities[capability] === undefined)
      add(
        `capabilities.${capability}`,
        'у узла с внутренним устройством нет возможности.',
        'впишите веху возможности.',
      );
  }
  for (const [name, milestone] of Object.entries(unit.capabilities)) {
    if (!validMilestone(milestone))
      add(
        `capabilities.${name}`,
        `неизвестная веха ${milestone}.`,
        'впишите веху из milestones.json.',
      );
  }
  const form = unit.capabilities.form;
  if (form === 'К') {
    const whole = input.manifest.find((stage) => stage.stage === 'whole');
    if (unit.catalogPart === undefined || !input.catalogIds.has(unit.catalogPart))
      add(
        'catalogPart',
        'форма появляется в вехе К, но узла каталога нет.',
        'назовите запись каталога.',
      );
    else if (whole !== undefined && !whole.parts.includes(unit.catalogPart))
      add(
        'catalogPart',
        'узел вехи К не назван в lookManifest.ts.',
        'добавьте узел в перечень видимых.',
      );
  }
  const planned = input.plannedNodes[unit.id];
  const inner = unit.capabilities.section;
  if (planned !== undefined && inner !== undefined && planned.milestone !== inner) {
    add(
      'capabilities.section',
      `веха узла ${inner} расходится с вехой в plannedNodes.ts: ${planned.milestone}.`,
      'сведите вехи.',
    );
  }
  return found;
}

function countProblems(inventory: Inventory): Problem[] {
  const found: Problem[] = [];
  for (const [key, count] of Object.entries(COUNTS)) {
    const list = inventory[key as keyof typeof COUNTS];
    if (list.length !== count) {
      found.push(
        problem(
          'DATA012',
          INVENTORY_FILE,
          key,
          'length',
          `записей ${String(list.length)}, по плану ${String(count)}.`,
          `доведите число записей до ${String(count)}.`,
        ),
      );
    }
  }
  return found;
}

function itemProblems(input: InventoryInput): Problem[] {
  const { inventory } = input;
  const found: Problem[] = [];
  const ids = new Set<string>();
  const groups = [
    inventory.lessons,
    inventory.scenarios,
    inventory.schematics,
    inventory.experiments,
    inventory.lookActions,
  ];
  for (const entry of groups.flat()) {
    const add = (field: string, what: string, fix: string): void => {
      found.push(problem('DATA012', INVENTORY_FILE, entry.id, field, what, fix));
    };
    if (ids.has(entry.id))
      add('id', 'идентификатор повторяется.', 'дайте записям разные идентификаторы.');
    ids.add(entry.id);
    if (!validMilestone(entry.since))
      add('since', `неизвестная веха ${entry.since}.`, 'впишите веху из milestones.json.');
    else if (milestoneNotAfter(entry.since, input.closed) && !input.existing.has(entry.id)) {
      add(
        'since',
        `веха ${entry.since} не позже закрытой ${input.closed}, а записи в сборке нет.`,
        'постройте запись или не закрывайте веху.',
      );
    }
  }
  return found;
}

function capabilityProblems(input: InventoryInput): Problem[] {
  const found: Problem[] = [];
  for (const unit of input.inventory.units) {
    for (const [name, milestone] of Object.entries(unit.capabilities)) {
      if (
        validMilestone(milestone) &&
        milestoneNotAfter(milestone, input.closed) &&
        !input.existing.has(`${unit.id}:${name}`)
      ) {
        found.push(
          problem(
            'DATA012',
            INVENTORY_FILE,
            unit.id,
            `capabilities.${name}`,
            `веха ${milestone} не позже закрытой ${input.closed}, а возможности в сборке нет.`,
            'постройте возможность или не закрывайте веху.',
          ),
        );
      }
    }
  }
  return found;
}

/** DATA012: counts, capabilities, milestones and existence of everything not later than the closed milestone. */
export function checkInventory(input: InventoryInput): Problem[] {
  return [
    ...countProblems(input.inventory),
    ...input.inventory.units.flatMap((unit) => unitProblems(input, unit)),
    ...itemProblems(input),
    ...capabilityProblems(input),
  ];
}

export interface LaterModsInput {
  readonly laterMods: readonly LaterMod[];
  readonly catalog: readonly CatalogPart[];
  readonly unitIds: ReadonlySet<string>;
  readonly plannedNodes: Readonly<Record<string, PlannedNode>>;
}

/** DATA013: each feature of a later modification names an existing node with a non-empty block. */
export function checkLaterMods(input: LaterModsInput): Problem[] {
  const found: Problem[] = [];
  const file = 'src/data/laterMods.ts';
  const byId = new Map(input.catalog.map((item) => [item.id, item]));
  for (const entry of input.laterMods) {
    const record = entry.feature.slice(0, 40);
    const record_ = byId.get(entry.node);
    if (record_ !== undefined) {
      if ((record_.laterMods ?? '').trim() === '')
        found.push(
          problem(
            'DATA013',
            file,
            record,
            'node',
            `у узла ${entry.node} блок «Не путать с поздними модификациями» пуст.`,
            'впишите блок в запись каталога.',
          ),
        );
    } else if (!input.unitIds.has(entry.node) && input.plannedNodes[entry.node] === undefined) {
      found.push(
        problem(
          'DATA013',
          file,
          record,
          'node',
          `узел ${entry.node} не найден ни в каталоге, ни в перечне.`,
          'назовите существующий узел.',
        ),
      );
    }
  }
  return found;
}

const DATE = /^\d{4}(-\d{2}|-осень)?( - \d{4}(-\d{2})?|-\d{4})?$/u;

/** DATA014: a dated change has a date, a source and a class; a single secondary source is marked. */
export function checkProductionChanges(changes: readonly ProductionChange[]): Problem[] {
  const found: Problem[] = [];
  const file = 'src/data/productionChanges.ts';
  for (const entry of changes) {
    const add = (field: string, what: string, fix: string): void => {
      found.push(problem('DATA014', file, entry.id, field, what, fix));
    };
    if (!DATE.test(entry.date))
      add('date', `дата «${entry.date}» не читается.`, 'впишите год, месяц и год или период.');
    if (!(entry.source.source in sources))
      add('source', 'источник не из реестра.', 'назовите источник из реестра.');
    if (!FIDELITY_ORDER.includes(entry.fidelity))
      add('fidelity', 'неизвестный класс достоверности.', 'впишите класс.');
    if (entry.singleSource && entry.fidelity !== 'reconstruction')
      add(
        'singleSource',
        'запись на одном источнике сильнее реконструкции.',
        'поставьте класс reconstruction.',
      );
    if (entry.change.trim() === '') add('change', 'нет описания.', 'впишите, что изменилось.');
  }
  return found;
}

export interface QuestionInput {
  readonly questions: readonly OpenQuestion[];
  readonly params: ReadonlyMap<string, Param>;
  readonly parts: ReadonlyMap<string, CatalogPart>;
}

/** DATA015: an open question names its parameters and nodes, and what it links to is at most a reconstruction. */
export function checkOpenQuestions(input: QuestionInput): Problem[] {
  const found: Problem[] = [];
  const ids = new Set<string>();
  for (const question of input.questions) {
    const file = `src/data/questions (${question.source})`;
    const add = (field: string, what: string, fix: string): void => {
      found.push(problem('DATA015', file, question.id, field, what, fix));
    };
    if (ids.has(question.id))
      add('id', 'идентификатор вопроса повторяется.', 'дайте вопросам разные идентификаторы.');
    ids.add(question.id);
    if (question.node.trim() === '') add('node', 'вопрос не называет узел.', 'впишите узел.');
    if (question.parameters.length === 0)
      add('parameters', 'вопрос не называет параметры.', 'впишите параметры.');
    for (const id of question.links?.params ?? []) {
      const found_ = input.params.get(id);
      if (found_ === undefined)
        add('links.params', `параметр ${id} не найден.`, 'впишите существующий параметр.');
      else if (found_.fidelity !== 'reconstruction')
        add(
          'links.params',
          `параметр ${id} открытого вопроса имеет класс ${found_.fidelity}, выше реконструкции.`,
          'поставьте класс reconstruction или закройте вопрос ссылкой на страницу.',
        );
    }
    for (const id of question.links?.parts ?? []) {
      const found_ = input.parts.get(id);
      if (found_ === undefined)
        add('links.parts', `узел ${id} не найден.`, 'впишите существующий узел.');
      else if (found_.fidelity !== 'reconstruction')
        add(
          'links.parts',
          `узел ${id} открытого вопроса имеет класс ${found_.fidelity}, выше реконструкции.`,
          'поставьте класс reconstruction или закройте вопрос ссылкой на страницу.',
        );
    }
  }
  return found;
}

/** DATA016: every former name leads to an existing identifier. */
export function checkAliases(
  aliases: Readonly<Record<string, string>>,
  known: ReadonlySet<string>,
): Problem[] {
  return Object.entries(aliases)
    .filter(([, target]) => !known.has(target))
    .map(([old, target]) =>
      problem(
        'DATA016',
        'src/data/aliases.ts',
        old,
        'target',
        `прежнее имя ведёт на несуществующий идентификатор ${target}.`,
        'впишите существующий идентификатор.',
      ),
    );
}
