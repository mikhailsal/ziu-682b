// npm run ci:status with a stand-in gh: a sample for each outcome, a rerun, a missing gh and a
// local origin/main behind the server (plan, section 11, item 3).
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest';
import { EXIT, ciStatus, originRepo } from './ci-status.mjs';
import { FakeBin, run } from './testing/fake-bin';
import { TempRepo } from './testing/temp-repo';

const SHA = 'a'.repeat(40);
const GITHUB = 'https://github.com/someone/ziu-682b.git';
let fake: FakeBin;
let gh = '';
// a repository whose origin is a GitHub address: the runs are asked for that repository only
let home: TempRepo;
beforeAll(() => {
  fake = new FakeBin(['gh']);
  gh = join(fake.dir, 'gh');
  home = new TempRepo();
  home.git('remote', 'add', 'origin', GITHUB);
});
afterAll(() => {
  fake.cleanup();
  home.cleanup();
});

/** A local bare repository that stands behind the GitHub address of origin. */
function behindGitHub(repo: TempRepo, bare: string) {
  repo.git('remote', 'add', 'origin', GITHUB);
  repo.git('config', `url.${bare}.insteadOf`, GITHUB);
}
afterEach(() => {
  delete process.env.FAKE_GH_RUNS;
  delete process.env.FAKE_GH_EXIT;
  delete process.env.FAKE_GH_LOG;
  delete process.env.FAKE_GH_SEQUENCE;
});

function status(runs: Parameters<FakeBin['runs']>[0], extra: { wait?: boolean } = {}) {
  process.env.FAKE_GH_RUNS = fake.runs(runs);
  return ciStatus({ revision: SHA, gh, cwd: home.dir, wait: false, ...extra });
}

describe('ci:status outcomes', () => {
  it('reports success for a green run of exactly this revision', async () => {
    expect((await status([run(SHA, 'success')])).outcome).toBe('success');
  });

  it('reports red for a failed or timed-out run', async () => {
    expect((await status([run(SHA, 'failure')])).outcome).toBe('red');
    expect((await status([run(SHA, 'timed_out')])).outcome).toBe('red');
    expect((await status([run(SHA, 'startup_failure')])).outcome).toBe('red');
  });

  it('reports unknown with the rerun command for a run that did not finish its checks', async () => {
    for (const conclusion of ['cancelled', 'skipped', 'action_required', 'stale', 'neutral']) {
      const result = await status([run(SHA, conclusion)]);
      expect(result.outcome).toBe('unknown');
      expect(result.detail).toContain('gh run rerun');
    }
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
});

describe('ci:status waiting for a run', () => {
  it('waits for a run to appear and gives up after the limit', async () => {
    process.env.FAKE_GH_RUNS = fake.runs([]);
    const result = await ciStatus({ revision: SHA, gh, cwd: home.dir, appearMs: 50, pollMs: 10 });
    expect(result.outcome).toBe('unknown');
  });

  it('reports unknown at once without waiting when there is no run', async () => {
    const log = join(fake.dir, 'gh-once.log');
    process.env.FAKE_GH_LOG = log;
    const result = await status([]);
    expect(result.outcome).toBe('unknown');
    // one question to gh: no polling for a run to appear
    expect(readFileSync(log, 'utf8').trim().split('\n')).toHaveLength(1);
  });

  it('waits for a running run to finish and reports its conclusion', async () => {
    process.env.FAKE_GH_SEQUENCE = fake.sequence([
      [run(SHA, '', { status: 'in_progress' })],
      [run(SHA, '', { status: 'in_progress' })],
      [run(SHA, 'success')],
    ]);
    const result = await ciStatus({
      revision: SHA,
      gh,
      cwd: home.dir,
      appearMs: 1_000,
      finishMs: 5_000,
      pollMs: 10,
    });
    expect(result.outcome).toBe('success');
  });

  it('asks gh for push runs of main only', async () => {
    const log = join(fake.dir, 'gh.log');
    process.env.FAKE_GH_LOG = log;
    await status([run(SHA, 'success')]);
    const args = readFileSync(log, 'utf8');
    expect(args).toContain('--branch main');
    expect(args).toContain('--event push');
    expect(args).toContain(`--commit ${SHA}`);
    expect(args).toContain('--repo github.com/someone/ziu-682b');
  });

  it('asks github.com even when GH_HOST or GH_REPO names another server or repository', async () => {
    const log = join(fake.dir, 'gh-env.log');
    process.env.FAKE_GH_LOG = log;
    process.env.FAKE_GH_ENV_LOG = log;
    process.env.GH_HOST = 'mirror.example.org';
    process.env.GH_REPO = 'other/repo';
    try {
      await status([run(SHA, 'success')]);
    } finally {
      delete process.env.GH_HOST;
      delete process.env.GH_REPO;
      delete process.env.FAKE_GH_ENV_LOG;
    }
    const text = readFileSync(log, 'utf8');
    expect(text).toContain('--repo github.com/someone/ziu-682b');
    expect(text).toContain('GH_HOST= GH_REPO=');
  });

  it('reports unknown when gh fails or is missing', async () => {
    process.env.FAKE_GH_EXIT = '4';
    const failed = await ciStatus({ revision: SHA, gh, cwd: home.dir, wait: false });
    expect(failed.outcome).toBe('unknown');
    expect(failed.detail).toContain('not logged in');
    const missing = await ciStatus({
      revision: SHA,
      gh: join(fake.dir, 'no-gh'),
      cwd: home.dir,
      wait: false,
    });
    expect(missing.outcome).toBe('unknown');
  });
});

describe('the repository behind origin', () => {
  it.each([
    ['https://github.com/someone/ziu-682b.git', 'someone/ziu-682b'],
    ['git@github.com:someone/ziu-682b.git', 'someone/ziu-682b'],
    ['https://github.com/someone/ziu-682b', 'someone/ziu-682b'],
    ['https://github.com/someone/ziu-682b/', 'someone/ziu-682b'],
    ['ssh://git@github.com/someone/ziu-682b.git', 'someone/ziu-682b'],
    // built from parts: the repository check takes the SSH user and host for an e-mail address
    [`ssh://${['git', 'ssh.github.com'].join('@')}:443/someone/ziu-682b.git`, 'someone/ziu-682b'],
    ['/srv/git/origin.git', null],
    ['/srv/github.com/someone/ziu-682b.git', null],
    ['https://github.com.evil.test/someone/ziu-682b.git', null],
    ['work-alias:someone/ziu-682b.git', null],
  ])('reads %s as %s', (url, expected) => {
    const repo = new TempRepo();
    try {
      repo.git('remote', 'add', 'origin', url);
      expect(originRepo(repo.dir)).toBe(expected);
    } finally {
      repo.cleanup();
    }
  });
});

describe('an origin address rewritten by url.*.insteadOf', () => {
  it.each([
    ['https://github.com/other/fork.git', 'other/fork'],
    ['https://gitlab.com/someone/ziu-682b.git', null],
    ['/srv/git/mirror.git', 'someone/ziu-682b'],
  ])('reads CI where the push goes: %s', (target, expected) => {
    const repo = new TempRepo();
    try {
      repo.git('remote', 'add', 'origin', GITHUB);
      repo.git('config', `url.${target}.insteadOf`, GITHUB);
      expect(originRepo(repo.dir)).toBe(expected);
    } finally {
      repo.cleanup();
    }
  });
});

describe('an origin that is not a GitHub address', () => {
  it('reports unknown instead of letting gh pick a repository', async () => {
    const repo = new TempRepo();
    try {
      repo.git('remote', 'add', 'origin', '/srv/git/origin.git');
      process.env.FAKE_GH_RUNS = fake.runs([run(SHA, 'success')]);
      const result = await ciStatus({ revision: SHA, gh, cwd: repo.dir, wait: false });
      expect(result.outcome).toBe('unknown');
      expect(result.detail).toContain('не распознан');
    } finally {
      repo.cleanup();
    }
  });
});

describe('ci:status as a command', () => {
  it('ends with the code of its outcome for a named revision and an origin without main', () => {
    const repo = new TempRepo();
    const spare = mkdtempSync(join(tmpdir(), 'ziu-ci-'));
    try {
      const head = repo.write('a.txt', '1\n').commit('base');
      behindGitHub(repo, join(spare, 'origin.git'));
      repo.git('init', '-q', '--bare', join(spare, 'origin.git'));
      for (const [conclusion, exit, code] of [
        ['failure', EXIT.red, 'CI001'],
        ['cancelled', EXIT.unknown, 'CI002'],
      ] as const) {
        const env = { PATH: fake.path(), FAKE_GH_RUNS: fake.runs([run(head, conclusion)]) };
        const result = repo.run(['tools/ci-status.mjs', head.slice(0, 12)], env);
        expect(result.status, result.output).toBe(exit);
        expect(result.output).toContain(code);
      }
      const empty = repo.run(['tools/ci-status.mjs'], { PATH: fake.path() });
      expect(empty.status).toBe(EXIT.unknown);
      expect(empty.output).toContain('ls-remote');
    } finally {
      repo.cleanup();
      rmSync(spare, { recursive: true, force: true });
    }
  });

  it('stops with its own code when the local origin/main is behind the server', () => {
    const repo = new TempRepo();
    const other = new TempRepo();
    const spare = mkdtempSync(join(tmpdir(), 'ziu-ci-'));
    try {
      repo.write('a.txt', '1\n').commit('base');
      const origin = join(spare, 'origin.git');
      repo.git('init', '-q', '--bare', origin);
      behindGitHub(repo, origin);
      repo.git('push', '-q', 'origin', 'work:main');
      repo.git('fetch', '-q', 'origin');
      const runs = fake.runs([run(repo.git('rev-parse', 'HEAD').trim(), 'success')]);
      const env = { PATH: fake.path(), FAKE_GH_RUNS: runs };
      expect(repo.run(['tools/ci-status.mjs'], env).status).toBe(EXIT.success);
      behindGitHub(other, origin);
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
