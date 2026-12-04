// A pressure parameter names its kind: gauge (above the atmosphere, what the dials of the machine
// show) or absolute. The table is open for the compressor and the pneumatic system of milestone 1;
// the check DATA012 requires an entry for every parameter in kgf/cm2.
import type { ParamId } from '../core/quantity';

export type PressureKind = 'gauge' | 'absolute';

export const pressureKinds: Readonly<Record<ParamId, PressureKind>> = {};
