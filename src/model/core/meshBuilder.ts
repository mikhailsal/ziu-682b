// Collects triangles of one surface into an indexed geometry. Part modules work in millimetres,
// as the sources do; the geometry comes out in metres (plan, section 7.1).
import { BufferGeometry, Float32BufferAttribute } from 'three';

/** Positions closer than this are one vertex: a thousandth of a millimetre. */
const WELD_MM = 0.001;

export type Vec3 = readonly [number, number, number];

export class MeshBuilder {
  private readonly known = new Map<string, number>();
  private readonly positions: number[] = [];
  private readonly indices: number[] = [];

  /** Keep the same indexed mesh but give the next faces their own normals at a sharp edge. */
  startSurface(): void {
    this.known.clear();
  }

  /** A vertex in millimetres; equal positions share one vertex, so neighbours shade as one surface. */
  vertex(point: Vec3): number {
    const snapped = point.map((value) => Math.round(value / WELD_MM));
    const key = snapped.join(',');
    const found = this.known.get(key);
    if (found !== undefined) return found;
    const index = this.positions.length / 3;
    this.positions.push(...snapped.map((value) => (value * WELD_MM) / 1000));
    this.known.set(key, index);
    return index;
  }

  /** A triangle seen counter-clockwise from outside; a collapsed one is dropped. */
  triangle(a: Vec3, b: Vec3, c: Vec3): void {
    const ia = this.vertex(a);
    const ib = this.vertex(b);
    const ic = this.vertex(c);
    if (ia === ib || ib === ic || ic === ia) return;
    this.indices.push(ia, ib, ic);
  }

  /** A quadrilateral seen counter-clockwise from outside, split along the diagonal from `a` to `c`. */
  quad(a: Vec3, b: Vec3, c: Vec3, d: Vec3): void {
    this.triangle(a, b, c);
    this.triangle(a, c, d);
  }

  get triangleCount(): number {
    return this.indices.length / 3;
  }

  build(): BufferGeometry {
    const geometry = new BufferGeometry();
    geometry.setAttribute('position', new Float32BufferAttribute(this.positions, 3));
    geometry.setIndex(this.indices);
    geometry.computeVertexNormals();
    return geometry;
  }
}
