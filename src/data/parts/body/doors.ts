// Passenger doors with folding leaves (extract 01, section 3.4). A pair of leaves is a leader turning
// on a vertical axis at the post and a follower hinged to it whose far edge rides on a rail above the
// door. With equal leaves the follower stays at twice the angle of the leader in the other direction,
// so the pair folds flat against the post; the data keep the two joints, the pose is their chain.
import { book, ref } from '../../params/refs';
import type { Joint } from '../part';
import { joint, part, rad, v } from '../build';

export type DoorId = 'front' | 'middle' | 'rear';
export const DOOR_IDS: readonly DoorId[] = ['rear', 'middle', 'front'];

const SOURCE = book(
  24,
  '14, 17',
  'ширма из двух створок на оси у стойки; движение выведено из описания',
);
const NOTE =
  'Кинематика выведена по описанию и рис. 14 и 17: оси створок и ролики по направляющим; углы оценены. Точка опоры дана в закрытом положении.';

/** One pair of leaves: the edge of the opening it sits at and the sign of the leader angle. */
export interface LeafPair {
  readonly name: string;
  readonly drive: string;
  readonly follow: string;
  /** +1 at the rear edge of the opening (leaves point forward), -1 at the front edge. */
  readonly side: 1 | -1;
}

/** The pairs of a door: two leaves make one pair at the rear edge, four make a pair at each edge. */
export function leafPairs(door: DoorId): readonly LeafPair[] {
  const prefix = `doors.${door}`;
  const rear: LeafPair = {
    name: 'rear',
    drive: `${prefix}/rear-drive`,
    follow: `${prefix}/rear-follow`,
    side: 1,
  };
  if (v(`door.${door}-leaves`) < 4) return [rear];
  return [
    rear,
    { name: 'front', drive: `${prefix}/front-drive`, follow: `${prefix}/front-follow`, side: -1 },
  ];
}

/** The largest turn of the leader, radians. */
export function leaderTurn(): number {
  return rad(v('door.leaf-open-angle'));
}

function pairJoints(door: DoorId, pair: LeafPair): Joint[] {
  const opening = v(`door.${door}-opening`);
  const leaf = opening / v(`door.${door}-leaves`);
  const edge = pair.side === 1 ? v(`door.${door}-start-x`) : v(`door.${door}-start-x`) + opening;
  const z = v('layout.door-plane-z');
  const turn = leaderTurn();
  const span = (limit: number): readonly [number, number] =>
    pair.side === 1 ? [0, limit] : [-limit, 0];
  const back = (limit: number): readonly [number, number] =>
    pair.side === 1 ? [-limit, 0] : [0, limit];
  return [
    joint({
      id: pair.drive,
      kind: 'revolute',
      axis: [0, 1, 0],
      pivot: [edge, 0, z],
      range: span(turn),
      unit: 'rad',
      fidelity: 'reconstruction',
      src: SOURCE,
      note: NOTE,
    }),
    joint({
      id: pair.follow,
      parent: pair.drive,
      kind: 'revolute',
      axis: [0, 1, 0],
      pivot: [edge + pair.side * leaf, 0, z],
      range: back(2 * turn),
      unit: 'rad',
      fidelity: 'reconstruction',
      src: SOURCE,
      note: NOTE,
    }),
  ];
}

const TITLES: Readonly<Record<DoorId, string>> = {
  front: 'Передняя дверь',
  middle: 'Средняя дверь',
  rear: 'Задняя дверь',
};

function doorPart(door: DoorId) {
  const prefix = `door.${door}`;
  const leaves = v(`${prefix}-leaves`);
  return part({
    id: `doors.${door}`,
    title: TITLES[door],
    system: 'doors',
    layer: 'skin',
    purpose: `Створки проёма на правом борту: ${String(leaves)} шт. Складываются парами к стойкам и открывают проём.`,
    principle: [
      'Створки в паре соединены петлёй; ведущая сидит на вертикальной оси у стойки.',
      'Ведомая створка верхним роликом идёт по направляющей над проёмом.',
      'Когда ведущая поворачивается, пара складывается к стойке и освобождает проём.',
    ],
    specs: [`${prefix}-opening`, `${prefix}-leaves`, `${prefix}-leaf-height`, 'door.count'],
    fidelity: 'reconstruction',
    fidelityNote:
      'Размеры проёма сняты с плана и вида сбоку; положение по длине выведено с погрешностью около 100 мм, кинематика створок оценена.',
    sources: [book(22), book(6, '1'), ref('book', 24, '14, 15, 17')],
    joints: leafPairs(door).flatMap((pair) => pairJoints(door, pair)),
  });
}

export const bodyDoors = DOOR_IDS.map(doorPart);
