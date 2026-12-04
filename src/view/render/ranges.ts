// Fallback of the batching: the geometry of a layer merged into one mesh with a table of index
// ranges per part (plan, section 7.5; second concession of ENG 18). A part keeps its visibility,
// highlight colour and pick id through the table: visibility rebuilds the index buffer without the
// hidden ranges, the highlight writes a vertex colour range, the id is a vertex attribute.
import { BufferAttribute, BufferGeometry, Color, Mesh } from 'three';
import type { Material } from 'three';

export interface RangePart {
  id: number;
  geometry: BufferGeometry;
}

export interface PartRange {
  id: number;
  vertexStart: number;
  vertexCount: number;
  indexStart: number;
  indexCount: number;
}

interface Run {
  /** First index of the run in the rebuilt index buffer. */
  start: number;
  count: number;
  id: number;
}

/**
 * Merged geometry of a layer with a table of ranges. The material must use vertex colours
 * (the constructor switches `vertexColors` on). Limits: a change of visibility rewrites the whole
 * index buffer; a BVH built for the merged geometry is stale after it, so rays on this mesh go
 * through three's plain (slow) raycast unless the tree is rebuilt.
 */
export class MergedLayer {
  readonly mesh: Mesh;
  readonly ranges: readonly PartRange[];
  private readonly hidden = new Set<number>();
  private readonly byId = new Map<number, PartRange>();
  private runs: Run[] = [];
  private dirty = true;

  constructor(parts: readonly RangePart[], material: Material) {
    let vertices = 0;
    let indices = 0;
    for (const part of parts) {
      vertices += part.geometry.getAttribute('position').count;
      indices += part.geometry.index?.count ?? 0;
    }
    const position = new Float32Array(vertices * 3);
    const normal = new Float32Array(vertices * 3);
    const color = new Float32Array(vertices * 3).fill(1);
    const partId = new Float32Array(vertices);
    const index = new Uint32Array(indices);
    const ranges: PartRange[] = [];
    let vertexAt = 0;
    let indexAt = 0;
    for (const part of parts) {
      const source = part.geometry;
      const count = source.getAttribute('position').count;
      const sourceIndex = source.index;
      if (sourceIndex === null) throw new Error('MergedLayer needs indexed geometries');
      position.set(source.getAttribute('position').array, vertexAt * 3);
      normal.set(source.getAttribute('normal').array, vertexAt * 3);
      partId.fill(part.id, vertexAt, vertexAt + count);
      for (let i = 0; i < sourceIndex.count; i += 1)
        index[indexAt + i] = sourceIndex.getX(i) + vertexAt;
      ranges.push({
        id: part.id,
        vertexStart: vertexAt,
        vertexCount: count,
        indexStart: indexAt,
        indexCount: sourceIndex.count,
      });
      vertexAt += count;
      indexAt += sourceIndex.count;
    }
    this.ranges = ranges;
    for (const range of ranges) this.byId.set(range.id, range);
    const geometry = new BufferGeometry();
    geometry.setAttribute('position', new BufferAttribute(position, 3));
    geometry.setAttribute('normal', new BufferAttribute(normal, 3));
    geometry.setAttribute('color', new BufferAttribute(color, 3));
    geometry.setAttribute('aPartId', new BufferAttribute(partId, 1));
    geometry.setIndex(new BufferAttribute(index, 1));
    (material as { vertexColors: boolean }).vertexColors = true;
    this.mesh = new Mesh(geometry, material);
    this.flush();
  }

  private rangeOf(id: number): PartRange {
    const range = this.byId.get(id);
    if (range === undefined) throw new RangeError(`part ${String(id)} is not in this layer`);
    return range;
  }

  setVisible(id: number, visible: boolean): void {
    this.rangeOf(id);
    if (visible === !this.hidden.has(id)) return;
    if (visible) this.hidden.delete(id);
    else this.hidden.add(id);
    this.dirty = true;
  }

  isVisible(id: number): boolean {
    this.rangeOf(id);
    return !this.hidden.has(id);
  }

  /** Highlight colour of a part (a multiplier of the material colour); null restores white. */
  setHighlight(id: number, color: Color | null): void {
    const range = this.rangeOf(id);
    const attribute = this.mesh.geometry.getAttribute('color') as BufferAttribute;
    const c = color ?? new Color(1, 1, 1);
    for (let v = range.vertexStart; v < range.vertexStart + range.vertexCount; v += 1) {
      attribute.setXYZ(v, c.r, c.g, c.b);
    }
    attribute.needsUpdate = true;
  }

  /** Rebuilds the index buffer without the hidden parts; call before drawing after changes. */
  flush(): void {
    if (!this.dirty) return;
    const index = this.mesh.geometry.getIndex();
    if (index === null) throw new Error('merged geometry lost its index');
    const target = index.array as Uint32Array;
    // the full table lives in the first copy of the ranges; compacting needs the source order
    const source = this.sourceIndex();
    const runs: Run[] = [];
    let at = 0;
    for (const range of this.ranges) {
      if (this.hidden.has(range.id)) continue;
      target.set(source.subarray(range.indexStart, range.indexStart + range.indexCount), at);
      runs.push({ start: at, count: range.indexCount, id: range.id });
      at += range.indexCount;
    }
    this.runs = runs;
    this.mesh.geometry.setDrawRange(0, at);
    index.needsUpdate = true;
    this.dirty = false;
  }

  private sourceCopy: Uint32Array | null = null;

  private sourceIndex(): Uint32Array {
    if (this.sourceCopy === null) {
      const array = this.mesh.geometry.getIndex()?.array as Uint32Array;
      this.sourceCopy = array.slice();
    }
    return this.sourceCopy;
  }

  /** The part that owns a triangle of the rebuilt index (the `faceIndex` of a ray hit). */
  partAtFace(faceIndex: number): number | undefined {
    const at = faceIndex * 3;
    let low = 0;
    let high = this.runs.length - 1;
    while (low <= high) {
      const middle = (low + high) >> 1;
      const run = this.runs[middle];
      if (run === undefined) return undefined;
      if (at < run.start) high = middle - 1;
      else if (at >= run.start + run.count) low = middle + 1;
      else return run.id;
    }
    return undefined;
  }

  /** Triangles drawn now (hidden parts left out). */
  get drawnTriangles(): number {
    return this.runs.reduce((sum, run) => sum + run.count / 3, 0);
  }

  dispose(): void {
    this.mesh.geometry.dispose();
  }
}
