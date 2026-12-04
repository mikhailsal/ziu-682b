import { describe, expect, it } from 'vitest';
import {
  distanceToPolyline,
  monotoneCubic,
  quadraticBezier,
  resample,
  splitLong,
  type Pt,
} from './curve';

describe('monotoneCubic', () => {
  const curve = monotoneCubic([
    [0, 0],
    [1, 0],
    [2, 10],
    [3, 10],
  ]);

  it('проходит через точки и держит крайние значения за их пределами', () => {
    expect([curve(0), curve(1), curve(2), curve(3)]).toEqual([0, 0, 10, 10]);
    expect([curve(-5), curve(9)]).toEqual([0, 10]);
  });

  it('не выходит за значения соседних точек', () => {
    for (let x = 0; x <= 3; x += 0.05) {
      expect(curve(x)).toBeGreaterThanOrEqual(0);
      expect(curve(x)).toBeLessThanOrEqual(10);
    }
    expect(curve(0.5)).toBe(0);
  });
});

describe('resample', () => {
  const arc: Pt[] = Array.from({ length: 181 }, (_, i): Pt => {
    const angle = (i * Math.PI) / 360;
    return [100 * Math.cos(angle), 100 * Math.sin(angle)];
  });

  it('ограничивает изгиб куска', () => {
    const picked = resample(arc, (10 * Math.PI) / 180, 1000);
    expect(picked.length).toBeGreaterThanOrEqual(10);
    expect(picked.length).toBeLessThanOrEqual(11);
    expect(picked[0]).toEqual(arc[0]);
    expect(picked.at(-1)).toEqual(arc.at(-1));
  });

  it('ограничивает длину куска и режет длинный прямой отрезок поровну', () => {
    expect(resample(arc, Math.PI, 20).length).toBeGreaterThanOrEqual(9);
    expect(
      splitLong(
        [
          [0, 0],
          [90, 0],
        ],
        40,
      ),
    ).toEqual([
      [0, 0],
      [30, 0],
      [60, 0],
      [90, 0],
    ]);
  });
});

describe('геометрия на плоскости', () => {
  it('расстояние до замкнутой ломаной учитывает замыкающий отрезок', () => {
    const square: Pt[] = [
      [0, 0],
      [10, 0],
      [10, 10],
      [0, 10],
    ];
    expect(distanceToPolyline([-3, 5], square)).toBeCloseTo(Math.hypot(3, 5));
    expect(distanceToPolyline([-3, 5], square, true)).toBeCloseTo(3);
  });

  it('кривая Безье начинается и кончается в заданных точках', () => {
    const points = quadraticBezier([0, 0], [5, 0], [5, 5], 4);
    expect(points[0]).toEqual([0, 0]);
    expect(points.at(-1)).toEqual([5, 5]);
    expect(points).toHaveLength(5);
  });
});
