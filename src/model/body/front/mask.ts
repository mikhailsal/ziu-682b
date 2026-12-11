// The mask of the front end (catalogue part body.front-mask): the skin of the front cap from seam
// to seam with the openings of the two panes and of the two headlamps, the stamped recesses of the
// headlamps, the belt moulding and the emblem. The skin lies on the accepted shell.
import { frontEnd, shellForm } from '../../../data/index';
import type { BuiltPart, PartBuilder } from '../../core/builtPart';
import type { Pt } from '../../core/curve';
import { gridLines, gridTriangles, roundedOpening, triangulate } from '../../core/holedGrid';
import type { Tri2 } from '../../core/holedGrid';
import type { Vec3 } from '../../core/meshBuilder';
import { PartMeshes } from '../../core/partMeshes';
import { addSheet } from '../../core/sheet';
import { add, circle, facing, slab, sweep, unit, type Frame } from '../../core/sweep';
import { faceted, FrontLayout, LEVELS, ring, SPLIT } from './layout';

export const FRONT_MASK_ID = 'body.front-mask';

const { mask, windscreen, headlamp, beltMoulding, emblem, bumper } = frontEnd;

/** The skin runs this far under the lip of the seal of a pane. */
export const SKIN_UNDER_SEAL_MM = 4;

const SIDES = [1, -1] as const;

/** The opening the skin has for a pane: the seal line of the drawing less the lap under the seal. */
export function paneOpening(layout: FrontLayout, side: 1 | -1, inset: number) {
  const radii = [windscreen.cornerBottomMm, windscreen.cornerTopMm] as const;
  return layout.opening(windscreen.seal, radii, side, inset);
}

export function recessOpening(layout: FrontLayout, side: 1 | -1) {
  const radius = headlamp.recessCornerMm;
  return layout.opening(headlamp.recess, [radius, radius], side);
}

/** The run of the plan contour where the bumper ends: beyond it the skin goes down to the skirt. */
function bumperEndRun(layout: FrontLayout): number {
  return layout.surface.runAtX(bumper.endXMm);
}

/** The grid of the skin: its lines across and up, and the openings cut out of it. */
export function skinGrid(layout: FrontLayout) {
  const holes = SIDES.flatMap((side) => [
    paneOpening(layout, side, SKIN_UNDER_SEAL_MM),
    recessOpening(layout, side),
  ]);
  const end = bumperEndRun(layout);
  const wall = [
    LEVELS.bottom,
    ...layout.capLevels(),
    shellForm.lean.front.fromHeightMm,
    mask.paintSplitMm,
    shellForm.wall.beltHeightMm,
    SPLIT,
    ...layout.edgeLevels(),
  ];
  return {
    holes,
    end,
    runs: gridLines(layout.runs([end, -end]), holes, 0),
    levels: gridLines(wall, holes, 1),
  };
}

function skinTriangles(layout: FrontLayout): Tri2[] {
  const { holes, end, runs, levels } = skinGrid(layout);
  const cheek = (keep: (run: number) => boolean): Tri2[] =>
    gridTriangles({ uLines: runs.filter(keep), vLines: [LEVELS.skirt, LEVELS.bottom], holes: [] });
  return [
    ...gridTriangles({ uLines: runs, vLines: levels, holes }),
    ...cheek((run) => run >= end - 1e-6),
    ...cheek((run) => run <= -end + 1e-6),
  ];
}

/** The outer face of the skin (or a face `out` millimetres off it) as the grid makes it. */
export function skinFace(layout: FrontLayout, out = 0): (point: Pt) => Vec3 {
  const { runs, levels } = skinGrid(layout);
  return faceted(layout, runs, [LEVELS.skirt, ...levels], out);
}

function addSkin(layout: FrontLayout, meshes: PartMeshes): void {
  const upper = meshes.mesh('skin-upper', 'paint');
  const lower = meshes.mesh('skin-lower', 'paint-dark');
  // the sill under the panes is a ledge: a surface apart, with a crease along each of its edges
  const sill = meshes.mesh('skin-sill', 'paint');
  const outer = ([a, b, c]: Tri2) => {
    const level = (a[1] + b[1] + c[1]) / 3;
    if (level < mask.paintSplitMm) return lower;
    return level > LEVELS.sill && level < LEVELS.shelf ? sill : upper;
  };
  addSheet(
    skinTriangles(layout),
    { outer: skinFace(layout), inner: skinFace(layout, -mask.sheetMm), outwardIsCcw: false },
    {
      outer,
      inner: meshes.mesh('skin-inner', 'steel'),
      rim: meshes.mesh('skin-rim', 'steel'),
    },
  );
}

const SHIFT_BACK: Vec3 = [-1, 0, 0];

/** The plane of the floor of a recess: across the body, behind the shallow side of the opening. */
export function recessFloorX(layout: FrontLayout): number {
  const rim = ring(recessOpening(layout, 1), 4).map((point) => skinFace(layout)(point)[0]);
  return Math.min(...rim) - headlamp.floorBehindMm;
}

/** One stamped recess: sloping walls from the opening of the skin down to a flat floor. */
function addRecess(layout: FrontLayout, side: 1 | -1, meshes: PartMeshes): void {
  const front = meshes.mesh('recess', 'paint-dark');
  const back = meshes.mesh('recess-back', 'steel');
  const pieces = layout.density.corner;
  const edge = ring(recessOpening(layout, side), pieces);
  const [z0, z1] = headlamp.floor.z;
  const floorBox = {
    u0: side === 1 ? z0 : -z1,
    u1: side === 1 ? z1 : -z0,
    v0: headlamp.floor.y[0],
    v1: headlamp.floor.y[1],
  };
  const radius = headlamp.floorCornerMm;
  const floor = ring(roundedOpening(floorBox, [radius, radius, radius, radius], pieces), pieces);
  const floorX = recessFloorX(layout);
  const sheet = mask.sheetMm;
  // the lip of the recess stands on the faces of the skin, so the two meet without a gap
  const lip = edge.map(skinFace(layout));
  const lipBack = edge.map(skinFace(layout, -sheet));
  const pan = floor.map(([z, y]): Vec3 => [floorX, y, z]);
  const panBack = pan.map((point) => add(point, SHIFT_BACK, sheet));
  const centre: Vec3 = [floorX + 20, headlamp.centre[1], side * headlamp.centre[0]];
  const inwards = (at: Vec3): Vec3 => [centre[0] - at[0], centre[1] - at[1], centre[2] - at[2]];
  const outwards = (at: Vec3): Vec3 => [at[0] - centre[0], at[1] - centre[1], at[2] - centre[2]];
  lip.forEach((a, i) => {
    const next = (i + 1) % lip.length;
    const [b, c, d] = [lip[next] ?? a, pan[next] ?? a, pan[i] ?? a];
    facing(front, [a, b, c, d], inwards(a));
    const [e, f] = [lipBack[i] ?? a, lipBack[next] ?? a];
    facing(back, [a, b, f, e], outwards(a));
    facing(back, [e, f, panBack[next] ?? a, panBack[i] ?? a], outwards(a));
  });
  for (const tri of triangulate(floor)) {
    facing(
      front,
      tri.map(([z, y]): Vec3 => [floorX, y, z]),
      [1, 0, 0],
    );
    facing(
      back,
      tri.map(([z, y]): Vec3 => [floorX - sheet, y, z]),
      SHIFT_BACK,
    );
  }
}

/** The belt moulding: a rounded strip swept along the plan contour from seam to seam. */
function addMoulding(layout: FrontLayout, meshes: PartMeshes): void {
  const [low, high] = beltMoulding.y;
  const half = (high - low) / 2;
  const proud = beltMoulding.proudMm;
  const profile: Pt[] = [
    [-1, -half],
    [proud - 4, -half],
    [proud, -half + 5],
    [proud, half - 5],
    [proud - 4, half],
    [-1, half],
  ];
  const middle = (low + high) / 2;
  const frames = layout.runs().map((run): Frame => {
    const [nx, , nz] = layout.surface.normal(run, middle);
    return { origin: layout.surface.wall(run, middle), right: unit([nx, 0, nz]), up: [0, 1, 0] };
  });
  sweep(meshes.mesh('moulding', 'paint'), profile, frames);
}

/** Half the width of the wing at its widest place, in widths of the drawn streak. */
const WING_SWELL = 0.8;

/** The emblem on the axis: a disc and a slanted streak across it, flat on the wall. */
function addEmblem(layout: FrontLayout, meshes: PartMeshes): void {
  const mesh = meshes.mesh('emblem', 'chrome');
  const wallX = layout.surface.wall(0, emblem.centreY)[0];
  const plate = (proud: number) => ({
    near: ([z, y]: Pt): Vec3 => [wallX + proud, y, z],
    far: ([z, y]: Pt): Vec3 => [wallX - 1, y, z],
  });
  const disc = plate(emblem.thickMm);
  slab(
    mesh,
    circle(emblem.discMm / 2, layout.density.round, [0, emblem.centreY]),
    [],
    disc.near,
    disc.far,
  );
  // the streak is a wing: pointed at both ends, widest where it passes the disc
  const [z0, y0, z1, y1] = emblem.bar;
  const length = Math.hypot(z1 - z0, y1 - y0);
  const half = emblem.barWidthMm * WING_SWELL;
  const across: Pt = [(-(y1 - y0) / length) * half, ((z1 - z0) / length) * half];
  const widest: Pt = [(z0 + z1) / 2, (y0 + y1) / 2];
  const bar: Pt[] = [
    [z0, y0],
    [widest[0] - across[0], widest[1] - across[1]],
    [z1, y1],
    [widest[0] + across[0], widest[1] + across[1]],
  ];
  const streak = plate(emblem.thickMm + 3);
  slab(mesh, bar, [], streak.near, streak.far);
}

export const buildFrontMask: PartBuilder = (quality): BuiltPart => {
  const layout = new FrontLayout(quality);
  const meshes = new PartMeshes();
  addSkin(layout, meshes);
  for (const side of SIDES) addRecess(layout, side, meshes);
  addMoulding(layout, meshes);
  addEmblem(layout, meshes);
  return { id: FRONT_MASK_ID, layer: 'skin', fixed: meshes.build() };
};
