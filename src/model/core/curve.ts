// Curves in a plane: interpolation, sampling and distances. The unit is whatever the caller uses.

export type Pt = readonly [number, number];

/** An element that must exist: with noUncheckedIndexedAccess its absence is an error, not a guess. */
export function nth<T>(items: readonly T[], index: number): T {
  const item = items[index];
  if (item === undefined) {
    throw new RangeError(`index ${String(index)} outside 0..${String(items.length - 1)}`);
  }
  return item;
}

function tangents(xs: readonly number[], ys: readonly number[]): number[] {
  const last = xs.length - 1;
  const secant = (i: number): number =>
    (nth(ys, i + 1) - nth(ys, i)) / (nth(xs, i + 1) - nth(xs, i));
  const result = [secant(0)];
  for (let i = 1; i < last; i += 1) {
    const before = secant(i - 1);
    const after = secant(i);
    if (before * after <= 0) {
      result.push(0);
      continue;
    }
    const stepBefore = nth(xs, i) - nth(xs, i - 1);
    const stepAfter = nth(xs, i + 1) - nth(xs, i);
    const weightBefore = 2 * stepAfter + stepBefore;
    const weightAfter = stepAfter + 2 * stepBefore;
    result.push((weightBefore + weightAfter) / (weightBefore / before + weightAfter / after));
  }
  result.push(secant(last - 1));
  return result;
}

/**
 * Monotone cubic interpolation (Fritsch and Carlson) through points whose first coordinates
 * ascend: the curve never overshoots between two points. Outside the points the end value holds.
 */
export function monotoneCubic(points: readonly Pt[]): (x: number) => number {
  if (points.length < 2) throw new RangeError('a curve needs two points');
  const xs = points.map((point) => point[0]);
  const ys = points.map((point) => point[1]);
  const slopes = tangents(xs, ys);
  return (x) => {
    if (x <= nth(xs, 0)) return nth(ys, 0);
    if (x >= nth(xs, xs.length - 1)) return nth(ys, ys.length - 1);
    let i = 0;
    while (nth(xs, i + 1) < x) i += 1;
    const width = nth(xs, i + 1) - nth(xs, i);
    const t = (x - nth(xs, i)) / width;
    const t2 = t * t;
    const t3 = t2 * t;
    return (
      (2 * t3 - 3 * t2 + 1) * nth(ys, i) +
      (t3 - 2 * t2 + t) * width * nth(slopes, i) +
      (3 * t2 - 2 * t3) * nth(ys, i + 1) +
      (t3 - t2) * width * nth(slopes, i + 1)
    );
  };
}

export function distance(a: Pt, b: Pt): number {
  return Math.hypot(b[0] - a[0], b[1] - a[1]);
}

export function distanceToSegment(p: Pt, a: Pt, b: Pt): number {
  const dx = b[0] - a[0];
  const dy = b[1] - a[1];
  const length2 = dx * dx + dy * dy;
  const t =
    length2 === 0
      ? 0
      : Math.min(1, Math.max(0, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / length2));
  return Math.hypot(p[0] - a[0] - t * dx, p[1] - a[1] - t * dy);
}

/** Distance from a point to a polyline; a closed polyline also has the piece from its end to its start. */
export function distanceToPolyline(p: Pt, line: readonly Pt[], closed = false): number {
  let best = Infinity;
  const pieces = closed ? line.length : line.length - 1;
  for (let i = 0; i < pieces; i += 1) {
    best = Math.min(best, distanceToSegment(p, nth(line, i), nth(line, (i + 1) % line.length)));
  }
  return best;
}

/** The angle between two neighbouring pieces of a polyline at its vertex `i`, radians. */
export function turnAt(line: readonly Pt[], i: number): number {
  const [ax, ay] = nth(line, i - 1);
  const [bx, by] = nth(line, i);
  const [cx, cy] = nth(line, i + 1);
  const cross = (bx - ax) * (cy - by) - (by - ay) * (cx - bx);
  const dot = (bx - ax) * (cx - bx) + (by - ay) * (cy - by);
  return Math.abs(Math.atan2(cross, dot));
}

/** The same polyline with every piece longer than `maxLength` cut into equal shorter ones. */
export function splitLong(line: readonly Pt[], maxLength: number): Pt[] {
  const result: Pt[] = [nth(line, 0)];
  for (let i = 1; i < line.length; i += 1) {
    const from = nth(line, i - 1);
    const to = nth(line, i);
    const pieces = Math.max(1, Math.ceil(distance(from, to) / maxLength - 1e-9));
    for (let k = 1; k <= pieces; k += 1) {
      const t = k / pieces;
      result.push(
        k === pieces ? to : [from[0] + (to[0] - from[0]) * t, from[1] + (to[1] - from[1]) * t],
      );
    }
  }
  return result;
}

/**
 * Picks points of a dense polyline so that no piece of the result bends by more than `maxTurn`
 * radians or runs longer than `maxLength`. The ends are always kept.
 */
export function resample(line: readonly Pt[], maxTurn: number, maxLength: number): Pt[] {
  const dense = splitLong(line, maxLength);
  const result: Pt[] = [nth(dense, 0)];
  let turn = 0;
  let run = 0;
  for (let i = 1; i < dense.length - 1; i += 1) {
    run += distance(nth(dense, i - 1), nth(dense, i));
    turn += turnAt(dense, i);
    const next = distance(nth(dense, i), nth(dense, i + 1));
    if (turn >= maxTurn || run + next > maxLength + 1e-9) {
      result.push(nth(dense, i));
      turn = 0;
      run = 0;
    }
  }
  result.push(nth(dense, dense.length - 1));
  return result;
}

/** Points of a quadratic Bézier curve from `a` to `b` with the control point `c`, ends included. */
export function quadraticBezier(a: Pt, c: Pt, b: Pt, pieces: number): Pt[] {
  const result: Pt[] = [];
  for (let k = 0; k <= pieces; k += 1) {
    const t = k / pieces;
    const u = 1 - t;
    result.push([
      u * u * a[0] + 2 * u * t * c[0] + t * t * b[0],
      u * u * a[1] + 2 * u * t * c[1] + t * t * b[1],
    ]);
  }
  return result;
}
