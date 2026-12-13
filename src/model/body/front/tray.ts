// The headlamp recess read as a tray (frontEnd.headlamp.tray): a crisp lip, walls as deep as the
// panel stands before the floor at each place, and a flat floor square to the lamp axis with the
// round opening for the body of the lamp. The mouth is the one the skin already has.
import { frontEnd } from '../../../data/index';
import type { QualityLevel } from '../../core/builtPart';
import { nth, type Pt } from '../../core/curve';
import type { Vec3 } from '../../core/meshBuilder';

const { headlamp } = frontEnd;
const { tray } = headlamp;

/** Pieces of the rolled lip and of the fillet at the floor. The phone has a plain wall. */
const ARC_PIECES: Readonly<Record<QualityLevel, number>> = { high: 4, medium: 2, mobile: 0 };

/** Where a wall meets the floor: the point of its rounded outline nearest to the lip, [y, z]. */
export function trayFoot(y: number, z: number, side: 1 | -1): Pt {
  const { floor, floorCornerMm: r } = tray;
  const across = side * z;
  const cz = Math.min(Math.max(across, floor.z[0] + r), floor.z[1] - r);
  const cy = Math.min(Math.max(y, floor.y[0] + r), floor.y[1] - r);
  const reach = Math.hypot(across - cz, y - cy);
  return [cy + (r * (y - cy)) / reach, side * (cz + (r * (across - cz)) / reach)];
}

/**
 * The section of a wall from the lip to the floor, [across, down]. The lip rolls over its radius,
 * the wall runs straight and meets the floor in a fillet; the slope follows from the two sizes.
 */
export function wallSection(width: number, depth: number, pieces: number): Pt[] {
  if (pieces === 0) {
    return [
      [0, 0],
      [width, depth],
    ];
  }
  // A wall narrower than its two radii keeps their proportion.
  const fit = Math.min(1, width / (tray.lipRadiusMm + tray.footRadiusMm));
  const [lip, foot] = [tray.lipRadiusMm * fit, tray.footRadiusMm * fit];
  const both = lip + foot;
  const slope = Math.atan2(depth - both, width) + Math.asin(both / Math.hypot(width, depth - both));
  const turns = Array.from({ length: pieces + 1 }, (_, i) => (slope * i) / pieces);
  return [
    ...turns.map((a): Pt => [lip * Math.sin(a), lip * (1 - Math.cos(a))]),
    ...turns
      .reverse()
      .map((a): Pt => [width - foot * Math.sin(a), depth - foot * (1 - Math.cos(a))]),
  ];
}

/**
 * The rings of the tray from the lip inwards: the wall station by station, the edge of the floor
 * and the round opening under the lamp. `lip` are the points of the mouth on the skin.
 */
export function trayBands(lip: readonly Vec3[], side: 1 | -1, quality: QualityLevel): Vec3[][] {
  const { floorXMm } = tray;
  const [z, y] = headlamp.centre;
  const walls = lip.map(([x, v, u]) => {
    const [fy, fz] = trayFoot(v, u, side);
    const width = Math.hypot(fy - v, fz - u);
    return wallSection(width, x - floorXMm, ARC_PIECES[quality]).map(([across, down]): Vec3 => {
      const share = across / width;
      return [x - down, v + (fy - v) * share, u + (fz - u) * share];
    });
  });
  const stations = nth(walls, 0).length;
  const rings = Array.from({ length: stations }, (_, k) => walls.map((wall) => nth(wall, k)));
  const hole = nth(rings, stations - 1).map(([, v, u]): Vec3 => {
    const share = headlamp.socketRadiusMm / Math.hypot(v - y, u - side * z);
    return [floorXMm, y + (v - y) * share, side * z + (u - side * z) * share];
  });
  return [...rings, hole];
}
