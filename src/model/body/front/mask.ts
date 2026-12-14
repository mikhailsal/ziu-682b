// The mask of the front end (catalogue part body.front-mask): the skin of the front cap from seam
// to seam with the openings of the two panes and of the two headlamps, the stamped recesses of the
// headlamps, the belt moulding and the emblem. The skin lies on the revised cap.
import { frontEnd, param, shellForm, type NicheForm } from '../../../data/index';
import type { BuiltPart, PartBuilder } from '../../core/builtPart';
import { nth, type Pt } from '../../core/curve';
import { gridLines, gridTriangles } from '../../core/holedGrid';
import type { Opening, Tri2 } from '../../core/holedGrid';
import type { Vec3 } from '../../core/meshBuilder';
import { PartMeshes } from '../../core/partMeshes';
import { addSheet } from '../../core/sheet';
import { add } from '../../core/sweep';
import { skirtHeight, wallScale } from '../shellForm';
import { faceted, FrontLayout, LEVELS, ring, SPLIT } from './layout';
import { trayBands, trayFloor, trayMouth } from './tray';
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

/** The outline of `shoulder`: one quarter of the mouth, [in from the side, up from mid-height]. */
function funnelMouth(pieces: number): Pt[] {
  const [a, b, c, d] = headlamp.shoulder;
  return Array.from({ length: pieces + 1 }, (_, i) => {
    const t = i / pieces,
      s = 1 - t;
    const bezier = (k: 0 | 1): number =>
      s ** 3 * a[k] + 3 * s ** 2 * t * b[k] + 3 * s * t ** 2 * c[k] + t ** 3 * d[k];
    return [bezier(0), bezier(1)];
  });
}

/**
 * The mouth of a headlamp recess. The tray has a box of its own, a little wider, and sides bowed
 * all the way (`trayMouth`); the corners of both readings end alike.
 */
export function recessOpening(
  layout: FrontLayout,
  side: 1 | -1,
  niche: NicheForm = 'funnel',
): Opening {
  const mouth = niche === 'tray' ? headlamp.tray.mouthBox : headlamp.recess;
  const box = layout.opening(mouth, [0, 0], side);
  const pieces = layout.density.corner;
  // Same perimeter for the cut in the sheet and the rolled edge of the die.
  // Each half-side starts just off the centre, with a vertical tangent.
  const quarter = niche === 'tray' ? trayMouth(pieces) : funnelMouth(pieces);
  const arc = (edge: number, inward: number, up: number): Pt[] =>
    quarter.map(([x, y]): Pt => [edge + inward * x, headlamp.centre[1] + up * y]);
  return {
    ...box,
    corners: [arc(box.u0, 1, -1), arc(box.u1, -1, -1), arc(box.u1, -1, 1), arc(box.u0, 1, 1)],
  };
}

/**
 * The grid of the skin: its lines across and up, and the openings cut out of it. The mouths of
 * the headlamp recesses, and with them some lines across, follow the reading of the recess.
 */
export function skinGrid(layout: FrontLayout, niche: NicheForm = 'funnel') {
  const holes = SIDES.flatMap((side) => [
    paneOpening(layout, side, SKIN_UNDER_SEAL_MM),
    recessOpening(layout, side, niche),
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

function skinTriangles(layout: FrontLayout, niche: NicheForm): Tri2[] {
  const { holes, end, runs, levels } = skinGrid(layout, niche);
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
export function skinFace(
  layout: FrontLayout,
  out = 0,
  niche: NicheForm = 'funnel',
): (point: Pt) => Vec3 {
  const { runs, levels } = skinGrid(layout, niche);
  const face = faceted(layout, runs, [LEVELS.skirt, ...levels], out);
  return (p) => (p[1] <= LEVELS.bottom ? layout.point(p, out) : face(p));
}

function addSkin(layout: FrontLayout, meshes: PartMeshes, niche: NicheForm): void {
  const upper = meshes.mesh('skin-upper', 'paint');
  const lower = meshes.mesh('skin-lower', 'paint-dark');
  const outer = ([a, b, c]: Tri2) => {
    const level = (a[1] + b[1] + c[1]) / 3;
    return level < mask.paintSplitMm ? lower : upper;
  };
  addSheet(
    skinTriangles(layout, niche),
    {
      outer: skinFace(layout, 0, niche),
      inner: skinFace(layout, -mask.sheetMm, niche),
      outwardIsCcw: false,
    },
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

// Guide the draw from the circular bezel towards the corners with a
// superellipse. Its intercepts control the inner bend visible in elevation.
function sectionGuide(dy: number, dz: number): number {
  const [w, h] = headlamp.drawGuideMm;
  return ((dz / w) ** 8 + (dy / h) ** 8) ** (-1 / 8);
}

// Sample the roll more closely at both ends. The inner line read from the
// drawing crosses the slope at about a fifth of the local rise from the bezel.
function drawStations(layout: FrontLayout): Pt[] {
  const { innerRise } = headlamp;
  const t0 = innerRise ** (2 / 3);
  if (layout.quality === 'mobile') return [[t0, innerRise]];
  const count = layout.quality === 'high' ? 18 : 12;
  const stations: Pt[] = [[t0, innerRise]];
  for (let i = 1; i < count; i += 1) {
    const t = 0.5 + 0.5 * Math.cos((Math.PI * i) / count);
    if (Math.abs(t - t0) < 0.022) continue;
    // A shallow tangent at the rim, a steep wall and a tight radius at the lip.
    const rise = t ** 1.5;
    stations.push([t, rise + (1 - rise) * t ** 26]);
  }
  return stations.sort(([a], [b]) => b - a);
}

function pressing(layout: FrontLayout, side: 1 | -1, edge: Pt[]): Vec3[][] {
  const {
    centre: [z, y],
    seatXMm,
    seatRadiusMm,
    socketRadiusMm,
  } = headlamp;
  const mobile = layout.quality === 'mobile';
  const lip = edge.map(skinFace(layout));
  const rays = lip.map(([x, v, u], i) => {
    const dy = v - y,
      dz = u - side * z;
    const length = Math.hypot(dy, dz);
    // Keep the low-poly hole regular even where the top of the lip is a single chord.
    const theta = Math.PI + (2 * Math.PI * (i + 0.5)) / edge.length;
    const cosine = mobile ? Math.cos(theta) : dz / length;
    const sine = mobile ? Math.sin(theta) : dy / length;
    const at = (r: number): Vec3 => [seatXMm, y + r * sine, side * z + r * cosine];
    const correction = x - layout.surface.wall(u, v)[0];
    return { at, dy, dz, correction, guide: sectionGuide(dy, dz) };
  });
  const curves = drawStations(layout).map(([t, rise]) =>
    rays.map(({ at, dy, dz, guide, correction }): Vec3 => {
      const [, a, b] = at(seatRadiusMm);
      const s = 1 - t;
      const q = t * (2 * s * guide + t);
      const v = y + s * s * (a - y) + q * dy;
      // Use the drawn axis to guide the bend. The lamp sits just inboard of it.
      const offset = 2 * t * s * side * (headlamp.guideZMm - z);
      const u = side * z + s * s * (b - side * z) + q * dz + offset;
      const x = layout.surface.wall(u, v)[0] + correction * Math.max(0, 2 * t - 1) ** 2;
      return [seatXMm + (x - seatXMm) * rise, v, u];
    }),
  );
  const ringAt = (r: number) => rays.map(({ at }) => at(r));
  return [lip, ...curves, ringAt(seatRadiusMm), ringAt(socketRadiusMm)];
}

function addRecess(layout: FrontLayout, side: 1 | -1, meshes: PartMeshes, niche: NicheForm): void {
  const front = meshes.mesh('recess', 'paint-dark');
  const back = meshes.mesh('recess-back', 'steel');
  const spans = layout.quality === 'mobile' ? 1 : layout.density.corner;
  const edge = ring(recessOpening(layout, side, niche), spans);
  const inside = skinFace(layout, -mask.sheetMm, niche);
  const floor = layout.opening(headlamp.tray.floor, [0, 0], side);
  const bands =
    niche === 'tray'
      ? trayBands(edge, trayFloor(edge, floor), skinFace(layout, 0, niche), layout.quality)
      : pressing(layout, side, edge);
  const inner = bands.map((band, k) =>
    band.map((p, i) => (k === 0 ? inside(nth(edge, i)) : add(p, SHIFT_BACK, mask.sheetMm))),
  );
  // The rings circle the opening in Z,Y order, clockwise as seen from the road.
  for (let i = 0; i < edge.length; i += 1) {
    const j = (i + 1) % edge.length;
    const lip = nth(bands, 0);
    const rear = nth(inner, 0);
    back.quad(nth(lip, i), nth(lip, j), nth(rear, j), nth(rear, i));
    const hole = nth(bands, bands.length - 1);
    const reverse = nth(inner, inner.length - 1);
    back.quad(nth(hole, j), nth(hole, i), nth(reverse, i), nth(reverse, j));
    for (let k = 1; k < bands.length; k += 1) {
      const a = nth(bands, k - 1),
        b = nth(bands, k);
      front.quad(nth(a, j), nth(a, i), nth(b, i), nth(b, j));
      const c = nth(inner, k - 1),
        d = nth(inner, k);
      back.quad(nth(c, i), nth(c, j), nth(d, j), nth(d, i));
    }
  }
}

/** The mask with the headlamp recesses in one of their two readings. */
export function frontMaskOf(niche: NicheForm): PartBuilder {
  return (quality): BuiltPart => {
    const layout = new FrontLayout(quality);
    const meshes = new PartMeshes();
    addSkin(layout, meshes, niche);
    addSidePanels(layout, meshes);
    for (const side of SIDES) addRecess(layout, side, meshes, niche);
    addTrim(layout, meshes);
    return { id: FRONT_MASK_ID, layer: 'skin', fixed: meshes.build() };
  };
}

export const buildFrontMask = frontMaskOf('funnel');
