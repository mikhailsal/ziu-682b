// The parts stand of the test build (plan, section 7.6): a part on the turntable draws, an unknown
// part shows the list, and a comparison sheet without its sample says «образец не найден».
import { createHash } from 'node:crypto';
import { expect, test, type Page } from '@playwright/test';
import { PART_CODES } from '../../tools/capture-shots.mjs';

// The overlay draws the model 2000 pixels wide. The software WebGL of Chromium takes 3–5 s for a
// picture, and a test of the overlay draws four or five: 20–26 s on an idle machine with eight
// cores, more on a busy one or on the four cores of CI. The usual 30 s left no room, and was less
// than the 60 s these tests give the page to get ready. The tests run one at a time already
// (`workers: 1`); no claim of theirs is about speed.
const OVERLAY_TIMEOUT = 120_000;

function collectErrors(page: Page): string[] {
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  page.on('console', (message) => {
    if (message.type() === 'error' && !message.text().includes('404')) errors.push(message.text());
  });
  return errors;
}

test('a part on the stand draws a canvas that is not blank', async ({ page }) => {
  const errors = collectErrors(page);
  await page.goto('/test/stand.html?part=body.shell&view=side-right&quality=mobile');
  await expect(page.locator('body')).toHaveAttribute('data-ready', 'true');
  const canvas = page.getByRole('img', { name: /на поворотном столе/u });
  await expect(canvas).toHaveAttribute('data-webgl', 'ready');
  const colours = await canvas.evaluate((element: HTMLCanvasElement) => {
    const copy = document.createElement('canvas');
    copy.width = element.width;
    copy.height = element.height;
    const context = copy.getContext('2d');
    if (context === null) return 0;
    context.drawImage(element, 0, 0);
    const { data } = context.getImageData(0, 0, copy.width, copy.height);
    const seen = new Set<number>();
    for (let i = 0; i < data.length; i += 4 * 97) {
      seen.add(
        ((data[i] ?? 0) >> 4) * 256 + ((data[i + 1] ?? 0) >> 4) * 16 + ((data[i + 2] ?? 0) >> 4),
      );
    }
    return seen.size;
  });
  expect(colours).toBeGreaterThan(3);
  const frames = (await canvas.getAttribute('data-frames')) ?? '';
  await canvas.focus();
  await page.keyboard.press('ArrowLeft');
  await expect(canvas).not.toHaveAttribute('data-frames', frames);
  expect(errors).toEqual([]);
});

// Value: protects=right-drag pans the model without orbiting it; fails_when=the mesh rotates,
// the context menu steals the pointer or the pan outlives a reset; why_new=checks canvas input
// and actual pixels together; seam=none; no_claim=the feel of the drag
test('a right drag translates the silhouette and Home restores the fitted view', async ({
  page,
}) => {
  await page.goto(
    '/test/stand.html?part=body.shell&view=side-right&quality=mobile&lines=0&mmPerPx=20',
  );
  await expect(page.locator('body')).toHaveAttribute('data-ready', 'true');
  const canvas = page.locator('canvas.stand-canvas');
  const bounds = await canvas.boundingBox();
  if (!bounds) throw new Error('Missing stand canvas');
  const silhouette = () =>
    canvas.evaluate((element: HTMLCanvasElement) => {
      const copy = document.createElement('canvas');
      const { width, height } = element;
      copy.width = width;
      copy.height = height;
      const ctx = copy.getContext('2d');
      if (!ctx) throw new Error('No 2D context');
      ctx.drawImage(element, 0, 0);
      const { data } = ctx.getImageData(0, 0, width, height);
      let left = width,
        right = 0,
        top = height,
        bottom = 0;
      for (let i = 0; i < width * height; i++) {
        if ((data[i * 4 + 3] ?? 0) < 128) continue;
        const x = i % width,
          y = Math.floor(i / width);
        left = Math.min(left, x);
        right = Math.max(right, x);
        top = Math.min(top, y);
        bottom = Math.max(bottom, y);
      }
      return [left, right, top, bottom];
    });
  const before = await silhouette();
  const x = bounds.x + bounds.width / 2,
    y = bounds.y + bounds.height / 2;
  await page.mouse.move(x, y);
  await page.mouse.down({ button: 'right' });
  await page.mouse.move(x + 64, y - 32, { steps: 2 });
  await page.mouse.up({ button: 'right' });
  await page.mouse.move(x, y);
  expect(await silhouette()).toEqual(before.map((v, i) => v + (i < 2 ? 64 : -32)));
  await page.keyboard.press('Home');
  expect(await silhouette()).toEqual(before);
});

test('an unknown part shows the list of parts', async ({ page }) => {
  await page.goto('/test/stand.html?part=no.such.part');
  await expect(page.getByText('Узла «no.such.part» нет')).toBeVisible();
  const link = page.getByRole('link', { name: 'Оболочка кузова (опорная форма)' });
  await expect(link).toHaveAttribute('href', '?part=body.shell');
  // `npm run shots` takes its parts from this list: every name in it opens a part
  const ids = await page.locator(PART_CODES).allTextContents();
  expect(ids).toContain('body.shell');
  for (const id of ids) {
    await expect(page.locator(`a[href="?part=${encodeURIComponent(id)}"]`)).toHaveCount(1);
  }
});

// Value: protects=a sample that is absent or does not decode gets «образец не найден» and the sheet
// still completes; fails_when=the catch of loadSample goes and a broken file hangs or breaks the
// sheet; why_new=the absent file alone took the early return, never the decoder; seam=none;
// no_claim=how a real photograph decodes or hashes (the samples here are synthetic)
test('a sheet without its sample says so and lists the checksum of the one it has', async ({
  page,
}) => {
  const errors = collectErrors(page);
  // a synthetic sample made in the page: the run never reads the owner's photographs here
  await page.goto('/test/stand.html?part=no.such.part');
  const png = Buffer.from(
    await page.evaluate(() => {
      const canvas = document.createElement('canvas');
      canvas.width = 64;
      canvas.height = 40;
      const context = canvas.getContext('2d');
      if (context !== null) {
        context.fillStyle = '#4a7';
        context.fillRect(0, 0, 64, 40);
      }
      return canvas.toDataURL('image/png').split(',')[1] ?? '';
    }),
    'base64',
  );
  await page.route('**/__samples/*', async (route) => {
    const url = route.request().url();
    if (url.endsWith('/2125196.jpg')) await route.fulfill({ body: png });
    // a file that is there but is not an image: the decoder refuses it
    else if (url.endsWith('/1236372.jpg')) await route.fulfill({ body: 'not an image' });
    else await route.fulfill({ status: 404, body: 'not found' });
  });
  await page.goto('/test/stand.html?sheet=left&commit=abc1234&quality=mobile');
  await expect(page.locator('body')).toHaveAttribute('data-ready', 'true', { timeout: 60_000 });
  await expect(page.getByText('Коммит abc1234 · качество mobile')).toBeVisible();
  await expect(page.getByText('1996625.jpg: образец не найден')).toBeVisible();
  await expect(page.getByText('1236372.jpg: образец не найден')).toBeVisible();
  const sha12 = createHash('sha256').update(png).digest('hex').slice(0, 12);
  await expect(page.getByText(`2125196.jpg, SHA-256 ${sha12}`)).toBeVisible();
  await expect(page.getByText(/перестроена в 2008–2009 годах/u)).toBeVisible();
  await expect(page.getByText('Признаки листа: один образец.')).toBeVisible();
  expect(errors).toEqual([]);
});

// Value: protects=the parts of a stage are assembled on the shell in the finished look and the
// stand shows the count of every part; fails_when=the stage address, the environment, the shadow
// pass or the count table breaks in a real browser; why_new=the unit tests build the parts but
// never draw the finished look; seam=none; no_claim=how the look reads to the eye
test('a stage on the stand draws in the finished look and counts its parts', async ({ page }) => {
  const errors = collectErrors(page);
  await page.goto('/test/stand.html?stage=front&quality=mobile&view=front-right');
  await expect(page.locator('body')).toHaveAttribute('data-ready', 'true', { timeout: 60_000 });
  const canvas = page.getByRole('img', { name: /Отделка лобовой части/u });
  await expect(canvas).toHaveAttribute('data-webgl', 'ready');
  await expect(page.getByText('стадия front, узлы на новой лобовой части')).toBeVisible();
  const statistics = page.getByText('Счёт узлов', { exact: true });
  await statistics.click();
  await expect(page.locator('.stand-counts')).toBeVisible();
  await expect(page.locator('.stand-counts tr')).toHaveCount(10);
  await expect(page.locator('.stand-counts')).toContainText('Стеклоочистители');
  await expect(page.locator('.stand-counts')).toContainText('Ветровые стёкла');
  await statistics.click();
  const triangles = Number(await canvas.getAttribute('data-triangles'));
  expect(triangles).toBeGreaterThan(5000);
  expect(triangles).toBeLessThan(12_000);
  const scene = Number(await canvas.getAttribute('data-scene-calls'));
  const shadow = Number(await canvas.getAttribute('data-shadow-calls'));
  expect(scene).toBeGreaterThanOrEqual(12);
  expect(shadow).toBeLessThan(scene);
  // the frame adds the backdrop with its dark inside, the ground and the reference lines
  expect(Number(await canvas.getAttribute('data-frame-calls'))).toBeGreaterThan(scene);
  const colours = await canvas.evaluate((element: HTMLCanvasElement) => {
    const copy = document.createElement('canvas');
    copy.width = element.width;
    copy.height = element.height;
    const context = copy.getContext('2d');
    if (context === null) return { red: 0, cream: 0 };
    context.drawImage(element, 0, 0);
    const { data } = context.getImageData(0, 0, copy.width, copy.height);
    let red = 0;
    let cream = 0;
    for (let i = 0; i < data.length; i += 4 * 13) {
      const [r, g, b] = [data[i] ?? 0, data[i + 1] ?? 0, data[i + 2] ?? 0];
      if (r > 120 && g < 90 && b < 90) red += 1;
      if (r > 170 && g > 160 && b > 120 && r - b > 15) cream += 1;
    }
    return { red, cream };
  });
  // the paint of the mask: red below the belt, cream above it
  expect(colours.red).toBeGreaterThan(50);
  expect(colours.cream).toBeGreaterThan(50);
  expect(errors).toEqual([]);
});

// Value: protects=a drawing sheet of the front-end stage lists the deviation of every outline of
// its view and completes without the drawing; fails_when=the sheet of the stage is not routed, the
// overlay throws or the numbers block loses an outline; why_new=the form sheets take another code
// path; seam=none; no_claim=the numbers themselves (unit tests hold them)
test('a front-end sheet lists its outlines and says the drawing is missing', async ({ page }) => {
  const errors = collectErrors(page);
  await page.route('**/__samples/*', (route) => route.fulfill({ status: 404, body: 'not found' }));
  await page.goto('/test/stand.html?sheet=front-end-side&commit=abc1234&quality=mobile');
  await expect(page.locator('body')).toHaveAttribute('data-ready', 'true', { timeout: 60_000 });
  await expect(page.getByText('Отделка лобовой части: Вид справа по чертежу')).toBeVisible();
  await expect(page.getByText('ZIU9_A_10.jpg: образец не найден').first()).toBeVisible();
  await expect(page.locator('.sheet-panel canvas')).toHaveCount(3);
  const numbers = page.locator('.sheet-numbers p');
  await expect(numbers).toHaveCount(5);
  await expect(numbers.nth(0)).toContainText('1. Передний бампер сбоку: наибольшее');
  await expect(numbers.nth(4)).toContainText('Счёт узлов стадии');
  // The sheet draws the reading of the headlamp recess its address names, and says which: the
  // two readings are different meshes, so the count of the stage differs.
  const funnel = await numbers.nth(4).textContent();
  await expect(page.locator('.sheet-meta')).not.toContainText('лоток');
  await page.goto('/test/stand.html?sheet=front-end-side&commit=abc1234&quality=mobile&niche=tray');
  await expect(page.locator('body')).toHaveAttribute('data-ready', 'true', { timeout: 60_000 });
  await expect(page.locator('.sheet-meta')).toContainText('ниша: лоток (стало)');
  await expect(numbers.nth(4)).toContainText('Счёт узлов стадии');
  expect(await numbers.nth(4).textContent()).not.toBe(funnel);
  expect(errors).toEqual([]);
});

// Value: protects=the stand cannot present a different scan or an empty layer as an alignment;
// fails_when=a wrong-size sample is accepted, a failed fetch leaves stale pixels, or the WebGL
// pass never completes; why_new=the camera tests have no DOM and open no image; seam=synthetic
// image via route; no_claim=alignment accuracy or availability of the local photographs
test('a missing or mismatched photograph leaves only the calibrated model', async ({ page }) => {
  test.setTimeout(OVERLAY_TIMEOUT);
  const errors = collectErrors(page);
  const pixel = Buffer.from(
    'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=',
    'base64',
  );
  await page.route('**/shots/overlay/*', async (route) => {
    if (route.request().url().endsWith('2078334.jpg'))
      await route.fulfill({ body: pixel, contentType: 'image/png' });
    else await route.fulfill({ status: 404, body: 'not found' });
  });
  await page.goto('/test/stand.html?overlay=2078334');
  await expect(page.locator('body')).toHaveAttribute('data-ready', 'true', { timeout: 60000 });
  await expect(page.getByText(/Снимок отличается/u)).toBeVisible();
  await expect(page.getByRole('button', { name: 'Наложение' })).toBeDisabled();
  await expect(page.locator('.match-photo')).toBeHidden();
  const model = page.locator('.match-model');
  await expect(model).toBeVisible();
  const hasPixels = await model.evaluate((canvas: HTMLCanvasElement) => {
    const copy = document.createElement('canvas');
    const ctx = copy.getContext('2d');
    if (!ctx) return false;
    ctx.drawImage(canvas, 0, 0, 100, 100);
    const data = ctx.getImageData(0, 0, 100, 100).data;
    return (
      data.some((v, i) => i % 4 === 3 && v > 200) && data.some((v, i) => i % 4 === 3 && v === 0)
    );
  });
  expect(hasPixels).toBe(true);
  await page.getByRole('button', { name: 'Следующий снимок' }).click();
  await expect(page.getByText(/Нет снимка/u)).toBeVisible({ timeout: 30000 });
  await expect(page.getByRole('button', { name: 'Фото', exact: true })).toBeDisabled();
  expect(errors).toEqual([]);
});

// Value: protects=the owner compares cast shadows of a photograph and the model under one sun;
// fails_when=the switch does not reach the renderer, the sliders stay dead, the address loses
// the switch, or turning the sun breaks the WebGL pass; why_new=the unit tests of the sun have
// no DOM and no renderer; seam=photographs refused via route; no_claim=that an estimated sun
// is the true one or that the shadows match
test('the sun of the frame lights the model of the overlay and stays in the address', async ({
  page,
}) => {
  test.setTimeout(OVERLAY_TIMEOUT);
  const errors = collectErrors(page);
  await page.route('**/shots/overlay/*', (route) =>
    route.fulfill({ status: 404, body: 'not found' }),
  );
  await page.goto('/test/stand.html?overlay=1461072&sun=1');
  await expect(page.locator('body')).toHaveAttribute('data-ready', 'true', { timeout: 60000 });
  const toggle = page.getByRole('button', { name: 'Солнце кадра' });
  const azimuth = page.getByRole('slider', { name: 'Азимут солнца' });
  const elevation = page.getByRole('slider', { name: 'Высота солнца' });
  await expect(toggle).toHaveAttribute('aria-pressed', 'true');
  await expect(azimuth).toHaveValue('58');
  await expect(elevation).toHaveValue('27');
  await expect(page.getByText(/Оценка по теням, ±6°/u)).toBeVisible();
  const model = page.locator('.match-model');
  const picture = () => model.evaluate((canvas: HTMLCanvasElement) => canvas.toDataURL());
  const lit = await picture();
  await azimuth.fill('-58');
  await expect(page.locator('.match-sun output').first()).toHaveText('-58°');
  const turned = await picture();
  expect(turned).not.toBe(lit);
  await page.getByRole('button', { name: 'Вернуть оценку солнца для этого снимка' }).click();
  await expect(azimuth).toHaveValue('58');
  expect(await picture()).not.toBe(turned);
  await toggle.click();
  await expect(toggle).toHaveAttribute('aria-pressed', 'false');
  await expect(azimuth).toBeDisabled();
  expect(new URL(page.url()).search).toBe('?overlay=1461072');
  expect(await picture()).not.toBe(lit);
  await page.getByRole('button', { name: 'Следующий снимок' }).click();
  await expect(page.getByText(/солнце не оценено/u)).toBeVisible({ timeout: 30000 });
  expect(errors).toEqual([]);
});

// fails_when=the switch of the recess does not reach the renderer, the second reading is not
// built, the key does nothing, or the address loses the switch; why_new=the unit tests of the
// tray have no page and no renderer; seam=photographs refused via route; no_claim=that either
// reading is the true shape of the recess
test('the overlay switches between the two readings of the headlamp recess', async ({ page }) => {
  test.setTimeout(OVERLAY_TIMEOUT);
  const errors = collectErrors(page);
  await page.route('**/shots/overlay/*', (route) =>
    route.fulfill({ status: 404, body: 'not found' }),
  );
  await page.goto('/test/stand.html?overlay=2078334');
  await expect(page.locator('body')).toHaveAttribute('data-ready', 'true', { timeout: 60000 });
  const toggle = page.getByRole('button', { name: 'Ниша-лоток' });
  await expect(toggle).toHaveAttribute('aria-pressed', 'false');
  const model = page.locator('.match-model');
  const picture = () => model.evaluate((canvas: HTMLCanvasElement) => canvas.toDataURL());
  const funnel = await picture();
  const back = page.getByRole('link', { name: '← 3D-стенд' });
  await expect(back).toHaveAttribute('href', '?stage=front&lines=0');
  await toggle.click();
  await expect(toggle).toHaveAttribute('aria-pressed', 'true');
  expect(new URL(page.url()).search).toBe('?overlay=2078334&niche=tray');
  await expect(back).toHaveAttribute('href', '?stage=front&lines=0&niche=tray');
  const tray = await picture();
  expect(tray).not.toBe(funnel);
  await page.keyboard.press('n');
  await expect(toggle).toHaveAttribute('aria-pressed', 'false');
  expect(new URL(page.url()).search).toBe('?overlay=2078334');
  expect(await picture()).not.toBe(tray);
  expect(errors).toEqual([]);
});

// fails_when=an address with niche=tray opens the overlay or the stage in the other reading, or
// the links of the stage lose or keep the switch wrongly; why_new=the test above starts from the
// model as it stands and never opens an address with the switch; seam=photographs refused via
// route; no_claim=that the picture of the tray is right
test('an address with the tray opens the overlay and the stage in that reading', async ({
  page,
}) => {
  test.setTimeout(OVERLAY_TIMEOUT);
  const errors = collectErrors(page);
  await page.route('**/shots/overlay/*', (route) =>
    route.fulfill({ status: 404, body: 'not found' }),
  );
  await page.goto('/test/stand.html?overlay=2078334&sun=1&niche=tray');
  await expect(page.locator('body')).toHaveAttribute('data-ready', 'true', { timeout: 60000 });
  await expect(page.getByRole('button', { name: 'Ниша-лоток' })).toHaveAttribute(
    'aria-pressed',
    'true',
  );
  await expect(page.getByRole('button', { name: 'Солнце кадра' })).toHaveAttribute(
    'aria-pressed',
    'true',
  );
  await expect(page.getByRole('link', { name: '← 3D-стенд' })).toHaveAttribute(
    'href',
    '?stage=front&lines=0&niche=tray',
  );
  await page.goto('/test/stand.html?stage=front&niche=tray&lines=0');
  await expect(page.getByRole('link', { name: 'ниша: лоток (стало)' })).toHaveAttribute(
    'aria-current',
    'true',
  );
  await expect(page.getByRole('link', { name: 'ниша: воронка (было)' })).toHaveAttribute(
    'href',
    /^\?stage=front(?!.*niche)/u,
  );
  expect(errors).toEqual([]);
});
