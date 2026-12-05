// A record of the parts catalogue (plan, section 8.1) and the joints of its movable parts
// (plan, section 5.4). The catalogue is data: the model builds a part by its identifier, the
// interface shows its card, and neither invents a part the catalogue does not name.
import type { MilestoneId } from '../core/milestones';
import type { Fidelity, ParamId } from '../core/quantity';
import type { SourceRef } from '../core/sources';

/** Identifier of a catalogue part, `<system>.<name>`; it never changes once published. */
export type PartId = string;

/** Identifier of a joint, `<part>/<name>`. */
export type JointId = string;

/** Systems of the machine: the first level of the systems tree. */
export const SYSTEMS = {
  body: 'Кузов',
  saloon: 'Салон',
  cab: 'Кабина',
  roof: 'Крыша',
  chassis: 'Шасси',
  pneumo: 'Пневмосистема',
  hv: 'Цепи 550 В',
  lv: 'Сеть 24 В',
  traction: 'Тяговый привод',
  doors: 'Двери',
  steering: 'Рулевое управление',
  heating: 'Отопление',
} as const;
export type SystemId = keyof typeof SYSTEMS;

/** Layers of the scene: each can be hidden or made translucent as a whole (plan, section 4.1). */
export const LAYERS = {
  reference: 'Опорная форма',
  skin: 'Обшивка',
  glazing: 'Остекление',
  frame: 'Каркас',
  floor: 'Пол и люки',
  saloon: 'Салон',
  cab: 'Кабина',
  roof: 'Крыша',
  chassis: 'Ходовая часть',
  covers: 'Кожухи оборудования',
  equipment: 'Оборудование',
} as const;
export type LayerId = keyof typeof LAYERS;

export type JointKind = 'revolute' | 'prismatic' | 'path';
export type JointUnit = 'rad' | 'm' | '1';

/** Three numbers in the project frame, millimetres: X forward, Y up, Z to the door side. */
export type Vec3Mm = readonly [number, number, number];

/** Sixteen numbers of a column-major 4×4 matrix in metres, as three.js stores it. */
export type Mat4 = readonly number[];

/**
 * A joint of a movable part. It is described in exactly one of two ways: by an axis with a pivot,
 * or by a pose function where one axis is not enough (a leaf of a folding door).
 */
export interface Joint {
  readonly id: JointId;
  /** The joint this one rides on; null for the frame of the part. */
  readonly parent: JointId | null;
  readonly kind: JointKind;
  readonly axis?: Vec3Mm;
  readonly pivot?: Vec3Mm;
  readonly pose?: (q: number) => Mat4;
  readonly range: readonly [number, number];
  readonly unit: JointUnit;
  readonly fidelity: Fidelity;
  readonly src?: SourceRef;
  readonly note?: string;
}

export interface CatalogPart {
  readonly id: PartId;
  readonly title: string;
  /** Factory designation: ЭК-4В, АК-11Б. */
  readonly designation?: string;
  readonly system: SystemId;
  readonly layer: LayerId;
  /** One or two sentences: what the part is for. */
  readonly purpose: string;
  /** How it works, step by step; empty for a part with nothing to explain. */
  readonly principle: readonly string[];
  /** Parameters of the register shown as characteristics, the most telling four first. */
  readonly specs: readonly ParamId[];
  readonly fidelity: Fidelity;
  /** For a reconstruction: what exactly is conventional. */
  readonly fidelityNote?: string;
  readonly sources: readonly SourceRef[];
  /** The block «Не путать с поздними модификациями». */
  readonly laterMods?: string;
  /** The milestone in which the outer form of the part appears. */
  readonly since: MilestoneId;
  /** A movable part (door leaf, hatch lid, pole, pedal, lever, needle, key): it has joints. */
  readonly movable?: boolean;
  readonly joints?: readonly Joint[];
  /** Several instances of one record (seats, stanchions) are selected as a whole. */
  readonly instances?: number;
}
