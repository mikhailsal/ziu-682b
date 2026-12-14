// The body shell: one smooth closed surface without openings or details (plan, task К.3, part
// one). The owner accepts the form on it; after that it stays as the reference surface that the
// skin, the glazing and the frame of the finished body are held to.
import { Matrix4 } from 'three';
import { SHELL_SURFACES, type NicheForm, type ShellSurfaceId } from '../../data/index';
import type { BuiltPart, PartBuilder, PartGeometry } from '../core/builtPart';
import { nth } from '../core/curve';
import { MeshBuilder, type Vec3 } from '../core/meshBuilder';
import { FrontLayout } from './front/layout';
import { skinGrid } from './front/mask';
import {
  roofEdgePoint,
  roofPoint,
  shellGrid,
  wallPoint,
  type ShellDensity,
  type ShellGrid,
  type Station,
} from './shellGrid';

export const BODY_SHELL_ID = 'body.shell';

type Side = 1 | -1;
type Surfaces = Readonly<Record<ShellSurfaceId, MeshBuilder>>;

/** A quadrilateral given counter-clockwise for the door side; the other side is its mirror image. */
function quad(mesh: MeshBuilder, side: Side, corners: readonly [Vec3, Vec3, Vec3, Vec3]): void {
  const [a, b, c, d] = corners;
  if (side === 1) {
    mesh.quad(a, b, c, d);
    return;
  }
  const mirror = ([x, y, z]: Vec3): Vec3 => [x, y, -z];
  mesh.quad(mirror(a), mirror(d), mirror(c), mirror(b));
}

/** The surface of a cell of the wall; `level` is the lower level of its row. */
function wallSurface(grid: ShellGrid, cell: number, side: Side): ShellSurfaceId {
  if (cell < grid.rearSeam) return 'rear';
  if (cell >= grid.frontSeam) return 'front';
  return side === 1 ? 'side-right' : 'side-left';
}

function addWalls(grid: ShellGrid, side: Side, surfaces: Surfaces): void {
  for (let i = 0; i < grid.stations.length - 1; i += 1) {
    const from = nth(grid.stations, i);
    const to = nth(grid.stations, i + 1);
    for (let j = 0; j < grid.levels.length - 1; j += 1) {
      const low = nth(grid.levels, j);
      const high = nth(grid.levels, j + 1);
      quad(surfaces[wallSurface(grid, i, side)], side, [
        wallPoint(from, low),
        wallPoint(to, low),
        wallPoint(to, high),
        wallPoint(from, high),
      ]);
    }
  }
}

/** The rounded edge of the roof on the two caps: rows of faces from the top of the wall to the roof. */
function addCrowns(grid: ShellGrid, side: Side, surfaces: Surfaces): void {
  for (let i = 0; i < grid.stations.length - 1; i += 1) {
    const from = nth(grid.stations, i).crown;
    const to = nth(grid.stations, i + 1).crown;
    const mesh = surfaces[wallSurface(grid, i, side)];
    for (let k = 0; k < Math.min(from.length, to.length) - 1; k += 1) {
      quad(mesh, side, [nth(from, k), nth(to, k), nth(to, k + 1), nth(from, k + 1)]);
    }
  }
}

/**
 * Triangles between two rows of roof vertices that both run from the ridge to the gutter: the
 * cross line at a cap seam and the edge of the cap. The next vertex is taken from the row that
 * is behind, so no triangle is wider than a step of either row.
 */
function zip(
  mesh: MeshBuilder,
  side: Side,
  seam: readonly Vec3[],
  edge: readonly Vec3[],
  flip: boolean,
): void {
  let i = 0;
  let j = 0;
  while (i < seam.length - 1 || j < edge.length - 1) {
    const fromSeam =
      j === edge.length - 1 || (i < seam.length - 1 && nth(seam, i + 1)[2] <= nth(edge, j + 1)[2]);
    const a = nth(seam, i);
    const b = nth(edge, j);
    const c = fromSeam ? nth(seam, i + 1) : nth(edge, j + 1);
    quad(mesh, side, flip ? [a, c, b, a] : [a, b, c, a]);
    if (fromSeam) i += 1;
    else j += 1;
  }
}

/**
 * The roof. Between the seams of the caps its cross lines carry the same shares of the width, so
 * every face lies along the straight lines of the arch. Over a cap the roof is cut by the curved
 * edge of the cap; there the faces fan from the seam line to the inner end of its rounding.
 */
function addRoof(grid: ShellGrid, side: Side, surfaces: Surfaces, rim?: readonly Vec3[]): void {
  const last = grid.stations.length - 1;
  for (let i = grid.rearSeam; i < grid.frontSeam; i += 1) {
    const from = nth(grid.stations, i);
    const to = nth(grid.stations, i + 1);
    for (let k = 0; k < grid.across.length - 1; k += 1) {
      const inner = nth(grid.across, k);
      const outer = nth(grid.across, k + 1);
      quad(surfaces.roof, side, [
        roofPoint(from, inner),
        roofPoint(from, outer),
        roofPoint(to, outer),
        roofPoint(to, inner),
      ]);
    }
  }
  const seamLine = (i: number): Vec3[] =>
    grid.across.map((share) => roofPoint(nth(grid.stations, i), share));
  const top = (i: number): Vec3 => roofEdgePoint(nth(grid.stations, i));
  const rearEdge = Array.from({ length: grid.rearSeam + 1 }, (_, m) => top(m));
  const frontEdge =
    rim ?? Array.from({ length: last - grid.frontSeam + 1 }, (_, m) => top(last - m));
  zip(surfaces.roof, side, seamLine(grid.rearSeam), rearEdge, false);
  zip(surfaces.roof, side, seamLine(grid.frontSeam), frontEdge, true);
}

const onAxis = (at: Station): Vec3 => [at.xp, at.bottomY, 0];

/**
 * The underside closes the solid along the skirt: cross strips between the lower edges of the
 * two sides, and a fan under each end, whose lower edge carries the vertices of the flat middle.
 */
function addBottom(grid: ShellGrid, side: Side, surfaces: Surfaces): void {
  const last = grid.stations.length - 1;
  const mesh = surfaces.bottom;
  const edge = (i: number): Vec3 => wallPoint(nth(grid.stations, i), 0);
  for (let i = grid.flat + 1; i < last - grid.frontFlat - 1; i += 1) {
    quad(mesh, side, [
      onAxis(nth(grid.stations, i)),
      onAxis(nth(grid.stations, i + 1)),
      edge(i + 1),
      edge(i),
    ]);
  }
  const rearHub = onAxis(nth(grid.stations, grid.flat + 1));
  const frontHub = onAxis(nth(grid.stations, last - grid.frontFlat - 1));
  const fan = (hub: Vec3, i: number): void => {
    quad(mesh, side, [hub, edge(i + 1), edge(i), hub]);
  };
  for (let i = 0; i <= grid.flat; i += 1) fan(rearHub, i);
  for (let i = 0; i <= grid.frontFlat; i += 1) fan(frontHub, last - 1 - i);
}

function build(density: ShellDensity, rim?: readonly Vec3[]): BuiltPart {
  const grid = shellGrid(density);
  const ids = Object.keys(SHELL_SURFACES) as ShellSurfaceId[];
  const surfaces = Object.fromEntries(ids.map((id) => [id, new MeshBuilder()])) as Surfaces;
  for (const side of [1, -1] as const) {
    addWalls(grid, side, surfaces);
    addCrowns(grid, side, surfaces);
    addRoof(grid, side, surfaces, rim);
    addBottom(grid, side, surfaces);
  }
  // When the mask supplies the roof boundary it also replaces the front of the shell.
  const visible = rim === undefined ? ids : ids.filter((id) => id !== 'front');
  const fixed = visible.map((id): PartGeometry => ({
    geometry: surfaces[id].build(),
    material: 'reference',
    matrix: new Matrix4(),
    surface: id,
  }));
  return { id: BODY_SHELL_ID, layer: 'reference', fixed };
}

/** Builds the shell at a level of quality: its named surfaces together close one solid. */
export const buildBodyShell: PartBuilder = (quality) => build(quality);

/** Join the roof to the very same row of vertices used by the perforated skin. The
 * uncut shell has a different tessellation because it needs no extra rows for the openings.
 * The rows follow the mouths of the headlamp recesses, so the reading of the recess is named. */
export function frontBackdropOf(niche: NicheForm): PartBuilder {
  return (quality) => {
    const layout = new FrontLayout(quality);
    const rim = skinGrid(layout, niche)
      .runs.filter((s) => s >= 0)
      .map((s) => layout.surface.crown(s, 1));
    return build(quality, rim);
  };
}

export const buildFrontBackdrop = frontBackdropOf('funnel');

/** The shell as the reference surface: the same shape, fine enough to measure distances to. */
export function buildReferenceShell(): BuiltPart {
  return build('reference');
}
