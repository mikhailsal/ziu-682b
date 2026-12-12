// npm run shots: the flags and the refusals of --compare, the samples of a run with a missing file,
// and the host step in a temporary repository with a synthetic sample and a stand-in sandbox.
import {
  chmodSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import {
  drawingViews,
  FORM_SHEET_IDS,
  formSheets,
  FRONT_SHEET_IDS,
  frontSheets,
} from '../src/data/index';
import { SHEETS } from './capture-shots.mjs';
import {
  collectSamples,
  DRAWING,
  parseArgs,
  PHOTO_DIR,
  SAMPLES_DIR,
  samplePhotos,
  STAGES,
} from './shots.mjs';
import { PROJECT, TempRepo } from './testing/temp-repo';

describe('parseArgs', () => {
  it('reads the part, --keep and --compare', () => {
    expect(parseArgs([], {})).toEqual({ compare: false, keep: false, part: null, stage: null });
    expect(parseArgs(['--part', 'body.shell', '--keep'], {})).toEqual({
      compare: false,
      keep: true,
      part: 'body.shell',
      stage: null,
    });
    expect(parseArgs(['--compare'], { CI: '' })).toMatchObject({ compare: true, stage: null });
    expect(parseArgs(['--compare', '--stage', 'front'], {})).toMatchObject({ stage: 'front' });
    expect(parseArgs(['--stage', 'front'], {})).toMatchObject({ compare: false, stage: 'front' });
  });

  it.each([
    [['--compare', '--keep'], {}, 'SHOTS001'],
    [['--compare'], { CI: 'true' }, 'SHOTS002'],
    [['--compare'], { CI: '1' }, 'SHOTS002'],
    [['--part'], {}, 'SHOTS003'],
    [['--part', '../x'], {}, 'SHOTS003'],
    [['--all'], {}, 'SHOTS003'],
    [['--compare', '--part', 'body.shell'], {}, 'SHOTS003'],
    [['--stage', 'saloon'], {}, 'SHOTS003'],
    [['--stage', 'form'], {}, 'SHOTS003'],
    [['--stage', 'front', '--part', 'body.shell'], {}, 'SHOTS003'],
  ])('refuses %j with %j: %s', (argv, env, code) => {
    expect(() => parseArgs(argv, env)).toThrow(code);
  });
});

describe('the lists of the sheets', () => {
  it('the host step reads the same photographs as the data name', () => {
    const sheets = [...formSheets, ...frontSheets];
    const fromData = [...new Set(sheets.flatMap((sheet) => sheet.samples.map((s) => s.file)))];
    expect(samplePhotos(PROJECT).sort()).toEqual(fromData.sort());
  });

  it('the browser step takes every sheet, and the drawing is the file of the views', () => {
    expect(SHEETS).toEqual({ form: [...FORM_SHEET_IDS], front: [...FRONT_SHEET_IDS] });
    for (const [stage, first] of Object.entries(STAGES)) {
      expect(SHEETS[stage as keyof typeof SHEETS][0]).toBe(first);
    }
    for (const view of Object.values(drawingViews))
      expect(DRAWING).toMatch(new RegExp(`/${view.image}$`));
  });
});

describe('the host step', () => {
  let repo: TempRepo;
  let samples: string;
  beforeEach(() => {
    repo = new TempRepo();
    samples = mkdtempSync(join(tmpdir(), 'ziu-samples-'));
    repo
      .write('.gitignore', readFileSync(join(PROJECT, '.gitignore')))
      .write('src/data/body/formSamples.ts', "const a = { file: 'one.jpg' };\n")
      .write('src/data/body/frontSamples.ts', "const b = { file: 'two.jpg' };\n")
      .commit('base');
    mkdirSync(join(samples, 'research/raw/eltroll2/img'), { recursive: true });
    writeFileSync(join(samples, DRAWING), 'synthetic drawing');
    mkdirSync(join(samples, PHOTO_DIR));
    writeFileSync(join(samples, PHOTO_DIR, 'one.jpg'), 'synthetic photo');
  });
  afterEach(() => {
    repo.cleanup();
    rmSync(samples, { recursive: true, force: true });
  });

  it('copies the samples it finds and lists the missing one', () => {
    const result = collectSamples(repo.dir, samples);
    expect(result.copied.sort()).toEqual(['ZIU9_A_10.jpg', 'one.jpg']);
    expect(result.missing).toEqual(['two.jpg']);
    expect(readFileSync(join(repo.dir, SAMPLES_DIR, 'one.jpg'), 'utf8')).toBe('synthetic photo');
  });

  it('runs the browser step in the sandbox and leaves new files in shots/compare/ only', () => {
    // a stand-in sandbox: records its command and the samples it sees, writes one sheet
    const log = join(repo.dir, 'shots/compare/log.txt');
    repo.write(
      'tools/sandbox.sh',
      `#!/bin/sh\nls ${SAMPLES_DIR} >> ${log}\necho "$@" >> ${log}\nout="$(echo "$@" | sed 's/.*--out \\([^ ]*\\).*/\\1/')"\nmkdir -p "$out" && echo png > "$out/side-right.png" && echo png > "$out/front-end-view.png"\n`,
    );
    chmodSync(join(repo.dir, 'tools/sandbox.sh'), 0o755);
    const hash = repo.commit('stand-in sandbox').slice(0, 7);
    const result = repo.run(['tools/shots.mjs', '--compare'], {
      ZIU_SAMPLES_ROOT: samples,
      ZIU_SANDBOX: '',
      CI: '',
    });
    expect(result.status, result.output).toBe(0);
    expect(result.stdout).toContain('образец не найден: two.jpg');
    const seen = readFileSync(log, 'utf8');
    expect(seen.split('\n').slice(0, 2).sort()).toEqual(['ZIU9_A_10.jpg', 'one.jpg']);
    expect(seen).toContain(
      `node tools/capture-shots.mjs --compare --stage form --commit ${hash} --out shots/compare/form-${hash}`,
    );
    expect(seen).toContain(
      `--compare --stage front --commit ${hash} --out shots/compare/front-${hash}`,
    );
    expect(result.stdout).toContain(`листы в shots/compare/front-${hash}/`);
    expect(existsSync(join(repo.dir, SAMPLES_DIR))).toBe(false);
    const changed = repo.git('status', '--porcelain', '--ignored', '--untracked-files=all');
    for (const line of changed.split('\n').filter((entry) => entry !== '')) {
      expect(line).toMatch(/^!! shots\/compare\//u);
    }
    // the sheets of a clean commit are not overwritten
    const again = repo.run(['tools/shots.mjs', '--compare'], {
      ZIU_SAMPLES_ROOT: samples,
      ZIU_SANDBOX: '',
      CI: '',
    });
    expect(again.status).toBe(1);
    expect(again.stderr).toContain('SHOTS004');
    const front = repo.run(['tools/shots.mjs', '--compare', '--stage', 'front'], {
      ZIU_SAMPLES_ROOT: samples,
      ZIU_SANDBOX: '',
      CI: '',
    });
    expect(front.stderr).toContain(`shots/compare/front-${hash}`);
  });
});

// Value: protects=--compare inside the sandbox and a failed capture are refused under their own
// codes, and a failed capture leaves no copied photograph in the tree; fails_when=the sandbox guard
// is dropped or the removal of the samples moves out of finally; why_new=the cases above stop at
// SHOTS004; seam=none; no_claim=the real browser capture (a stand-in sandbox fails here)
describe('the refusals of the host step', () => {
  let repo: TempRepo;
  let samples: string;
  beforeEach(() => {
    repo = new TempRepo();
    samples = mkdtempSync(join(tmpdir(), 'ziu-samples-'));
    repo
      .write('.gitignore', readFileSync(join(PROJECT, '.gitignore')))
      .write('src/data/body/formSamples.ts', "const a = { file: 'one.jpg' };\n")
      .write('src/data/body/frontSamples.ts', 'export const frontSheets = [];\n')
      .write('tools/sandbox.sh', '#!/bin/sh\nexit 3\n');
    chmodSync(join(repo.dir, 'tools/sandbox.sh'), 0o755);
    repo.commit('base');
    mkdirSync(join(samples, PHOTO_DIR));
    writeFileSync(join(samples, PHOTO_DIR, 'one.jpg'), 'synthetic photo');
  });
  afterEach(() => {
    repo.cleanup();
    rmSync(samples, { recursive: true, force: true });
  });

  it('refuses --compare with --keep and under CI before it touches anything', () => {
    for (const [args, env] of [
      [['--compare', '--keep'], { CI: '' }],
      [['--compare'], { CI: 'true' }],
    ] as const) {
      const result = repo.run(['tools/shots.mjs', ...args], { ...env, ZIU_SAMPLES_ROOT: samples });
      expect(result.status).toBe(1);
      expect(result.stderr).toMatch(/SHOTS00[12]/u);
      expect(existsSync(join(repo.dir, 'shots'))).toBe(false);
    }
  });

  it('refuses --compare inside the sandbox before it copies a sample', () => {
    const result = repo.run(['tools/shots.mjs', '--compare'], {
      ZIU_SAMPLES_ROOT: samples,
      ZIU_SANDBOX: 'checks',
      CI: '',
    });
    expect(result.status).toBe(1);
    expect(result.stderr).toContain('SHOTS005');
    expect(existsSync(join(repo.dir, 'shots'))).toBe(false);
  });

  it('names a failed capture and removes the samples it copied', () => {
    const result = repo.run(['tools/shots.mjs', '--compare'], {
      ZIU_SAMPLES_ROOT: samples,
      ZIU_SANDBOX: '',
      CI: '',
    });
    expect(result.status).toBe(1);
    expect(result.stderr).toContain('SHOTS007');
    expect(existsSync(join(repo.dir, SAMPLES_DIR))).toBe(false);
  });
});

it('only stages the photographs that have a marked view of the front', async () => {
  const { overlayFiles } = await import('./lib/overlay.mjs');
  const { PLATES } = await import('../src/view/stand/overlay/plates');
  expect(overlayFiles(PROJECT)).toEqual(PLATES.map((p) => p.file));
});
