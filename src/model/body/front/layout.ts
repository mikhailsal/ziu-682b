// How the front cap is laid out for its parts: two coordinates over the whole cap, the openings
// in them and the lines of the grid for a level of quality. The skin, the glass and the seals take
// their points from one place, so an opening and what fills it agree to the last vertex.
import { frontEnd, shellForm } from '../../../data/index';
import type { QualityLevel } from '../../core/builtPart';
import type { Pt } from '../../core/curve';
import { roundedOpening, type Opening } from '../../core/holedGrid';
import type { Vec3 } from '../../core/meshBuilder';
import { add, unit } from '../../core/sweep';
import { flareShares } from '../frontCap';
import { skirtHeight } from '../shellForm';
import { FrontSurface, surfaceNormal } from './surface';

/**
 * The second coordinate is height where the openings are. Below the skin, a strip of 100
 * stands for the cheek behind the bumper end, down
 * to the skirt. Above, 100 stand for the rest of the wall: half of them for
 * the brow, where the corner of the cap opens, half from there to the top of the wall. Another
 * 100 stand for the rounded edge of the roof.
 */
export const BAND = 100;
const [SPLIT, BROW_TOP] = shellForm.frontCap.brow;
export const OUTER_BROW = shellForm.frontCap.outerBrowStartMm;
export { SPLIT };
const BOTTOM = frontEnd.mask.bottomMm;
export const LEVELS = {
  skirt: BOTTOM - BAND,
  bottom: BOTTOM,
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
  mobile: { turn: 13 * deg, lengthMm: 2500, edgeRows: 5, flare: 2, corner: 3, round: 18 },
};

export interface Box {
  readonly z: readonly [number, number];
  readonly y: readonly [number, number];
}

/** Lift the upper outer edge only. The seal, opening and bent glass share
 * this coordinate map. The sill and the first row above the pane stay put. */
function paneHeight(run: number, w: number): number {
  const {
    seal,
    outerRiseMm,
    riseSpanMm: [start, end],
  } = frontEnd.windscreen;
  const high = seal.y[1];
  const t = Math.min(1, Math.max(0, (Math.abs(run) - start) / (end - start)));
  const rise = Math.max(
    0,
    Math.min((w - OUTER_BROW) / (high - OUTER_BROW), (SPLIT - w) / (SPLIT - high)),
  );
  return w + outerRiseMm * t * t * (3 - 2 * t) * rise;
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
    if (w >= BOTTOM) return surface.wall(run, paneHeight(run, w));
    // The side cut for the bumper is vertical. Following a single grid column down
    // the changing corner would pull its upper end across the bumper return.
    const [x] = surface.wall(run, BOTTOM);
    const low = skirtHeight(x);
    const y = low + ((w - LEVELS.skirt) / BAND) * (BOTTOM - low);
    return surface.wall(Math.sign(run) * surface.runAtX(x, y), y);
  }

  /** A point of the skin, moved `out` millimetres along the normal (inwards when negative). */
  point([run, w]: Pt, out = 0): Vec3 {
    const at = this.lift(run, w);
    return out === 0 ? at : add(at, this.normal([run, w]), out);
  }

  /** The inner skin cannot follow a parallel arc smaller than its own thickness.
   * As the roof roll dies away at the post, carry the wall offset around the arc.
   * This also leaves all coincident stations at the gutter coincident inside. */
  private normal([run, w]: Pt): Vec3 {
    const at = (h: number) => surfaceNormal((s, v) => this.lift(s, v), run, h);
    if (w < LEVELS.wallTop) return at(w);
    const from = this.lift(run, LEVELS.wallTop);
    const to = this.lift(run, LEVELS.roofEdge);
    const chord = Math.hypot(to[0] - from[0], to[1] - from[1], to[2] - from[2]);
    const fraction = Math.min(1, chord / (3 * frontEnd.mask.sheetMm));
    if (fraction === 1) return at(w);
    const wall = at(LEVELS.wallTop - 1);
    if (fraction < 1e-6) return wall;
    return unit(add(add([0, 0, 0], wall, 1 - fraction), at(w), fraction));
  }

  /** Lines of the grid across the cap, both sides, with the lines the parts ask for. */
  runs(): number[] {
    const half = this.surface.runsFor(this.density.turn, this.density.lengthMm);
    // Keep the small triangles at the inner corner on the curved central post.
    const inner = this.quality === 'high' ? [-55, 55] : [];
    const all = [...inner, ...half, ...half.map((run) => -run)];
    return [...new Set(all.map((run) => Math.round(run * 1000) / 1000))].sort((a, b) => a - b);
  }

  /**
   * Rows of the wall the skin needs wherever the cap changes its contour: where the corner draws
   * in, the transition into the glazing and the brow.
   */
  capLevels(): number[] {
    // The lower change of section is behind the bumper, below the visible sheet.
    const [start, end] = shellForm.frontCap.glazingTransition;
    // Each headlamp corner already adds two rows on the low-detail pressing.
    const glazing = flareShares(this.quality === 'mobile' ? 1 : this.density.flare).map(
      (part) => start + (end - start) * part,
    );
    const bands = this.quality === 'mobile' ? 2 : this.quality === 'medium' ? 4 : 7;
    const brow = Array.from(
      { length: bands },
      (_, i) => SPLIT + ((i + 1) * (LEVELS.brow - SPLIT)) / bands,
    );
    // Place the one intermediate mobile row through the centre of the marker seat.
    if (this.quality === 'mobile') {
      const [low, high] = frontEnd.lamps.marker.y;
      const share = ((low + high) / 2 - SPLIT) / (BROW_TOP - SPLIT);
      brow[0] = SPLIT + (LEVELS.brow - SPLIT) * share;
    }
    // Split the tall cells either side of the top corner of each opening.
    const corner = this.quality === 'high' ? [2335, 2400, 2430] : [];
    return [...glazing, LEVELS.sillEnd, OUTER_BROW, ...corner, ...brow];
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
