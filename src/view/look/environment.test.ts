import { Euler, Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import { SUN_DIRECTION, skyTurn } from './environment';

const azimuth = (v: Vector3) => Math.atan2(v.z, v.x);

describe('the turn of the sky', () => {
  it('is nothing for the sun of the stand', () => {
    expect(skyTurn(SUN_DIRECTION)).toBe(0);
  });

  it('carries the painted sun over the asked direction and keeps its height', () => {
    for (const degrees of [-170, -90, -20, 0, 31, 58, 90, 135, 180]) {
      const angle = (degrees * Math.PI) / 180;
      const asked = new Vector3(Math.cos(angle), 0.4, Math.sin(angle));
      // The renderer samples the map along the world direction turned back by the Euler angle,
      // so the painted sun is seen where the same turn carries it.
      const seen = SUN_DIRECTION.clone().applyEuler(new Euler(0, skyTurn(asked), 0));
      const gap = azimuth(seen) - azimuth(asked);
      expect(Math.abs(Math.sin(gap)), String(degrees)).toBeLessThan(1e-9);
      expect(Math.cos(gap), String(degrees)).toBeGreaterThan(0);
      expect(seen.y).toBeCloseTo(SUN_DIRECTION.y, 12);
    }
  });
});
