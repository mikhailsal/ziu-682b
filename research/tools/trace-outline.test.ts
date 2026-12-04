// The outline tracer on synthetic drawings: a slanted line, an arc, and a crossing dimension line.
import { describe, expect, it } from 'vitest';
import { encodePgm, parsePgm, traceWindow } from './trace-outline.mjs';

const W = 200;
const H = 160;

/** A white canvas with anti-aliased dark dots stamped along curves. */
class Canvas {
  readonly data = new Uint8Array(W * H).fill(255);

  dot(x: number, y: number, radius = 1): void {
    for (let py = Math.floor(y - radius - 1); py <= Math.ceil(y + radius + 1); py += 1) {
      for (let px = Math.floor(x - radius - 1); px <= Math.ceil(x + radius + 1); px += 1) {
        if (px < 0 || py < 0 || px >= W || py >= H) continue;
        const d = Math.hypot(px - x, py - y);
        const cover = Math.min(1, Math.max(0, radius + 0.5 - d));
        const v = Math.round(255 * (1 - cover));
        this.data[py * W + px] = Math.min(this.data[py * W + px] ?? 255, v);
      }
    }
  }

  line(x0: number, y0: number, x1: number, y1: number): void {
    const n = Math.ceil(Math.hypot(x1 - x0, y1 - y0) * 4);
    for (let i = 0; i <= n; i += 1) this.dot(x0 + ((x1 - x0) * i) / n, y0 + ((y1 - y0) * i) / n);
  }

  pgm() {
    return parsePgm(encodePgm(W, H, this.data));
  }
}

describe('trace-outline', () => {
  it('follows a slanted line by rows and skips crossing dimension lines', () => {
    const c = new Canvas();
    const truth = (y: number) => 40 + 0.3 * y;
    c.line(truth(10), 10, truth(150), 150);
    c.line(5, 100, 190, 100); // dimension lines across the outline, starting left of it
    c.line(5, 80, 190, 80);
    const res = traceWindow(c.pgm(), {
      id: 's',
      x0: 0,
      y0: 10,
      x1: 199,
      y1: 150,
      scan: 'rows',
      from: 'left',
    });
    expect(res.points.length).toBeGreaterThan(120);
    for (const [x, y] of res.points) expect(Math.abs(x - truth(y))).toBeLessThan(0.5);
    // Rows crossed by a dimension line are dropped, not traced.
    expect(res.points.some(([, y]) => y === 80 || y === 100)).toBe(false);
  });

  it('follows an arc by columns from the top', () => {
    const c = new Canvas();
    const truth = (x: number) => 120 - 0.004 * (x - 100) ** 2;
    for (let x = 10; x <= 190; x += 0.25) c.dot(x, truth(x));
    c.line(100, 20, 100, 140); // a vertical dimension line crossing the arc
    const res = traceWindow(c.pgm(), {
      id: 'a',
      x0: 10,
      y0: 0,
      x1: 190,
      y1: 150,
      scan: 'cols',
      from: 'top',
      maxJump: 1.5,
    });
    expect(res.points.length).toBeGreaterThan(150);
    for (const [x, y] of res.points) expect(Math.abs(y - truth(x))).toBeLessThan(0.5);
    expect(res.points.some(([x]) => x === 100)).toBe(false);
  });

  it('scans from the right and thins the result', () => {
    const c = new Canvas();
    c.line(150, 0, 150, 159);
    c.line(20, 0, 20, 159);
    const res = traceWindow(c.pgm(), {
      id: 'r',
      x0: 0,
      y0: 0,
      x1: 199,
      y1: 159,
      scan: 'rows',
      from: 'right',
      every: 10,
    });
    expect(res.points).toHaveLength(16);
    for (const [x] of res.points) expect(Math.abs(x - 150)).toBeLessThan(0.5);
  });
});
