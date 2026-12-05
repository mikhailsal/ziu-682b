import { describe, expect, it } from 'vitest';
import { countIds, decodeId, encodeId, MAX_ID, visibleFraction } from './ids';

describe('identifiers', () => {
  it('round-trips through the three colour bytes', () => {
    for (const id of [0, 1, 255, 256, 65_535, 65_536, 1_234_567, MAX_ID]) {
      const [r, g, b] = encodeId(id);
      expect(decodeId(r, g, b)).toBe(id);
    }
  });

  it('refuses ids that do not fit', () => {
    expect(() => encodeId(MAX_ID + 1)).toThrow(RangeError);
    expect(() => encodeId(-1)).toThrow(RangeError);
    expect(() => encodeId(1.5)).toThrow(RangeError);
  });

  it('counts pixels per id and ignores the background', () => {
    const pixels = new Uint8Array([0, 0, 0, 255, 7, 0, 0, 255, 7, 0, 0, 255, 0, 1, 0, 255]);
    const counts = countIds(pixels);
    expect(counts.get(7)).toBe(2);
    expect(counts.get(256)).toBe(1);
    expect(counts.has(0)).toBe(false);
    expect(visibleFraction(pixels, 7)).toBe(0.5);
    expect(visibleFraction(new Uint8Array(0), 7)).toBe(0);
  });
});
