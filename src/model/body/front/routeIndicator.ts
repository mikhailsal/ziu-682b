// Front destination box. The rolled lip, the transition to the roof and the jambs are one
// hollow pressing. The separate glass and the sign sit inside its dark glazing channel.
import { frontEnd } from '../../../data/index';
import type { PartBuilder, QualityLevel } from '../../core/builtPart';
import type { Pt } from '../../core/curve';
import { roundedOpening } from '../../core/holedGrid';
import type { Vec3 } from '../../core/meshBuilder';
import { PartMeshes } from '../../core/partMeshes';
import { slab } from '../../core/sweep';
import { roofHeight } from '../shellForm';
import { closedRim, joinSections } from './fittings';
import { DENSITY, ring, type Box } from './layout';
import { addRouteLettering } from './routeBoard';
import { FrontSurface } from './surface';

export const ROUTE_INDICATORS_ID = 'body.route-indicators';
const { route } = frontEnd;
const face = route.faceXMm;
const shoulder = route.housingShoulderMm;
const crown = shoulder + route.housingTopCornerMm;
// The chord of a roof panel falls below the smooth arch. Leave clearance at the hidden end.
const clearance: Record<QualityLevel, number> = { high: 3, medium: 6, mobile: 11 };

function perimeter(box: Box, low: number, high: number, quality: QualityLevel): Pt[] {
  const pieces = DENSITY[quality].corner;
  const span = { u0: box.z[0], u1: box.z[1], v0: box.y[0], v1: box.y[1] };
  return ring(
    roundedOpening(span, [low, low, high, high], pieces),
    quality === 'mobile' ? 2 : pieces * 2,
  ).reverse();
}

const at =
  (x: number) =>
  ([z, y]: Pt): Vec3 => [x, y, z];

/** Parallel contours keep the land around the rubber flat all the way
 * round the corners. At the top the pressing follows the arch of the roof. */
function outside(quality: QualityLevel, x: number, inset: number, drop: number): Vec3[] {
  const half = route.housingHalfMm - inset;
  const shell: Box = {
    z: [-half, half],
    y: [route.housingBottomMm + inset, crown - inset],
  };
  const low = route.housingCornerMm - inset;
  const high = route.housingTopCornerMm - inset;
  return perimeter(shell, low, high, quality).map(([z, y]) => {
    const rise = Math.max(0, (y - shoulder) / high);
    return [x, y + rise * (roofHeight(z) - drop - crown), z];
  });
}

/** The straight sides turn through a circular quadrant, the underside
 * through an ellipse. Carry its extra reach around the bottom arcs with
 * zero slope at both ends so the pressing has no diagonal fold. */
function rolledEdge(quality: QualityLevel, angle: number): Vec3[] {
  const r = route.lipRadiusMm;
  const [depth, height] = route.lowerRollMm;
  const [topDepth, topHeight] = route.upperRollMm;
  const inset = 1 - Math.cos(angle);
  const reach = 1 - Math.sin(angle);
  const centre = route.housingBottomMm + route.housingCornerMm;
  const low = route.housingCornerMm - r * inset;
  return outside(quality, face - r * reach, r * inset, 3).map(([x, y, z]) => {
    const down = Math.max(0, (centre - y) / low);
    const top = roofHeight(z) - 3 - r * inset;
    const up = Math.max(0, (y - shoulder) / (top - shoulder));
    const sweep = (depth - r) * down ** 2 + (topDepth - r) * up ** 2;
    const lift = (height - r) * down - (topHeight - r) * up;
    return [x - sweep * reach, y + lift * inset, z];
  });
}

function housing(meshes: PartMeshes, quality: QualityLevel, frame: Pt[]): void {
  const surface = new FrontSurface();
  const end = surface.crown(surface.runAt(route.housingHalfMm), 1)[0] - 38;
  const join = ([x, y, z]: Vec3): Vec3 => {
    const share = Math.max(0, Math.min(1, (shoulder - y) / (shoulder - route.window.y[0])));
    if (share === 0) return [x, y, z];
    const back = surface.wall(...surface.fromFrontView(z, y))[0] - route.lowerLapMm;
    return [x + share * (back - x), y, z];
  };
  const steps = quality === 'mobile' ? 2 : 6;
  const mesh = meshes.mesh('housing', 'paint');
  const rear = outside(quality, end, 0, clearance[quality]).map(join);
  const opening = frame.map(at(face));
  joinSections(mesh, [
    rear,
    outside(quality, face - route.lowerRollMm[0] - 3, 0, 3),
    ...Array.from({ length: steps + 1 }, (_, i) =>
      rolledEdge(quality, (i * Math.PI) / (2 * steps)),
    ),
    opening,
  ]);
  // The flat face turns sharply into the glazing channel. Sharing its
  // normals with the deep return draws dark wedges across the painted corners.
  mesh.startSurface();
  joinSections(mesh, [opening, frame.map(at(face - 28)), frame.map(at(end)).map(join), rear]);
}

function glazing(meshes: PartMeshes, frame: Pt[], quality: QualityLevel): void {
  const window = perimeter(route.window, route.windowCornerMm, route.windowCornerMm, quality);
  const section = (depth: number, t: number) =>
    frame.map(([z, y], i): Vec3 => {
      const [u, v] = window[i] ?? [z, y];
      return [face + depth, y + (v - y) * t, z + (u - z) * t];
    });
  const rim = [
    section(-16, 0),
    section(0, 0),
    section(3, 0.13),
    section(4, 0.36),
    section(3, 0.58),
    section(4, 0.78),
    section(2, 1),
    section(-16, 1),
  ];
  closedRim(
    meshes.mesh('frame', 'rubber'),
    quality === 'mobile' ? rim.filter((_, i) => [0, 2, 6, 7].includes(i)) : rim,
  );
  slab(meshes.mesh('glass', 'glass'), window, [], at(face - 2), at(face - 6));
  const board = face - 14;
  slab(meshes.mesh('board', 'plastic'), frame, [], at(board), at(board - 3));
  addRouteLettering(meshes, board);
}

export const buildRouteIndicators: PartBuilder = (quality) => {
  const meshes = new PartMeshes();
  const frame = perimeter(route.frame, route.frameCornerMm, route.frameCornerMm, quality);
  housing(meshes, quality, frame);
  glazing(meshes, frame, quality);
  return { id: ROUTE_INDICATORS_ID, layer: 'equipment', fixed: meshes.build() };
};
