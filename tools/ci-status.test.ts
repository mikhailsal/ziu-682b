// npm run ci:status with a stand-in gh: a sample for each outcome, a rerun, a missing gh and a
// local origin/main behind the server (plan, section 11, item 3).
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest';
import { EXIT, ciStatus } from './ci-status.mjs';
import { FakeBin, run } from './testing/fake-bin';
import { TempRepo } from './testing/temp-repo';

const SHA = 'a'.repeat(40);
let fake: FakeBin;
let gh = '';
beforeAll(() => {
  fake = new FakeBin(['gh']);
  gh = join(fake.dir, 'gh');
});
afterAll(() => {
  fake.cleanup();
});
afterEach(() => {
  delete process.env.FAKE_GH_RUNS;
  delete process.env.FAKE_GH_EXIT;
});

function status(runs: Parameters<FakeBin['runs']>[0], extra: { wait?: boolean } = {}) {
  process.env.FAKE_GH_RUNS = fake.runs(runs);
  return ciStatus({ revision: SHA, gh, wait: false, ...extra });
}

describe('ci:status outcomes', () => {
  it('reports success for a green run of exactly this revision', async () => {
    expect((await status([run(SHA, 'success')])).outcome).toBe('success');
  });

  it('reports red for a failed or cancelled run', async () => {
    expect((await status([run(SHA, 'failure')])).outcome).toBe('red');
    expect((await status([run(SHA, 'cancelled')])).outcome).toBe('red');
  });

  it('does not take a run of another revision as proof', async () => {
    const result = await status([run('b'.repeat(40), 'success')]);
    expect(result.outcome).toBe('unknown');
    expect(result.detail).toContain('нет');
  });

  it('reports unknown for a run that has not finished', async () => {
    const result = await status([run(SHA, '', { status: 'in_progress' })]);
    expect(result.outcome).toBe('unknown');
  });

  it('takes the latest attempt of a rerun', async () => {
    const runs = [run(SHA, 'failure'), run(SHA, 'success', { attempt: 2 })];
    expect((await status(runs)).outcome).toBe('success');
    const newer = [run(SHA, 'success'), run(SHA, 'failure', { createdAt: '2026-11-29T11:00:00Z' })];
    expect((await status(newer)).outcome).toBe('red');
  });

  it('waits for a run to appear and gives up after the limit', async () => {
    process.env.FAKE_GH_RUNS = fake.runs([]);
    const result = await ciStatus({ revision: SHA, gh, appearMs: 50, pollMs: 10 });
    expect(result.outcome).toBe('unknown');
  });

  it('reports unknown when gh fails or is missing', async () => {
    process.env.FAKE_GH_EXIT = '4';
    const failed = await ciStatus({ revision: SHA, gh, wait: false });
    expect(failed.outcome).toBe('unknown');
    expect(failed.detail).toContain('not logged in');
    const missing = await ciStatus({ revision: SHA, gh: join(fake.dir, 'no-gh'), wait: false });
    expect(missing.outcome).toBe('unknown');
  });
});

describe('ci:status as a command', () => {
  it('stops with its own code when the local origin/main is behind the server', () => {
    const repo = new TempRepo();
    const other = new TempRepo();
    const spare = mkdtempSync(join(tmpdir(), 'ziu-ci-'));
    try {
      repo.write('a.txt', '1\n').commit('base');
      const origin = join(spare, 'origin.git');
      repo.git('init', '-q', '--bare', origin);
      repo.git('remote', 'add', 'origin', origin);
      repo.git('push', '-q', 'origin', 'work:main');
      repo.git('fetch', '-q', 'origin');
      const runs = fake.runs([run(repo.git('rev-parse', 'HEAD').trim(), 'success')]);
      const env = { PATH: fake.path(), FAKE_GH_RUNS: runs };
      expect(repo.run(['tools/ci-status.mjs'], env).status).toBe(EXIT.success);
      other.git('remote', 'add', 'origin', origin);
      other.git('fetch', '-q', 'origin');
      other.git('reset', '-q', '--hard', 'origin/main');
      other.write('a.txt', '2\n').commit('elsewhere');
      other.git('push', '-q', 'origin', 'work:main');
      const behind = repo.run(['tools/ci-status.mjs'], env);
      expect(behind.status).toBe(EXIT.behind);
      expect(behind.output).toContain('CI003');
    } finally {
      repo.cleanup();
      other.cleanup();
      rmSync(spare, { recursive: true, force: true });
    }
  });
});
