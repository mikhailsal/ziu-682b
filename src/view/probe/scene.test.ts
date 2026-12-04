import { describe, expect, it } from 'vitest';
import { buildProbeScene, OUTSIDE_OBJECTS } from './scene';

describe('probe scene', () => {
  it('reaches about 1.2 million triangles at full size', () => {
    const probe = buildProbeScene(1);
    expect(probe.triangles).toBeGreaterThan(1_100_000);
    expect(probe.triangles).toBeLessThan(1_300_000);
  });

  it('keeps the structure at a small scale: 18 units, every detail, 250 outside objects', () => {
    const probe = buildProbeScene(0.05);
    expect(probe.units).toHaveLength(18);
    for (const unit of probe.units) {
      expect(unit.details).toBeGreaterThanOrEqual(20);
      expect(unit.separate.children).toHaveLength(unit.details);
      expect(unit.merged.ranges).toHaveLength(unit.details);
    }
    expect(probe.outside.children).toHaveLength(OUTSIDE_OBJECTS);
    expect(probe.layers.filter((layer) => layer.translucent !== null)).toHaveLength(3);
  });

  it('gives every part a distinct id', () => {
    const probe = buildProbeScene(0.05);
    const last = probe.units[17];
    expect(last === undefined ? 0 : last.firstId + last.details).toBe(probe.nextId);
  });
});
