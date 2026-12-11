// The front bumper (catalogue part body.bumper-front): a trough stamped of 4 mm sheet, open to the
// back, that runs in front of the wall, round both corners and a little way along the sides, with
// two ribbed step plates on its upper flange.
import { frontEnd, shellForm } from '../../../data/index';
import type { BuiltPart, PartBuilder } from '../../core/builtPart';
import { resample, type Pt } from '../../core/curve';
import type { Vec3 } from '../../core/meshBuilder';
import { PartMeshes } from '../../core/partMeshes';
import { slab, sweep, unit, type Frame } from '../../core/sweep';
import { planPieces } from '../shellForm';
import { DENSITY } from './layout';

export const BUMPER_FRONT_ID = 'body.bumper-front';

const { bumper } = frontEnd;
const SHEET_MM = 4;
const UPPER_FLANGE_MM = 55;

/** The line of the crease of the face in plan, [x, z], from one end round the front to the other. */
export function bumperPath(maxTurn: number): Pt[] {
  const half = shellForm.wall.halfWidthMm;
  const narrow = bumper.halfWidthMm / half;
  const corner = [...planPieces().front].reverse().filter(([, z]) => z < half - 0.5);
  const door: Pt[] = [
    [shellForm.front.xMm + bumper.reachMm, 0],
    ...corner.map(([x, z]): Pt => [x + bumper.reachMm, z * narrow]),
  ];
  const last = door[door.length - 1] ?? [0, 0];
  door.push([last[0] - 6, bumper.halfWidthMm], [bumper.endXMm, bumper.halfWidthMm]);
  const side = resample(door, maxTurn, 400);
  const other = side
    .slice(1)
    .reverse()
    .map(([x, z]): Pt => [x, -z]);
  return [...other, ...side];
}

function arc(centre: Pt, radius: number, from: number, to: number, pieces: number): Pt[] {
  return Array.from({ length: pieces + 1 }, (_, k): Pt => {
    const angle = ((from + ((to - from) * k) / pieces) * Math.PI) / 180;
    return [centre[0] + radius * Math.cos(angle), centre[1] + radius * Math.sin(angle)];
  });
}

/** The section of the trough: [out of the crease line, up from the crease], counter-clockwise. */
export function bumperProfile(pieces: number): Pt[] {
  const top = bumper.topMm - bumper.creaseMm;
  const bottom = bumper.bottomMm - bumper.creaseMm;
  const back = -bumper.faceSetbackMm;
  const [rt, rb] = [bumper.cornerTopMm, bumper.cornerBottomMm];
  const lower: Pt = [back - rb, bottom + rb];
  const upper: Pt = [back - rt, top - rt];
  const t = SHEET_MM;
  return [
    [-bumper.lowerFlangeMm, bottom],
    ...arc(lower, rb, -90, 0, pieces),
    [0, 0],
    ...arc(upper, rt, 0, 90, pieces),
    [-UPPER_FLANGE_MM, top],
    [-UPPER_FLANGE_MM, top - t],
    ...arc(upper, rt - t, 90, 0, pieces),
    [-t, 0],
    ...arc(lower, rb - t, 0, -90, pieces),
    [-bumper.lowerFlangeMm, bottom + t],
  ];
}

function addSteps(meshes: PartMeshes): void {
  const { step } = bumper;
  const mesh = meshes.mesh('steps', 'aluminium');
  const front = shellForm.front.xMm + bumper.reachMm + step.overhangMm - bumper.faceSetbackMm;
  const rear = shellForm.front.xMm + 6;
  for (const side of [1, -1] as const) {
    const [from, to] = [step.centreZMm - step.widthMm / 2, step.centreZMm + step.widthMm / 2];
    const plate: Pt[] = [
      [side * from, rear],
      [side * to, rear],
      [side * to, front],
      [side * from, front],
    ];
    const at =
      (y: number) =>
      ([z, x]: Pt): Vec3 => [x, y, z];
    slab(mesh, plate, [], at(step.y[1]), at(step.y[0] - 1));
  }
}

/** The towing hooks: a plate with an eye across the body, hanging under the trough. */
function addTowHooks(meshes: PartMeshes, pieces: number): void {
  const { tow } = bumper;
  const mesh = meshes.mesh('tow', 'steel');
  const [x, cy] = tow.centre;
  const radius = tow.eyeMm / 2;
  // [across the body from the middle of the hook, up]
  const round = (r: number, from: number, to: number): Pt[] =>
    Array.from({ length: pieces + 1 }, (_, k): Pt => {
      const angle = from + ((to - from) * k) / pieces;
      return [r * Math.cos(angle), cy + r * Math.sin(angle)];
    });
  // the eye below, its plate up into the trough of the bumper
  const top = bumper.bottomMm + bumper.lowerFlangeMm / 2;
  const plate: Pt[] = [...round(radius, Math.PI, 2 * Math.PI), [radius, top], [-radius, top]];
  const hole = round(tow.holeMm / 2, 0, 2 * Math.PI).slice(0, -1);
  for (const side of [1, -1] as const) {
    const at =
      (along: number) =>
      ([u, y]: Pt): Vec3 => [along, y, side * tow.zMm + u];
    slab(mesh, plate, [hole], at(x + tow.thickMm / 2), at(x - tow.thickMm / 2));
  }
}

export const buildBumperFront: PartBuilder = (quality): BuiltPart => {
  const density = DENSITY[quality];
  const meshes = new PartMeshes();
  const path = bumperPath(density.turn);
  const frames = path.map(([x, z], i): Frame => {
    const [ax, az] = path[Math.max(i - 1, 0)] ?? [x, z];
    const [bx, bz] = path[Math.min(i + 1, path.length - 1)] ?? [x, z];
    return {
      origin: [x, bumper.creaseMm, z],
      right: unit([bz - az, 0, -(bx - ax)]),
      up: [0, 1, 0],
    };
  });
  sweep(meshes.mesh('trough', 'paint'), bumperProfile(Math.max(2, density.corner / 2)), frames);
  addSteps(meshes);
  addTowHooks(meshes, density.corner);
  return { id: BUMPER_FRONT_ID, layer: 'skin', fixed: meshes.build() };
};
