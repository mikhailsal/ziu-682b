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
import { closedRim } from './fittings';
import { DENSITY, ring, type Box } from './layout';
import { addRouteLettering } from './routeBoard';
import { FrontSurface } from './surface';

export const ROUTE_INDICATORS_ID = 'body.route-indicators';
const { route } = frontEnd;
const face = route.faceXMm;
const shoulder = route.housingShoulderMm;
const crown = shoulder + route.housingTopCornerMm;
const shell: Box = {
  z: [-route.housingHalfMm, route.housingHalfMm],
  y: [route.housingBottomMm, crown],
};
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

/** At the corners the top is lifted progressively off the flat outline to follow the roof arch. */
function housing(meshes: PartMeshes, quality: QualityLevel, frame: Pt[]): void {
  const surface = new FrontSurface();
  const end = surface.crown(surface.runAt(route.housingHalfMm), 1)[0] - 38;
  const border = perimeter(shell, route.housingCornerMm, route.housingTopCornerMm, quality);
  // Bring both faces of the lower return back to the pressing. A constant
  // depth leaves a shelf visible through the windscreen on the oblique views.
  const join = ([x, y, z]: Vec3): Vec3 => {
    const share = Math.max(0, Math.min(1, (shoulder - y) / (shoulder - route.window.y[0])));
    if (share === 0) return [x, y, z];
    const back = surface.wall(...surface.fromFrontView(z, y))[0] - route.lowerLapMm;
    return [x + share * (back - x), y, z];
  };
  const band = (x: number, inset: number, drop: number): Vec3[] =>
    border.map(([z, y]) => {
      const rise = Math.max(0, (y - shoulder) / (crown - shoulder));
      const bottom = Math.max(0, 1 - (y - route.housingBottomMm) / route.housingCornerMm);
      const side = Math.max(0, 1 - (route.housingHalfMm - Math.abs(z)) / route.housingTopCornerMm);
      const height = y + rise * (roofHeight(z) - crown - drop) + inset * bottom;
      // The lip rolls back below the flat glass. Its rear edge already lies inside the cap.
      const [middle, outer] = route.lowerReturnMm;
      const roll = middle + (outer - middle) * (z / route.housingHalfMm) ** 2;
      const returnMm = x === end ? 0 : bottom * roll;
      return [x - returnMm, height, z - Math.sign(z) * side * inset];
    });
  // The lower and side edges have a small radius. Above the sign the sheet turns over a
  // broader radius to form the visor. A return behind the board closes the inner wall.
  const bands = [
    band(end, 0, clearance[quality]).map(join),
    band(face - 28, 0, 3),
    band(face - 14, 0, 3),
    band(face - 7, 0.5, 4),
    band(face - 3, 2, 5),
    band(face - 0.6, 5, 7),
    band(face, 8, 11),
    frame.map(at(face)),
    frame.map(at(face - 28)),
    frame.map(at(end)).map(join),
  ];
  closedRim(
    meshes.mesh('housing', 'paint'),
    quality === 'mobile' ? bands.filter((_, i) => [0, 2, 4, 6, 7, 9].includes(i)) : bands,
  );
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
