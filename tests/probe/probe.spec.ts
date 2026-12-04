// Full-size render probe of task K.1 (npm run probe): prints the table and the numbers. It asserts
// nothing about the answers: a «нет» is a result to record, not a failure. Not part of npm run check.
import { expect, test } from '@playwright/test';

test('full-size probe prints the table and the numbers', async ({ page, browserName }) => {
  test.setTimeout(20 * 60_000);
  await page.setViewportSize({ width: 1300, height: 760 });
  page.on('console', (message) => {
    if (message.type() === 'error')
      console.log(`[${browserName}] console error: ${message.text()}`);
  });
  await page.goto('/test/probe.html');
  await page.waitForFunction(() => document.body.dataset.probe !== undefined, undefined, {
    timeout: 19 * 60_000,
  });
  const state = await page.evaluate(
    () => (window as unknown as { __ziuProbe: { text?: string; error?: string } }).__ziuProbe,
  );
  console.log(`\n===== ${browserName} =====\n${state.text ?? state.error ?? 'no output'}\n`);
  expect(state.error).toBeUndefined();
});
