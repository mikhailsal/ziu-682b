import { describe, expect, it } from 'vitest';
import {
  Matrix4,
  MeshBasicMaterial,
  PerspectiveCamera,
  Plane,
  Raycaster,
  Vector2,
  Vector3,
} from 'three';
import { PartBatch } from './batch';
import { buildBvh, rayPick } from './bvhPick';
import type { RayTarget } from './bvhPick';
import { assignOpaque } from './layers';
import { boxShape } from '../probe/geometry';

function setup(): { camera: PerspectiveCamera; batch: PartBatch; targets: RayTarget[] } {
  const camera = new PerspectiveCamera(30, 4 / 3, 0.05, 100);
  camera.position.set(0, 0, 6);
  camera.lookAt(0, 0, 0);
  camera.updateMatrixWorld();
  const move = (x: number, z: number): Matrix4 => new Matrix4().makeTranslation(x, 0, z);
  const batch = new PartBatch(
    1,
    [
      { geometry: boxShape(0.8, 0.8, 0.8), matrix: move(-1, 0) },
      { geometry: boxShape(0.8, 0.8, 0.8), matrix: move(1, 0) },
      { geometry: boxShape(3, 1, 0.2), matrix: move(0, -1.5) },
    ],
    new MeshBasicMaterial(),
  );
  assignOpaque(batch.mesh, false);
  batch.mesh.updateMatrixWorld(true);
  buildBvh(batch.mesh);
  const targets: RayTarget[] = [
    {
      object: batch.mesh,
      ghost: false,
      partOf: (hit) => (hit.batchId === undefined ? undefined : batch.idOf(hit.batchId)),
    },
  ];
  return { camera, batch, targets };
}

describe('ray picking on a batch', () => {
  it('finds the part under the point, in a channel other than the default', () => {
    const { camera, targets } = setup();
    const raycaster = new Raycaster();
    const [x, y] = [new Vector3(-1, 0, 0.4).project(camera).x, 0];
    expect(rayPick(raycaster, new Vector2(x, y), camera, targets, null)?.partId).toBe(1);
  });

  it('does not pick a hidden part, the part behind it is picked', () => {
    const { camera, batch, targets } = setup();
    batch.setVisible(1, false);
    const x = new Vector3(-1, 0, 0.4).project(camera).x;
    expect(rayPick(new Raycaster(), new Vector2(x, 0), camera, targets, null)?.partId).toBe(3);
  });

  it('does not pick a part cut off by the section plane', () => {
    const { camera, targets } = setup();
    const keepBack = new Plane(new Vector3(0, 0, -1), -0.75);
    const x = new Vector3(-1, 0, 0.4).project(camera).x;
    expect(rayPick(new Raycaster(), new Vector2(x, 0), camera, targets, keepBack)?.partId).toBe(3);
  });
});
