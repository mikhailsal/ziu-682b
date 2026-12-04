// A number with its unit and its origin (plan, section 5.4): every value of the model can be traced
// to a page, to other parameters, to a fitting target or to the owner's remark.
import type { SourceRef } from './sources';
import type { Unit } from './units';

/** Fidelity classes (plan, section 7.2), from the strongest evidence to the weakest. */
export const FIDELITY_ORDER = ['document', 'drawing', 'photo', 'reconstruction'] as const;
export type Fidelity = (typeof FIDELITY_ORDER)[number];

export const FIDELITY_LABEL: Readonly<Record<Fidelity, { short: string; full: string }>> = {
  document: { short: 'док.', full: 'По документу' },
  drawing: { short: 'черт.', full: 'По чертежу' },
  photo: { short: 'фото', full: 'По фотографиям' },
  reconstruction: { short: 'рек.', full: 'Упрощённая реконструкция' },
};

/** Identifier of a parameter in the register, `<group>.<name>`. */
export type ParamId = string;

interface QuantityBase<U extends Unit> {
  readonly value: number;
  readonly unit: U;
  readonly fidelity: Fidelity;
  /** Marks such as «оценка» and «допущение», and a recorded disagreement between sources. */
  readonly note?: string;
}

export type Quantity<U extends Unit = Unit> = QuantityBase<U> &
  (
    | { readonly kind: 'source'; readonly src: SourceRef }
    | { readonly kind: 'derived'; readonly from: readonly ParamId[]; readonly formula: string }
    | { readonly kind: 'calibration'; readonly target: string }
    | { readonly kind: 'owner'; readonly date: string; readonly remark: string }
  );

export type QuantityKind = Quantity['kind'];

/** A parameter of the register: a quantity with a name the interface can show. */
export type Param<U extends Unit = Unit> = Quantity<U> & {
  readonly id: ParamId;
  readonly title: string;
};

/** Whether `a` is at least as strong evidence as `b`. */
export function fidelityAtLeast(a: Fidelity, b: Fidelity): boolean {
  return FIDELITY_ORDER.indexOf(a) <= FIDELITY_ORDER.indexOf(b);
}

/** The weakest class of a set: a value derived from several inputs is no better than any of them. */
export function weakestFidelity(classes: readonly Fidelity[]): Fidelity {
  let weakest = 0;
  for (const fidelity of classes) weakest = Math.max(weakest, FIDELITY_ORDER.indexOf(fidelity));
  return FIDELITY_ORDER[weakest] ?? 'reconstruction';
}

interface Extra {
  readonly note?: string;
}

/** A number read in a source. */
export function fromSource<U extends Unit>(
  id: ParamId,
  title: string,
  value: number,
  unit: U,
  fidelity: Fidelity,
  src: SourceRef,
  extra: Extra = {},
): Param<U> {
  return { id, title, value, unit, fidelity, kind: 'source', src, ...extra };
}

/** A number computed from other parameters; the formula is text for the reader. */
export function derived<U extends Unit>(
  id: ParamId,
  title: string,
  value: number,
  unit: U,
  fidelity: Fidelity,
  from: readonly ParamId[],
  formula: string,
  extra: Extra = {},
): Param<U> {
  return { id, title, value, unit, fidelity, kind: 'derived', from, formula, ...extra };
}

/** A number fitted to a target; never better than a reconstruction. */
export function calibrated<U extends Unit>(
  id: ParamId,
  title: string,
  value: number,
  unit: U,
  target: string,
  extra: Extra = {},
): Param<U> {
  return {
    id,
    title,
    value,
    unit,
    fidelity: 'reconstruction',
    kind: 'calibration',
    target,
    ...extra,
  };
}
