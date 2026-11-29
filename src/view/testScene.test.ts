// The test scene without WebGL2: the canvas is marked and nothing throws, so React keeps the page.
import { describe, expect, it } from 'vitest';
import { mountTestScene } from './testScene';

describe('mountTestScene', () => {
  it('marks the canvas and returns a cleanup when the WebGL2 context cannot be made', () => {
    const canvas = { dataset: {} } as unknown as HTMLCanvasElement;
    const cleanup = mountTestScene(canvas, () => {
      throw new Error('Error creating WebGL context.');
    });
    expect(canvas.dataset.webgl).toBe('unavailable');
    expect(() => {
      cleanup();
    }).not.toThrow();
  });
});
