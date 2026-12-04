// The reference surface of the body (plan, section 12.4): the accepted smooth shell kept as a
// solid to measure distances to. The skin, the glazing and the outer frame tubes of the finished
// body are held to it within the tolerance of their level of quality.
import { BufferGeometry, Float32BufferAttribute, Vector3 } from 'three';
import { MeshBVH } from 'three-mesh-bvh';
import type { BuiltPart } from '../core/builtPart';
import type { Vec3 } from '../core/meshBuilder';

function merged(part: BuiltPart): BufferGeometry {
  const positions: number[] = [];
  const indices: number[] = [];
  const corner = new Vector3();
  for (const piece of part.fixed) {
    const position = piece.geometry.getAttribute('position');
    const index = piece.geometry.getIndex();
    if (index === null) throw new Error(`part ${part.id}: geometry without an index`);
    const offset = positions.length / 3;
    for (let i = 0; i < position.count; i += 1) {
      corner.fromBufferAttribute(position, i).applyMatrix4(piece.matrix);
      positions.push(corner.x, corner.y, corner.z);
    }
    for (let i = 0; i < index.count; i += 1) indices.push(offset + index.getX(i));
  }
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new Float32BufferAttribute(positions, 3));
  geometry.setIndex(indices);
  return geometry;
}

export class ReferenceSurface {
  private readonly bvh: MeshBVH;
  private readonly probe = new Vector3();

  constructor(part: BuiltPart) {
    this.bvh = new MeshBVH(merged(part));
  }

  /** Distance from a point to the surface; both in millimetres of the vehicle frame. */
  distanceMm(point: Vec3): number {
    this.probe.set(point[0] / 1000, point[1] / 1000, point[2] / 1000);
    const hit = this.bvh.closestPointToPoint(this.probe);
    if (hit === null) throw new Error('the reference surface is empty');
    return hit.distance * 1000;
  }
}
