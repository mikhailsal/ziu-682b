// The open bumper pressing. The two views of № 425 (2078334 and 2078335) show the
// corner standing clear of the apron. The straight side return is visible on № 504 (511640).
import { frontEnd, shellForm } from '../../../data/index';
import type { PartBuilder } from '../../core/builtPart';
import { nth, type Pt } from '../../core/curve';
import { PartMeshes } from '../../core/partMeshes';
import { sweep, unit, type Frame } from '../../core/sweep';
import { apronDepth, apronSlope } from '../frontCap';
import { addBumperMounts, addBumperSteps } from './bumperHardware';
import { DENSITY } from './layout';

export const BUMPER_FRONT_ID = 'body.bumper-front';

const { bumper } = frontEnd;
const SHEET_MM = 4; // [К], p. 27
const UPPER_FLANGE_MM = 56;
const FACE_X = shellForm.front.xMm + bumper.reachMm;
const CROWN_HALF_MM = shellForm.front.flatHalfWidthMm;
const CROWN_DEPTH_MM = shellForm.frontCap.bowMm;

/** The shallow central portion of the crease, including the points underneath the steps. */
function bumperCentreX(z: number): number {
  return FACE_X - CROWN_DEPTH_MM * (z / CROWN_HALF_MM) ** 2;
}

/** Offset the lower lip along its normal. Keep the exact normal next to the tight turn:
 * estimating it across a long face and a short curved piece folds the inner flanges. */
function onApron(z: number): Frame {
  const a = Math.atan(apronSlope(z));
  const x = shellForm.front.xMm - apronDepth(z) + bumper.reachMm * Math.cos(a);
  const width = z + bumper.reachMm * Math.sin(a);
  return {
    origin: [x, bumper.creaseMm, width],
    right: [Math.cos(a), 0, Math.sin(a)],
    up: [0, 1, 0],
  };
}

/** Circular bend tangent to the offset face and to the straight side return. */
function returnFrames(start: Frame, maxTurn: number): Frame[] {
  const [x, y, z] = start.origin;
  const [nx, , nz] = start.right;
  const a = Math.atan2(nz, nx);
  const radius = (bumper.halfWidthMm - z) / (1 - nz);
  const centre = x - radius * nx;
  const count = Math.ceil((Math.PI / 2 - a) / maxTurn);
  const bend = Array.from({ length: count }, (_, i): Frame => {
    const angle = a + ((Math.PI / 2 - a) * (i + 1)) / count;
    const dx = Math.cos(angle);
    const dz = Math.sin(angle);
    return {
      origin: [centre + radius * dx, y, bumper.halfWidthMm - radius * (1 - dz)],
      right: [dx, 0, dz],
      up: [0, 1, 0],
    };
  });
  return [
    ...bend,
    { origin: [bumper.endXMm, y, bumper.halfWidthMm], right: [0, 0, 1], up: [0, 1, 0] },
  ];
}

/** One continuous pressing from the blind side to the door side. */
function bumperFrames(maxTurn: number, maxLength = 320): Frame[] {
  const start = bumper.turn.fromMm;
  const centre = Math.ceil(CROWN_HALF_MM / maxLength);
  const angle = Math.atan(apronSlope(start)) - Math.atan(apronSlope(CROWN_HALF_MM));
  const shoulder = Math.max(
    Math.ceil(angle / maxTurn),
    Math.ceil((start - CROWN_HALF_MM) / maxLength),
  );
  const end = onApron(start);
  const side = [
    ...Array.from({ length: centre }, (_, i) => onApron((CROWN_HALF_MM * i) / centre)),
    ...Array.from({ length: shoulder }, (_, i) =>
      onApron(CROWN_HALF_MM + ((start - CROWN_HALF_MM) * i) / shoulder),
    ),
    end,
    ...returnFrames(end, maxTurn),
  ];
  const mirror = ({ origin: [x, y, z], right: [nx, , nz], up }: Frame): Frame => ({
    origin: [x, y, -z],
    right: [nx, 0, -nz],
    up,
  });
  return [...side.slice(1).reverse().map(mirror), ...side];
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
  const frames = simple ? bumperFrames(1.65 * density.turn, 410) : bumperFrames(density.turn);
  const rolls = Math.max(2, Math.ceil(density.corner / 3));
  sweep(meshes.mesh('trough', 'paint'), bumperProfile(rolls, simple), frames);
  addBumperSteps(meshes, bumperCentreX, simple);
  addBumperMounts(meshes, bumperCentreX, density.round, simple);
  return { id: BUMPER_FRONT_ID, layer: 'skin', fixed: meshes.build() };
};
