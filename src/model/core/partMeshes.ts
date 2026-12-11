// The meshes of one part while it is being built: one per named surface, each with its material.
import { Matrix4 } from 'three';
import type { MaterialId, PartGeometry } from './builtPart';
import { MeshBuilder } from './meshBuilder';

export class PartMeshes {
  private readonly meshes = new Map<string, { mesh: MeshBuilder; material: MaterialId }>();

  /** The mesh of a named surface; the first call fixes its material. */
  mesh(surface: string, material: MaterialId): MeshBuilder {
    const found = this.meshes.get(surface);
    if (found !== undefined) {
      if (found.material !== material) throw new Error(`surface ${surface}: two materials`);
      return found.mesh;
    }
    const mesh = new MeshBuilder();
    this.meshes.set(surface, { mesh, material });
    return mesh;
  }

  /** The geometry of every surface that got a triangle, in the frame of the vehicle. */
  build(): PartGeometry[] {
    return [...this.meshes]
      .filter(([, { mesh }]) => mesh.triangleCount > 0)
      .map(([surface, { mesh, material }]) => ({
        geometry: mesh.build(),
        material,
        matrix: new Matrix4(),
        surface,
      }));
  }
}
