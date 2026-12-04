// The render probe of task K.1 at a reduced scene size: the table of combinations is asked at the
// named screen points of the fixtures, in every e2e browser. Not verified on real graphics.
// The full-size run with the numbers is `npm run probe`, outside npm run check.
import { expect, test } from '@playwright/test';

interface Check {
  name: string;
  ok: boolean;
}
interface Row {
  id: string;
  answer: 'да' | 'нет';
  control?: boolean;
  checks: Check[];
}
interface Probe {
  report?: { rows: Row[] };
  text?: string;
  error?: string;
}

const ADDRESS = '/test/probe.html?scale=0.05&frames=2&points=1500&w=640&h=360';

/** Answered «нет» by design: exact agreement of the two picking methods is not required (docs/perf.md). */
const NOT_REQUIRED = new Set(['pick-compare']);

const PICKING_RULES = [
  'hidden-part',
  'pick-rules',
  'separate-ids',
  'batch-parts',
  'merged-fallback',
];

test('the probe answers the table of combinations at the named points', async ({ page }, info) => {
  test.setTimeout(170_000);
  await page.goto(ADDRESS);
  await page.waitForFunction(() => document.body.dataset.probe !== undefined, undefined, {
    timeout: 150_000,
  });
  const probe = await page.evaluate(() => (window as unknown as { __ziuProbe: Probe }).__ziuProbe);
  await info.attach('probe-table.txt', { body: probe.text ?? '', contentType: 'text/plain' });
  expect(probe.error, 'the probe failed').toBeUndefined();
  const rows = probe.report?.rows ?? [];
  expect(rows.length).toBeGreaterThanOrEqual(14);
  const byId = new Map(rows.map((row) => [row.id, row]));

  const failed = rows.filter(
    (row) => row.control !== true && !NOT_REQUIRED.has(row.id) && row.answer !== 'да',
  );
  const describe = (row: Row): string =>
    `${row.id}: ${row.checks
      .filter((check) => !check.ok)
      .map((check) => check.name)
      .join('; ')}`;
  expect(failed.map(describe), 'rows answered «нет»').toEqual([]);

  // the combinations of ENG 18 are in the table
  for (const id of [
    'cut-translucent-selected',
    'composite',
    'cap-closed',
    'cap-joints',
    'cap-sheet',
  ]) {
    expect(byId.get(id)?.answer, id).toBe('да');
  }
  // the rejected variant (counting by parity) must fail at the joints
  expect(byId.get('cap-joints-parity')?.answer).toBe('нет');
  // the picking rules, stated once in src/view/render/pickRules.ts
  for (const id of PICKING_RULES) expect(byId.get(id)?.answer, id).toBe('да');
});
