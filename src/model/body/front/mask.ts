// The mask of the front end (catalogue part body.front-mask): the skin of the front cap from seam
// to seam with the openings of the two panes and of the two headlamps, the stamped recesses of the
// headlamps, the belt moulding and the emblem. The skin lies on the revised cap.
import { frontEnd, param, shellForm } from '../../../data/index';
import type { BuiltPart, PartBuilder } from '../../core/builtPart';
import { nth, type Pt } from '../../core/curve';
import { gridLines, gridTriangles, triangulate } from '../../core/holedGrid';
import type { Tri2 } from '../../core/holedGrid';
import type { Vec3 } from '../../core/meshBuilder';
import { PartMeshes } from '../../core/partMeshes';
import { addSheet } from '../../core/sheet';
import { add, circle, facing } from '../../core/sweep';
import { skirtHeight, wallScale } from '../shellForm';
import { faceted, FrontLayout, LEVELS, ring, SPLIT } from './layout';
import { addTrim } from './trim';

export const FRONT_MASK_ID = 'body.front-mask';

const { mask, windscreen, headlamp, bumper } = frontEnd;

/** The skin runs this far under the lip of the seal of a pane. */
export const SKIN_UNDER_SEAL_MM = 4;

const SIDES = [1, -1] as const;

/** The opening the skin has for a pane: the seal line of the drawing less the lap under the seal. */
export function paneOpening(layout: FrontLayout, side: 1 | -1, inset: number) {
  const radii = [windscreen.cornerBottomMm, windscreen.cornerTopMm] as const;
  return layout.opening(windscreen.seal, radii, side, inset);
}

export function recessOpening(layout: FrontLayout, side: 1 | -1) {
  const box = layout.opening(headlamp.recess, [0, 0], side);
  const [a, b, c, d] = headlamp.shoulder;
  const steps = layout.density.corner;
  // Same perimeter for the cut in the sheet and the rolled edge of the die.
  // Each half-side starts just off the centre, with a vertical tangent.
  const arc = (edge: number, inward: number, up: number): Pt[] =>
    Array.from({ length: steps + 1 }, (_, i) => {
      const t = i / steps,
        s = 1 - t;
      const bezier = (k: 0 | 1): number =>
        s ** 3 * a[k] + 3 * s ** 2 * t * b[k] + 3 * s * t ** 2 * c[k] + t ** 3 * d[k];
      return [edge + inward * bezier(0), headlamp.centre[1] + up * bezier(1)];
    });
  return {
    ...box,
    corners: [
      arc(box.u0, 1, -1),
      arc(box.u1, -1, -1),
      arc(box.u1, -1, 1),
      arc(box.u0, 1, 1),
    ] as const,
  };
}

/** The grid of the skin: its lines across and up, and the openings cut out of it. */
export function skinGrid(layout: FrontLayout) {
  const holes = SIDES.flatMap((side) => [
    paneOpening(layout, side, SKIN_UNDER_SEAL_MM),
    recessOpening(layout, side),
  ]);
  const end = layout.surface.runAtX(bumper.endXMm, LEVELS.bottom);
  const wall = [
    LEVELS.bottom,
    ...layout.capLevels(),
    shellForm.lean.front.fromHeightMm,
    mask.paintSplitMm,
    shellForm.wall.skirtShoulderMm,
    shellForm.wall.beltHeightMm,
    SPLIT,
    ...layout.edgeLevels(),
  ];
  return {
    holes,
    end,
    runs: gridLines(layout.runs(), holes, 0),
    levels: gridLines(wall, holes, 1),
  };
}

// Split only the lower edge at the end of the bumper. Running that cut to the roof
// would put an extra column where the diminishing roof radius meets the sheet thickness.
function splitLip(tri: Tri2, end: number): Tri2[] {
  if (!tri.some((p) => p[1] === LEVELS.bottom)) return [tri];
  for (let i = 0; i < 3; i += 1) {
    const a = nth(tri, i);
    const b = nth(tri, (i + 1) % 3);
    if (a[1] !== LEVELS.bottom || b[1] !== LEVELS.bottom) continue;
    const cut = Math.sign(a[0] + b[0]) * end;
    if (cut <= Math.min(a[0], b[0]) || cut >= Math.max(a[0], b[0])) continue;
    const at: Pt = [cut, LEVELS.bottom];
    const c = nth(tri, (i + 2) % 3);
    return [
      [a, at, c],
      [at, b, c],
    ];
  }
  return [tri];
}

function skinTriangles(layout: FrontLayout): Tri2[] {
  const { holes, end, runs, levels } = skinGrid(layout);
  const wall = gridTriangles({ uLines: runs, vLines: levels, holes });
  const cheek = (uLines: number[]): Tri2[] =>
    gridTriangles({ uLines, vLines: [LEVELS.skirt, LEVELS.bottom], holes: [] });
  return [
    ...wall.flatMap((tri) => splitLip(tri, end)),
    ...cheek([end, ...runs.filter((run) => run > end)]),
    ...cheek([...runs.filter((run) => run < -end), -end]),
  ];
}

/** The outer face of the skin (or a face `out` millimetres off it) as the grid makes it. */
export function skinFace(layout: FrontLayout, out = 0): (point: Pt) => Vec3 {
  const { runs, levels } = skinGrid(layout);
  const face = faceted(layout, runs, [LEVELS.skirt, ...levels], out);
  return (p) => (p[1] <= LEVELS.bottom ? layout.point(p, out) : face(p));
}

function addSkin(layout: FrontLayout, meshes: PartMeshes): void {
  const upper = meshes.mesh('skin-upper', 'paint');
  const lower = meshes.mesh('skin-lower', 'paint-dark');
  const outer = ([a, b, c]: Tri2) => {
    const level = (a[1] + b[1] + c[1]) / 3;
    return level < mask.paintSplitMm ? lower : upper;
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

/** The panels under the turn repeaters. On the right this runs to the first door.
 * The unfinished left side continues behind the corresponding front panel.
 * Both follow the skirt bend and the moving joint with the pressed front. */
function addSidePanels(layout: FrontLayout, meshes: PartMeshes): void {
  const door = param('door.front-end-x').value;
  const { surface } = layout;
  const { halfWidthMm, skirtShoulderMm } = shellForm.wall;
  const bottom = surface.bottom(surface.halfSpan);
  const shoulder = [bottom, LEVELS.bottom, skirtShoulderMm, mask.paintSplitMm];
  const levels = layout.capLevels().filter((y) => y > LEVELS.bottom && y < mask.paintSplitMm);
  const tris = gridTriangles({ uLines: [0, 1], vLines: [...shoulder, ...levels], holes: [] });
  const outer = meshes.mesh('skin-lower', 'paint-dark');
  for (const side of SIDES) {
    const face =
      (offset: number) =>
      ([u, v]: Pt): Vec3 => {
        const x = u === 0 ? door : surface.wall(surface.halfSpan, v)[0];
        const y = v === bottom ? skirtHeight(x) : v;
        return [x, y, side * (halfWidthMm * wallScale(y) + offset)];
      };
    // The sheet laps over the side of the uncut reference body.
    const overlap = 0.75 * mask.sheetMm;
    addSheet(
      tris,
      {
        outer: face(overlap),
        inner: face(overlap - mask.sheetMm),
        outwardIsCcw: side === 1,
      },
      {
        outer: () => outer,
        inner: meshes.mesh('skin-inner', 'steel'),
        rim: meshes.mesh('skin-rim', 'steel'),
      },
    );
  }
}

const SHIFT_BACK: Vec3 = [-1, 0, 0];

/** The sight line of the reflector runs through the stamping, behind the black bezel. */
function addSocket(meshes: PartMeshes, side: 1 | -1, floor: Pt[], x: number, count: number): void {
  const [z, y] = headlamp.centre;
  const hole = circle(headlamp.socketRadiusMm, count, [side * z, y]);
  const front = meshes.mesh('recess', 'paint-dark');
  const back = meshes.mesh('recess-back', 'steel');
  const face = ([u, v]: Pt): Vec3 => [x, v, u];
  const inside = (p: Pt): Vec3 => add(face(p), SHIFT_BACK, mask.sheetMm);
  for (const triangle of triangulate(floor, [hole])) {
    facing(front, triangle.map(face), [1, 0, 0]);
    facing(back, triangle.map(inside), SHIFT_BACK);
  }
  hole.forEach((a, i) => {
    const b = nth(hole, (i + 1) % hole.length);
    facing(back, [face(a), face(b), inside(b), inside(a)], [0, y - a[1], side * z - a[0]]);
  });
}

/** Stations across the pressing, from the top tangent to the flat seat. [inset, depth] */
const DRAW: readonly Pt[] = [
  [0, 0],
  [0.1, 0.025],
  [0.19, 0.11],
  [0.79, 0.88],
  [0.89, 0.97],
  [1, 1],
];

/** One-piece drawn wall. The lip rolls off the skin, then the wall eases into the flat seat. */
function addRecess(layout: FrontLayout, side: 1 | -1, meshes: PartMeshes): void {
  const front = meshes.mesh('recess', 'paint-dark');
  const back = meshes.mesh('recess-back', 'steel');
  const pieces = layout.density.corner;
  const spans = layout.quality === 'mobile' ? 1 : pieces;
  const edge = ring(recessOpening(layout, side), spans);
  const radius = headlamp.floorCornerMm;
  const floor = ring(layout.opening(headlamp.floor, [radius, radius], side), spans);
  const x = headlamp.floorXMm;
  const skin = skinFace(layout);
  const inside = skinFace(layout, -mask.sheetMm);
  const stations = layout.quality === 'mobile' ? DRAW.filter((_, i) => i === 0 || i === 5) : DRAW;
  const bands = stations.map(([a, b]) =>
    edge.map((p, i): Vec3 => {
      const [u, v] = nth(floor, i);
      const [start, y, z] = skin(p);
      return [start + (x - start) * b, y + (v - y) * a, z + (u - z) * a];
    }),
  );
  const inner = bands.map((band, k) =>
    band.map((p, i) => (k === 0 ? inside(nth(edge, i)) : add(p, SHIFT_BACK, mask.sheetMm))),
  );
  // The rings circle the opening in Z,Y order, clockwise as seen from the road.
  for (let i = 0; i < edge.length; i += 1) {
    const j = (i + 1) % edge.length;
    const lip = nth(bands, 0);
    const rear = nth(inner, 0);
    back.quad(nth(lip, i), nth(lip, j), nth(rear, j), nth(rear, i));
    for (let k = 1; k < bands.length; k += 1) {
      const a = nth(bands, k - 1),
        b = nth(bands, k);
      front.quad(nth(a, j), nth(a, i), nth(b, i), nth(b, j));
      const c = nth(inner, k - 1),
        d = nth(inner, k);
      back.quad(nth(c, i), nth(c, j), nth(d, j), nth(d, i));
    }
  }
  addSocket(meshes, side, floor, x, layout.density.round);
}

export const buildFrontMask: PartBuilder = (quality): BuiltPart => {
  const layout = new FrontLayout(quality);
  const meshes = new PartMeshes();
  addSkin(layout, meshes);
  addSidePanels(layout, meshes);
  for (const side of SIDES) addRecess(layout, side, meshes);
  addTrim(layout, meshes);
  return { id: FRONT_MASK_ID, layer: 'skin', fixed: meshes.build() };
};
