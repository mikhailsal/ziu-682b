import { describe, expect, it } from 'vitest';
import { seeded, UNITS } from './units';

describe('probe units', () => {
  it('has the 18 units with 20 to 60 details each', () => {
    expect(UNITS).toHaveLength(18);
    for (const unit of UNITS) {
      expect(unit.details).toBeGreaterThanOrEqual(20);
      expect(unit.details).toBeLessThanOrEqual(60);
    }
  });

  it('draws the same numbers for the same seed', () => {
    const a = seeded(7);
    const b = seeded(7);
    expect([a(), a(), a()]).toEqual([b(), b(), b()]);
    expect(seeded(8)()).not.toBe(seeded(7)());
  });
});
