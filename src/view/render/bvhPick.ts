// Ray picking with three-mesh-bvh (plan, section 7.4). A ray goes through a BVH of every mesh and
// of every geometry of a BatchedMesh; the rules of pickRules.ts then decide which hit counts.
import { BatchedMesh, Mesh as MeshClass } from 'three';
import type { Camera, Intersection, Mesh, Plane, Raycaster, Vector2 } from 'three';
import {
  acceleratedRaycast,
  computeBatchedBoundsTree,
  disposeBatchedBoundsTree,
  estimateMemoryInBytes,
  MeshBVH,
} from 'three-mesh-bvh';
import { firstPick } from './pickRules';
import type { PickHit } from './pickRules';

/** An object a ray may hit, with the part it stands for. */
export interface RayTarget {
  object: Mesh | BatchedMesh;
  /** The layer has transparency: its parts let the click through. */
  ghost: boolean;
  /** The part id of a hit on this object. */
  partOf: (hit: Intersection) => number | undefined;
}

// three-mesh-bvh reaches the BVH of a batched part through the plain Mesh raycast, so the library
// asks for this patch of the prototype (its README); it changes nothing for meshes without a tree.
MeshClass.prototype.raycast = acceleratedRaycast;

/** Builds the BVH of the object and makes its raycast use it; returns the memory of the trees. */
export function buildBvh(object: Mesh | BatchedMesh): number {
  object.raycast = acceleratedRaycast;
  if (object instanceof BatchedMesh) {
    BatchedMesh.prototype.computeBoundsTree = computeBatchedBoundsTree;
    BatchedMesh.prototype.disposeBoundsTree = disposeBatchedBoundsTree;
    object.computeBoundsTree();
    return (object.boundsTrees ?? []).reduce(
      (sum, tree) => sum + (tree === null ? 0 : estimateMemoryInBytes(tree)),
      0,
    );
  }
  // indirect: the index buffer stays as it is, so a table of index ranges keeps its meaning
  const tree = new MeshBVH(object.geometry, { indirect: true });
  object.geometry.boundsTree = tree;
  return estimateMemoryInBytes(tree);
}

export interface RayResult {
  partId: number;
  distance: number;
}

/**
 * The part under a point of the screen, or null.
 * @param ndc the point in normalised device coordinates (-1..1)
 * @param section the section plane (the kept side has a non-negative distance), if any
 */
export function rayPick(
  raycaster: Raycaster,
  ndc: Vector2,
  camera: Camera,
  targets: readonly RayTarget[],
  section: Plane | null,
): RayResult | null {
  raycaster.setFromCamera(ndc, camera);
  raycaster.layers.enableAll();
  raycaster.firstHitOnly = false;
  const hits: PickHit[] = [];
  for (const target of targets) {
    if (!target.object.visible) continue;
    const found = raycaster.intersectObject(target.object, false);
    for (const hit of found) {
      const partId = target.partOf(hit);
      if (partId === undefined) continue;
      hits.push({ partId, distance: hit.distance, point: hit.point, ghost: target.ghost });
    }
  }
  const best = firstPick(hits, section);
  return best === null ? null : { partId: best.partId, distance: best.distance };
}
