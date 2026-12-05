// The numbers and the outline a comparison sheet carries for a view of the drawing (plan, section
// 7.6): how far the outline of the model stands from the digitized curves, both ways, and where.
import { drawingViews, formCurve, type DrawingViewId, type ViewAxis } from '../../data/index';
import {
  extent,
  outlineDeviation,
  section,
  type Deviation,
  type Pt,
  type Tri,
} from '../../model/index';

const AXIS_INDEX = { x: 0, y: 1, z: 2 } as const;

export interface DeviationRow {
  readonly label: string;
  /** null: the drawing gives only a part of the outline, this direction is not measured. */
  readonly deviation: Deviation | null;
}

export interface SheetNumbers {
  readonly rows: readonly DeviationRow[];
  readonly toleranceMm: number;
}

/** Millimetres as the sheet writes them: one decimal, a decimal comma. */
export function formatMm(value: number): string {
  return `${value.toFixed(1).replace('.', ',')} мм`;
}

/** Millimetres along an axis of a view through its outer anchors: the one scale a render has. */
export function linearMm(axis: ViewAxis, px: number): number {
  const first = axis.anchors[0];
  const last = axis.anchors[axis.anchors.length - 1];
  if (first === undefined || last === undefined) throw new Error('a view axis without anchors');
  return first[1] + ((px - first[0]) * (last[1] - first[1])) / (last[0] - first[0]);
}

export interface ScaleGap {
  /** The level the drawing ties between its outer anchors, mm. */
  readonly levelMm: number;
  /** How far the render stands from the drawing at that level, mm and pixels of the drawing. */
  readonly gapMm: number;
  readonly gapPx: number;
}

/**
 * Where a render and the drawing part along an axis: a render has one scale between the outer
 * anchors, the drawing is tied at every anchor. Null when the two agree within a millimetre.
 */
export function scaleGap(axis: ViewAxis): ScaleGap | null {
  const first = axis.anchors[0];
  const last = axis.anchors[axis.anchors.length - 1];
  if (first === undefined || last === undefined) return null;
  const mmPerPx = Math.abs((last[1] - first[1]) / (last[0] - first[0]));
  let found: ScaleGap | null = null;
  for (const [px, mm] of axis.anchors.slice(1, -1)) {
    const gapMm = Math.abs(linearMm(axis, px) - mm);
    if (gapMm >= 1 && gapMm > (found?.gapMm ?? 0)) {
      found = { levelMm: mm, gapMm, gapPx: gapMm / mmPerPx };
    }
  }
  return found;
}

/** A point of a view as the sheet writes it: the axes of the view and whole millimetres. */
export function formatPlace(view: DrawingViewId, [u, v]: Pt): string {
  const frame = drawingViews[view];
  return `${frame.horizontal.axis.toUpperCase()} = ${String(Math.round(u))}, ${frame.vertical.axis.toUpperCase()} = ${String(Math.round(v))}`;
}

export function sheetNumbers(tris: readonly Tri[], view: DrawingViewId): SheetNumbers {
  const deviation = outlineDeviation(tris, view);
  return {
    rows: [
      { label: 'Контур модели от кривых чертежа', deviation: deviation.modelToCurve ?? null },
      { label: 'Точки чертежа от контура модели', deviation: deviation.curveToModel },
    ],
    toleranceMm: formCurve('cross-contour').toleranceMm,
  };
}

/** The lines of the numbers block, as the sheet shows them. */
export function numberLines(view: DrawingViewId, numbers: SheetNumbers): string[] {
  return numbers.rows.map(({ label, deviation }) =>
    deviation === null
      ? `${label}: не измеряется, чертёж даёт контур не целиком`
      : `${label}: наибольшее ${formatMm(deviation.maxMm)}, среднее ${formatMm(deviation.meanMm)}, место наибольшего ${formatPlace(view, deviation.worst)}`,
  );
}

const SCAN_STEP_MM = 10;

/**
 * The outline of the model in a view of the drawing, in the axes of the view: a closed silhouette
 * for the side, front and rear views, the pieces of the cut at the section height for the plan.
 */
export function modelOutline(tris: readonly Tri[], view: DrawingViewId): Pt[][] {
  const frame = drawingViews[view];
  const u = frame.horizontal.axis;
  const v = frame.vertical.axis;
  const height = formCurve('plan-contour').section?.heightMm;
  if (view === 'plan' && height !== undefined) {
    const [iu, iv] = [AXIS_INDEX[u], AXIS_INDEX[v]];
    return section(tris, 'y', height).map(([a, b]) => [
      [a[iu], a[iv]],
      [b[iu], b[iv]],
    ]);
  }
  let from = Infinity;
  let to = -Infinity;
  for (const tri of tris) {
    for (const point of tri.points) {
      from = Math.min(from, point[AXIS_INDEX[u]]);
      to = Math.max(to, point[AXIS_INDEX[u]]);
    }
  }
  const upper: Pt[] = [];
  const lower: Pt[] = [];
  const steps = Math.ceil((to - from) / SCAN_STEP_MM);
  for (let k = 0; k <= steps; k += 1) {
    const at = from + ((to - from) * k) / steps;
    const range = extent(tris, u, v, at);
    if (range === undefined) continue;
    lower.push([at, range[0]]);
    upper.push([at, range[1]]);
  }
  const ring = [...upper, ...lower.reverse()];
  const first = ring[0];
  return first === undefined ? [] : [[...ring, first]];
}
