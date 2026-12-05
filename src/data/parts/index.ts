// The catalogue of milestone К: everything the visible model shows (plan, section 7.3) and the
// joints of its movable parts. The catalogue grows with the milestones; a record never changes its id.
import { bodyDoors } from './body/doors';
import { bodyExterior } from './body/exterior';
import { bodyHatches } from './body/hatches';
import { bodyStructure } from './body/structure';
import { cabEquipment } from './cab/equipment';
import { cabMovers } from './cab/movable';
import { chassisParts } from './chassis/chassis';
import type { CatalogPart, Joint, JointId, PartId } from './part';
import { roofParts } from './roof/roof';
import { saloonParts } from './saloon/saloon';

export { leafPairs, leaderTurn, DOOR_IDS } from './body/doors';
export type { DoorId, LeafPair } from './body/doors';
export { ROOF_HATCH_KEYS, roofHatchId } from './body/hatches';
export { floorHatches, sideHatches } from './body/hatchTable';
export type { HatchRecord } from './body/hatchTable';

const FILES: readonly (readonly [string, readonly CatalogPart[]])[] = [
  ['src/data/parts/body/structure.ts', bodyStructure],
  ['src/data/parts/body/doors.ts', bodyDoors],
  ['src/data/parts/body/hatches.ts', bodyHatches],
  ['src/data/parts/body/exterior.ts', bodyExterior],
  ['src/data/parts/saloon/saloon.ts', saloonParts],
  ['src/data/parts/cab/equipment.ts', cabEquipment],
  ['src/data/parts/cab/movable.ts', cabMovers],
  ['src/data/parts/roof/roof.ts', roofParts],
  ['src/data/parts/chassis/chassis.ts', chassisParts],
];

/** All catalogue records in file order. */
export const catalog: readonly CatalogPart[] = FILES.flatMap(([, list]) => list);

/** The file that holds each record, for the messages of the checks. */
export const catalogFiles: Readonly<Record<PartId, string>> = Object.fromEntries(
  FILES.flatMap(([file, list]) => list.map((entry) => [entry.id, file] as const)),
);

/** Lookup by identifier. */
export const catalogById: ReadonlyMap<PartId, CatalogPart> = new Map(
  catalog.map((item) => [item.id, item]),
);

/** A joint with the part that owns it. */
export interface OwnedJoint {
  readonly part: PartId;
  readonly joint: Joint;
}

export const catalogJoints: readonly OwnedJoint[] = catalog.flatMap((item) =>
  (item.joints ?? []).map((entry) => ({ part: item.id, joint: entry })),
);

export const jointById: ReadonlyMap<JointId, OwnedJoint> = new Map(
  catalogJoints.map((entry) => [entry.joint.id, entry]),
);
