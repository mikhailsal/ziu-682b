import { describe, expect, it } from 'vitest';
import { frontPhotoMarks } from '../../../model/index';
import { compare, plateCamera, project, radial, rms } from './camera';
import { MARKS, PLATES } from './plates';
import { MARGIN, MAX_K } from './render';

describe('registration in original photo pixels', () => {
  it('only pairs visible observations and keeps checkpoints separate on every scan', () => {
    expect(new Set(PLATES.map((p) => p.file)).size).toBe(PLATES.length);
    expect(Object.keys(frontPhotoMarks())).toEqual([...MARKS]);
    for (const plate of PLATES) {
      expect(plate.file).toMatch(/^(?:tp)?\d+\.jpg$/u);
      expect(plate.sha12).toMatch(/^[a-f0-9]{12}$/u);
      const values = plate.pixels.flat();
      expect(values.length).toBe(2 * MARKS.length);
      const rows = compare(plate);
      expect(rows.length * 2).toBe(values.filter((n) => n !== null).length);
      for (const {
        observed: { x, y },
      } of rows) {
        expect(x >= 0 && x < plate.width && y >= 0 && y < plate.height, plate.file).toBe(true);
      }
      const fitted = rows.filter((row) => !row.check),
        checks = rows.filter((row) => row.check);
      expect(fitted.length).toBeGreaterThanOrEqual(10);
      expect(checks.length).toBeGreaterThan(0);
      expect(rms(fitted), plate.file).toBeLessThan(8.1);
      expect(rms(checks), plate.file).toBeLessThan(12.3);
    }
  });

  it('locates both pairs of lights across the original scans', () => {
    const points = PLATES.flatMap((p) => compare(p));
    const rims = points.filter((p) => p.key === 'hl' || p.key === 'hr');
    const lamps = points.filter((p) => p.key === 'sl' || p.key === 'sr');
    expect(rims).toHaveLength(47);
    expect(lamps).toHaveLength(44);
    expect(rms(rims)).toBeLessThan(3);
    expect(rms(lamps)).toBeLessThan(4.3);
  });

  it('resolves the rim and rubber in the depth buffer even on distant views', () => {
    for (const plate of PLATES) {
      const { near, far } = plateCamera(plate);
      const metres = plate.pose[5] / 1000;
      // A 24-bit depth step at the front panel, in millimetres.
      const step = (1000 * metres ** 2 * (1 / near - 1 / far)) / (2 ** 24 - 1);
      expect(step, plate.file).toBeLessThan(0.1);
      expect(metres - near, plate.file).toBeGreaterThan(2);
      expect(far - metres, plate.file).toBeGreaterThan(12);
    }
  });

  it('preserves the principal point, depth and handedness with or without overscan', () => {
    for (const plate of PLATES) {
      const camera = plateCamera(plate);
      const enlarged = plateCamera(plate, MARGIN);
      const anchor = project(plate, camera, [8307, 1476, 0], 0);
      expect(anchor.x).toBeCloseTo(plate.pose[3], 6);
      expect(anchor.y).toBeCloseTo(plate.pose[4], 6);
      const seal = frontPhotoMarks();
      expect(project(plate, camera, seal.bl, 0).x).toBeLessThan(
        project(plate, camera, seal.br, 0).x,
      );
      for (const mm of [seal.tr, seal.bl, seal.a, seal.hr, seal.j]) {
        const { x, y } = project(plate, enlarged, mm, 0);
        const cropped = radial(
          plate,
          (x - plate.width / 2) * MARGIN + plate.width / 2,
          (y - plate.height / 2) * MARGIN + plate.height / 2,
          plate.pose[9],
        );
        const direct = project(plate, camera, mm, plate.pose[9]);
        expect(cropped.x).toBeCloseTo(direct.x, 6);
        expect(cropped.y).toBeCloseTo(direct.y, 6);
      }
    }
  });
});

describe('radial correction', () => {
  it('covers all four corners at the limit of barrel distortion, without folding', () => {
    for (const plate of PLATES) {
      const { width, height, pose } = plate;
      expect(Math.abs(pose[9])).toBeLessThanOrEqual(MAX_K);
      for (const i of [-1, 1])
        for (const j of [-1, 1]) {
          const x = (width * (1 + i * MARGIN)) / 2,
            y = (height * (1 + j * MARGIN)) / 2;
          const corner = radial(plate, x, y, -MAX_K);
          expect((corner.x - width / 2) * i, plate.file).toBeGreaterThan(width / 2);
          expect((corner.y - height / 2) * j, plate.file).toBeGreaterThan(height / 2);
          const radius2 =
            (4 * ((x - pose[7]) ** 2 + (y - pose[8]) ** 2)) / (width ** 2 + height ** 2);
          expect(1 - 3 * MAX_K * radius2).toBeGreaterThan(0);
        }
    }
  });

  it('applies radial correction relative to the optical centre, in both directions', () => {
    const scan = PLATES.find((p) => p.file === '99890.jpg');
    if (!scan) throw new Error('missing oblique scan');
    const [cx, cy] = [scan.pose[7], scan.pose[8]];
    expect(radial(scan, cx, cy, MAX_K)).toEqual({ x: cx, y: cy });
    const radius = Math.hypot(scan.width, scan.height) / 2;
    for (const k of [-MAX_K, MAX_K]) {
      expect(radial(scan, cx + radius, cy, k).x).toBeCloseTo(cx + radius * (1 + k), 6);
    }
    expect(rms(compare(scan))).toBeLessThan(rms(compare(scan, 0)));
  });
});
