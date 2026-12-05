// The parts stand of the test build (plan, section 7.6): a part on the turntable draws, an unknown
// part shows the list, and a comparison sheet without its sample says «образец не найден».
import { createHash } from 'node:crypto';
import { expect, test, type Page } from '@playwright/test';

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

test('an unknown part shows the list of parts', async ({ page }) => {
  await page.goto('/test/stand.html?part=no.such.part');
  await expect(page.getByText('Узла «no.such.part» нет')).toBeVisible();
  const link = page.getByRole('link', { name: 'Оболочка кузова (опорная форма)' });
  await expect(link).toHaveAttribute('href', '?part=body.shell');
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
