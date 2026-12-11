// The front cap of the accepted shell as a surface with two coordinates: the run `s` along its
// plan contour from the axis of the body (positive to the door side) and the height. The skin of
// the front, the glass and everything fitted to them take their points from here, so they stand
// on the shell and not beside it (plan, section 12.4, the reference surface test).
import { shellForm } from '../../../data/index';
import { distance, nth, type Pt } from '../../core/curve';
import type { Vec3 } from '../../core/meshBuilder';
import { cross, unit } from '../../core/sweep';
import { edgeAlong, roofEdgeCurve, type EdgePlace, type RoofEdgeCurve } from '../shellEdge';
import { endLean, planPieces, roofMeetsWall, skirtHeight, wallScale } from '../shellForm';

/** The plan contour of the front on the door side, from the axis round the corner to the seam. */
function frontContour(): Pt[] {
  const corner = [...planPieces().front].reverse();
  return [[shellForm.front.xMm, 0], ...corner];
}

interface Column {
  readonly xp: number;
  readonly zp: number;
  readonly bottomY: number;
  readonly edge: RoofEdgeCurve;
}

/** How far apart two points are taken to read the direction of the surface, millimetres. */
const STEP = 0.5;

export class FrontSurface {
  private readonly contour = frontContour();
  private readonly runs: number[] = [0];
  private readonly place: (point: Pt) => EdgePlace;
  private readonly columns = new Map<number, Column>();
  /** The run from the axis to the seam of the cap with a side. */
  readonly halfSpan: number;
  /** The run where the flat middle ends and the corner begins. */
  readonly flatHalf = shellForm.front.flatHalfWidthMm;

  constructor() {
    for (let i = 1; i < this.contour.length; i += 1) {
      this.runs.push(
        nth(this.runs, i - 1) + distance(nth(this.contour, i - 1), nth(this.contour, i)),
      );
    }
    this.halfSpan = nth(this.runs, this.runs.length - 1);
    this.place = edgeAlong(planPieces().front, 'first');
  }

  /** The plan point at a run from the axis, on the door side: along the body and half-width. */
  plan(run: number): Pt {
    const s = Math.min(Math.max(run, 0), this.halfSpan);
    let low = 0;
    let high = this.runs.length - 1;
    while (high - low > 1) {
      const middle = (low + high) >> 1;
      if (nth(this.runs, middle) <= s) low = middle;
      else high = middle;
    }
    const from = nth(this.contour, low);
    const to = nth(this.contour, high);
    const span = nth(this.runs, high) - nth(this.runs, low);
    const t = span === 0 ? 0 : (s - nth(this.runs, low)) / span;
    return [from[0] + (to[0] - from[0]) * t, from[1] + (to[1] - from[1]) * t];
  }

  /**
   * Runs of the door side from the axis to the seam, close enough for a level of quality: no
   * piece of the contour between two of them turns more than `maxTurn` or is longer than `maxMm`.
   */
  runsFor(maxTurn: number, maxMm: number): number[] {
    const result = [0];
    const last = this.contour.length - 1;
    let inside = 0;
    for (let i = 1; i < last; i += 1) {
      const turn = this.turnAt(i);
      const tooLong = nth(this.runs, i + 1) - nth(result, result.length - 1) > maxMm;
      if (inside + turn > maxTurn || tooLong) {
        result.push(nth(this.runs, i));
        inside = 0;
      } else {
        inside += turn;
      }
    }
    return [...result, this.halfSpan];
  }

  private turnAt(i: number): number {
    const [ax, az] = nth(this.contour, i - 1);
    const [bx, bz] = nth(this.contour, i);
    const [cx, cz] = nth(this.contour, i + 1);
    const before = Math.atan2(bz - az, bx - ax);
    const after = Math.atan2(cz - bz, cx - bx);
    return Math.abs(Math.atan2(Math.sin(after - before), Math.cos(after - before)));
  }

  /** The run at which the plan contour stands at the half-width `zp`; the sign is kept. */
  runAt(zp: number): number {
    const target = Math.abs(zp);
    let low = 0;
    let high = this.halfSpan;
    for (let i = 0; i < 50; i += 1) {
      const middle = (low + high) / 2;
      if (this.plan(middle)[1] < target) low = middle;
      else high = middle;
    }
    return Math.sign(zp) * ((low + high) / 2);
  }

  private column(run: number): Column {
    const s = Math.min(Math.abs(run), this.halfSpan);
    const found = this.columns.get(s);
    if (found !== undefined) return found;
    const [xp, zp] = this.plan(s);
    const flat = zp <= this.flatHalf;
    const place: EdgePlace = flat
      ? { inward: [-1, 0], radiusMm: shellForm.roofEdge.radiusMm }
      : this.place([xp, zp]);
    const made: Column = {
      xp,
      zp,
      bottomY: skirtHeight(xp),
      edge: roofEdgeCurve([xp, zp], roofMeetsWall(zp), place),
    };
    this.columns.set(s, made);
    return made;
  }

  /** The height of the lower edge of the cap at a run. */
  bottom(run: number): number {
    return this.column(run).bottomY;
  }

  /** The height where the wall ends and the rounding of the roof edge begins. */
  wallTop(run: number): number {
    return this.column(run).edge.wallTopY;
  }

  /** A point of the wall of the cap; the height is held between the skirt and the wall top. */
  wall(run: number, y: number): Vec3 {
    const { xp, zp, bottomY, edge } = this.column(run);
    const height = Math.min(Math.max(y, bottomY), edge.wallTopY);
    const side = run < 0 ? -1 : 1;
    return [xp + endLean(xp, height), height, side * zp * wallScale(height)];
  }

  /** A point of the rounded roof edge at the share `t` from the wall top (0) to the roof (1). */
  crown(run: number, t: number): Vec3 {
    const [x, y, z] = this.column(run).edge.at(Math.min(Math.max(t, 0), 1));
    return [x, y, run < 0 ? -z : z];
  }

  /** The run and the height of the wall point that is seen at (z, y) in the front view. */
  fromFrontView(z: number, y: number): Pt {
    return [this.runAt(z / wallScale(y)), y];
  }

  /** The unit normal of the wall, pointing out of the body. */
  normal(run: number, y: number): Vec3 {
    return surfaceNormal((s, h) => this.wall(s, h), run, y);
  }
}

/** The outward normal of a surface of the front given by two coordinates: across, then up. */
export function surfaceNormal(point: (u: number, v: number) => Vec3, u: number, v: number): Vec3 {
  const sub = (a: Vec3, b: Vec3): Vec3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
  const across = sub(point(u + STEP, v), point(u - STEP, v));
  const up = sub(point(u, v + STEP), point(u, v - STEP));
  return unit(cross(up, across));
}
