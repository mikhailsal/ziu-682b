// A grid over a rectangle of a parameter plane with rounded openings cut out of it, as triangles
// (plan, section 7.1: the skin follows the curves of the form, and its windows are holes in one
// surface, not gaps between flat panels). The grid lines keep the density the surface needs; an
// opening adds its own lines, and only the cells its rounded corners cross are cut to shape.
import { ShapeUtils, Vector2 } from 'three';
import { nth, type Pt } from './curve';

/** A triangle of the parameter plane, counter-clockwise. */
export type Tri2 = readonly [Pt, Pt, Pt];

/**
 * A convex opening with sides along the grid and four rounded corners. A corner is a polyline
 * from its end on a side `u = const` to its end on a side `v = const`; an empty list is a sharp
 * corner. Corners go round from (u0, v0): (u0, v0), (u1, v0), (u1, v1), (u0, v1).
 */
export interface Opening {
  readonly u0: number;
  readonly u1: number;
  readonly v0: number;
  readonly v1: number;
  readonly corners: readonly [readonly Pt[], readonly Pt[], readonly Pt[], readonly Pt[]];
}

export interface GridRegion {
  readonly uLines: readonly number[];
  readonly vLines: readonly number[];
  readonly holes: readonly Opening[];
  /** Keep only what lies inside this outline: a pane instead of a wall with a window. */
  readonly within?: Opening;
}

/** Lines closer than this are one line; a base line this close to an opening's line is dropped. */
const SAME = 1e-6;
const NEAR = 8;

interface Rect {
  readonly u0: number;
  readonly u1: number;
  readonly v0: number;
  readonly v1: number;
}

function cornerPoint(opening: Opening, index: number): Pt {
  return [
    index === 0 || index === 3 ? opening.u0 : opening.u1,
    index < 2 ? opening.v0 : opening.v1,
  ];
}

/** The square a rounded corner takes out of the box of its opening. */
function cornerSquare(arc: readonly Pt[]): Rect {
  const a = nth(arc, 0);
  const b = nth(arc, arc.length - 1);
  return {
    u0: Math.min(a[0], b[0]),
    u1: Math.max(a[0], b[0]),
    v0: Math.min(a[1], b[1]),
    v1: Math.max(a[1], b[1]),
  };
}

function openingLines(opening: Opening, axis: 0 | 1): number[] {
  const lines = axis === 0 ? [opening.u0, opening.u1] : [opening.v0, opening.v1];
  for (const arc of opening.corners) {
    if (arc.length < 2) continue;
    const square = cornerSquare(arc);
    lines.push(...(axis === 0 ? [square.u0, square.u1] : [square.v0, square.v1]));
  }
  return lines;
}

/** The base lines together with the lines of the openings, ascending and without near doubles. */
export function gridLines(
  base: readonly number[],
  openings: readonly Opening[],
  axis: 0 | 1,
): number[] {
  const fixed = openings.flatMap((opening) => openingLines(opening, axis));
  const low = Math.min(...base);
  const high = Math.max(...base);
  // Past the last opening there is no arc to clip or sliver to avoid. In particular, keep
  // the closely spaced stations that round a body corner beside an outer windscreen seal.
  const first = Math.min(...fixed);
  const last = Math.max(...fixed);
  const kept = base.filter(
    (line) =>
      line === low ||
      line === high ||
      line < first - NEAR / 2 + SAME ||
      line > last + NEAR / 2 - SAME ||
      fixed.every((other) => Math.abs(other - line) >= NEAR),
  );
  const all = [...kept, ...fixed.filter((line) => line > low - SAME && line < high + SAME)];
  all.sort((a, b) => a - b);
  return all.filter((line, i) => i === 0 || line - nth(all, i - 1) > SAME);
}

/** Sutherland–Hodgman: the part of a polygon on the kept side of one line of the grid. */
function clipHalf(polygon: readonly Pt[], axis: 0 | 1, at: number, keepAbove: boolean): Pt[] {
  const inside = (point: Pt): boolean =>
    keepAbove ? point[axis] >= at - SAME : point[axis] <= at + SAME;
  const result: Pt[] = [];
  for (let i = 0; i < polygon.length; i += 1) {
    const from = nth(polygon, i);
    const to = nth(polygon, (i + 1) % polygon.length);
    if (inside(from)) result.push(from);
    if (inside(from) === inside(to)) continue;
    const t = (at - from[axis]) / (to[axis] - from[axis]);
    const other = nth(from, 1 - axis) + t * (nth(to, 1 - axis) - nth(from, 1 - axis));
    result.push(axis === 0 ? [at, other] : [other, at]);
  }
  return result;
}

function clipToCell(polygon: readonly Pt[], cell: Rect): Pt[] {
  let result = clipHalf(polygon, 0, cell.u0, true);
  result = clipHalf(result, 0, cell.u1, false);
  result = clipHalf(result, 1, cell.v0, true);
  return clipHalf(result, 1, cell.v1, false);
}

/** The area of a polygon: positive when it runs counter-clockwise. */
export function signedArea(polygon: readonly Pt[]): number {
  let twice = 0;
  for (let i = 0; i < polygon.length; i += 1) {
    const [ax, ay] = nth(polygon, i);
    const [bx, by] = nth(polygon, (i + 1) % polygon.length);
    twice += ax * by - bx * ay;
  }
  return twice / 2;
}

function distinct(polygon: readonly Pt[]): Pt[] {
  return polygon.filter((point, i) => {
    const before = nth(polygon, (i + polygon.length - 1) % polygon.length);
    return Math.hypot(point[0] - before[0], point[1] - before[1]) > SAME;
  });
}

/**
 * Triangles of a simple polygon with holes inside it, each counter-clockwise; a polygon without
 * area gives none.
 */
export function triangulate(
  polygon: readonly Pt[],
  holes: readonly (readonly Pt[])[] = [],
): Tri2[] {
  const points = distinct(polygon);
  if (points.length < 3 || Math.abs(signedArea(points)) < SAME) return [];
  const inner = holes.map(distinct);
  const all = [...points, ...inner.flat()];
  const vectors = (ring: readonly Pt[]): Vector2[] => ring.map(([u, v]) => new Vector2(u, v));
  const tris = ShapeUtils.triangulateShape(vectors(points), inner.map(vectors)).map(
    ([ia, ib, ic]): Tri2 => ccw([nth(all, ia ?? 0), nth(all, ib ?? 0), nth(all, ic ?? 0)]),
  );
  return withoutFlat(tris);
}

const ccw = (tri: Tri2): Tri2 => (signedArea(tri) >= 0 ? tri : [tri[0], tri[2], tri[1]]);
const same = (a: Pt, b: Pt): boolean => Math.hypot(a[0] - b[0], a[1] - b[1]) <= SAME;
/** A triangle with less area than this, mm², is three points of one line. */
const FLAT = 1e-3;

/**
 * Three points of one line make a triangle without area here, but on a bent surface it would
 * stand across the skin. Such a triangle is taken out, and the triangle that shares its long edge
 * is cut in two at the middle point, so the neighbours still meet edge to edge.
 */
function withoutFlat(tris: readonly Tri2[]): Tri2[] {
  const result = [...tris];
  for (let guard = 0; guard < 4 * tris.length; guard += 1) {
    const at = result.findIndex((tri) => Math.abs(signedArea(tri)) < FLAT);
    if (at < 0) break;
    const [flat] = result.splice(at, 1);
    if (flat === undefined) break;
    const byLength = [0, 1, 2]
      .map((k) => [nth(flat, k), nth(flat, (k + 1) % 3), nth(flat, (k + 2) % 3)] as const)
      .sort(
        (p, q) =>
          Math.hypot(q[0][0] - q[1][0], q[0][1] - q[1][1]) -
          Math.hypot(p[0][0] - p[1][0], p[0][1] - p[1][1]),
      );
    const [a, b, middle] = nth(byLength, 0);
    if (same(a, middle) || same(b, middle)) continue;
    const partner = result.findIndex(
      (tri) => tri.some((point) => same(point, a)) && tri.some((point) => same(point, b)),
    );
    const apex = result[partner]?.find((point) => !same(point, a) && !same(point, b));
    if (apex === undefined) continue;
    result.splice(partner, 1, ccw([a, middle, apex]), ccw([middle, b, apex]));
  }
  return result;
}

type Where = 'outside' | 'inside' | { readonly corner: number };

function within(cell: Rect, box: Rect): boolean {
  return (
    cell.u0 >= box.u0 - SAME &&
    cell.u1 <= box.u1 + SAME &&
    cell.v0 >= box.v0 - SAME &&
    cell.v1 <= box.v1 + SAME
  );
}

/** Where a cell lies: the lines of the opening are lines of the grid, so it never straddles. */
function locate(cell: Rect, opening: Opening): Where {
  if (!within(cell, opening)) return 'outside';
  for (let index = 0; index < 4; index += 1) {
    const arc = nth(opening.corners, index);
    if (arc.length >= 2 && within(cell, cornerSquare(arc))) return { corner: index };
  }
  return 'inside';
}

/** The corner square without the opening (`outside`) or the opening's part of it. */
function cornerPiece(opening: Opening, index: number, side: 'outside' | 'inside'): Pt[] {
  const arc = nth(opening.corners, index);
  if (side === 'outside') return [cornerPoint(opening, index), ...arc];
  const from = nth(arc, 0);
  const to = nth(arc, arc.length - 1);
  return [[to[0], from[1]], ...arc];
}

/** What is left of a cell: the whole of it, nothing, or a polygon cut by a rounded corner. */
function cellShape(cell: Rect, region: GridRegion): Pt[] | 'whole' | null {
  let shape: Pt[] | 'whole' = 'whole';
  const cut = (opening: Opening, keep: 'outside' | 'inside'): boolean => {
    const where = locate(cell, opening);
    if (where === keep) return true;
    if (where === 'outside' || where === 'inside') return false;
    if (shape !== 'whole') throw new Error('two rounded corners meet in one cell of the grid');
    shape = clipToCell(cornerPiece(opening, where.corner, keep), cell);
    return true;
  };
  if (region.within !== undefined && !cut(region.within, 'inside')) return null;
  for (const hole of region.holes) if (!cut(hole, 'outside')) return null;
  return shape;
}

/** An arc point this close to a line of the grid is moved onto it: no sliver is left beside the line. */
const SETTLE = 0.05;

function settle(opening: Opening, us: readonly number[], vs: readonly number[]): Opening {
  const onto = (value: number, lines: readonly number[]): number =>
    lines.find((line) => Math.abs(line - value) < SETTLE) ?? value;
  const arc = (points: readonly Pt[]): Pt[] =>
    points.map(([u, v]): Pt => [onto(u, us), onto(v, vs)]);
  const [a, b, c, d] = opening.corners;
  return { ...opening, corners: [arc(a), arc(b), arc(c), arc(d)] };
}

/** Triangles of the grid with the holes cut out, counter-clockwise in the parameter plane. */
export function gridTriangles(given: GridRegion): Tri2[] {
  const openings = [...given.holes, ...(given.within === undefined ? [] : [given.within])];
  const us = gridLines(given.uLines, openings, 0);
  const vs = gridLines(given.vLines, openings, 1);
  const region: GridRegion = {
    ...given,
    holes: given.holes.map((hole) => settle(hole, us, vs)),
    ...(given.within === undefined ? {} : { within: settle(given.within, us, vs) }),
  };
  const result: Tri2[] = [];
  for (let i = 0; i < us.length - 1; i += 1) {
    for (let j = 0; j < vs.length - 1; j += 1) {
      const cell = { u0: nth(us, i), u1: nth(us, i + 1), v0: nth(vs, j), v1: nth(vs, j + 1) };
      const shape = cellShape(cell, region);
      if (shape === null) continue;
      const polygon: Pt[] =
        shape === 'whole'
          ? [
              [cell.u0, cell.v0],
              [cell.u1, cell.v0],
              [cell.u1, cell.v1],
              [cell.u0, cell.v1],
            ]
          : shape;
      result.push(...triangulate(polygon));
    }
  }
  return result;
}

/** A quarter of a circle of a rounded corner: from its end on the side `u = const` to the other. */
function quarter(centre: Pt, radius: number, index: number, pieces: number): Pt[] {
  if (radius <= 0) return [];
  // the angle of the end on the vertical side, then a quarter turn towards the horizontal side
  const start = [Math.PI, 0, 0, Math.PI][index] ?? 0;
  const turn = [1, -1, 1, -1][index] ?? 1;
  return Array.from({ length: pieces + 1 }, (_, k): Pt => {
    const angle = start + (turn * (Math.PI / 2) * k) / pieces;
    return [centre[0] + radius * Math.cos(angle), centre[1] + radius * Math.sin(angle)];
  });
}

/** A rounded rectangle as an opening; radii go round like the corners, from (u0, v0). */
export function roundedOpening(
  box: Rect,
  radii: readonly [number, number, number, number],
  pieces: number,
): Opening {
  const centre = (index: number, r: number): Pt => [
    index === 0 || index === 3 ? box.u0 + r : box.u1 - r,
    index < 2 ? box.v0 + r : box.v1 - r,
  ];
  const corner = (index: number): Pt[] => {
    const r = nth(radii, index);
    return quarter(centre(index, r), r, index, pieces);
  };
  return { ...box, corners: [corner(0), corner(1), corner(2), corner(3)] };
}

/** The outline of an opening as a closed polygon, counter-clockwise from the corner (u0, v0). */
export function openingOutline(opening: Opening): Pt[] {
  const result: Pt[] = [];
  for (let index = 0; index < 4; index += 1) {
    const arc = nth(opening.corners, index);
    if (arc.length < 2) {
      result.push(cornerPoint(opening, index));
      continue;
    }
    // corners 0 and 2 run from the vertical side, so going round they are already in order
    result.push(...(index % 2 === 0 ? arc : [...arc].reverse()));
  }
  return result;
}
