import { Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import { SUN_DIRECTION } from '../../look/environment';
import { PLATES } from './plates';
import {
  AZIMUTH_RANGE,
  ELEVATION_RANGE,
  PLATE_SUN,
  STAND_SUN,
  sunAngles,
  sunDirection,
  sunNote,
} from './sun';

describe('the sun of a scan', () => {
  it('counts the azimuth from straight ahead towards the doors and the height from the road', () => {
    const close = (angles: { azimuth: number; elevation: number }, to: Vector3) => {
      expect(sunDirection(angles).distanceTo(to)).toBeLessThan(1e-12);
    };
    close({ azimuth: 0, elevation: 0 }, new Vector3(1, 0, 0));
    close({ azimuth: 90, elevation: 0 }, new Vector3(0, 0, 1));
    close({ azimuth: -90, elevation: 0 }, new Vector3(0, 0, -1));
    close({ azimuth: 37, elevation: 90 }, new Vector3(0, 1, 0));
    for (const azimuth of [-150, -30, 0, 58, 120]) {
      for (const elevation of [2, 27, 60, 88]) {
        const direction = sunDirection({ azimuth, elevation });
        expect(direction.length()).toBeCloseTo(1, 12);
        const back = sunAngles(direction.multiplyScalar(7));
        expect(back.azimuth).toBeCloseTo(azimuth, 9);
        expect(back.elevation).toBeCloseTo(elevation, 9);
      }
    }
  });

  it('starts a frame without an estimate from the sun of the stand', () => {
    expect(sunDirection(STAND_SUN).distanceTo(SUN_DIRECTION)).toBeLessThan(1e-12);
    expect(STAND_SUN.elevation).toBeGreaterThan(49);
    expect(STAND_SUN.elevation).toBeLessThan(51);
    expect(sunNote('2078334.jpg')).toMatch(/не оценено/u);
  });

  it('keeps every estimate on a calibrated scan, inside the sliders and in front of the panel', () => {
    const files = new Set(PLATES.map((plate) => plate.file));
    const rows = Object.entries(PLATE_SUN);
    expect(rows.length).toBeGreaterThan(0);
    for (const [file, sun] of rows) {
      expect(files.has(file), file).toBe(true);
      expect(Number.isInteger(sun.azimuth) && Number.isInteger(sun.elevation), file).toBe(true);
      expect(sun.azimuth, file).toBeGreaterThanOrEqual(AZIMUTH_RANGE[0]);
      expect(sun.azimuth, file).toBeLessThanOrEqual(AZIMUTH_RANGE[1]);
      expect(sun.elevation, file).toBeGreaterThanOrEqual(ELEVATION_RANGE[0]);
      expect(sun.elevation, file).toBeLessThanOrEqual(ELEVATION_RANGE[1]);
      // A sun behind the front panel casts no shadow in a headlamp recess.
      expect(sunDirection(sun).x, file).toBeGreaterThan(0.2);
      expect(sun.within, file).toBeGreaterThanOrEqual(3);
      expect(sun.within, file).toBeLessThanOrEqual(15);
      // The recess is what the shadows are compared for: no estimate may lean on it.
      expect(sun.basis, file).not.toMatch(/ниш|фар[аыу]/u);
      expect(sunNote(file)).toBe(`Оценка по теням, ±${String(sun.within)}°: ${sun.basis}.`);
    }
  });
});
