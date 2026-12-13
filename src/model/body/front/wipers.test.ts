import { Triangle, Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import { openEdges, partTriangles, section } from '../../checks/form';
import { QUALITY_LEVELS } from '../../core/builtPart';
import { buildFrontMask } from './mask';
import { buildWipers } from './wipers';
import { buildWindscreen } from './windscreen';

describe('external parked wipers', () => {
  for (const quality of QUALITY_LEVELS) {
    it(`makes closed surfaces at ${quality} quality`, () => {
      const part = buildWipers(quality);
      const triangles = partTriangles(part);
      expect(part.id).toBe('cab.wipers');
      expect(openEdges(triangles)).toBe(0);
      const surfaces = new Set(triangles.map((triangle) => triangle.surface));
      for (const name of ['blade-rubber', 'blade-frame', 'pantograph-arms', 'spindle'])
        expect(surfaces.has(name)).toBe(true);
      if (quality === 'mobile') expect(triangles.length).toBeLessThanOrEqual(350);
    });

    it(`clears the moulding across both beads at ${quality} quality`, () => {
      const links = partTriangles(buildWipers(quality)).filter(
        (t) => t.surface === 'pantograph-arms' || t.surface === 'arm-sleeve',
      );
      const moulding = partTriangles(buildFrontMask(quality)).filter(
        (t) => t.surface === 'moulding' || t.surface === 'rail-fixings',
      );
      for (const y of [1411, 1428, 1447]) {
        const bead = section(moulding, 'y', y);
        const points = section(links, 'y', y).flat();
        expect(points.length).toBeGreaterThan(0);
        const clearance = points.map(([x, , z]) => {
          const front = bead.flatMap(([[a, , u], [b, , v]]) => {
            if (u === v || (z - u) * (z - v) > 0) return [];
            return [a + ((b - a) * (z - u)) / (v - u)];
          });
          if (!front.length) throw new Error('No bead behind wiper');
          return x - Math.max(...front);
        });
        expect(Math.min(...clearance)).toBeGreaterThan(2);
      }
    });

    it(`keeps the rubber against the rendered glass at ${quality} quality`, () => {
      const blades = partTriangles(buildWipers(quality)).filter(
        (tri) => tri.surface === 'blade-rubber',
      );
      const glass = partTriangles(buildWindscreen(quality))
        .filter((tri) => tri.surface === 'glass')
        .map(
          ({ points: [a, b, c] }) =>
            new Triangle(new Vector3(...a), new Vector3(...b), new Vector3(...c)),
        );
      const target = new Vector3();
      const distances = blades
        .flatMap(({ points }) => points)
        .map((p) => {
          const point = new Vector3(...p);
          return Math.min(
            ...glass.map((face) => face.closestPointToPoint(point, target).distanceTo(point)),
          );
        });
      expect(Math.max(...distances)).toBeLessThan(7.2);
      expect(distances.filter((distance) => distance < 0.1).length).toBeGreaterThan(
        distances.length / 4,
      );
    });
  }
});
