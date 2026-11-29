// smoke:dist (plan, section 12): the usual build loads from a subdirectory with no console errors
// and no content security policy violations, and the policy is in force.
import { expect, test, type Page } from '@playwright/test';

declare global {
  interface Window {
    cspViolations?: string[];
  }
}

async function open(page: Page) {
  const errors: string[] = [];
  page.on('console', (message) => {
    if (message.type() === 'error') errors.push(message.text());
  });
  page.on('pageerror', (error) => errors.push(error.message));
  await page.addInitScript(() => {
    window.cspViolations = [];
    document.addEventListener('securitypolicyviolation', (event) => {
      window.cspViolations?.push(`${event.effectiveDirective} ${event.blockedURI}`);
    });
  });
  await page.goto('/ziu-682b/');
  await expect(page.locator('canvas.app-scene')).toHaveAttribute('data-frames', /\d+/);
  return errors;
}

async function violations(page: Page) {
  return page.evaluate(() => window.cspViolations ?? []);
}

test('the usual build loads from a subdirectory cleanly', async ({ page }) => {
  const errors = await open(page);
  await expect(page.getByRole('heading', { level: 1 })).toContainText('ЗиУ-682Б');
  expect(await violations(page)).toEqual([]);
  expect(errors).toEqual([]);
});

test('the content security policy blocks outside addresses and inline code', async ({ page }) => {
  await open(page);
  await page.evaluate(async () => {
    await fetch('https://example.com/').catch(() => undefined);
    const script = document.createElement('script');
    script.textContent = 'window.inlineRan = true;';
    document.body.append(script);
  });
  await expect
    .poll(() => violations(page))
    .toEqual(
      expect.arrayContaining([
        expect.stringMatching(/^connect-src /),
        expect.stringMatching(/^script-src-elem /),
      ]),
    );
  expect(await page.evaluate(() => 'inlineRan' in window)).toBe(false);
});
