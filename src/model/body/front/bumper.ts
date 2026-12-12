// The open bumper pressing. The shallow crown across the middle carries through the big
// corner into the short side return visible on № 504 and № 105 (511640 and 1461072).
import { frontEnd, shellForm } from '../../../data/index';
import type { PartBuilder } from '../../core/builtPart';
import { nth, resample, type Pt } from '../../core/curve';
import { PartMeshes } from '../../core/partMeshes';
import { sweep, unit, type Frame } from '../../core/sweep';
import { addBumperMounts, addBumperSteps } from './bumperHardware';
import { DENSITY } from './layout';

export const BUMPER_FRONT_ID = 'body.bumper-front';

const { bumper } = frontEnd;
const SHEET_MM = 4; // [К], p. 27
const UPPER_FLANGE_MM = 56;
const FACE_X = shellForm.front.xMm + bumper.reachMm;
const CROWN_HALF_MM = shellForm.front.flatHalfWidthMm;
const CROWN_DEPTH_MM = shellForm.frontCap.bowMm;
const CORNER_FINISH_X = bumper.endXMm + 12;

/** The shallow central portion of the crease, including the points underneath the steps. */
function bumperCentreX(z: number): number {
  return FACE_X - CROWN_DEPTH_MM * (z / CROWN_HALF_MM) ** 2;
}

/** The crease in plan, [x, z], from one return to the other. */
export function bumperPath(maxTurn: number, maxLength = 320): Pt[] {
  const shoulderX = bumperCentreX(CROWN_HALF_MM);
  const shoulderSlope = (2 * CROWN_DEPTH_MM) / CROWN_HALF_MM;
  const controlZ = 1010;
  const controlX = shoulderX - shoulderSlope * (controlZ - CROWN_HALF_MM);
  const halfWidth = bumper.halfWidthMm;
  const across = Array.from({ length: 13 }, (_, index): Pt => {
    const z = (CROWN_HALF_MM * index) / 12;
    return [bumperCentreX(z), z];
  });
  const corner = Array.from({ length: 64 }, (_, index): Pt => {
    const t = (index + 1) / 64;
    const u = 1 - t;
    return [
      u ** 3 * shoulderX +
        3 * u ** 2 * t * controlX +
        3 * u * t ** 2 * 8208 +
        t ** 3 * CORNER_FINISH_X,
      u ** 3 * CROWN_HALF_MM + 3 * u ** 2 * t * controlZ + (3 * u * t ** 2 + t ** 3) * halfWidth,
    ];
  });
  const side = [
    ...resample([...across, ...corner], maxTurn, maxLength),
    [bumper.endXMm, halfWidth] as Pt,
  ];
  return [
    ...side
      .slice(1)
      .reverse()
      .map(([x, z]): Pt => [x, -z]),
    ...side,
  ];
}

function roll(centre: Pt, radii: Pt, start: number, pieces: number): Pt[] {
  return Array.from({ length: pieces + 1 }, (_, index): Pt => {
    const angle = start + (Math.PI * index) / (2 * pieces);
    return [centre[0] + radii[0] * Math.cos(angle), centre[1] + radii[1] * Math.sin(angle)];
  });
}

/** A normal offset follows the sheet round each fold at the same thickness. */
function inside(outside: readonly Pt[]): Pt[] {
  return outside.map(([x, y], index): Pt => {
    const [ax, ay] = nth(outside, Math.max(0, index - 1));
    const [bx, by] = nth(outside, Math.min(outside.length - 1, index + 1));
    const before = index === 0 ? unit([bx - x, by - y, 0]) : unit([x - ax, y - ay, 0]);
    const after = index === outside.length - 1 ? before : unit([bx - x, by - y, 0]);
    const tangent = unit([before[0] + after[0], before[1] + after[1], 0]);
    const thickness = SHEET_MM / (tangent[0] * before[0] + tangent[1] * before[1]);
    return [x - thickness * tangent[1], y + thickness * tangent[0]];
  });
}

/** Section of the pressing, [outwards, up] from the crease. The free lips leave the back open. */
export function bumperProfile(pieces: number, simple = false): Pt[] {
  const top = bumper.topMm - bumper.creaseMm;
  const bottom = bumper.bottomMm - bumper.creaseMm;
  const setback = bumper.faceSetbackMm;
  const face: Pt[] = simple
    ? [[0, 0]]
    : [
        [-9, -75],
        [-2, -25],
        [0, 0],
        [-2, 25],
        [-9, 79],
      ];
  const outside: Pt[] = [
    [-bumper.lowerFlangeMm, bottom],
    ...roll([-setback - 18, bottom + 18], [18, 18], -Math.PI / 2, pieces),
    ...face,
    ...roll([-setback - 14, top - 23], [14, 23], 0, pieces),
    [-UPPER_FLANGE_MM, top],
  ];
  return [...outside, ...inside(outside).reverse()];
}

export const buildBumperFront: PartBuilder = (quality) => {
  const density = DENSITY[quality];
  const meshes = new PartMeshes();
  const simple = quality === 'mobile';
  // The opening is broad enough to retain both curved ends and their short straight returns.
  const path = simple ? bumperPath(1.65 * density.turn, 410) : bumperPath(density.turn);
  const frames = path.map(([x, z], i): Frame => {
    const [ax, az] = nth(path, Math.max(i - 1, 0));
    const [bx, bz] = nth(path, Math.min(i + 1, path.length - 1));
    return { origin: [x, bumper.creaseMm, z], right: unit([bz - az, 0, ax - bx]), up: [0, 1, 0] };
  });
  const rolls = Math.max(2, Math.ceil(density.corner / 3));
  sweep(meshes.mesh('trough', 'paint'), bumperProfile(rolls, simple), frames);
  addBumperSteps(meshes, bumperCentreX, simple);
  addBumperMounts(meshes, bumperCentreX, density.round, simple);
  return { id: BUMPER_FRONT_ID, layer: 'skin', fixed: meshes.build() };
};
