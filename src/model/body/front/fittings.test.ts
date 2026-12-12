import { describe, expect, it } from 'vitest';
import { frontEnd } from '../../../data/index';
import { openEdges, partTriangles, type Tri } from '../../checks/form';
import { QUALITY_LEVELS } from '../../core/builtPart';
import type { Vec3 } from '../../core/meshBuilder';
import { add, cross } from '../../core/sweep';
import { buildHeadlamps } from './headlamps';
import { buildMarkerLamps } from './lamps';
import { buildMirrors } from './mirrors';
import { FrontSurface } from './surface';

const side = (tri: Tri): boolean => tri.points.every((point) => point[2] > 0);

const surfaces = (tris: readonly Tri[], name: string): Vec3[] =>
  tris.filter((tri) => tri.surface === name && side(tri)).flatMap((tri) => [...tri.points]);

function volume(tris: readonly Tri[]): number {
  const origin = tris[0]?.points[0] ?? [0, 0, 0];
  return tris.reduce((sum, tri) => {
    const [a, b, c] = tri.points;
    const u = add(a, origin, -1);
    const [x, y, z] = cross(add(b, origin, -1), add(c, origin, -1));
    return sum + (u[0] * x + u[1] * y + u[2] * z) / 6;
  }, 0);
}

describe.each(QUALITY_LEVELS)('оптика и крепления лобовых приборов, уровень %s', (quality) => {
  const headlamps = buildHeadlamps(quality);
  const lamps = buildMarkerLamps(quality);
  const mirrors = buildMirrors(quality);

  it('обе стороны каждой детали замкнуты и нормали смотрят наружу', () => {
    for (const part of [headlamps, lamps, mirrors]) {
      for (const piece of part.fixed) {
        const tris = partTriangles({ ...part, fixed: [piece] });
        const tag = `${part.id} ${piece.surface ?? ''}`;
        for (const half of [tris.filter(side), tris.filter((tri) => !side(tri))]) {
          expect(half.length, tag).toBeGreaterThan(0);
          expect(openEdges(half), tag).toBe(0);
          expect(volume(half), tag).toBeGreaterThan(0);
        }
      }
    }
  });

  it('рассеиватель фары закрывает чашу отражателя и выступает над его краем', () => {
    const tris = partTriangles(headlamps);
    const lens = surfaces(tris, 'lens');
    const reflector = surfaces(tris, 'reflector');
    const rim = surfaces(tris, 'rim');
    const front = (points: readonly Vec3[]): number => Math.max(...points.map((point) => point[0]));
    expect(headlamps.fixed.find((piece) => piece.surface === 'lens')?.material).toBe('lamp-glass');
    expect(front(lens) - front(rim)).toBeGreaterThan(4);
    expect(front(lens) - front(reflector)).toBeGreaterThan(11);
    expect(front(reflector) - Math.min(...reflector.map((point) => point[0]))).toBeGreaterThan(50);
  });

  it('наружная секция подфарника темнее внутренней с обеих сторон', () => {
    const tris = partTriangles(lamps);
    const { y } = frontEnd.lamps.side;
    for (const sign of [-1, 1]) {
      const section = (name: string) =>
        tris
          .filter((t) => t.surface === name)
          .flatMap((t) => t.points)
          .filter((p) => p[2] * sign > 0 && p[1] >= y[0] && p[1] <= y[1])
          .map((p) => sign * p[2]);
      const outer = section('turn-prisms');
      const inner = section('prisms');
      expect(outer.length).toBeGreaterThan(0);
      expect(inner.length).toBeGreaterThan(0);
      expect(Math.min(...outer)).toBeGreaterThan(Math.max(...inner));
    }
  });

  it('зеркальная сторона смотрит к водителю, а U-образная трубка выходит из хомута выше оси головки', () => {
    const tris = partTriangles(mirrors);
    const glass = surfaces(tris, 'glass');
    const pivot = surfaces(tris, 'pivot');
    const bracket = surfaces(tris, 'bracket');
    const mount = surfaces(tris, 'mount');
    const centreY = frontEnd.mirror.centreY;
    expect(Math.max(...glass.map((point) => point[0]))).toBeLessThan(
      Math.min(...pivot.map((point) => point[0])),
    );
    expect(Math.max(...bracket.map((point) => point[1]))).toBeGreaterThan(centreY + 80);
    expect(Math.min(...mount.map((point) => point[1]))).toBeGreaterThan(centreY + 60);
    expect(Math.min(...bracket.map((point) => point[1]))).toBeLessThan(centreY - 60);
  });
});

describe.each(QUALITY_LEVELS)('крепления и рассеиватели фонарей, уровень %s', (quality) => {
  const lamps = buildMarkerLamps(quality);
  it('повторители янтарные, а винты лежат в плечах всех шести рассеивателей', () => {
    const tris = partTriangles(lamps);
    const lens = surfaces(tris, 'lens');
    const repeater = surfaces(tris, 'repeater-lens');
    const screws = [...surfaces(tris, 'screws'), ...surfaces(tris, 'marker-screws')];
    const finishes = new Map(lamps.fixed.map((piece) => [piece.surface, piece.material]));
    expect(finishes.get('lens')).toBe('lamp-glass');
    expect(finishes.get('marker-lens')).toBe('lamp-glass');
    expect(finishes.get('repeater-lens')).toBe('lamp-amber');
    for (const { y } of [frontEnd.lamps.side, frontEnd.lamps.marker, frontEnd.lamps.repeater]) {
      const within = (point: Vec3): boolean => point[1] > y[0] && point[1] < y[1];
      expect(
        [...lens, ...repeater, ...surfaces(tris, 'marker-lens')].filter(within).length,
      ).toBeGreaterThan(0);
      expect(screws.filter(within).length).toBeGreaterThan(0);
    }
  });

  it('основание повторяет угол стенки, а винты утоплены в скосы верхнего фонаря', () => {
    const cap = new FrontSurface();
    const centre = cap.fromFrontView(1084, 2561);
    const origin = cap.wall(...centre);
    const [nx, ny, nz] = cap.normal(...centre);
    const depth = (point: Vec3): number => {
      const [x, y, z] = add(point, origin, -1);
      return nx * x + ny * y + nz * z;
    };
    const tris = partTriangles(lamps);
    const gasket = surfaces(tris, 'marker-gasket');
    // The two boundaries of the rubber straddle the wall even at the outer end.
    const offsets = gasket.map(([x, y, z]) => x - cap.wall(...cap.fromFrontView(z, y))[0]);
    expect(Math.max(...offsets.map(Math.abs))).toBeLessThan(4.1);
    expect(Math.min(...gasket.map(depth))).toBeLessThan(-15);
    const lens = surfaces(tris, 'marker-lens');
    const screws = surfaces(tris, 'marker-screws');
    expect(Math.max(...lens.map(depth))).toBeCloseTo(34, 1);
    expect(Math.max(...screws.map(depth))).toBeLessThan(17);
    for (const sign of [1, -1]) {
      const ear = screws.filter((p) => (p[2] - origin[2]) * sign > 60);
      expect(ear.length).toBeGreaterThan(0);
    }
  });
});
