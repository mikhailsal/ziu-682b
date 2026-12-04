// The picking rules of the plan (section 7.4, ENG 17), written once. Both pick methods obey them:
// the identifier pass by what it draws, the ray by this filter.
//   1. a hidden part is not picked (it is not in the batch draw, nor in the ray test);
//   2. a translucent layer lets the click through, glazing included (a layer with transparency is
//      not pickable at all);
//   3. a part cut away by the section plane is not picked (the hit lies on the removed side);
//   4. the nearest remaining hit wins; in an exploded view the hit is on the displaced position,
//      because rays and passes use the instance matrices.
import type { Plane, Vector3 } from 'three';

export interface PickHit {
  partId: number;
  distance: number;
  point: Vector3;
  /** The part belongs to a layer with transparency. */
  ghost: boolean;
}

/** True when the point is on the side of the plane that the section keeps. */
export function onKeptSide(plane: Plane | null, point: Vector3): boolean {
  return plane === null || plane.distanceToPoint(point) >= 0;
}

/** The first hit that the rules accept, or null. */
export function firstPick(hits: readonly PickHit[], section: Plane | null): PickHit | null {
  let best: PickHit | null = null;
  for (const hit of hits) {
    if (hit.ghost || !onKeptSide(section, hit.point)) continue;
    if (best === null || hit.distance < best.distance) best = hit;
  }
  return best;
}
