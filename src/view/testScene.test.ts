// The test scene without WebGL2: the canvas is marked and nothing throws, so React keeps the page;
// after a GPU reset the scene is drawn again.
import type { WebGLRenderer } from 'three';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { mountTestScene } from './testScene';

afterEach(() => {
  vi.unstubAllGlobals();
});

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

  it('marks a lost context and draws again when it is restored', () => {
    vi.stubGlobal(
      'ResizeObserver',
      class {
        observe = vi.fn();
        disconnect = vi.fn();
      },
    );
    const canvas = Object.assign(new EventTarget(), {
      dataset: {},
      clientWidth: 40,
      clientHeight: 20,
    }) as unknown as HTMLCanvasElement;
    const render = vi.fn();
    const renderer = { setClearColor: vi.fn(), setSize: vi.fn(), render, dispose: vi.fn() };
    const cleanup = mountTestScene(canvas, () => renderer as unknown as WebGLRenderer);
    expect(render).toHaveBeenCalledTimes(1);
    canvas.dispatchEvent(new Event('webglcontextlost'));
    expect(canvas.dataset.webgl).toBe('lost');
    canvas.dispatchEvent(new Event('webglcontextrestored'));
    expect(canvas.dataset.webgl).toBe('ready');
    expect(render).toHaveBeenCalledTimes(2);
    cleanup();
    canvas.dispatchEvent(new Event('webglcontextrestored'));
    expect(render).toHaveBeenCalledTimes(2);
  });
});
