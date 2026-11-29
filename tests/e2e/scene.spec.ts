// The WebGL smoke test of task 0.4: the test build draws its test object in Chromium.
import { expect, test } from '@playwright/test';
import { BACKGROUND_RGB, TEST_OBJECT_RGB } from '../../src/view/index';

test('WebGL2 with a stencil buffer is available', async ({ page }) => {
  await page.goto('/test/');
  const probe = await page.evaluate(() => {
    const gl = document.createElement('canvas').getContext('webgl2', { stencil: true });
    if (gl === null) return null;
    return {
      stencil: gl.getContextAttributes()?.stencil ?? false,
      stencilBits: Number(gl.getParameter(gl.STENCIL_BITS)),
      renderer: String(gl.getParameter(gl.RENDERER)),
    };
  });
  expect(probe, 'WebGL2 context').not.toBeNull();
  expect(probe?.stencil).toBe(true);
  expect(probe?.stencilBits).toBeGreaterThanOrEqual(8);
});

test('the scene draws the test object', async ({ page }) => {
  const errors: string[] = [];
  page.on('console', (message) => {
    if (message.type() === 'error') errors.push(message.text());
  });
  page.on('pageerror', (error) => errors.push(error.message));
  await page.goto('/test/');
  const canvas = page.locator('canvas.app-scene');
  await expect(canvas).toHaveAttribute('data-webgl', 'ready');
  await expect(canvas).toHaveAttribute('data-frames', /\d+/);
  const pixels = await canvas.evaluate((element: HTMLCanvasElement) => {
    const copy = document.createElement('canvas');
    copy.width = element.width;
    copy.height = element.height;
    const context = copy.getContext('2d');
    if (context === null) return null;
    context.drawImage(element, 0, 0);
    const at = (x: number, y: number) => [...context.getImageData(x, y, 1, 1).data.slice(0, 3)];
    return { centre: at(element.width / 2, element.height / 2), corner: at(2, 2) };
  });
  expect(pixels?.centre).toEqual([...TEST_OBJECT_RGB]);
  expect(pixels?.corner).toEqual([...BACKGROUND_RGB]);
  expect(errors).toEqual([]);
});
