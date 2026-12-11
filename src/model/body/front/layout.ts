// How the front cap is laid out for its parts: two coordinates over the whole cap, the openings
// in them and the lines of the grid for a level of quality. The skin, the glass and the seals take
// their points from one place, so an opening and what fills it agree to the last vertex.
import { frontEnd, shellForm } from '../../../data/index';
import type { QualityLevel } from '../../core/builtPart';
import type { Pt } from '../../core/curve';
import { roundedOpening, type Opening } from '../../core/holedGrid';
import type { Vec3 } from '../../core/meshBuilder';
import { add } from '../../core/sweep';
import { flareShares } from '../frontCap';
import { FrontSurface, surfaceNormal } from './surface';

/**
 * The second coordinate. It is the height where the openings are, so they keep their shape:
 * from the lower edge of the skin to `SPLIT`, but for the sill. The sill is a level shelf, so
 * above `sill` a strip of `SHELF_MM` stands for the way across the shelf, and the rest up to
 * `sillEnd` for the wall from the shelf to the height where the openings of the panes begin. Below the skin, a strip of 100 stands for the cheek behind the bumper end, down
 * to the skirt. Above, 100 stand for the rest of the wall: half of them for
 * the brow, where the corner of the cap opens, half from there to the top of the wall. Another
 * 100 stand for the rounded edge of the roof.
 */
export const BAND = 100;
const [SPLIT, BROW_TOP] = shellForm.frontCap.brow;
export { SPLIT };
const BOTTOM = frontEnd.mask.bottomMm;
const SILL = shellForm.frontCap.sillMm;
const SHELF_MM = 4;
export const LEVELS = {
  skirt: BOTTOM - BAND,
  bottom: BOTTOM,
  sill: SILL,
  shelf: SILL + SHELF_MM,
  /** The seal of a pane begins here. */
  sillEnd: frontEnd.windscreen.seal.y[0],
  split: SPLIT,
  brow: SPLIT + BAND / 2,
  wallTop: SPLIT + BAND,
  roofEdge: SPLIT + 2 * BAND,
} as const;

export interface Density {
  /** The greatest turn of the plan contour between two lines of the grid, radians. */
  readonly turn: number;
  readonly lengthMm: number;
  /** Rows round the edge of the roof: the same as the shell has at this level. */
  readonly edgeRows: number;
  /** Rows of the skin where the corner of the cap draws in up the wall (shellForm.frontCap). */
  readonly flare: number;
  /** Pieces of a quarter turn of a rounded corner. */
  readonly corner: number;
  /** Sides of a round part: a lamp, a tube. */
  readonly round: number;
}

const deg = Math.PI / 180;

/**
 * The turns are a little tighter than those of the shell at the two lower levels: the corner of
 * an opening stands in the middle of a face of the grid, and a face must not leave the shell by
 * more than the tolerance of the level there.
 */
export const DENSITY: Readonly<Record<QualityLevel, Density>> = {
  high: { turn: 4.5 * deg, lengthMm: 500, edgeRows: 20, flare: 12, corner: 12, round: 48 },
  medium: { turn: 6.5 * deg, lengthMm: 1000, edgeRows: 12, flare: 5, corner: 8, round: 32 },
  mobile: { turn: 9.5 * deg, lengthMm: 2500, edgeRows: 7, flare: 2, corner: 4, round: 18 },
};

export interface Box {
  readonly z: readonly [number, number];
  readonly y: readonly [number, number];
}

export class FrontLayout {
  readonly surface = new FrontSurface();
  readonly density: Density;

  constructor(readonly quality: QualityLevel) {
    this.density = DENSITY[quality];
  }

  /** The height, or the place on the roof edge, that the second coordinate stands for. */
  private lift(run: number, w: number): Vec3 {
    const { surface } = this;
    if (w >= LEVELS.wallTop) return surface.crown(run, (w - LEVELS.wallTop) / BAND);
    if (w > LEVELS.brow) {
      const share = (w - LEVELS.brow) / (LEVELS.wallTop - LEVELS.brow);
      return surface.wall(run, BROW_TOP + share * (surface.wallTop(run) - BROW_TOP));
    }
    if (w > SPLIT) {
      return surface.wall(run, SPLIT + ((w - SPLIT) / (LEVELS.brow - SPLIT)) * (BROW_TOP - SPLIT));
    }
    if (w >= LEVELS.sillEnd) return surface.wall(run, w);
    if (w >= LEVELS.shelf) {
      const share = (w - LEVELS.shelf) / (LEVELS.sillEnd - LEVELS.shelf);
      return surface.wall(run, SILL + share * (LEVELS.sillEnd - SILL), true);
    }
    if (w > SILL) {
      const [from, to] = [surface.wall(run, SILL), surface.wall(run, SILL, true)];
      const share = (w - SILL) / SHELF_MM;
      return [0, 1, 2].map((k) => (from[k] ?? 0) + share * ((to[k] ?? 0) - (from[k] ?? 0))) as [
        number,
        number,
        number,
      ];
    }
    if (w >= BOTTOM) return surface.wall(run, w);
    const low = surface.bottom(run);
    return surface.wall(run, low + ((w - LEVELS.skirt) / BAND) * (BOTTOM - low));
  }

  /** A point of the skin, moved `out` millimetres along the normal (inwards when negative). */
  point([run, w]: Pt, out = 0): Vec3 {
    const at = this.lift(run, w);
    return out === 0 ? at : add(at, this.normal([run, w]), out);
  }

  normal([run, w]: Pt): Vec3 {
    // by the seam the roof edge has no rounding: all its rows are one point, and the skin there
    // is as thick as the wall below it
    const [from, to] = [this.lift(run, LEVELS.wallTop), this.lift(run, LEVELS.roofEdge)];
    const plain = Math.hypot(to[0] - from[0], to[1] - from[1], to[2] - from[2]) < 1e-6;
    const level = plain ? Math.min(w, LEVELS.wallTop - 1) : w;
    return surfaceNormal((s, v) => this.lift(s, v), run, level);
  }

  /** Lines of the grid across the cap, both sides, with the lines the parts ask for. */
  runs(extra: readonly number[] = []): number[] {
    const half = this.surface.runsFor(this.density.turn, this.density.lengthMm);
    const all = [...half, ...half.map((run) => -run), ...extra];
    return [...new Set(all.map((run) => Math.round(run * 1000) / 1000))].sort((a, b) => a - b);
  }

  /**
   * Rows of the wall the skin needs wherever the cap changes its contour: where the corner draws
   * in, the two edges of the sill and the brow.
   */
  capLevels(): number[] {
    const { tighten } = shellForm.frontCap;
    const flare = flareShares(this.density.flare).map(
      (part) => tighten[0] + (tighten[1] - tighten[0]) * part,
    );
    return [...flare, LEVELS.sill, LEVELS.shelf, LEVELS.sillEnd, LEVELS.brow];
  }

  /** Rows of the rounded roof edge, from the top of the wall. */
  edgeLevels(): number[] {
    const rows = this.density.edgeRows;
    return Array.from({ length: rows + 1 }, (_, k) => LEVELS.wallTop + (BAND * k) / rows);
  }

  /**
   * A rounded opening given in the front view, on the door side (`side` 1) or mirrored. `inset`
   * moves the outline inwards by that much all round, radii with it.
   */
  opening(box: Box, radii: readonly [number, number], side: 1 | -1, inset = 0): Opening {
    const near = this.surface.runAt(box.z[0]) + inset;
    const far = this.surface.runAt(box.z[1]) - inset;
    const [low, high] = [Math.max(radii[0] - inset, 0), Math.max(radii[1] - inset, 0)];
    const span = {
      u0: side === 1 ? near : -far,
      u1: side === 1 ? far : -near,
      v0: box.y[0] + inset,
      v1: box.y[1] - inset,
    };
    return roundedOpening(span, [low, low, high, high], this.density.corner);
  }
}

/**
 * The outline of an opening as a ring: every corner arc, then the straight side to the next corner
 * in `perSide` pieces. Two openings of the same level give rings of the same number of points,
 * corner for corner, so one ring can be joined to the other point by point.
 */
export function ring(opening: Opening, perSide: number): Pt[] {
  const corners: Pt[][] = [0, 1, 2, 3].map((index) => {
    const arc = opening.corners[index] ?? [];
    if (arc.length >= 2) return index % 2 === 0 ? [...arc] : [...arc].reverse();
    const u = index === 0 || index === 3 ? opening.u0 : opening.u1;
    return [[u, index < 2 ? opening.v0 : opening.v1]];
  });
  const result: Pt[] = [];
  corners.forEach((arc, index) => {
    result.push(...arc);
    const from = arc[arc.length - 1] ?? [0, 0];
    const to = (corners[(index + 1) % 4] ?? [])[0] ?? from;
    for (let k = 1; k < perSide; k += 1) {
      const t = k / perSide;
      result.push([from[0] + (to[0] - from[0]) * t, from[1] + (to[1] - from[1]) * t]);
    }
  });
  return result;
}

/**
 * The outline of an opening for a part that must follow the skin: its straight sides are cut
 * wherever a line of the grid crosses them.
 */
export function ringOnGrid(
  opening: Opening,
  runs: readonly number[],
  levels: readonly number[],
): Pt[] {
  const sparse = ring(opening, 1);
  const result: Pt[] = [];
  sparse.forEach((from, i) => {
    const to = sparse[(i + 1) % sparse.length] ?? from;
    result.push(from);
    const axis = Math.abs(to[0] - from[0]) > Math.abs(to[1] - from[1]) ? 0 : 1;
    // a piece of a corner arc changes both coordinates: only a straight side is cut
    const other = axis === 0 ? 1 : 0;
    if (Math.abs(to[other] - from[other]) > 1e-9) return;
    const [a, b] = [from[axis], to[axis]];
    const lines = (axis === 0 ? runs : levels).filter(
      (line) => line > Math.min(a, b) + 1 && line < Math.max(a, b) - 1,
    );
    for (const line of a < b ? lines : [...lines].reverse()) {
      result.push(axis === 0 ? [line, from[1]] : [from[0], line]);
    }
  });
  return result;
}

function cellOf(lines: readonly number[], value: number): number {
  let low = 0;
  let high = lines.length - 1;
  while (high - low > 1) {
    const middle = (low + high) >> 1;
    if ((lines[middle] ?? 0) <= value) low = middle;
    else high = middle;
  }
  return low;
}

/**
 * The skin as the grid makes it: the shell at the crossings of the lines, a flat face between
 * them. A corner of an opening falls inside a face; standing on the face, and not on the shell
 * a fraction of a millimetre off it, it bends nothing. `out` moves the whole skin along the
 * normal.
 */
export function faceted(
  layout: FrontLayout,
  runs: readonly number[],
  levels: readonly number[],
  out = 0,
): (point: Pt) => Vec3 {
  const known = new Map<number, Vec3>();
  const corner = (i: number, j: number): Vec3 => {
    const key = i * levels.length + j;
    const found = known.get(key);
    if (found !== undefined) return found;
    const made = layout.point([runs[i] ?? 0, levels[j] ?? 0], out);
    known.set(key, made);
    return made;
  };
  return ([run, level]) => {
    const i = cellOf(runs, run);
    const j = cellOf(levels, level);
    const [u0, u1] = [runs[i] ?? 0, runs[i + 1] ?? 0];
    const [v0, v1] = [levels[j] ?? 0, levels[j + 1] ?? 0];
    const a = Math.min(1, Math.max(0, (run - u0) / (u1 - u0)));
    const b = Math.min(1, Math.max(0, (level - v0) / (v1 - v0)));
    const mix = (k: 0 | 1 | 2): number =>
      (1 - a) * (1 - b) * corner(i, j)[k] +
      a * (1 - b) * corner(i + 1, j)[k] +
      (1 - a) * b * corner(i, j + 1)[k] +
      a * b * corner(i + 1, j + 1)[k];
    return [mix(0), mix(1), mix(2)];
  };
}
