// What a part module returns (plan, section 5.4): a description of the geometry and of the movable
// parts, with no scene objects. Whether geometry is merged into batches is the view's decision, so
// the view cannot tell a part built by code from one loaded from a file.
import type { BufferGeometry, Matrix4, Vector3 } from 'three';
import type { JointId, JointKind, JointUnit, LayerId, PartId } from '../../data/index';

/** Materials the model names; the view owns the actual shading. */
export const MATERIALS = [
  'reference',
  'paint',
  'paint-dark',
  'steel',
  'aluminium',
  'chrome',
  'reflector',
  'mirror',
  'rubber',
  'glass',
  'plywood',
  'plastic',
  'fabric',
  'lamp',
  'lamp-glass',
  'signal-glass',
  'opal-glass',
  'lamp-amber',
] as const;
export type MaterialId = (typeof MATERIALS)[number];

/** Geometry in metres in the frame of the part; the matrix places it in the vehicle frame. */
export interface PartGeometry {
  readonly geometry: BufferGeometry;
  readonly material: MaterialId;
  readonly matrix: Matrix4;
  /** A named surface of the part: the form tests and the picking report it. */
  readonly surface?: string;
}

/** A movable part: a joint with a permanent identifier `<part>/<name>` from the catalogue. */
export interface MovablePart {
  readonly joint: JointId;
  /** null: the frame of the part. */
  readonly parent: JointId | null;
  readonly kind: JointKind;
  /** The rest position in the parent's frame. */
  readonly rest: Matrix4;
  readonly axis?: Vector3;
  readonly pivot?: Vector3;
  /** For a path joint: a pure function of the parameter. */
  readonly pose?: (q: number) => Matrix4;
  readonly range: readonly [number, number];
  readonly unit: JointUnit;
  readonly geometry: readonly PartGeometry[];
}

export interface BuiltPart {
  readonly id: PartId;
  readonly layer: LayerId;
  readonly fixed: readonly PartGeometry[];
  readonly movable?: readonly MovablePart[];
}

/** Levels of quality (plan, section 7.5); the mesh density of a part depends on the level. */
export const QUALITY_LEVELS = ['high', 'medium', 'mobile'] as const;
export type QualityLevel = (typeof QUALITY_LEVELS)[number];

/** A part module: builds the description of one catalogue part at a level of quality. */
export type PartBuilder = (quality: QualityLevel) => BuiltPart;
