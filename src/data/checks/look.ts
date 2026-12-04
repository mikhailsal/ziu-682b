// Checks of inspection actions, hatch milestones and the manifest of visible nodes (plan, 12.2, ENG 74, ENG 80).
import { milestoneIndex, type MilestoneId } from '../core/milestones';
import type { HatchMilestone, LookAction } from '../lookActions';
import type { StageManifest } from '../lookManifest';
import type { OwnedJoint } from '../parts';
import type { CatalogPart } from '../parts/part';
import { problem, type Problem } from './problem';

const ACTIONS_FILE = 'src/data/lookActions.ts';
const MANIFEST_FILE = 'src/data/lookManifest.ts';

export interface LookInput {
  readonly actions: readonly LookAction[];
  readonly hatches: readonly HatchMilestone[];
  readonly catalogById: ReadonlyMap<string, CatalogPart>;
  readonly jointById: ReadonlyMap<string, OwnedJoint>;
  /** Joints bound in the table of the view: a joint has one owner, an action or that table. */
  readonly viewBindings: readonly string[];
  /** The milestone expected for a hatch from the nodes under it. */
  readonly expectedMilestone: (under: readonly string[]) => MilestoneId;
}

function actionProblems(input: LookInput, action: LookAction): Problem[] {
  const found: Problem[] = [];
  const add = (field: string, what: string, fix: string): void => {
    found.push(problem('DATA009', ACTIONS_FILE, action.id, field, what, fix));
  };
  if (!input.catalogById.has(action.part))
    add('part', `узел ${action.part} не найден в каталоге.`, 'назовите существующий узел.');
  if (action.joints.length === 0) add('joints', 'нет сочленений.', 'назовите сочленения действия.');
  if (!(action.durationMs > 0))
    add('durationMs', 'время хода не положительное.', 'впишите время в миллисекундах.');
  if (action.motionSource === null && action.fidelity !== 'reconstruction')
    add(
      'motionSource',
      'нет источника движения и класс не «реконструкция».',
      'впишите источник или класс reconstruction.',
    );
  for (const pose of action.joints) {
    const owned = input.jointById.get(pose.joint);
    if (owned === undefined) {
      add('joints', `сочленение ${pose.joint} не найдено.`, 'назовите существующее сочленение.');
      continue;
    }
    if (owned.part !== action.part)
      add(
        'joints',
        `сочленение ${pose.joint} принадлежит узлу ${owned.part}, а не ${action.part}.`,
        'назовите сочленения узла действия.',
      );
    const [low, high] = owned.joint.range;
    for (const t of [0, 1]) {
      const value = pose.at(t);
      if (!(value >= low - 1e-9 && value <= high + 1e-9)) {
        add(
          'joints',
          `поза сочленения ${pose.joint} при t=${String(t)} равна ${String(value)} вне пределов хода [${String(low)}, ${String(high)}].`,
          'исправьте функцию позы или пределы хода.',
        );
      }
    }
  }
  return found;
}

/** DATA009: fields of an action, poses at the edges within the range, one owner per joint. */
export function checkLookActions(input: LookInput): Problem[] {
  const found = input.actions.flatMap((action) => actionProblems(input, action));
  const owners = new Map<string, string>();
  for (const action of input.actions) {
    for (const pose of action.joints) {
      const previous = owners.get(pose.joint);
      if (previous !== undefined)
        found.push(
          problem(
            'DATA009',
            ACTIONS_FILE,
            action.id,
            'joints',
            `сочленение ${pose.joint} уже ведёт действие ${previous}.`,
            'у сочленения один хозяин.',
          ),
        );
      owners.set(pose.joint, action.id);
      if (input.viewBindings.includes(pose.joint))
        found.push(
          problem(
            'DATA009',
            ACTIONS_FILE,
            action.id,
            'joints',
            `сочленение ${pose.joint} записано и в действии, и в таблице привязок view.`,
            'оставьте одного хозяина.',
          ),
        );
    }
  }
  return found;
}

/** DATA010: a side or floor hatch names what stands under it and gets its action in the right milestone. */
export function checkHatchMilestones(input: LookInput): Problem[] {
  const found: Problem[] = [];
  for (const hatch of input.hatches) {
    const add = (field: string, what: string, fix: string): void => {
      found.push(problem('DATA010', ACTIONS_FILE, hatch.part, field, what, fix));
    };
    if (!input.catalogById.has(hatch.part))
      add('part', 'люк не найден в каталоге.', 'добавьте запись люка.');
    if (!input.jointById.has(hatch.lid))
      add('lid', `сочленение крышки ${hatch.lid} не найдено.`, 'добавьте сочленение крышки.');
    const expected = input.expectedMilestone(hatch.under);
    if (hatch.opens !== expected)
      add(
        'opens',
        `веха действия ${hatch.opens}, а по узлам под люком ожидается ${expected}.`,
        `впишите веху ${expected}.`,
      );
    const early = input.actions.find((action) => action.part === hatch.part);
    if (early !== undefined && milestoneIndex(early.since) < milestoneIndex(hatch.opens)) {
      add(
        'since',
        `действие ${early.id} появилось в вехе ${early.since}, раньше вехи ${hatch.opens} узла под люком.`,
        'уберите действие до нужной вехи.',
      );
    }
  }
  return found;
}

function stageProblems(input: LookInput, stage: StageManifest): Problem[] {
  const found: Problem[] = [];
  const add = (field: string, what: string, fix: string): void => {
    found.push(problem('DATA011', MANIFEST_FILE, stage.stage, field, what, fix));
  };
  if (stage.parts.length === 0) add('parts', 'в стадии нет узлов.', 'назовите узлы стадии.');
  for (const id of stage.parts) {
    if (!input.catalogById.has(id)) {
      add('parts', `узел ${id} не найден в каталоге.`, 'назовите существующий узел.');
    }
  }
  for (const id of stage.joints) {
    const owned = input.jointById.get(id);
    if (owned === undefined) {
      add('joints', `сочленение ${id} не найдено.`, 'назовите существующее сочленение.');
    } else if (!stage.parts.includes(owned.part)) {
      add('joints', `сочленение ${id} названо без узла ${owned.part}.`, 'назовите и узел.');
    }
  }
  return found;
}

function wholeProblems(input: LookInput, whole: StageManifest): Problem[] {
  const found: Problem[] = [];
  const add = (field: string, what: string, fix: string): void => {
    found.push(problem('DATA011', MANIFEST_FILE, 'whole', field, what, fix));
  };
  for (const [id, item] of input.catalogById) {
    for (const entry of item.joints ?? []) {
      if (!whole.joints.includes(entry.id)) {
        add(
          'joints',
          `сочленение ${entry.id} узла ${id} не названо в стадии «вся модель».`,
          'добавьте сочленение в перечень.',
        );
      }
    }
    if (!whole.parts.includes(id)) {
      add('parts', `узел ${id} не назван в стадии «вся модель».`, 'добавьте узел в перечень.');
    }
  }
  return found;
}

/** DATA011: every node and joint of the manifest exists, and the stage «whole» names everything. */
export function checkManifest(input: LookInput, manifest: readonly StageManifest[]): Problem[] {
  const found: Problem[] = [];
  const stages = new Set<string>();
  for (const stage of manifest) {
    if (stages.has(stage.stage)) {
      found.push(
        problem(
          'DATA011',
          MANIFEST_FILE,
          stage.stage,
          'stage',
          'стадия повторяется.',
          'оставьте одну запись стадии.',
        ),
      );
    }
    stages.add(stage.stage);
    found.push(...stageProblems(input, stage));
  }
  const whole = manifest.find((stage) => stage.stage === 'whole');
  return whole === undefined ? found : [...found, ...wholeProblems(input, whole)];
}
