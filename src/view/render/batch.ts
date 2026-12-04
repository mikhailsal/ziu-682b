// Static geometry of one layer and material in one BatchedMesh. Every part is an instance with its
// own visibility, its own highlight colour and its own pick identifier (CEO 10, ENG 16).
import { BatchedMesh, Color, Matrix4 } from 'three';
import type { BufferGeometry, Material, Texture } from 'three';
import { geometryBytes, textureBytes } from './memory';

export interface BatchPart {
  /** Parts that share one geometry object share its vertices in the batch (instancing of shapes). */
  geometry: BufferGeometry;
  /** Placement of the part in the batch; identity when omitted. */
  matrix?: Matrix4;
}

const WHITE = new Color(1, 1, 1);

/**
 * One BatchedMesh with a part per instance. Part ids are consecutive from `firstId`, so the
 * identifier pass adds the instance index to the base id kept in `mesh.userData.pickBase`.
 *
 * Limits met in the probe (task K.1): all geometries share one set of attributes; an instance
 * hidden with `setVisible` is left out of the draw (and out of rays and the identifier pass), but
 * its triangles stay in memory; one draw call needs WEBGL_multi_draw, without it three draws every
 * visible instance separately.
 */
export class PartBatch {
  readonly mesh: BatchedMesh;
  readonly firstId: number;
  readonly count: number;

  constructor(firstId: number, parts: readonly BatchPart[], material: Material) {
    let vertices = 0;
    let indices = 0;
    for (const geometry of new Set(parts.map((part) => part.geometry))) {
      vertices += geometry.getAttribute('position').count;
      indices += geometry.index?.count ?? 0;
    }
    this.mesh = new BatchedMesh(
      Math.max(1, parts.length),
      Math.max(1, vertices),
      indices,
      material,
    );
    this.firstId = firstId;
    this.count = parts.length;
    const geometryIds = new Map<BufferGeometry, number>();
    for (const part of parts) {
      let geometryId = geometryIds.get(part.geometry);
      if (geometryId === undefined) {
        geometryId = this.mesh.addGeometry(part.geometry);
        geometryIds.set(part.geometry, geometryId);
      }
      const instance = this.mesh.addInstance(geometryId);
      this.mesh.setMatrixAt(instance, part.matrix ?? new Matrix4());
    }
    this.mesh.userData.pickBase = firstId;
  }

  /** The instance index of a part id, or undefined when the id belongs to another batch. */
  instanceOf(id: number): number | undefined {
    const instance = id - this.firstId;
    return instance >= 0 && instance < this.count ? instance : undefined;
  }

  /** The part id of an instance index (the `batchId` of a ray hit). */
  idOf(instance: number): number {
    return this.firstId + instance;
  }

  setVisible(id: number, visible: boolean): void {
    const instance = this.instanceOf(id);
    if (instance === undefined) throw new RangeError(`part ${String(id)} is not in this batch`);
    this.mesh.setVisibleAt(instance, visible);
  }

  isVisible(id: number): boolean {
    const instance = this.instanceOf(id);
    return instance !== undefined && this.mesh.getVisibleAt(instance);
  }

  /** Highlight colour of a part: a multiplier of the material colour; null restores white. */
  setHighlight(id: number, color: Color | null): void {
    const instance = this.instanceOf(id);
    if (instance === undefined) throw new RangeError(`part ${String(id)} is not in this batch`);
    this.mesh.setColorAt(instance, color ?? WHITE);
  }

  getHighlight(id: number, target: Color): Color {
    const instance = this.instanceOf(id);
    if (instance === undefined) throw new RangeError(`part ${String(id)} is not in this batch`);
    return this.mesh.getColorAt(instance, target);
  }

  /** Moves a part inside the batch (an exploded view of static parts, a part set aside). */
  setMatrix(id: number, matrix: Matrix4): void {
    const instance = this.instanceOf(id);
    if (instance === undefined) throw new RangeError(`part ${String(id)} is not in this batch`);
    this.mesh.setMatrixAt(instance, matrix);
  }

  /** Bytes of the shared vertex and index buffers plus the matrix, colour and indirect textures. */
  memoryBytes(): number {
    const textures = this.mesh as unknown as Record<string, Texture | null | undefined>;
    const names = ['_matricesTexture', '_indirectTexture', '_colorsTexture'];
    return names.reduce(
      (sum, name) => sum + textureBytes(textures[name]),
      geometryBytes(this.mesh.geometry),
    );
  }

  dispose(): void {
    this.mesh.dispose();
  }
}
