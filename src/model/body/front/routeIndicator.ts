// The front route indicator (catalogue part body.route-indicators; the side and the rear ones come
// with the outer details): a wide box over the panes whose top runs on from the arch of the roof,
// with a dark frame, a flat glass and a blank board behind it.
import { frontEnd } from '../../../data/index';
import type { BuiltPart, PartBuilder, QualityLevel } from '../../core/builtPart';
import type { Pt } from '../../core/curve';
import { openingOutline, roundedOpening } from '../../core/holedGrid';
import type { Vec3 } from '../../core/meshBuilder';
import { PartMeshes } from '../../core/partMeshes';
import { slab } from '../../core/sweep';
import { roofHeight } from '../shellForm';
import { DENSITY, type Box } from './layout';
import { FrontSurface } from './surface';

export const ROUTE_INDICATORS_ID = 'body.route-indicators';

const { route } = frontEnd;

/**
 * The top of the box stands this far under the roof, so the two do not share a surface: the roof
 * covers the box, and the top of the box shows only before the rounded edge of the roof.
 */
const UNDER_ROOF_MM = 3;
/** The box ends this far behind the place where the roof begins above its ends. */
const BEHIND_EDGE_MM = 25;
/**
 * The roof of the shell is made of flat faces, and a face lies under the arch: by 1 mm at `high`,
 * 2.4 mm at `medium` and 7 mm at `mobile`, which is more than `UNDER_ROOF_MM`. So the top of the
 * box goes down towards its hidden end by this much, and stays under the roof of its level there.
 */
const REAR_SINK_MM: Readonly<Record<QualityLevel, number>> = { high: 0, medium: 3, mobile: 8 };
/** The sink is full this far above the shoulder of the box; the sides below it stay upright. */
const SINK_OVER_MM = 30;
/** How deep the frame, the glass and the board sit behind the face of the box. */
const POCKET_MM = 12;
const TOP_STEP_MM = 60;

/** The outline of the box in the front view, [z, y], counter-clockwise from the lower left. */
export function housingOutline(pieces: number): Pt[] {
  const half = route.housingHalfMm;
  const radius = route.housingCornerMm;
  const bottom = route.housingBottomMm;
  const top = (z: number): number => roofHeight(z) - UNDER_ROOF_MM;
  const arc = (centre: Pt, from: number, across: number, up = across): Pt[] =>
    Array.from({ length: pieces + 1 }, (_, k): Pt => {
      const angle = from + (Math.PI / 2) * (k / pieces);
      return [centre[0] + across * Math.cos(angle), centre[1] + up * Math.sin(angle)];
    });
  const wide = route.housingTopCornerMm;
  const shoulder = route.housingShoulderMm;
  const rise = top(half - wide) - shoulder;
  const along: Pt[] = [];
  const steps = Math.ceil((2 * (half - wide)) / TOP_STEP_MM);
  for (let k = 1; k < steps; k += 1) {
    const z = half - wide - (2 * (half - wide) * k) / steps;
    along.push([z, top(z)]);
  }
  return [
    ...arc([-half + radius, bottom + radius], Math.PI, radius),
    ...arc([half - radius, bottom + radius], -Math.PI / 2, radius),
    ...arc([half - wide, shoulder], 0, wide, rise),
    ...along,
    ...arc([-half + wide, shoulder], Math.PI / 2, wide, rise),
  ];
}

function rounded(box: Box, radius: number, pieces: number): Pt[] {
  const span = { u0: box.z[0], u1: box.z[1], v0: box.y[0], v1: box.y[1] };
  return openingOutline(roundedOpening(span, [radius, radius, radius, radius], pieces));
}

export const buildRouteIndicators: PartBuilder = (quality): BuiltPart => {
  const pieces = DENSITY[quality].corner;
  const meshes = new PartMeshes();
  const face = route.faceXMm;
  const at =
    (x: number) =>
    ([z, y]: Pt): Vec3 => [x, y, z];
  const outline = housingOutline(pieces);
  const frame = rounded(route.frame, route.frameCornerMm, pieces);
  const window = rounded(route.window, route.windowCornerMm, pieces);
  // the box ends under the roof, behind the rounded edge of the cap; the edge stands farthest
  // back above the ends of the box, where the planes of the panes have gone back from the axis
  const surface = new FrontSurface();
  const roofBegins = (z: number): number => surface.crown(surface.runAt(z), 1)[0];
  const back = Math.min(roofBegins(0), roofBegins(route.housingHalfMm)) - BEHIND_EDGE_MM;
  const housing = meshes.mesh('housing', 'paint');
  slab(housing, outline, [frame], at(face), at(face - POCKET_MM));
  const sink = REAR_SINK_MM[quality];
  const rear = ([z, y]: Pt): Vec3 => {
    const share = Math.min(1, Math.max(0, (y - route.housingShoulderMm) / SINK_OVER_MM));
    return [back, y - sink * share, z];
  };
  slab(housing, outline, [], at(face - POCKET_MM), rear);
  slab(meshes.mesh('frame', 'rubber'), frame, [window], at(face + 2), at(face - POCKET_MM));
  slab(meshes.mesh('glass', 'glass'), window, [], at(face - 3), at(face - 7));
  slab(meshes.mesh('board', 'plastic'), window, [], at(face - 9), at(face - POCKET_MM));
  return { id: ROUTE_INDICATORS_ID, layer: 'equipment', fixed: meshes.build() };
};
