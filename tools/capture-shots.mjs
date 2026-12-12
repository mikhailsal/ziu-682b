// The browser step of npm run shots, run inside tools/sandbox.sh by tools/shots.mjs: builds the
// test build, serves it and takes the screenshots of the stand or the comparison sheets in the
// Chromium of Playwright. Tracing and video stay off: a sheet carries other people's pixels.
// Usage: node tools/capture-shots.mjs --out <dir> [--part <id>] [--stage <id>] [--compare
// --commit <hash> --samples <dir>]; --stage alone takes the stage on the stand from four angles.
import { spawnSync } from 'node:child_process';
import { mkdirSync, statSync } from 'node:fs';
import { basename, join, resolve } from 'node:path';
import { chromium } from '@playwright/test';
import { createStaticServer } from './serve.mjs';

/** Where the list page of the stand names its parts; the stages of the same page are not parts. */
export const PART_CODES = '.stand-parts code';

/**
 * The sheets of the stages «форма кузова» and «отделка лобовой части», as FORM_SHEET_IDS and
 * FRONT_SHEET_IDS in src/data (a unit test holds them equal).
 */
export const SHEETS = {
  form: ['side-right', 'front', 'rear', 'plan', 'left', 'top', 'front-right', 'rear-left'],
  front: [
    'front-end-view',
    'front-end-side',
    'front-end-face',
    'front-end-right',
    'front-end-left',
    'front-end-details',
    'front-end-above',
    'front-end-profile',
  ],
};
/** The four angles of a part. */
export const ANGLES = ['front-right', 'rear-left', 'side-right', 'top'];
const ROOT = join(import.meta.dirname, '..');
const READY_MS = 180_000;
// Chromium no longer falls back to software WebGL by itself (playwright.config.ts)
const LAUNCH = { args: ['--enable-unsafe-swiftshader', '--use-angle=swiftshader'] };

/**
 * @param {readonly string[]} argv
 * @returns {{ out: string, part: string | null, stage: string | null, compare: boolean, commit: string, samples: string }}
 */
export function captureArgs(argv) {
  const value = (/** @type {string} */ name) => {
    const at = argv.indexOf(name);
    return at === -1 ? null : (argv[at + 1] ?? null);
  };
  return {
    out: value('--out') ?? 'shots',
    part: value('--part'),
    stage: value('--stage'),
    compare: argv.includes('--compare'),
    commit: value('--commit') ?? '',
    samples: value('--samples') ?? '',
  };
}

function build() {
  const result = spawnSync('npx', ['vite', 'build', '--mode', 'test', '--logLevel', 'warn'], {
    cwd: ROOT,
    stdio: 'inherit',
  });
  if (result.status !== 0) throw new Error('vite build --mode test did not pass');
}

/** @returns {Promise<{ base: string, close: () => void }>} */
function serve() {
  const server = createStaticServer();
  return new Promise((done) => {
    server.listen(0, '127.0.0.1', () => {
      const address = server.address();
      const port = typeof address === 'object' && address !== null ? address.port : 0;
      done({ base: `http://127.0.0.1:${String(port)}/test/`, close: () => server.close() });
    });
  });
}

/**
 * @param {import('@playwright/test').Page} page
 * @param {string} url
 */
async function open(page, url) {
  await page.goto(url);
  await page.waitForSelector('body[data-ready]', { timeout: READY_MS });
  const ready = await page.locator('body').getAttribute('data-ready');
  if (ready !== 'true') throw new Error(`${url}: the page reports ${String(ready)}`);
}

/**
 * @param {import('@playwright/test').Page} page
 * @param {string} base
 * @returns {Promise<string[]>}
 */
async function allParts(page, base) {
  await open(page, `${base}stand.html`);
  return page.locator(PART_CODES).allTextContents();
}

/**
 * @param {import('@playwright/test').Page} page
 * @param {string} base
 * @param {ReturnType<typeof captureArgs>} args
 */
async function shootParts(page, base, args) {
  /** @type {[string, string][]} */
  const subjects =
    args.stage !== null
      ? [['stage', args.stage]]
      : (args.part === null ? await allParts(page, base) : [args.part]).map((id) => ['part', id]);
  for (const [kind, id] of subjects) {
    for (const view of ANGLES) {
      const query = new URLSearchParams({ [kind]: id, view, quality: 'high' });
      await open(page, `${base}stand.html?${query.toString()}`);
      const canvas = page.locator('canvas.stand-canvas');
      if ((await canvas.count()) === 0) throw new Error(`SHOTS008 на стенде нет: ${kind} ${id}`);
      const name = kind === 'stage' ? `stage-${id}` : id;
      const file = join(ROOT, args.out, `${name}-${view}.png`);
      await canvas.screenshot({ path: file });
      process.stdout.write(`shots: ${args.out}/${basename(file)}\n`);
    }
  }
}

/** @param {string} path */
function isFile(path) {
  try {
    return statSync(path).isFile();
  } catch {
    return false;
  }
}

/**
 * @param {import('@playwright/test').Page} page
 * @param {string} base
 * @param {ReturnType<typeof captureArgs>} args
 */
async function shootSheets(page, base, args) {
  const samples = resolve(ROOT, args.samples);
  // samples are answered from the run's directory only, by their bare file name
  await page.route('**/__samples/*', async (route) => {
    const name = decodeURIComponent(new URL(route.request().url()).pathname.split('/').pop() ?? '');
    const file = join(samples, name);
    if (/^[\w.-]+$/u.test(name) && isFile(file)) await route.fulfill({ path: file });
    else await route.fulfill({ status: 404, body: 'not found' });
  });
  const sheets = Object.hasOwn(SHEETS, args.stage ?? '')
    ? SHEETS[/** @type {keyof typeof SHEETS} */ (args.stage)]
    : [];
  if (sheets.length === 0) throw new Error(`SHOTS009 стадии ${String(args.stage)} нет`);
  for (const sheet of sheets) {
    const query = new URLSearchParams({ sheet, commit: args.commit, quality: 'high' });
    await open(page, `${base}stand.html?${query.toString()}`);
    await page.screenshot({ path: join(ROOT, args.out, `${sheet}.png`), fullPage: true });
    const numbers = await page.locator('.sheet-numbers p').allTextContents();
    process.stdout.write(`shots: ${args.out}/${sheet}.png\n`);
    for (const line of numbers) process.stdout.write(`  ${line}\n`);
  }
}

async function main() {
  const args = captureArgs(process.argv.slice(2));
  mkdirSync(join(ROOT, args.out), { recursive: true });
  build();
  const server = await serve();
  const browser = await chromium.launch(LAUNCH);
  try {
    const viewport = args.compare ? { width: 2080, height: 1200 } : { width: 1600, height: 1000 };
    const page = await browser.newPage({ viewport });
    page.on('pageerror', (error) => process.stderr.write(`page: ${error.message}\n`));
    if (args.compare) await shootSheets(page, server.base, args);
    else await shootParts(page, server.base, args);
  } finally {
    await browser.close();
    server.close();
  }
}

if (process.argv[1] !== undefined && resolve(process.argv[1]) === resolve(import.meta.filename)) {
  await main();
}
