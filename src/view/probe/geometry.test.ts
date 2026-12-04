import { describe, expect, it } from 'vitest';
import {
  boxShape,
  closedTube,
  cylinderShape,
  signedVolume,
  sphereShape,
  triangleCount,
} from './geometry';

describe('probe shapes', () => {
  it('has the same attributes for every shape, so they can share a batch', () => {
    for (const shape of [
      boxShape(1, 1, 1),
      cylinderShape(1, 1, 8),
      sphereShape(1, 8),
      closedTube(1, 0.8, 2, 8),
    ]) {
      expect(Object.keys(shape.attributes).sort()).toEqual(['normal', 'position', 'uv']);
    }
  });

  it('builds a tube as a closed body: its volume is the wall, facing outward', () => {
    const segments = 64;
    const tube = closedTube(0.3, 0.22, 2, segments);
    const wall = Math.PI * (0.3 ** 2 - 0.22 ** 2) * 2;
    // a polygon of 64 sides is slightly smaller than the circle
    expect(signedVolume(tube)).toBeGreaterThan(wall * 0.99);
    expect(signedVolume(tube)).toBeLessThan(wall * 1.001);
    expect(triangleCount(tube)).toBe(8 * segments);
  });

  it('builds a sheet with thickness as a closed box', () => {
    const sheet = boxShape(2, 0.005, 1);
    expect(signedVolume(sheet)).toBeCloseTo(2 * 0.005 * 1, 6);
    expect(triangleCount(sheet)).toBe(12);
  });
});
