// Constructors that keep the catalogue files short: a record with its defaults and a joint.
import type { MilestoneId } from '../core/milestones';
import type { Fidelity, ParamId } from '../core/quantity';
import { formatSourceRef, type SourceRef } from '../core/sources';
import { param } from '../params';
import type { CatalogPart, Joint, JointKind, JointUnit, LayerId, SystemId, Vec3Mm } from './part';

/** The value of a parameter of the register in the unit of the source. */
export function v(id: ParamId): number {
  return param(id).value;
}

export function rad(degrees: number): number {
  return (degrees * Math.PI) / 180;
}

export interface PartInput {
  readonly id: string;
  readonly title: string;
  readonly designation?: string;
  readonly system: SystemId;
  readonly layer: LayerId;
  readonly purpose: string;
  readonly principle?: readonly string[];
  readonly specs?: readonly ParamId[];
  readonly fidelity: Fidelity;
  readonly fidelityNote?: string;
  readonly sources: readonly SourceRef[];
  readonly laterMods?: string;
  readonly since?: MilestoneId;
  readonly joints?: readonly Joint[];
  readonly instances?: number;
}

/** A catalogue record; the milestone defaults to К, the one that shows the outer form. */
export function part(input: PartInput): CatalogPart {
  const { principle = [], specs = [], since = 'К', joints, ...rest } = input;
  const moving = joints !== undefined && joints.length > 0;
  return { ...rest, principle, specs, since, ...(moving ? { movable: true, joints } : {}) };
}

interface JointInput {
  readonly id: string;
  readonly parent?: string;
  readonly kind: JointKind;
  readonly axis?: Vec3Mm;
  readonly pivot?: Vec3Mm;
  readonly range: readonly [number, number];
  readonly unit: JointUnit;
  readonly fidelity: Fidelity;
  readonly src?: SourceRef;
  readonly note?: string;
}

/** A joint described by an axis and a pivot; the parent is the frame unless named. */
export function joint(input: JointInput): Joint {
  const { parent = null, ...rest } = input;
  return { ...rest, parent };
}

/** Source line of a joint for messages. */
export function describeSource(src: SourceRef | undefined): string {
  return src === undefined ? 'без источника' : formatSourceRef(src);
}
