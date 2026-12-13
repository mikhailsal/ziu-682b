// Parked exterior of the paired SL-123/SL-124 pantographs (book pp. 186–187,
// fig. 152; photograph 1408715). Both blades stay vertical, with parallel links.
import { frontEnd, frontWipers } from '../../../data/index';
import type { PartBuilder, QualityLevel } from '../../core/builtPart';
import { nth, type Pt } from '../../core/curve';
import type { Vec3 } from '../../core/meshBuilder';
import { PartMeshes } from '../../core/partMeshes';
import { add, circle, framesAlong, revolve, sweep, unit } from '../../core/sweep';
import { roundedContour } from './fittings';
import { FrontLayout } from './layout';
import { windscreenSheet } from './windscreen';

type Triangle = readonly [Pt, Pt, Pt];

function weights([u, v]: Pt, [a, b, c]: Triangle): readonly [number, number, number] | undefined {
  const area = (b[1] - c[1]) * (a[0] - c[0]) + (c[0] - b[0]) * (a[1] - c[1]);
  const x = ((b[1] - c[1]) * (u - c[0]) + (c[0] - b[0]) * (v - c[1])) / area;
  const y = ((c[1] - a[1]) * (u - c[0]) + (a[0] - c[0]) * (v - c[1])) / area;
  return x >= -1e-8 && y >= -1e-8 && x + y <= 1 + 1e-8 ? [x, y, 1 - x - y] : undefined;
}

/** Interpolate on the rendered glass, not its smooth mathematical support. */
function glassPoint(layout: FrontLayout, triangles: readonly Triangle[], point: Pt): Vec3 {
  for (const tri of triangles) {
    const w = weights(point, tri);
    if (w === undefined) continue;
    const [a, b, c] = tri;
    const pane = (p: Pt) => layout.point(p, -frontEnd.windscreen.glassInsetMm);
    const ab = add(add([0, 0, 0], pane(a), w[0]), pane(b), w[1]);
    return add(ab, pane(c), w[2]);
  }
  throw new Error('wiper blade outside windscreen');
}

function rod(
  meshes: PartMeshes,
  name: string,
  points: readonly Vec3[],
  radius: number,
  pieces: number,
): void {
  sweep(meshes.mesh(name, 'steel'), circle(radius, pieces), framesAlong(points, [1, 0, 0]));
}

function addPivot(
  layout: FrontLayout,
  meshes: PartMeshes,
  z: number,
  y: number,
  quality: QualityLevel,
): Vec3 {
  const run = layout.surface.runAt(z);
  const origin = layout.point([run, y]);
  const normal = layout.surface.normal(run, y);
  const reach = frontWipers.pivotProudMm;
  const pieces = quality === 'mobile' ? 4 : quality === 'medium' ? 16 : 24;
  if (quality === 'mobile') {
    revolve(
      meshes.mesh('spindle', 'steel'),
      [
        [-1, 0],
        [-1, 14],
        [reach + 4, 14],
        [reach + 4, 0],
      ],
      { origin, along: normal, side: [0, 1, 0] },
      pieces,
    );
    return add(origin, normal, reach);
  }
  revolve(
    meshes.mesh('mounting-foot', 'steel'),
    [
      [-1, 0],
      [-1, 19],
      [3, 19],
      [5, 15],
      [5, 0],
    ],
    { origin, along: normal, side: [0, 1, 0] },
    pieces,
  );
  revolve(
    meshes.mesh('spindle', 'steel'),
    [
      [3, 0],
      [3, 10],
      [reach - 9, 10],
      [reach - 6, 14],
      [reach + 5, 14],
      [reach + 7, 10],
      [reach + 7, 0],
    ],
    { origin, along: normal, side: [0, 1, 0] },
    pieces,
  );
  return add(origin, normal, reach);
}

/** Intersections with every triangle edge produce exactly the same broken line as the glass. */
function bladeLevels(
  triangles: readonly Triangle[],
  run: number,
  low: number,
  high: number,
): number[] {
  const levels = [low, high];
  for (const triangle of triangles) {
    for (let i = 0; i < 3; i += 1) {
      const a = nth(triangle, i);
      const b = nth(triangle, (i + 1) % 3);
      if (Math.abs(b[0] - a[0]) < 1e-8) continue;
      const t = (run - a[0]) / (b[0] - a[0]);
      const y = a[1] + t * (b[1] - a[1]);
      if (t >= 0 && t <= 1 && y > low + 1e-6 && y < high - 1e-6) levels.push(y);
    }
  }
  return levels
    .sort((a, b) => a - b)
    .filter((v, i, all) => i === 0 || v - (all[i - 1] ?? v) > 1e-5);
}

function addBlade(layout: FrontLayout, meshes: PartMeshes, z: number, side: 1 | -1): Vec3 {
  const triangles = windscreenSheet(layout, side, frontEnd.windscreen.sealWidthMm - 8);
  const run = layout.surface.runAt(z);
  const [low, high] = frontWipers.bladeY;
  const points = bladeLevels(triangles, run, low, high).map((y) =>
    glassPoint(layout, triangles, [run, y]),
  );
  const normal = layout.surface.normal(run, (low + high) / 2);
  const w = frontWipers.bladeWidthMm / 2;
  const d = frontWipers.bladeDepthMm;
  sweep(
    meshes.mesh('blade-rubber', 'rubber'),
    [
      [0, -w],
      [d, -w],
      [d, w],
      [0, w],
    ],
    framesAlong(points, normal),
  );
  const frame = points.map((point) => add(point, normal, d + 3));
  const coarse = layout.quality === 'mobile';
  const centre = glassPoint(layout, triangles, [run, (low + high) / 2]);
  const joint = add(centre, normal, d + (coarse ? 9 : 23));
  if (coarse) {
    rod(meshes, 'blade-frame', frame, 5, 4);
  } else {
    // Spring carrier and its two pairs of claws on the back of the rubber.
    sweep(
      meshes.mesh('blade-frame', 'steel'),
      roundedContour([7, 12], 1.5, 2),
      framesAlong(frame, normal),
    );
    const at = (y: number) => add(glassPoint(layout, triangles, [run, y]), normal, d + 5);
    for (const sign of [-1, 1]) {
      const mid = centre[1] + sign * 140;
      const knuckle = add(at(mid), normal, 10);
      const carrier = meshes.mesh('blade-carrier', 'steel');
      sweep(
        carrier,
        roundedContour([6, 12], 1.5, 2),
        framesAlong([at(mid - 83), knuckle, at(mid + 83)], normal),
      );
      sweep(carrier, roundedContour([8, 16], 2, 2), framesAlong([knuckle, joint], normal));
    }
  }
  return joint;
}

function addArm(meshes: PartMeshes, pivot: Vec3, end: Vec3, main: boolean, pieces: number): void {
  const profile = pieces === 4 ? circle(6, 4) : roundedContour([9, main ? 15 : 11], 2, 2);
  sweep(meshes.mesh('pantograph-arms', 'steel'), profile, framesAlong([pivot, end], [1, 0, 0]));
  if (pieces === 4) return;
  const dir = unit(add(end, pivot, -1));
  // A short, wider sleeve at the shaft, and the hinge at the blade link (fig. 152).
  sweep(
    meshes.mesh('arm-sleeve', 'steel'),
    roundedContour([13, main ? 21 : 16], 2, 2),
    framesAlong([pivot, add(pivot, dir, main ? 165 : 84)], [1, 0, 0]),
  );
  revolve(
    meshes.mesh('arm-pin', 'steel'),
    [
      [-6, 0],
      [-6, 8],
      [6, 8],
      [8, 6],
      [8, 0],
    ],
    { origin: end, along: [1, 0, 0], side: [0, 1, 0] },
    pieces,
  );
}

export const buildWipers: PartBuilder = (quality) => {
  const layout = new FrontLayout(quality);
  const meshes = new PartMeshes();
  const pieces = quality === 'mobile' ? 4 : quality === 'medium' ? 10 : 14;
  for (const index of [0, 1] as const) {
    const z = frontWipers.pivotZ[index];
    const bladeZ = frontWipers.bladeZ[index];
    const side = bladeZ > 0 ? 1 : -1;
    const joint = addBlade(layout, meshes, bladeZ, side);
    const half = frontWipers.pivotSpacingMm / 2;
    const pivot = addPivot(layout, meshes, z + half, frontWipers.pivotY, quality);
    const secondary = addPivot(layout, meshes, z - half, frontWipers.pivotY, quality);
    const other = add(joint, add(secondary, pivot, -1));
    addArm(meshes, pivot, joint, true, pieces);
    addArm(meshes, secondary, other, false, pieces);
    rod(meshes, 'blade-link', [other, joint], 6, pieces);
    if (quality !== 'mobile') rod(meshes, 'base-link', [secondary, pivot], 8, pieces);
  }
  return { id: 'cab.wipers', layer: 'cab', fixed: meshes.build() };
};
