// The headlamp recess read as a tray (frontEnd.headlamp.tray): a mouth with bowed sides, a rolled
// lip, walls as deep as the panel stands before the floor at each place and run out into it in a
// wide fillet, and a flat floor square to the lamp axis with the round opening for the body of
// the lamp.
import { frontEnd } from '../../../data/index';
import type { QualityLevel } from '../../core/builtPart';
import { nth, type Pt } from '../../core/curve';
import type { Vec3 } from '../../core/meshBuilder';

const { headlamp } = frontEnd;
const { tray } = headlamp;

/** Pieces of the fillet at the floor; the rolled lip has half as many. The phone has a plain wall. */
const ARC_PIECES: Readonly<Record<QualityLevel, number>> = { high: 12, medium: 4, mobile: 0 };

/** The skin is read this far outside the lip to find how the panel runs up to it. */
const PROBE_MM = 6;

/** A box on the grid of the skin. */
interface Span {
  readonly u0: number;
  readonly u1: number;
  readonly v0: number;
  readonly v1: number;
}

/**
 * One quarter of the mouth, [in from the side, up from mid-height]: from where the outline of
 * `shoulder` leaves the side, an arc that starts with the lean of the break at mid-height, the
 * corner, and from the corner one piece that gains the last of the height where that outline
 * reaches the top. The ends are those of the first reading, and no other point lies on a line of
 * the grid of the skin: the grid has the same lines in both. A third of the pieces go to the
 * side, one to the last rise.
 */
export function trayMouth(pieces: number): Pt[] {
  const [[, flat], , , [reach, half]] = headlamp.shoulder;
  const { sideRadiusMm: side, breakDeg, cornerRadiusMm: corner, lipRiseMm } = tray.mouth;
  const lean = (breakDeg * Math.PI) / 180;
  // The centre of the arc of the side. The corner touches that arc from inside and the top
  // from below.
  const [centreIn, centreUp] = [side * Math.cos(lean), flat - side * Math.sin(lean)];
  const rise = half - corner - centreUp;
  const across = centreIn - Math.sqrt((side - corner) ** 2 - rise ** 2);
  const touch = Math.atan2(rise, centreIn - across);
  const leave = Math.asin(1 - lipRiseMm / corner);
  const onSide = Math.max(1, Math.round((pieces - 1) * 0.3));
  const onCorner = pieces - 1 - onSide;
  const turn = (radius: number, angle: number): Pt => [
    -radius * Math.cos(angle),
    radius * Math.sin(angle),
  ];
  return [
    [0, flat],
    ...Array.from({ length: onSide - 1 }, (_, i): Pt => {
      const [x, y] = turn(side, lean + ((touch - lean) * (i + 1)) / onSide);
      return [centreIn + x, centreUp + y];
    }),
    ...Array.from({ length: onCorner + 1 }, (_, i): Pt => {
      const [x, y] = turn(corner, touch + ((leave - touch) * i) / onCorner);
      return [across + x, half - corner + y];
    }),
    [reach, half],
  ];
}

/**
 * Where the wall from each point of the mouth runs out: the nearest point of the outline of the
 * floor, a box with rounded corners inside the mouth. The walls run square to the sides of the
 * floor and fan round its corners, so a mouth of another shape gives walls of uneven width and
 * no crease. `edge` and `box` are on the grid of the skin, [run, height].
 */
export function trayFloor(edge: readonly Pt[], box: Span): Pt[] {
  const r = tray.floorCornerMm;
  return edge.map(([u, v]): Pt => {
    const cu = Math.min(Math.max(u, box.u0 + r), box.u1 - r);
    const cv = Math.min(Math.max(v, box.v0 + r), box.v1 - r);
    const reach = Math.hypot(u - cu, v - cv);
    return [cu + (r * (u - cu)) / reach, cv + (r * (v - cv)) / reach];
  });
}

/**
 * The section of a wall from the lip to the floor, [across, down]. The lip rolls over its radius
 * from the slope the panel arrives with (`start`, radians, down towards the recess), the wall runs
 * straight and meets the floor in a fillet; its steepest slope follows from the sizes.
 */
export function wallSection(width: number, depth: number, pieces: number, start = 0): Pt[] {
  if (pieces === 0) {
    return [
      [0, 0],
      [width, depth],
    ];
  }
  // A wall narrower than its two radii keeps their proportion.
  const fit = Math.min(1, (0.95 * width) / (tray.lipRadiusMm + tray.footRadiusMm));
  const [lip, foot] = [tray.lipRadiusMm * fit, tray.footRadiusMm * fit];
  const over = width + lip * Math.sin(start);
  const down = depth - foot - lip * Math.cos(start);
  const slope =
    Math.atan2(down, over) + Math.asin(Math.min(1, (lip + foot) / Math.hypot(over, down)));
  const from = Math.min(start, slope);
  const turns = (count: number, a: number, b: number): number[] =>
    Array.from({ length: count + 1 }, (_, i) => a + ((b - a) * i) / count);
  return [
    ...turns(Math.ceil(pieces / 2), from, slope).map((a): Pt => [
      lip * (Math.sin(a) - Math.sin(from)),
      lip * (Math.cos(from) - Math.cos(a)),
    ]),
    ...turns(pieces, slope, 0).map((a): Pt => [
      width - foot * Math.sin(a),
      depth - foot * (1 - Math.cos(a)),
    ]),
  ];
}

/**
 * The rings of the tray from the lip inwards: the wall station by station, the edge of the floor
 * and the round opening under the lamp. `edge` is the mouth and `floor` where the wall from each
 * of its points has run out (`trayFloor`), both on the grid of the skin, [run, height]. `face`
 * puts a point of the grid on the skin.
 */
export function trayBands(
  edge: readonly Pt[],
  floor: readonly Pt[],
  face: (point: Pt) => Vec3,
  quality: QualityLevel,
): Vec3[][] {
  const { floorXMm } = tray;
  const walls = edge.map(([u, v], i) => {
    const [x, height, across] = face([u, v]);
    const [du, dv] = [nth(floor, i)[0] - u, nth(floor, i)[1] - v];
    const width = Math.hypot(du, dv);
    const outside = face([u - (du / width) * PROBE_MM, v - (dv / width) * PROBE_MM]);
    const start = Math.atan2(outside[0] - x, PROBE_MM);
    return wallSection(width, x - floorXMm, ARC_PIECES[quality], start).map(([run, down]): Vec3 => [
      x - down,
      height + (dv * run) / width,
      across + (du * run) / width,
    ]);
  });
  const stations = nth(walls, 0).length;
  const rings = Array.from({ length: stations }, (_, k) => walls.map((wall) => nth(wall, k)));
  const [z, y] = headlamp.centre;
  const side = Math.sign(nth(nth(rings, 0), 0)[2]);
  const hole = nth(rings, stations - 1).map(([, v, u]): Vec3 => {
    const share = headlamp.socketRadiusMm / Math.hypot(v - y, u - side * z);
    return [floorXMm, y + (v - y) * share, side * z + (u - side * z) * share];
  });
  return [...rings, hole];
}
