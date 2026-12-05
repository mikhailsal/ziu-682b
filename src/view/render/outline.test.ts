import { describe, expect, it } from 'vitest';
import { contourAt, DARK_WIDTH, LIGHT_WIDTH } from './outline';

describe('contour styling', () => {
  it('is a light line of 2 px with a dark rim of 1 px outside it', () => {
    expect(LIGHT_WIDTH).toBe(2);
    expect(DARK_WIDTH).toBe(1);
    expect(contourAt(1, true, 0, 0)).toBe('light');
    expect(contourAt(2, true, 0, 0)).toBe('light');
    expect(contourAt(3, true, 0, 0)).toBe('dark');
    expect(contourAt(4, true, 0, 0)).toBeNull();
  });

  it('is dashed where an obstacle hides the part', () => {
    const row = Array.from({ length: 16 }, (_, x) => contourAt(1, false, x, 0));
    expect(row.slice(0, 4)).toEqual(['light', 'light', 'light', 'light']);
    expect(row.slice(4, 8)).toEqual([null, null, null, null]);
    expect(row.filter((pixel) => pixel === null)).toHaveLength(8);
  });
});
