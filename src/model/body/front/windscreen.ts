// The windscreen (catalogue part body.windscreen): two bent panes, each in a rubber seal round its
// opening. A pane follows the wall of the cap beside it (shellForm.frontCap): a plane turned about
// the vertical and bent across, so the glass stands convex over the straight wall under it. The
// middle pillar between the panes is the skin of the mask.
import { frontEnd, shellForm } from '../../../data/index';
import type { BuiltPart, PartBuilder } from '../../core/builtPart';
import type { Pt } from '../../core/curve';
import { gridLines, gridTriangles } from '../../core/holedGrid';
import type { Vec3 } from '../../core/meshBuilder';
import { PartMeshes } from '../../core/partMeshes';
import { addSheet } from '../../core/sheet';
import { cross, sweep, unit, type Frame } from '../../core/sweep';
import { faceted, FrontLayout, ringOnGrid } from './layout';
import { paneOpening } from './mask';

export const WINDSCREEN_ID = 'body.windscreen';

const { windscreen } = frontEnd;
const BELT = shellForm.wall.beltHeightMm;

/** The glass reaches this far under the seal, past the line where it is seen. */
const GLASS_UNDER_SEAL_MM = 8;
/** How deep the seal goes behind the skin. */
const SEAL_DEPTH_MM = 13;

function paneGrid(layout: FrontLayout, inset: number, side: 1 | -1) {
  const edge = paneOpening(layout, side, inset);
  return {
    edge,
    runs: gridLines(layout.runs(), [edge], 0),
    levels: gridLines([edge.v0, BELT, edge.v1], [edge], 1),
  };
}

function addPane(layout: FrontLayout, side: 1 | -1, meshes: PartMeshes): void {
  const { edge, runs, levels } = paneGrid(
    layout,
    windscreen.sealWidthMm - GLASS_UNDER_SEAL_MM,
    side,
  );
  const tris = gridTriangles({ uLines: runs, vLines: levels, holes: [], within: edge });
  const inset = windscreen.glassInsetMm;
  addSheet(
    tris,
    {
      outer: faceted(layout, runs, levels, -inset),
      inner: faceted(layout, runs, levels, -inset - windscreen.glassMm),
      outwardIsCcw: false,
    },
    {
      outer: () => meshes.mesh('glass', 'glass'),
      inner: meshes.mesh('glass-inner', 'glass'),
      rim: meshes.mesh('glass-edge', 'glass'),
    },
  );
}

/** The section of the seal: across the band of rubber and out of the skin. */
function sealProfile(): Pt[] {
  const half = windscreen.sealWidthMm / 2;
  const proud = windscreen.sealProudMm;
  return [
    [-half, -SEAL_DEPTH_MM],
    [half, -SEAL_DEPTH_MM],
    [half, proud - 2.5],
    [half - 2.5, proud],
    [-half + 2.5, proud],
    [-half, proud - 2.5],
  ];
}

function addSeal(layout: FrontLayout, side: 1 | -1, meshes: PartMeshes): void {
  const line = paneOpening(layout, side, windscreen.sealWidthMm / 2);
  const path = ringOnGrid(line, layout.runs(), [BELT]);
  const points = path.map((point) => layout.point(point));
  const centre = layout.point([(line.u0 + line.u1) / 2, (line.v0 + line.v1) / 2]);
  const frames = path.map((point, i): Frame => {
    const origin = points[i] ?? centre;
    const before = points[(i + points.length - 1) % points.length] ?? origin;
    const after = points[(i + 1) % points.length] ?? origin;
    const along: Vec3 = [after[0] - before[0], after[1] - before[1], after[2] - before[2]];
    const up = layout.normal(point);
    const across = unit(cross(along, up));
    const outwards =
      across[0] * (origin[0] - centre[0]) +
        across[1] * (origin[1] - centre[1]) +
        across[2] * (origin[2] - centre[2]) >=
      0;
    const right: Vec3 = outwards ? across : [-across[0], -across[1], -across[2]];
    return { origin, right, up };
  });
  sweep(meshes.mesh('seal', 'rubber'), sealProfile(), frames, { closed: true });
}

export const buildWindscreen: PartBuilder = (quality): BuiltPart => {
  const layout = new FrontLayout(quality);
  const meshes = new PartMeshes();
  for (const side of [1, -1] as const) {
    addPane(layout, side, meshes);
    addSeal(layout, side, meshes);
  }
  return { id: WINDSCREEN_ID, layer: 'glazing', fixed: meshes.build() };
};

/** The part of a pane that is seen inside its seal, as triangles on the skin: the sight line. */
export function sightTriangles(layout: FrontLayout, side: 1 | -1): [Vec3, Vec3, Vec3][] {
  const { edge, runs, levels } = paneGrid(layout, windscreen.sealWidthMm, side);
  const tris = gridTriangles({ uLines: runs, vLines: levels, holes: [], within: edge });
  const place = faceted(layout, runs, levels);
  return tris.map(([a, b, c]) => [place(a), place(b), place(c)]);
}
