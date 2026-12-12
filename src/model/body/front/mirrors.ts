// Exterior mirrors with a pressed pale back, dark glass lip and the loop brackets on № 425
// (2078334, 2078335). The glass is turned toward the driver; the period photographs show its back.
import { frontEnd, param } from '../../../data/index';
import type { BuiltPart, PartBuilder } from '../../core/builtPart';
import { nth, type Pt } from '../../core/curve';
import type { Vec3 } from '../../core/meshBuilder';
import { PartMeshes } from '../../core/partMeshes';
import { add, circle, framesAlong, revolve, sweep, unit } from '../../core/sweep';
import {
  cappedMolding,
  closedRim,
  type Face,
  fittingFace,
  roundedContour,
  section,
  slottedScrew,
} from './fittings';
import { DENSITY, type Density } from './layout';
import { FrontSurface } from './surface';

export const MIRRORS_ID = 'body.mirrors';

const { mirror } = frontEnd;
const TURN = (9 * Math.PI) / 180;
const HEAD_BEHIND_POST_MM = 27;
const LIP_DEPTH_MM = -3;
const CLAMP_REACH_MM = 23;
const JOINT_REACH_MM = 14;

interface Sample {
  readonly angle: number;
  readonly ridge: number;
}

/** Radial samples through the four shallow folds stamped in the rear of the mirror head. */
function shellAngles(pieces: number): Sample[] {
  const regular = Array.from({ length: pieces }, (_, i) => ({
    angle: (2 * Math.PI * i) / pieces,
    ridge: 0,
  }));
  const folds = [58, 122, 238, 302].flatMap((degrees) => {
    const angle = (degrees * Math.PI) / 180;
    return [
      { angle: angle - 0.023, ridge: 0 },
      { angle, ridge: 1 },
      { angle: angle + 0.023, ridge: 0 },
    ];
  });
  return [...regular, ...folds].sort((a, b) => a.angle - b.angle);
}

/** Intersect a ray from the head centre with its rounded rectangular outline. */
function headPoint(angle: number, inset: number): Pt {
  const width = mirror.headMm[0] / 2 - inset;
  const height = mirror.headMm[1] / 2 - inset;
  const radius = Math.max(6, mirror.headCornerMm - inset);
  const u = Math.cos(angle);
  const v = Math.sin(angle);
  const au = Math.abs(u);
  const av = Math.abs(v);
  const edge = Math.min(width / au, height / av);
  const [cu, cv] = [width - radius, height - radius];
  if (edge * au <= cu || edge * av <= cv) return [edge * u, edge * v];
  const projection = cu * au + cv * av;
  const r = projection + Math.sqrt(Math.max(0, projection ** 2 - cu ** 2 - cv ** 2 + radius ** 2));
  return [r * u, r * v];
}

function addHead(meshes: PartMeshes, face: Face, pieces: number): void {
  const angles = shellAngles(pieces);
  const at = (depth: number, inset: number, fold = 0): Vec3[] =>
    angles.map(({ angle, ridge }) => face(depth - ridge * fold, headPoint(angle, inset)));
  const back = -mirror.headThickMm;
  cappedMolding(
    meshes.mesh('case', 'paint'),
    [
      at(back, 47, 0.65),
      at(back + 1, 32, 1.6),
      at(back + 3, 19, 1.8),
      at(back + 6, 11, 1.1),
      at(back + 11, 5),
      at(back + 17, 1.8),
      at(LIP_DEPTH_MM, 0.3),
      at(-1, 2),
    ],
    face(back, [0, 0]),
    face(-1, [0, 0]),
  );
  closedRim(meshes.mesh('glass-lip', 'rubber'), [
    at(-6.5, 0.85),
    at(LIP_DEPTH_MM, 0),
    at(-0.4, 1.1),
    at(1.5, 3.5),
    at(2, 6.5),
    at(1.1, 8.6),
    at(-2.3, 9),
  ]);
  cappedMolding(
    meshes.mesh('glass', 'mirror'),
    [at(-1.8, 7.5), at(0.35, 7.5), at(0.95, 8.7), at(1.1, 19)],
    face(-1.8, [0, 0]),
    face(1.25, [0, 0]),
  );
}

function addMobileHead(meshes: PartMeshes, face: Face): void {
  const at = (depth: number, inset: number): Vec3[] =>
    Array.from({ length: 16 }, (_, i) => face(depth, headPoint((Math.PI * i) / 8, inset)));
  const back = -mirror.headThickMm;
  cappedMolding(
    meshes.mesh('case', 'paint'),
    [at(back, 28), at(back + 7, 8), at(LIP_DEPTH_MM, 0.3)],
    face(back, [0, 0]),
    face(LIP_DEPTH_MM, [0, 0]),
  );
  cappedMolding(
    meshes.mesh('glass-lip', 'rubber'),
    [at(LIP_DEPTH_MM, 0), at(1.2, 3)],
    face(LIP_DEPTH_MM, [0, 0]),
    face(1.2, [0, 0]),
  );
  cappedMolding(
    meshes.mesh('glass', 'mirror'),
    [at(0.5, 8.5), at(1.6, 8.5)],
    face(0.5, [0, 0]),
    face(1.9, [0, 0]),
  );
}

/** The mounted saddle and both of the screws visible above and below its pivot. */
function addClamp(meshes: PartMeshes, seat: Face, pieces: number): void {
  const plate: Pt = [35, 87];
  const at = (depth: number, inset: number): Vec3[] =>
    section(seat, depth, roundedContour(plate, 8, pieces, inset));
  cappedMolding(
    meshes.mesh('mount', 'steel'),
    [at(-7, 0), at(3, 0), at(6, 1.5)],
    seat(-7, [0, 0]),
    seat(6, [0, 0]),
  );
  const saddle: Pt[] = roundedContour([28, 59], 8, pieces);
  cappedMolding(
    meshes.mesh('clamp', 'rubber'),
    [section(seat, 4, saddle), section(seat, 19, saddle)],
    seat(4, [0, 0]),
    seat(22, [0, 0]),
  );
  for (const y of [-33, 33]) {
    const bolt: Face = (depth, [u, v]) => seat(depth, [u, y + v]);
    slottedScrew(meshes.mesh('screws', 'aluminium'), bolt, 7.1, 3.5);
  }
}

function addMobileClamp(meshes: PartMeshes, seat: Face): void {
  const plate = roundedContour([35, 87], 8, 1);
  const cap = roundedContour([35, 87], 8, 1, 4);
  cappedMolding(
    meshes.mesh('mount', 'steel'),
    [section(seat, -7, plate), section(seat, 19, cap)],
    seat(-7, [0, 0]),
    seat(23, [0, 0]),
  );
}

function blend(a: Vec3, b: Vec3, t: number): Vec3 {
  return add(a, [b[0] - a[0], b[1] - a[1], b[2] - a[2]], t);
}

function towards(a: Vec3, b: Vec3, distance: number): Vec3 {
  return add(a, unit([b[0] - a[0], b[1] - a[1], b[2] - a[2]]), distance);
}

/** A continuous tube with round bends at the two corners of the U. */
function bentPath(corners: readonly Vec3[], pieces: number): Vec3[] {
  const path: Vec3[] = [nth(corners, 0)];
  for (let i = 1; i < corners.length - 1; i += 1) {
    const bend = nth(corners, i);
    const start = towards(bend, nth(corners, i - 1), 28);
    const end = towards(bend, nth(corners, i + 1), 28);
    for (let k = 0; k <= pieces; k += 1) {
      const t = k / pieces;
      path.push(blend(blend(start, bend, t), blend(bend, end, t), t));
    }
  }
  path.push(nth(corners, corners.length - 1));
  return path;
}

const PIVOT: readonly Pt[] = [
  [-2, 0],
  [-2, 20],
  [3, 20],
  [6, 13],
  [12, 12],
  [17, 8],
  [17, 0],
];

const MOBILE_PIVOT: readonly Pt[] = [
  [-2, 0],
  [-2, 20],
  [3, 20],
  [14, 8],
  [17, 0],
];

function addArm(
  meshes: PartMeshes,
  mount: Vec3,
  head: Face,
  out: Vec3,
  density: Density,
  mobile: boolean,
): void {
  const pivot = head(-mirror.headThickMm, [0, 0]);
  const joint = add(pivot, out, -JOINT_REACH_MM);
  const low = joint[1] - mirror.dropMm;
  const path = bentPath(
    [mount, [mount[0], low, mount[2]], [joint[0], low, joint[2]], joint],
    mobile ? 2 : Math.max(3, density.corner / 2),
  );
  const tube = circle(mirror.tubeMm / 2, mobile ? 6 : Math.max(8, density.round / 4));
  sweep(meshes.mesh('bracket', 'rubber'), tube, framesAlong(path, [1, 0, 0]));
  revolve(
    meshes.mesh('pivot', 'steel'),
    mobile ? MOBILE_PIVOT : PIVOT,
    { origin: pivot, along: add([0, 0, 0], out, -1), side: [0, 1, 0] },
    mobile ? 6 : Math.max(12, density.round / 2),
  );
}

export const buildMirrors: PartBuilder = (quality): BuiltPart => {
  const density = DENSITY[quality];
  const mobile = quality === 'mobile';
  const meshes = new PartMeshes();
  const surface = new FrontSurface();
  const outerEdge = param('body.width-mirrors').value / 2;
  const headExtent = (mirror.headMm[0] / 2) * Math.cos(TURN) - LIP_DEPTH_MM * Math.sin(TURN);
  for (const side of [1, -1] as const) {
    const run = surface.runAt(side * mirror.clampZ);
    const post = surface.wall(run, mirror.clampY);
    const normal = surface.normal(run, mirror.clampY);
    const out: Vec3 = [-Math.cos(TURN), 0, -side * Math.sin(TURN)];
    const head = fittingFace(
      [post[0] - HEAD_BEHIND_POST_MM, mirror.centreY, side * (outerEdge - headExtent)],
      out,
    );
    const seat = fittingFace(post, normal);
    if (mobile) {
      addMobileHead(meshes, head);
      addMobileClamp(meshes, seat);
    } else {
      addHead(meshes, head, Math.ceil(density.round / 4) * 4);
      addClamp(meshes, seat, Math.max(2, Math.floor(density.corner / 3)));
    }
    const mount = add(seat(CLAMP_REACH_MM, [0, -15]), normal, -4);
    addArm(meshes, mount, head, out, density, mobile);
  }
  return { id: MIRRORS_ID, layer: 'equipment', fixed: meshes.build() };
};
