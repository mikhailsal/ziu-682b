// The front cap of the accepted shell as a surface with two coordinates: the run `s` across it
// from the axis of the body (positive to the door side) and the height. On the face of the cap
// the run is the half-width, so an opening given in the front view keeps its shape; round the
// corner it goes on as the length of the contour at the panes. The skin of the front, the glass
// and everything fitted to them take their points from here, so they stand on the shell and not
// beside it (plan, section 12.4, the reference surface test).
import { shellForm } from '../../../data/index';
import { distance, nth, type Pt } from '../../core/curve';
import type { Vec3 } from '../../core/meshBuilder';
import { cross, unit } from '../../core/sweep';
import { capEdgeLine, capLine, capPlan, capStations, capTop } from '../frontCap';
import { edgeAlong, roofEdgeCurve, type EdgePlace, type RoofEdgeCurve } from '../shellEdge';
import { endLean, roofMeetsWall, skirtHeight, wallScale } from '../shellForm';

interface Column {
  readonly xp: number;
  readonly zp: number;
  /** The plan point of the top of the wall (frontCap). */
  readonly top: Pt;
  readonly bottomY: number;
  readonly edge: RoofEdgeCurve;
}

/** How far apart two points are taken to read the direction of the surface, millimetres. */
const STEP = 0.5;

export class FrontSurface {
  /** The drawn contour of the door side from the axis to the seam: the parameter of the cap. */
  private readonly line = capLine().reverse();
  private readonly runs: number[] = [0];
  private readonly place: (point: Pt) => EdgePlace;
  private readonly columns = new Map<number, Column>();
  /** The run from the axis to the seam of the cap with a side. */
  readonly halfSpan: number;

  constructor() {
    // the contour at the panes: below the belt, so the lean of the sides has not begun
    const y = shellForm.wall.beltHeightMm;
    const panes = this.line.map(([x, z]) => capPlan(x, z, y));
    const half = shellForm.wall.halfWidthMm;
    // on the face the contour keeps the half-width of the drawn one; on the side both stand at `half`
    const onFace = (i: number): boolean => {
      const zp = nth(this.line, i)[1];
      return zp < half - 1e-6 && Math.abs(nth(panes, i)[1] - zp) < 1e-6;
    };
    for (let i = 1; i < this.line.length; i += 1) {
      const step =
        onFace(i - 1) && onFace(i)
          ? nth(this.line, i)[1] - nth(this.line, i - 1)[1]
          : distance(nth(panes, i - 1), nth(panes, i));
      this.runs.push(nth(this.runs, i - 1) + step);
    }
    this.halfSpan = nth(this.runs, this.runs.length - 1);
    this.place = edgeAlong(capEdgeLine(), 'first');
  }

  /** The run at which the bisected value `at(run)` passes from false to true. */
  private where(at: (plan: Pt) => boolean): number {
    let low = 0;
    let high = this.halfSpan;
    for (let i = 0; i < 50; i += 1) {
      const middle = (low + high) / 2;
      if (at(this.plan(middle))) high = middle;
      else low = middle;
    }
    return (low + high) / 2;
  }

  /** The point of the drawn contour at a run from the axis, on the door side: [x, half-width]. */
  plan(run: number): Pt {
    const s = Math.min(Math.max(run, 0), this.halfSpan);
    let low = 0;
    let high = this.runs.length - 1;
    while (high - low > 1) {
      const middle = (low + high) >> 1;
      if (nth(this.runs, middle) <= s) low = middle;
      else high = middle;
    }
    const from = nth(this.line, low);
    const to = nth(this.line, high);
    const span = nth(this.runs, high) - nth(this.runs, low);
    const t = span === 0 ? 0 : (s - nth(this.runs, low)) / span;
    return [from[0] + (to[0] - from[0]) * t, from[1] + (to[1] - from[1]) * t];
  }

  /**
   * Runs of the door side from the axis to the seam, close enough for a level of quality: between
   * two of them no contour of the cap turns more than `maxTurn` or is longer than `maxMm`.
   */
  runsFor(maxTurn: number, maxMm: number): number[] {
    return capStations(this.line, maxTurn, () => maxMm).map((i) => nth(this.runs, i));
  }

  /** The run at which the drawn contour stands at the half-width `zp`; the sign is kept. */
  runAt(zp: number): number {
    const target = Math.abs(zp);
    return Math.sign(zp) * this.where(([, z]) => z >= target);
  }

  /** Run at X on the drawn plan, or on a horizontal section of the wall below the belt. */
  runAtX(x: number, height?: number): number {
    return this.where(([xp, zp]) => {
      if (height === undefined) return xp <= x;
      const [at] = capPlan(xp, zp, height);
      return at + endLean(at, height) <= x;
    });
  }

  private column(run: number): Column {
    const s = Math.min(Math.abs(run), this.halfSpan);
    const found = this.columns.get(s);
    if (found !== undefined) return found;
    const [xp, zp] = this.plan(s);
    const top = capTop(xp, zp);
    const made: Column = {
      xp,
      zp,
      top,
      bottomY: skirtHeight(xp),
      edge: roofEdgeCurve(top, roofMeetsWall(top[1]), this.place(top)),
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

  /**
   * A point of the wall of the cap; the height is held between the skirt and the wall top. At the
   * height of the pane it continues smoothly into the glazing contour.
   */
  wall(run: number, y: number): Vec3 {
    const { xp, zp, top, bottomY, edge } = this.column(run);
    const height = Math.min(Math.max(y, bottomY), edge.wallTopY);
    const side = run < 0 ? -1 : 1;
    const [x, z] = height >= edge.wallTopY ? top : capPlan(xp, zp, height);
    return [x + endLean(x, height), height, side * z * wallScale(height)];
  }

  /** A point of the rounded roof edge at the share `t` from the wall top (0) to the roof (1). */
  crown(run: number, t: number): Vec3 {
    const [x, y, z] = this.column(run).edge.at(Math.min(Math.max(t, 0), 1));
    return [x, y, run < 0 ? -z : z];
  }

  /** The run and the height of the wall point that is seen at (z, y) in the front view. */
  fromFrontView(z: number, y: number): Pt {
    // The brow and the apron both depart from the plan contour. Solve on the
    // actual section so the lamp and its registration landmark share a centre.
    const run = this.where(([xp, zp]) => capPlan(xp, zp, y)[1] * wallScale(y) >= Math.abs(z));
    return [Math.sign(z) * run, y];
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
