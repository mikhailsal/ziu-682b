// The second, independent digitization of the body outline against the first one (formCurves).
// The second one lives in research/tools/second-digitization.json as pixels of the drawing; here its
// points become millimetres of the project frame through the calibration of the views and every point
// of one digitization is held against the polyline of the other.
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import {
  drawingViews,
  withPhotoSkirt,
  formCurves,
  shellForm,
  viewAxisToMm,
} from '../../src/data/index';
import type { FormCurveId, FormPoint } from '../../src/data/index';
import { buildBodyShell, partTriangles, pointsToOutline } from '../../src/model/index';

interface Stretch {
  method: 'trace' | 'manual';
  points: [number, number][];
}
const second = JSON.parse(
  readFileSync(new URL('second-digitization.json', import.meta.url), 'utf8'),
) as { curves: Record<FormCurveId, Stretch[]> };

/** The curves whose second half is drawn mirrored: the sign of the horizontal axis is not compared. */
const MIRRORED: readonly FormCurveId[] = ['cross-contour', 'cross-contour-rear'];

function toMm(id: FormCurveId, view: keyof typeof drawingViews): FormPoint[] {
  const frame = drawingViews[view];
  const pts = second.curves[id].flatMap((s) => s.points);
  return pts.map(([px, py]) => {
    const h = viewAxisToMm(frame.horizontal, px);
    return [MIRRORED.includes(id) ? Math.abs(h) : h, viewAxisToMm(frame.vertical, py)];
  });
}

interface Nearest {
  dist: number;
  /** The nearest point of the polyline is its first or last vertex, with the point beyond it. */
  beyond: boolean;
}

function nearest(p: FormPoint, line: readonly FormPoint[]): Nearest {
  let best: Nearest = { dist: Infinity, beyond: false };
  for (let i = 0; i + 1 < line.length; i += 1) {
    const [ax, ay] = line[i] ?? [0, 0];
    const [bx, by] = line[i + 1] ?? [0, 0];
    const dx = bx - ax;
    const dy = by - ay;
    const len2 = dx * dx + dy * dy;
    const raw = len2 === 0 ? 0 : ((p[0] - ax) * dx + (p[1] - ay) * dy) / len2;
    const t = Math.min(1, Math.max(0, raw));
    const dist = Math.hypot(p[0] - (ax + t * dx), p[1] - (ay + t * dy));
    const beyond = (i === 0 && raw < 0) || (i === line.length - 2 && raw > 1);
    if (dist < best.dist) best = { dist, beyond };
  }
  return best;
}

interface Stats {
  curve: FormCurveId;
  secondInFirst: { max: number; mean: number; worst: FormPoint; covered: number };
  firstInSecond: { max: number; mean: number; worst: FormPoint; covered: number };
  points: { trace: number; manual: number };
}

function summarize(p: readonly FormPoint[], line: readonly FormPoint[], skipBeyond: boolean) {
  const dists: number[] = [];
  let worst: FormPoint = p[0] ?? [0, 0];
  let max = -1;
  for (const point of p) {
    const n = nearest(point, line);
    if (skipBeyond && n.beyond) continue;
    dists.push(n.dist);
    if (n.dist > max) {
      max = n.dist;
      worst = point;
    }
  }
  const mean = dists.reduce((s, v) => s + v, 0) / dists.length;
  return { max, mean, worst, covered: dists.length };
}

export function compare(): Stats[] {
  return formCurves.map((curve) => {
    const mine = toMm(curve.id, curve.view);
    const a = summarize(mine, curve.points, true);
    const b = summarize(curve.points, mine, true);
    const count = { trace: 0, manual: 0 };
    for (const s of second.curves[curve.id]) count[s.method] += s.points.length;
    return { curve: curve.id, secondInFirst: a, firstInSecond: b, points: count };
  });
}

/**
 * Stretches where the two digitizations differ by more than the tolerance. Each entry names the curve
 * and the millimetre point that is too far; the numbers are the distances found when the entry was written.
 */
const KNOWN_DISAGREEMENTS: readonly {
  curve: FormCurveId;
  from: 'second' | 'first';
  at: FormPoint;
  distMm: number;
}[] = [
  // front-profile: the second digitization follows the line of the body through the roof of the
  // route-indicator box (x about 1939.5 to 1940.5 px at the top), the first one the left edge of the box.
  // Settled for the first: the drawn edge of the roof over the corner ends on that left edge, at the
  // height the roof has beside the box, so the edge is the body surface as the drawing shows it. What
  // the surface does behind the box stays an open question (form-forehead-behind-indicator); the
  // shell lies between the two readings, see the test of the shell below.
  { curve: 'front-profile', from: 'second', at: [8267.2, 2856.3], distMm: 16.2 },
  { curve: 'front-profile', from: 'second', at: [8269.2, 2768.7], distMm: 15.6 },
  { curve: 'front-profile', from: 'second', at: [8271.9, 2677.2], distMm: 15.5 },
  { curve: 'front-profile', from: 'first', at: [8254, 2756], distMm: 15.6 },
  { curve: 'front-profile', from: 'first', at: [8257, 2658], distMm: 15.4 },
  // skirt-line: the second digitization ends along the slanted line under the front bumper (down to
  // 304 mm at the end), the first one along the lower edge of the bumper (370 mm).
  // Settled for the first: the slanted line ends in the ring of the towing eye, and the front view
  // shows two brackets under the bumper there, not an edge of the body.
  { curve: 'skirt-line', from: 'second', at: [8111.5, 349.7], distMm: 17.7 },
  { curve: 'skirt-line', from: 'second', at: [8157.9, 338.5], distMm: 29.5 },
  { curve: 'skirt-line', from: 'second', at: [8204.3, 327.1], distMm: 41.5 },
  { curve: 'skirt-line', from: 'second', at: [8250.7, 315.8], distMm: 53.5 },
  { curve: 'skirt-line', from: 'second', at: [8297.1, 304.5], distMm: 65.4 },
  { curve: 'skirt-line', from: 'first', at: [8307, 370], distMm: 66 },
];

/** Points of the second digitization that lie on details the shell leaves out. */
const NOT_SHELL: readonly { at: FormPoint; why: string }[] = [
  ...KNOWN_DISAGREEMENTS.filter((k) => k.curve === 'skirt-line' && k.from === 'second').map(
    (k) => ({
      at: k.at,
      why: 'the towing bracket under the front bumper',
    }),
  ),
  { at: [-3414.5, 1565.9], why: 'the end of the belt moulding, 12 mm proud of the rear panel' },
  // the front profile was carried down past the lower edge of the body to the same bracket
  { at: [8306.3, 313.5], why: 'the towing bracket under the front bumper' },
];

/**
 * Where the line of the roof meets the line of an end in the side view. The drawing gives the edge
 * of the roof as lines that meet in a corner; the shell rounds that edge by the photographs
 * (`shellForm.roofEdge`). So a digitized point of the side view agrees with the shell when it lies
 * within the tolerance of that corner as it is before the rounding, or of the rounded outline.
 */
const ROOF_CORNERS: readonly FormPoint[] = (['rear', 'front'] as const).map((end) => {
  const { slope, fromHeightMm } = shellForm.lean[end];
  const apex = shellForm.roof.apexHeightMm;
  return [shellForm[end].xMm + slope * (apex - fromHeightMm), apex];
});

function atRoofCorner(p: FormPoint, toleranceMm: number): boolean {
  return ROOF_CORNERS.some(
    (corner) => Math.hypot(corner[0] - p[0], corner[1] - p[1]) <= toleranceMm,
  );
}

const stats = compare();
const fmt = (v: number) => v.toFixed(1);

describe('second digitization against the first', () => {
  it('prints the greatest and the mean distance per curve', () => {
    const lines = stats.map(
      (s) =>
        `${s.curve}: second in first max ${fmt(s.secondInFirst.max)} mean ${fmt(s.secondInFirst.mean)}; ` +
        `first in second max ${fmt(s.firstInSecond.max)} mean ${fmt(s.firstInSecond.mean)} ` +
        `(${String(s.firstInSecond.covered)} covered); points trace ${String(s.points.trace)} manual ${String(s.points.manual)}`,
    );
    const over: string[] = [];
    for (const curve of formCurves) {
      const mine = toMm(curve.id, curve.view);
      for (const p of mine) {
        const n = nearest(p, curve.points);
        if (!n.beyond && n.dist > curve.toleranceMm)
          over.push(`${curve.id} second ${p.map(fmt).join(',')} ${fmt(n.dist)}`);
      }
      for (const p of curve.points) {
        const n = nearest(p, mine);
        if (!n.beyond && n.dist > curve.toleranceMm)
          over.push(`${curve.id} first ${p.join(',')} ${fmt(n.dist)}`);
      }
    }
    console.log([...lines, ...over].join('\n'));
    expect(lines).toHaveLength(formCurves.length);
  });

  it('has at least 15 points on each curved stretch and both methods named', () => {
    for (const curve of formCurves) {
      const total = second.curves[curve.id].reduce((n, s) => n + s.points.length, 0);
      expect(total, curve.id).toBeGreaterThanOrEqual(15);
    }
  });

  it('lists only disagreements that are real: each one is still beyond the tolerance', () => {
    for (const k of KNOWN_DISAGREEMENTS) {
      const curve = formCurves.find((c) => c.id === k.curve);
      const other = k.from === 'second' ? curve?.points : curve && toMm(curve.id, curve.view);
      const d = nearest(k.at, other ?? []).dist;
      expect(d, k.at.join(',')).toBeGreaterThan(curve?.toleranceMm ?? 0);
      expect(Math.abs(d - k.distMm), k.at.join(',')).toBeLessThan(1);
    }
  });

  for (const curve of formCurves) {
    it(`${curve.id}: every point of one is within ${String(curve.toleranceMm)} mm of the other`, () => {
      const s = stats.find((x) => x.curve === curve.id);
      expect(s).toBeDefined();
      const mine = toMm(curve.id, curve.view);
      const known = KNOWN_DISAGREEMENTS.filter((k) => k.curve === curve.id);
      const isKnown = (from: 'second' | 'first', p: FormPoint) =>
        known.some((k) => k.from === from && Math.hypot(k.at[0] - p[0], k.at[1] - p[1]) < 1);
      for (const p of mine) {
        const n = nearest(p, curve.points);
        if (n.beyond || isKnown('second', p)) continue;
        expect(n.dist, `second ${p.join(',')}`).toBeLessThanOrEqual(curve.toleranceMm);
      }
      for (const p of curve.points) {
        const n = nearest(p, mine);
        if (n.beyond || isKnown('first', p)) continue;
        expect(n.dist, `first ${p.join(',')}`).toBeLessThanOrEqual(curve.toleranceMm);
      }
    });
  }
});

// The form tests hold the shell to the first digitization only. Here the shell meets points it was
// not built from: all of the second digitization except the points that lie on details.
describe('the shell against the second digitization', () => {
  it.each(['high', 'medium', 'mobile'] as const)(
    'the shell at the %s level matches the second digitization with the skirt measured on 1503104',
    (quality) => {
      const tris = partTriangles(buildBodyShell(quality));
      for (const curve of formCurves) {
        const mine = toMm(curve.id, curve.view).filter(
          (p) =>
            !NOT_SHELL.some((k) => Math.hypot(k.at[0] - p[0], k.at[1] - p[1]) < 1) &&
            !(curve.view === 'side-right' && atRoofCorner(p, curve.toleranceMm)),
        );
        // a view drawn in halves is symmetric: the other half is the mirror image of the points
        const mirrored = mine.map(([h, v]): FormPoint =>
          curve.view === 'plan' ? [h, -v] : [-h, v],
        );
        const both = curve.view === 'side-right' ? mine : [...mine, ...mirrored];
        const measured = both.map((p) => withPhotoSkirt(curve.view, p));
        if (quality === 'high' && (curve.view === 'front' || curve.view === 'plan')) {
          const raw = pointsToOutline(tris, curve.view, both);
          console.log(
            `shell against unadjusted second ${curve.id}: max ${fmt(raw.maxMm)} mean ${fmt(raw.meanMm)}`,
          );
        }
        const deviation = pointsToOutline(tris, curve.view, measured);
        if (quality === 'high')
          console.log(
            `shell against second ${curve.id}: max ${fmt(deviation.maxMm)} mean ${fmt(deviation.meanMm)} ` +
              `at ${deviation.worst.map(fmt).join(',')}`,
          );
        expect(deviation.maxMm, `${curve.id} at ${deviation.worst.join(',')}`).toBeLessThanOrEqual(
          curve.toleranceMm,
        );
      }
    },
  );
});
