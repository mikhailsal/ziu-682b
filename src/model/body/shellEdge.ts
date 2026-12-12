// The rounded edge where the roof meets an end cap (plan, section 7.1). The drawing gives that
// edge as one line; the radius is read from the photographs (formModel.ts, `roofEdge`). The side
// keeps its crease at the gutter, so the radius fades to nothing towards the seam of the cap.
import { shellForm } from '../../data/index';
import { distance, nth, type Pt } from '../core/curve';
import type { Vec3 } from '../core/meshBuilder';
import { endLean, roofHeight, wallScale } from './shellForm';

/** The rounding above one place of the plan contour of a cap. */
export interface RoofEdge {
  /** The height where the wall ends and the rounding begins. */
  readonly wallTopY: number;
  /** Points of the rounding from the wall up to the roof; one place repeated where there is no radius. */
  readonly crown: readonly Vec3[];
}

/** Where the rounding goes and how large it is at one place of the plan contour. */
export interface EdgePlace {
  /** The direction into the body across the contour, in plan: along the body and across it. */
  readonly inward: Pt;
  readonly radiusMm: number;
}

/** A smaller radius is a plain edge: its faces would be thinner than the weld of the vertices. */
const LEAST_RADIUS_MM = 0.5;

const add = (a: Vec3, dir: Vec3, t: number): Vec3 => [
  a[0] + dir[0] * t,
  a[1] + dir[1] * t,
  a[2] + dir[2] * t,
];

function unit(from: Vec3, to: Vec3): Vec3 {
  const length = Math.hypot(to[0] - from[0], to[1] - from[1], to[2] - from[2]);
  return [(to[0] - from[0]) / length, (to[1] - from[1]) / length, (to[2] - from[2]) / length];
}

/** A point of a cubic Bézier curve at the share `t` of its run. */
function cubicBezierAt(points: readonly [Vec3, Vec3, Vec3, Vec3], t: number): Vec3 {
  const [a, b, c, d] = points;
  const u = 1 - t;
  const weights = [u * u * u, 3 * u * u * t, 3 * u * t * t, t * t * t] as const;
  const at = (i: 0 | 1 | 2): number =>
    weights[0] * a[i] + weights[1] * b[i] + weights[2] * c[i] + weights[3] * d[i];
  return [at(0), at(1), at(2)];
}

/** The rounding above one place as a curve: the skin of the finished body reads any point of it. */
export interface RoofEdgeCurve {
  readonly wallTopY: number;
  /** The point at the share `t` of the way from the wall (0) to the roof (1). */
  at(t: number): Vec3;
}

/**
 * The rounding above the plan point `plan` whose wall meets the roof at the height `topY`: an arc
 * that leaves the wall along the wall and reaches the roof along the roof.
 */
export function roofEdgeCurve(plan: Pt, topY: number, place: EdgePlace): RoofEdgeCurve {
  const [xp, zp] = plan;
  const wall = (y: number): Vec3 => [xp + endLean(xp, y), y, zp * wallScale(y)];
  const corner = wall(topY);
  if (place.radiusMm < LEAST_RADIUS_MM) return { wallTopY: topY, at: () => corner };
  const roof = (reach: number): Vec3 => {
    const z = corner[2] + reach * place.inward[1];
    return [corner[0] + reach * place.inward[0], roofHeight(z), z];
  };
  const up = unit(wall(topY - 1), corner);
  const across = unit(corner, roof(1));
  const turn = Math.acos(up[0] * across[0] + up[1] * across[1] + up[2] * across[2]);
  const tangent = place.radiusMm * Math.tan(turn / 2);
  const handle = (4 / 3) * Math.tan(turn / 4) * place.radiusMm;
  const from = wall(topY - tangent * up[1]);
  const reach = tangent / Math.hypot(...add(roof(1), corner, -1));
  const to = roof(reach);
  const back = unit(roof(reach + 0.5), roof(reach - 0.5));
  const control = [from, add(from, up, handle), add(to, back, handle), to] as const;
  return { wallTopY: from[1], at: (t) => cubicBezierAt(control, t) };
}

/** The same rounding in `faces` pieces, as the shell builds it. */
export function roofEdge(plan: Pt, topY: number, place: EdgePlace, faces: number): RoofEdge {
  const curve = roofEdgeCurve(plan, topY, place);
  return {
    wallTopY: curve.wallTopY,
    crown: Array.from({ length: faces + 1 }, (_, k) => curve.at(k / faces)),
  };
}

function smoothstep(value: number): number {
  const t = Math.min(1, Math.max(0, value));
  return t * t * (3 - 2 * t);
}

/**
 * The rounding along one corner of the plan contour, read from its dense polyline so that every
 * level of quality gets the same edge. The polyline runs from the flat middle of the end to the
 * seam of the cap (`seamAt` is `last`) or back (`first`).
 */
export function edgeAlong(
  dense: readonly Pt[],
  seamAt: 'first' | 'last',
): (point: Pt) => EdgePlace {
  const { radiusMm, fadeMm, frontFadeMm } = shellForm.roofEdge;
  const last = dense.length - 1;
  const fromStart = [0];
  for (let i = 1; i <= last; i += 1) {
    fromStart.push(nth(fromStart, i - 1) + distance(nth(dense, i - 1), nth(dense, i)));
  }
  return (point) => {
    let i = 0;
    for (let k = 1; k <= last; k += 1) {
      if (distance(point, nth(dense, k)) < distance(point, nth(dense, i))) i = k;
    }
    const [ax, az] = nth(dense, Math.max(i - 1, 0));
    const [bx, bz] = nth(dense, Math.min(i + 1, last));
    const length = Math.hypot(bx - ax, bz - az);
    const toSeam = seamAt === 'last' ? nth(fromStart, last) - nth(fromStart, i) : nth(fromStart, i);
    return {
      inward: [(bz - az) / length, -(bx - ax) / length],
      radiusMm: radiusMm * smoothstep(toSeam / (seamAt === 'first' ? frontFadeMm : fadeMm)),
    };
  };
}
