// A sheet with thickness built over triangles of a parameter plane: the outer face, the inner
// face and the rim along every free edge, so the sheet is a closed body and a section can cap it
// (plan, section 7.4). Holes of the triangulation get their rims the same way.
import type { Pt } from './curve';
import type { Tri2 } from './holedGrid';
import type { MeshBuilder, Vec3 } from './meshBuilder';

export interface SheetMap {
  /** A point of the outer face for a point of the parameter plane, millimetres. */
  outer(point: Pt): Vec3;
  /** The point of the inner face under it. */
  inner(point: Pt): Vec3;
  /**
   * Whether a triangle that is counter-clockwise in the parameter plane is seen counter-clockwise
   * from outside once mapped.
   */
  readonly outwardIsCcw: boolean;
}

export interface SheetSinks {
  /** The mesh of the outer face of a triangle: a sheet may be painted in several colours. */
  outer(tri: Tri2): MeshBuilder;
  inner: MeshBuilder;
  rim: MeshBuilder;
}

const key = ([u, v]: Pt): string => `${String(Math.round(u * 1e4))},${String(Math.round(v * 1e4))}`;

/** Adds the sheet to the meshes; returns the number of free edges that got a rim. */
export function addSheet(tris: readonly Tri2[], map: SheetMap, sinks: SheetSinks): number {
  const directed = new Map<string, readonly [Pt, Pt]>();
  for (const tri of tris) {
    const [a, b, c] = tri;
    const mesh = sinks.outer(tri);
    if (map.outwardIsCcw) {
      mesh.triangle(map.outer(a), map.outer(b), map.outer(c));
      sinks.inner.triangle(map.inner(a), map.inner(c), map.inner(b));
    } else {
      mesh.triangle(map.outer(a), map.outer(c), map.outer(b));
      sinks.inner.triangle(map.inner(a), map.inner(b), map.inner(c));
    }
    for (const [from, to] of [
      [a, b],
      [b, c],
      [c, a],
    ] as const) {
      directed.set(`${key(from)}>${key(to)}`, [from, to]);
    }
  }
  let free = 0;
  for (const [name, [from, to]] of directed) {
    const [first, second] = name.split('>');
    if (directed.has(`${second ?? ''}>${first ?? ''}`)) continue;
    free += 1;
    const corners = [map.outer(from), map.inner(from), map.inner(to), map.outer(to)] as const;
    if (map.outwardIsCcw) sinks.rim.quad(corners[0], corners[1], corners[2], corners[3]);
    else sinks.rim.quad(corners[3], corners[2], corners[1], corners[0]);
  }
  return free;
}
