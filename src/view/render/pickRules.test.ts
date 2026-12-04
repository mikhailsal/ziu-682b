import { Plane, Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import { firstPick, onKeptSide } from './pickRules';
import type { PickHit } from './pickRules';

function hit(partId: number, distance: number, z: number, ghost = false): PickHit {
  return { partId, distance, point: new Vector3(0, 0, z), ghost };
}

describe('picking rules', () => {
  it('takes the nearest hit', () => {
    expect(firstPick([hit(1, 5, 0), hit(2, 3, 0), hit(3, 9, 0)], null)?.partId).toBe(2);
  });

  it('lets a click through a translucent layer, glazing included', () => {
    expect(firstPick([hit(1, 2, 0, true), hit(2, 6, 0)], null)?.partId).toBe(2);
    expect(firstPick([hit(1, 2, 0, true)], null)).toBeNull();
  });

  it('does not pick a part cut away by the section plane', () => {
    // the plane keeps z >= 0; the nearest hit lies at z = -1 and is cut away
    const keep = new Plane(new Vector3(0, 0, 1), 0);
    expect(firstPick([hit(1, 2, -1), hit(2, 4, 1)], keep)?.partId).toBe(2);
    expect(firstPick([hit(1, 2, -1)], keep)).toBeNull();
    expect(onKeptSide(keep, new Vector3(0, 0, 0))).toBe(true);
    expect(onKeptSide(null, new Vector3(0, 0, -5))).toBe(true);
  });

  it('answers null for no hits', () => {
    expect(firstPick([], null)).toBeNull();
  });
});
