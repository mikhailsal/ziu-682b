// The headlamp recess read as a tray (frontEnd.headlamp.tray): a rolled lip, walls as deep as the
// panel stands before the floor at each place and run out into it in a wide fillet, and a flat
// floor square to the lamp axis with the round opening for the body of the lamp.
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
 * and the round opening under the lamp. `edge` is the mouth and `floor` the outline where the
 * walls have run out, both on the grid of the skin, [run, height], and point for point: side to
 * side and corner to corner, so a wall turns a corner without a crease. `face` puts a point of
 * the grid on the skin.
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
