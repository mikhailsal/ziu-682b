// Measurements of a built body against the digitized curves (plan, section 12.4): the outline in
// the four views of the drawing, the smoothness of a named surface and the bend of a section.
// The tests and the comparison sheets of the stand read the same numbers from here.
import { Vector3, type BufferGeometry } from 'three';
import {
  drawingViews,
  formCurve,
  viewOutlines,
  withPhotoSkirt,
  type DrawingViewId,
  type FormCurve,
  type FrameAxis,
} from '../../data/index';
import type { BuiltPart } from '../core/builtPart';
import { distance, distanceToPolyline, nth, type Pt } from '../core/curve';
import type { Vec3 } from '../core/meshBuilder';

/** A triangle of a built part in millimetres of the vehicle frame. */
export interface Tri {
  readonly points: readonly [Vec3, Vec3, Vec3];
  readonly surface: string;
}

const AXIS_INDEX: Readonly<Record<FrameAxis, 0 | 1 | 2>> = { x: 0, y: 1, z: 2 };

export function partTriangles(part: BuiltPart): Tri[] {
  const result: Tri[] = [];
  const corner = new Vector3();
  for (const piece of part.fixed) {
    const position = piece.geometry.getAttribute('position');
    const index = piece.geometry.getIndex();
    if (index === null) throw new Error(`part ${part.id}: geometry without an index`);
    const read = (i: number): Vec3 => {
      corner.fromBufferAttribute(position, index.getX(i)).applyMatrix4(piece.matrix);
      return [corner.x * 1000, corner.y * 1000, corner.z * 1000];
    };
    for (let i = 0; i < index.count; i += 3) {
      result.push({ points: [read(i), read(i + 1), read(i + 2)], surface: piece.surface ?? '' });
    }
  }
  return result;
}

function edges(tri: Tri): readonly (readonly [Vec3, Vec3])[] {
  const [a, b, c] = tri.points;
  return [
    [a, b],
    [b, c],
    [c, a],
  ];
}

/**
 * The least and the greatest `v` where the triangles, seen along the third axis, cross the line
 * `u = at`; undefined when they do not reach it.
 */
export function extent(
  tris: readonly Tri[],
  u: FrameAxis,
  v: FrameAxis,
  at: number,
): readonly [number, number] | undefined {
  const iu = AXIS_INDEX[u];
  const iv = AXIS_INDEX[v];
  let low = Infinity;
  let high = -Infinity;
  for (const tri of tris) {
    // Most faces of the rounded cap miss any given scan. Reject them before
    // allocating edge pairs, keeping both endpoints on the scan inclusive.
    const [p, q, r] = tri.points;
    if (Math.min(p[iu], q[iu], r[iu]) > at || Math.max(p[iu], q[iu], r[iu]) < at) continue;
    for (const [a, b] of edges(tri)) {
      if (Math.min(a[iu], b[iu]) > at || Math.max(a[iu], b[iu]) < at) continue;
      const t = a[iu] === b[iu] ? 0 : (at - a[iu]) / (b[iu] - a[iu]);
      const value = a[iv] + t * (b[iv] - a[iv]);
      low = Math.min(low, value, a[iu] === b[iu] ? b[iv] : value);
      high = Math.max(high, value, a[iu] === b[iu] ? b[iv] : value);
    }
  }
  return low <= high ? [low, high] : undefined;
}

/** The pieces of the cut of the triangles by the plane `axis = at`. */
export function section(
  tris: readonly Tri[],
  axis: FrameAxis,
  at: number,
): (readonly [Vec3, Vec3])[] {
  const i = AXIS_INDEX[axis];
  const above = (point: Vec3): boolean => point[i] >= at;
  const result: (readonly [Vec3, Vec3])[] = [];
  for (const tri of tris) {
    const cut: Vec3[] = [];
    for (const [a, b] of edges(tri)) {
      if (above(a) === above(b)) continue;
      const t = (at - a[i]) / (b[i] - a[i]);
      cut.push([a[0] + t * (b[0] - a[0]), a[1] + t * (b[1] - a[1]), a[2] + t * (b[2] - a[2])]);
    }
    if (cut.length === 2) result.push([nth(cut, 0), nth(cut, 1)]);
  }
  return result;
}

/** The outline of the body in a view of the drawing as the digitized curves give it. */
export interface DrawnOutline {
  readonly points: readonly Pt[];
  /** A closed outline is tested both ways; a partial one only from the curve to the model. */
  readonly closed: boolean;
  readonly curves: readonly FormCurve[];
}

export function drawnOutline(view: DrawingViewId): DrawnOutline {
  const outline = viewOutlines.find((item) => item.view === view);
  if (outline === undefined) throw new Error(`no outline for view ${view}`);
  const curves = outline.chain.map((link) => formCurve(link.curve));
  const half = outline.chain.flatMap((link, i): Pt[] => {
    const points = [...nth(curves, i).points];
    return link.reversed ? points.reverse() : points;
  });
  const mirrored = (): Pt[] =>
    view === 'plan'
      ? half.map(([x, z]): Pt => [x, -z]).reverse()
      : half.map(([z, y]): Pt => [-z, y]).reverse();
  const points = outline.mirror ? [...mirrored(), ...half] : half;
  return { points, closed: curves.every((curve) => curve.partial !== true), curves };
}

export interface Deviation {
  readonly maxMm: number;
  readonly meanMm: number;
  /** Where the greatest deviation is, in the axes of the view. */
  readonly worst: Pt;
}

/** Nothing to measure and a distance that is not a number are a broken model, never a zero deviation. */
function summarize(samples: readonly (readonly [Pt, number])[]): Deviation {
  if (samples.length === 0) return { maxMm: Infinity, meanMm: Infinity, worst: [0, 0] };
  let worst: Pt = [0, 0];
  let maxMm = 0;
  let sum = 0;
  for (const [point, value] of samples) {
    sum += value;
    if (Number.isNaN(value)) [maxMm, worst] = [Infinity, point];
    else if (value > maxMm) [maxMm, worst] = [value, point];
  }
  return { maxMm, meanMm: sum / samples.length, worst };
}

const SCAN_STEP_MM = 25;

/** Points of the silhouette of the model seen along the third axis: scans along both axes of the view. */
function silhouette(tris: readonly Tri[], u: FrameAxis, v: FrameAxis): Pt[] {
  const result: Pt[] = [];
  const scan = (
    across: FrameAxis,
    along: FrameAxis,
    place: (at: number, value: number) => Pt,
  ): void => {
    const i = AXIS_INDEX[across];
    let from = Infinity;
    let to = -Infinity;
    for (const tri of tris) {
      for (const point of tri.points) {
        from = Math.min(from, point[i]);
        to = Math.max(to, point[i]);
      }
    }
    const steps = Math.ceil((to - from) / SCAN_STEP_MM);
    for (let k = 0; k <= steps; k += 1) {
      const at = from + ((to - from) * k) / steps;
      const range = extent(tris, across, along, at);
      if (range !== undefined) result.push(place(at, range[0]), place(at, range[1]));
    }
  };
  scan(u, v, (at, value) => [at, value]);
  scan(v, u, (at, value) => [value, at]);
  return result;
}

function toSilhouette(tris: readonly Tri[], u: FrameAxis, v: FrameAxis, point: Pt): number {
  const alongV = extent(tris, u, v, point[0]) ?? [Infinity, Infinity];
  const alongU = extent(tris, v, u, point[1]) ?? [Infinity, Infinity];
  return Math.min(
    Math.abs(point[1] - alongV[0]),
    Math.abs(point[1] - alongV[1]),
    Math.abs(point[0] - alongU[0]),
    Math.abs(point[0] - alongU[1]),
  );
}

export interface OutlineDeviation {
  /** How far the outline of the model stands from the digitized curves; absent for a partial outline. */
  readonly modelToCurve: Deviation | undefined;
  /** How far the digitized points stand from the outline of the model. */
  readonly curveToModel: Deviation;
}

interface ModelOutline {
  /** Points of the outline of the model, in the axes of the view. */
  readonly samples: readonly Pt[];
  readonly distanceTo: (point: Pt) => number;
}

/** The outline of the model as a view of the drawing shows it: a silhouette, or the cut of a plan. */
function modelOutline(tris: readonly Tri[], view: DrawingViewId): ModelOutline {
  const frame = drawingViews[view];
  const u = frame.horizontal.axis;
  const v = frame.vertical.axis;
  const height = nth(drawnOutline(view).curves, 0).section?.heightMm;
  if (height === undefined) {
    const samples = silhouette(tris, u, v);
    // A corner of the outline lies on the very edge of the scans, so the nearest sample counts too.
    const distanceTo = (point: Pt): number =>
      Math.min(
        toSilhouette(tris, u, v, point),
        ...samples.map((sample) => distance(point, sample)),
      );
    return { samples, distanceTo };
  }
  const cut = section(tris, 'y', height).map(([a, b]): readonly [Pt, Pt] => [
    [a[AXIS_INDEX[u]], a[AXIS_INDEX[v]]],
    [b[AXIS_INDEX[u]], b[AXIS_INDEX[v]]],
  ]);
  return {
    samples: cut.flat(),
    distanceTo: (point) => Math.min(...cut.map((piece) => distanceToPolyline(point, piece))),
  };
}

/** The outline of the model in a view of the drawing against the digitized curves of that view. */
export function outlineDeviation(
  tris: readonly Tri[],
  view: DrawingViewId,
  reference: 'drawing' | 'photo-skirt' = 'drawing',
): OutlineDeviation {
  const drawn = drawnOutline(view);
  const points =
    reference === 'drawing' ? drawn.points : drawn.points.map((p) => withPhotoSkirt(view, p));
  const model = modelOutline(tris, view);
  const curveToModel = summarize(points.map((point) => [point, model.distanceTo(point)]));
  const modelToCurve = drawn.closed
    ? summarize(model.samples.map((point) => [point, distanceToPolyline(point, points, true)]))
    : undefined;
  return { modelToCurve, curveToModel };
}

/**
 * How far points given in the axes of a view of the drawing stand from the outline of the model in
 * that view. The points need not be the curves of the data: the second digitization is held to
 * the model this way.
 */
export function pointsToOutline(
  tris: readonly Tri[],
  view: DrawingViewId,
  points: readonly Pt[],
): Deviation {
  const model = modelOutline(tris, view);
  return summarize(points.map((point) => [point, model.distanceTo(point)]));
}

/**
 * The cut of one named surface by the plane `axis = at` as points in two axes of the frame:
 * the curve whose bend the sagitta test measures.
 */
export function sectionCurve(
  tris: readonly Tri[],
  surface: string,
  cut: { readonly axis: FrameAxis; readonly at: number },
  first: FrameAxis,
  second: FrameAxis,
): Pt[] {
  const own = tris.filter((tri) => tri.surface === surface);
  return section(own, cut.axis, cut.at)
    .flat()
    .map((point): Pt => [point[AXIS_INDEX[first]], point[AXIS_INDEX[second]]]);
}

/**
 * The greatest distance of a curve from the chord between its points at `from` and `to` of the
 * first coordinate. The points are sorted by the first coordinate.
 */
export function bend(points: readonly Pt[], from?: number, to?: number): number {
  const sorted = [...points].sort((a, b) => a[0] - b[0]);
  const start = from ?? nth(sorted, 0)[0];
  const end = to ?? nth(sorted, sorted.length - 1)[0];
  const at = (x: number): number => {
    let i = 0;
    while (i < sorted.length - 2 && nth(sorted, i + 1)[0] < x) i += 1;
    const [x0, y0] = nth(sorted, i);
    const [x1, y1] = nth(sorted, i + 1);
    return x1 === x0 ? y0 : y0 + ((x - x0) * (y1 - y0)) / (x1 - x0);
  };
  const a: Pt = [start, at(start)];
  const b: Pt = [end, at(end)];
  const length = Math.hypot(b[0] - a[0], b[1] - a[1]);
  let result = 0;
  for (const [x, y] of sorted) {
    if (x <= start || x >= end) continue;
    const cross = (b[0] - a[0]) * (y - a[1]) - (b[1] - a[1]) * (x - a[0]);
    result = Math.max(result, Math.abs(cross) / length);
  }
  return result;
}

export interface FaceAngle {
  readonly deg: number;
  /** A point of the edge where the angle is, millimetres. */
  readonly at: Vec3;
}

/** The greatest angle between the normals of two faces of a geometry that share an edge. */
export function maxFaceAngle(geometry: BufferGeometry): FaceAngle {
  const position = geometry.getAttribute('position');
  const index = geometry.getIndex();
  if (index === null) throw new Error('geometry without an index');
  const corner = (i: number): Vector3 => new Vector3().fromBufferAttribute(position, index.getX(i));
  const firstFace = new Map<string, Vector3>();
  let worst: FaceAngle = { deg: 0, at: [0, 0, 0] };
  for (let i = 0; i < index.count; i += 3) {
    const [a, b, c] = [corner(i), corner(i + 1), corner(i + 2)];
    const normal = b.clone().sub(a).cross(c.clone().sub(a));
    if (normal.length() < 2e-9) continue;
    normal.normalize();
    for (const k of [0, 1, 2]) {
      const [p, q] = [index.getX(i + k), index.getX(i + ((k + 1) % 3))];
      const key = p < q ? `${String(p)}_${String(q)}` : `${String(q)}_${String(p)}`;
      const other = firstFace.get(key);
      if (other === undefined) {
        firstFace.set(key, normal);
        continue;
      }
      const deg = (normal.angleTo(other) * 180) / Math.PI;
      const at = new Vector3().fromBufferAttribute(position, p).multiplyScalar(1000);
      if (deg > worst.deg) worst = { deg, at: [at.x, at.y, at.z] };
    }
  }
  return worst;
}

/** Edges that do not have exactly two faces: zero for a closed solid. */
export function openEdges(tris: readonly Tri[]): number {
  const count = new Map<string, number>();
  const name = (point: Vec3): string => point.map((value) => Math.round(value * 100)).join(',');
  for (const tri of tris) {
    for (const [a, b] of edges(tri)) {
      const [from, to] = [name(a), name(b)];
      const key = from < to ? `${from}|${to}` : `${to}|${from}`;
      count.set(key, (count.get(key) ?? 0) + (from < to ? 1 : -1));
    }
  }
  let open = 0;
  for (const balance of count.values()) if (balance !== 0) open += 1;
  return open;
}
