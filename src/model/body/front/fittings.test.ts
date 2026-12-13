import { describe, expect, it } from 'vitest';
import { frontEnd } from '../../../data/index';
import { extent, openEdges, partTriangles, type Tri } from '../../checks/form';
import { QUALITY_LEVELS } from '../../core/builtPart';
import type { Vec3 } from '../../core/meshBuilder';
import { add, cross } from '../../core/sweep';
import { buildHeadlamps } from './headlamps';
import { buildMarkerLamps } from './lamps';
import { lowerLampFrame } from './lowerLamp';
import { buildMirrors } from './mirrors';
import { markerFrame } from './roofMarker';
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

it.each(QUALITY_LEVELS)(
  'общий плафон под фарой со скосами от основания до лицевой грани, уровень %s',
  (quality) => {
    const lamps = buildMarkerLamps(quality);
    const tris = partTriangles(lamps);
    const frame = lowerLampFrame(new FrontSurface(), 1);
    const origin = frame.face(0, [0, 0]);
    const depth = (p: Vec3) => p[0] - origin[0];
    const shell = tris.filter((tri) => tri.surface === 'lens' && side(tri));
    const lens = surfaces(shell, 'lens');
    const span = (at: number) => {
      const range = extent(shell, 'x', 'z', origin[0] + at);
      if (!range) throw new Error('нет сечения подфарника');
      return range[1] - range[0];
    };
    const low = Math.min(...lens.map(depth));
    const high = Math.max(...lens.map(depth));
    expect(low).toBeCloseTo(10, 1);
    expect(high).toBeCloseTo(50, 1);
    expect((high - low) / frame.size[0]).toBeCloseTo(149 / 704, 2);
    // The cover narrows already in the first half. An upright end with a
    // short chamfer at the face would have the same end dimensions.
    expect(span(14) - span(30)).toBeGreaterThan(23);
    expect(span(30) - span(46)).toBeGreaterThan(23);
    expect(span(48) / frame.size[0]).toBeGreaterThan(0.65);
    expect(span(48) / frame.size[0]).toBeLessThan(0.69);
    expect(tris.filter((t) => t.surface === 'turn-prisms')).toHaveLength(0);
    expect(lamps.fixed.find((piece) => piece.surface === 'seal')?.material).toBe('rubber');
    if (quality !== 'mobile') {
      const bulb = surfaces(tris, 'lower-bulb');
      expect(bulb.length).toBeGreaterThan(0);
      expect(Math.max(...bulb.map(depth))).toBeLessThan(high - 4);
      const reflector = surfaces(tris, 'lower-reflector');
      expect(Math.max(...reflector.map(depth))).toBeLessThan(Math.min(...bulb.map(depth)));
      const screws = surfaces(tris, 'lower-fasteners');
      const washers = surfaces(tris, 'lower-washers');
      for (const sign of [-1, 1]) {
        const end = (p: Vec3) => (p[2] - origin[2]) * sign > 0;
        const ear = screws.filter(end);
        const lateral = ear.map((p) => Math.abs(p[2] - origin[2]));
        const pitch = Math.max(...lateral) + Math.min(...lateral);
        expect(pitch / frame.size[0]).toBeCloseTo(638 / 704, 2);
        expect(washers.filter(end)).not.toHaveLength(0);
        expect(Math.max(...ear.map(depth))).toBeLessThan(16);
        expect(Math.min(...ear.map(depth))).toBeGreaterThan(low);
      }
    }
  },
);

describe.each(QUALITY_LEVELS)('крепления и рассеиватели фонарей, уровень %s', (quality) => {
  const lamps = buildMarkerLamps(quality);
  it('повторители янтарные, а винты лежат в плечах верхних фонарей и повторителей', () => {
    const tris = partTriangles(lamps);
    const lens = surfaces(tris, 'lens');
    const repeater = surfaces(tris, 'repeater-lens');
    const screws = [...surfaces(tris, 'screws'), ...surfaces(tris, 'marker-screws')];
    const finishes = new Map(lamps.fixed.map((piece) => [piece.surface, piece.material]));
    expect(finishes.get('lens')).toBe('signal-glass');
    expect(finishes.get('marker-lens')).toBe('opal-glass');
    expect(finishes.get('marker-rim')).toBe('plastic');
    expect(finishes.get('repeater-lens')).toBe('lamp-amber');
    for (const { y } of [frontEnd.lamps.marker, frontEnd.lamps.repeater]) {
      const within = (point: Vec3): boolean => point[1] > y[0] && point[1] < y[1];
      expect(
        [...lens, ...repeater, ...surfaces(tris, 'marker-lens')].filter(within).length,
      ).toBeGreaterThan(0);
      expect(screws.filter(within).length).toBeGreaterThan(0);
    }
  });

  it('основание повторяет угол стенки, а винты утоплены в скосы верхнего фонаря', () => {
    const cap = new FrontSurface();
    const origin = cap.wall(...cap.fromFrontView(1088, 2561));
    const {
      normal: [nx, ny, nz],
      face,
      size,
    } = markerFrame(cap, 1);
    // A rigid base about 180 mm across. The original scans show the end
    // faces from above and the opposite side of the light at street level.
    expect(size[0]).toBeCloseTo(180, 0);
    const yaw = (Math.atan2(nz, nx) * 180) / Math.PI;
    expect(yaw).toBeGreaterThan(20);
    expect(yaw).toBeLessThan(23);
    const [ux, uy, uz] = add(face(0, [1, 0]), origin, -1);
    const along = (p: Vec3) => {
      const [x, y, z] = add(p, origin, -1);
      return x * ux + y * uy + z * uz;
    };
    const depth = (point: Vec3): number => {
      const [x, y, z] = add(point, origin, -1);
      return nx * x + ny * y + nz * z;
    };
    const tris = partTriangles(lamps);
    const gasket = surfaces(tris, 'marker-gasket');
    // The two boundaries of the rubber straddle the wall even at the outer end.
    const offsets = gasket.map(([x, y, z]) => x - cap.wall(...cap.fromFrontView(z, y))[0]);
    expect(Math.max(...offsets.map(Math.abs))).toBeLessThan(4.1);
    expect(Math.min(...offsets)).toBeCloseTo(-3, 0);
    expect(Math.max(...offsets)).toBeCloseTo(3, 0);
    expect(Math.min(...gasket.map(depth))).toBeCloseTo(-12, 0);
    const lens = surfaces(tris, 'marker-lens');
    const screws = surfaces(tris, 'marker-screws');
    const low = Math.min(...lens.map(depth));
    const high = Math.max(...lens.map(depth));
    expect(low).toBeCloseTo(8, 1);
    expect(high).toBeCloseTo(52, 1);
    // Independent proportions on the horizontal section in [К], fig. 139a.
    const panel = lens.filter((p) => depth(p) > high - 2.1).map(along);
    const width = Math.max(...panel) - Math.min(...panel);
    expect(width / size[0]).toBeCloseTo(448 / 699, 2);
    expect((high - low) / size[0]).toBeCloseTo(169 / 699, 2);
    const pitch = 2 * Math.max(...screws.map(along)) - 6.4;
    expect(pitch / size[0]).toBeCloseTo(608 / 699, 2);
    if (quality !== 'mobile') {
      const bulb = surfaces(tris, 'marker-bulb').map(depth);
      const holder = surfaces(tris, 'marker-holder').map(depth);
      expect(Math.max(...holder)).toBeLessThan(high - 4);
      expect(Math.min(...holder)).toBeCloseTo(low, 0);
      expect(Math.min(...bulb)).toBeGreaterThan(low);
      expect(Math.max(...bulb)).toBeLessThan(high - 4);
    }
    expect(Math.max(...screws.map(depth))).toBeLessThan(17);
    for (const sign of [1, -1]) {
      const ear = screws.filter((p) => (p[2] - origin[2]) * sign > 60);
      expect(ear.length).toBeGreaterThan(0);
    }
  });
});
