// Inspection actions of milestone К (plan, section 4.1 and ENG 80): the visitor opens and closes the
// three passenger doors, the sliding door of the cab and the ventilation hatches of the roof. An action
// drives one parameter t from 0 (closed) to 1 (open); each joint has a pose function of t that returns
// the value of the joint in its unit. The state of actions lives in the view, never in the simulation.
import type { MilestoneId } from './core/milestones';
import { milestoneNotAfter } from './core/milestones';
import type { Fidelity } from './core/quantity';
import { book, ref } from './params/refs';
import type { SourceRef } from './core/sources';
import {
  DOOR_IDS,
  floorHatches,
  jointById,
  leafPairs,
  leaderTurn,
  ROOF_HATCH_KEYS,
  roofHatchId,
  sideHatches,
} from './parts';
import type { HatchRecord } from './parts';
import type { JointId, PartId } from './parts/part';
import { plannedNodes } from './plannedNodes';

export interface JointPose {
  readonly joint: JointId;
  /** The value of the joint at parameter t in [0, 1]. */
  readonly at: (t: number) => number;
}

export interface LookAction {
  readonly id: string;
  readonly part: PartId;
  readonly joints: readonly JointPose[];
  /** Duration of the travel in the normal motion mode, milliseconds. */
  readonly durationMs: number;
  /** Where the motion is taken from; null when it is a reconstruction. */
  readonly motionSource: SourceRef | null;
  readonly fidelity: Fidelity;
  readonly note?: string;
  /** The milestone from which the action exists. */
  readonly since: MilestoneId;
  /** The milestone in which the action moves to the table of view bindings (doors, milestone 4). */
  readonly handedOverIn?: MilestoneId;
}

const TRAVEL_MS = 1000;
const linear = (end: number) => (t: number) => t * end;

/** The upper end of the range of a joint; a missing joint is a data error and throws. */
function rangeEnd(id: JointId): number {
  const owned = jointById.get(id);
  if (owned === undefined) throw new Error(`look action names an unknown joint ${id}`);
  return owned.joint.range[1];
}

function doorAction(door: (typeof DOOR_IDS)[number]): LookAction {
  const turn = leaderTurn();
  const joints = leafPairs(door).flatMap((pair): JointPose[] => [
    { joint: pair.drive, at: linear(pair.side * turn) },
    { joint: pair.follow, at: linear(-pair.side * 2 * turn) },
  ]);
  return {
    id: `look.doors.${door}`,
    part: `doors.${door}`,
    joints,
    durationMs: TRAVEL_MS,
    motionSource: book(
      24,
      '14, 17',
      'створки складываются парами к стойкам; ролики по направляющим',
    ),
    fidelity: 'reconstruction',
    note: 'Положение пар и углы выведены из описания, углы оценены; привод с вехи 4 ведёт эти же сочленения.',
    since: 'К',
    handedOverIn: '4',
  };
}

const cabDoor: LookAction = {
  id: 'look.cab.door',
  part: 'cab.door',
  joints: [{ joint: 'cab.door/slide', at: linear(rangeEnd('cab.door/slide')) }],
  durationMs: TRAVEL_MS,
  motionSource: book(
    21,
    undefined,
    'дверь в перегородке идёт по направляющим на роликах (также с. 8)',
  ),
  fidelity: 'reconstruction',
  note: 'Сторона и ход оценены, в книге их нет. Дверь остаётся ручной в любой вехе.',
  since: 'К',
};

function hatchAction(key: (typeof ROOF_HATCH_KEYS)[number]): LookAction {
  const id = `${roofHatchId(key)}/lid`;
  return {
    id: `look.${roofHatchId(key)}`,
    part: roofHatchId(key),
    joints: [{ joint: id, at: linear(rangeEnd(id)) }],
    durationMs: TRAVEL_MS,
    motionSource: book(31, '22', 'рычажный механизм потолочного люка'),
    fidelity: 'reconstruction',
    note: 'Угол подъёма оценён, в книге не назван. Люк остаётся ручным в любой вехе.',
    since: 'К',
  };
}

export const lookActions: readonly LookAction[] = [
  ...DOOR_IDS.map(doorAction),
  cabDoor,
  ...ROOF_HATCH_KEYS.map(hatchAction),
];

/** A side or floor hatch: built closed in К, it gets its action in the milestone `opens`. */
export interface HatchMilestone {
  readonly part: PartId;
  readonly kind: 'side' | 'floor';
  readonly lid: JointId;
  /** Nodes under the hatch, identifiers of `plannedNodes.ts`; empty when the plan builds nothing. */
  readonly under: readonly string[];
  readonly opens: MilestoneId;
  readonly motionSource: SourceRef;
}

function hatchMilestone(record: HatchRecord, kind: 'side' | 'floor'): HatchMilestone {
  const part = `body.${kind}-hatch-${record.key}`;
  return {
    part,
    kind,
    lid: `${part}/lid`,
    under: record.under,
    opens: record.opens,
    motionSource:
      kind === 'side'
        ? book(14, '4, 5', 'рычажный фиксатор крышки в открытом положении, замок в закрытом')
        : ref('book', 19, '8', 'крышка на винтах заподлицо с настилом'),
  };
}

export const hatchMilestones: readonly HatchMilestone[] = [
  ...sideHatches.map((record) => hatchMilestone(record, 'side')),
  ...floorHatches.map((record) => hatchMilestone(record, 'floor')),
];

/** The earliest milestone after К in which a node under the hatch is built; 5 where nothing is. */
export function expectedHatchMilestone(under: readonly string[]): MilestoneId {
  let earliest: MilestoneId = '5';
  for (const node of under) {
    const planned = plannedNodes[node];
    if (planned !== undefined && milestoneNotAfter(planned.milestone, earliest)) {
      earliest = planned.milestone;
    }
  }
  return earliest;
}
