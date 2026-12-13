// Each bent pane and its continuous rubber section are formed on the same transverse tooling as
// the front posts. The visible line is inside the rubber, the hidden edge is captured in its slot.
import { frontEnd } from '../../../data/index';
import type { PartBuilder } from '../../core/builtPart';
import type { Pt } from '../../core/curve';
import { gridTriangles } from '../../core/holedGrid';
import type { Vec3 } from '../../core/meshBuilder';
import { PartMeshes } from '../../core/partMeshes';
import { addSheet } from '../../core/sheet';
import { closedRim } from './fittings';
import { FrontLayout, OUTER_BROW, ring } from './layout';
import { paneOpening } from './mask';

export const WINDSCREEN_ID = 'body.windscreen';
const {
  sealWidthMm: width,
  sealProudMm: lip,
  glassInsetMm: seat,
  glassMm: thickness,
} = frontEnd.windscreen;
const lap = 8;
type Side = 1 | -1;

/** Follow the vertical bow and concentrate columns where the glass wraps round to the post. */
export function windscreenSheet(layout: FrontLayout, side: Side, inset: number) {
  const edge = paneOpening(layout, side, inset);
  const columns = layout.quality === 'mobile' ? 10 : layout.density.corner * 3;
  const uLines = Array.from({ length: columns + 1 }, (_, i) => {
    const t = i / columns;
    const station = t + side * 0.48 * t * (1 - t);
    return edge.u0 + (edge.u1 - edge.u0) * station;
  });
  const rows = layout.quality === 'mobile' ? 3 : layout.density.corner;
  const vLines = Array.from(
    { length: rows },
    (_, i) => edge.v0 + ((OUTER_BROW - edge.v0) * i) / rows,
  );
  // Put a row through the crown even on the coarse pane.
  if (layout.quality === 'mobile') vLines[2] = (edge.v0 + edge.v1) / 2;
  vLines.push(OUTER_BROW, edge.v1);
  return gridTriangles({ uLines, vLines, within: edge, holes: [] });
}

/** The old photograph of № 425 shows a raised inner bead. The socket section behind it is inferred. */
function gasket(layout: FrontLayout, side: Side, meshes: PartMeshes): void {
  const back = -seat - thickness;
  const section: Pt[] = [
    [0, -3],
    [0, lip - 1],
    [3, lip],
    [7, lip],
    [9, lip - 1],
    [11, lip],
    [width - 6, lip - 1],
    [width, -seat + 2],
    [width, -seat + 0.5],
    [width - lap - 1, -seat + 0.5],
    [width - lap - 1, back - 0.5],
    [width, back - 0.5],
    [width, back - 4],
    [width - 4, back - 6],
    [2, back - 6],
    [2, -3],
  ];
  const coarse = layout.quality === 'mobile';
  const simple: Pt[] = [
    [0, back - 2],
    [0, lip],
    [width, lip],
    [width, back - 2],
  ];
  const loops = (coarse ? simple : section).map(([inset, out]) => {
    const line = paneOpening(layout, side, inset);
    // The run axis is towards the door side, left as seen looking at the vehicle.
    return ring(line, coarse ? 3 : layout.density.corner * 2)
      .reverse()
      .map((pt) => layout.point(pt, out));
  });
  closedRim(meshes.mesh('seal', 'rubber'), loops);
}

export const buildWindscreen: PartBuilder = (quality) => {
  const layout = new FrontLayout(quality);
  const meshes = new PartMeshes();
  const place = (depth: number) => (point: Pt) => layout.point(point, -depth);
  for (const side of [1, -1] as const) {
    addSheet(
      windscreenSheet(layout, side, width - lap),
      {
        outer: place(seat),
        inner: place(seat + thickness),
        outwardIsCcw: false,
      },
      {
        outer: () => meshes.mesh('glass', 'glass'),
        inner: meshes.mesh('glass-inner', 'glass'),
        rim: meshes.mesh('glass-edge', 'glass'),
      },
    );
    gasket(layout, side, meshes);
  }
  return { id: WINDSCREEN_ID, layer: 'glazing', fixed: meshes.build() };
};

/** Project exactly the clear aperture used by the inner bead, for the comparison sheets. */
export function sightTriangles(layout: FrontLayout, side: Side): [Vec3, Vec3, Vec3][] {
  return windscreenSheet(layout, side, width).map(([a, b, c]) => [
    layout.point(a),
    layout.point(b),
    layout.point(c),
  ]);
}
