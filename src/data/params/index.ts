// The register of parameters of the body, the saloon and the cab, and the list of dimensions the
// dimension autotest compares with the built geometry (plan, sections 7.1 and 12.4).
import type { Param, ParamId } from '../core/quantity';
import { bodyConstruction, bodyOverall } from './body';
import { cabParams } from './cab';
import { doorParams } from './doors';
import { layoutParams } from './layout';
import type { DimensionSubject, ParamEntry } from './refs';
import { saloonParams } from './saloon';

export type { DimensionSubject, ParamEntry } from './refs';
export { pressureKinds } from './pressure';
export type { PressureKind } from './pressure';

const FILES: readonly (readonly [string, readonly ParamEntry[]])[] = [
  ['src/data/params/body.ts', [...bodyOverall, ...bodyConstruction]],
  ['src/data/params/doors.ts', doorParams],
  ['src/data/params/saloon.ts', saloonParams],
  ['src/data/params/cab.ts', cabParams],
  ['src/data/params/layout.ts', layoutParams],
];

/** The entries in file order; the checks look at them for duplicates. */
export const paramEntries: readonly ParamEntry[] = FILES.flatMap(([, list]) => list);

/** The file that holds each parameter, for the messages of the checks. */
export const paramFiles: Readonly<Record<ParamId, string>> = Object.fromEntries(
  FILES.flatMap(([file, list]) => list.map((entry) => [entry.param.id, file] as const)),
);

/** All parameters of the register in file order. */
export const paramList: readonly Param[] = paramEntries.map((entry) => entry.param);

/** Lookup by identifier; a duplicate identifier is a data error found by the check DATA001. */
export const params: Readonly<Record<ParamId, Param>> = Object.fromEntries(
  paramList.map((item) => [item.id, item]),
);

/** A dimension for the autotest: the parameter, what it describes and whether the geometry shows it. */
export interface Dimension {
  readonly id: ParamId;
  readonly subject: DimensionSubject;
  /** Whether the dimension can be measured on the built geometry. */
  readonly measurable: boolean;
}

export const dimensions: readonly Dimension[] = paramEntries.flatMap((entry) =>
  entry.subject === undefined
    ? []
    : [{ id: entry.param.id, subject: entry.subject, measurable: entry.measurable === true }],
);

/** A parameter by identifier; an unknown identifier throws. */
export function param(id: ParamId): Param {
  const found = params[id];
  if (found === undefined) throw new Error(`unknown parameter ${id}`);
  return found;
}
