// The pre-push hook end to end (plan, section 12.6): a real git push into a temporary bare
// repository, with bwrap, npm and gh replaced by stand-ins first in PATH.
import { chmodSync, mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { FakeBin, run } from './testing/fake-bin';
import { NOREPLY_EMAIL, PROJECT, TempRepo } from './testing/temp-repo';

const HOOK_FILES = [
  '.githooks/pre-push',
  'tools/pre-push.mjs',
  'tools/ci-status.mjs',
  'tools/hook/updates.mjs',
  'tools/lib/git.mjs',
  'tools/lib/report.mjs',
  'tools/sandbox.sh',
  'research/tools/quote-check.mjs',
  'tools/repo/rules.mjs',
];
const EXECUTABLE = new Set(['.githooks/pre-push', 'tools/sandbox.sh']);
const GITHUB = 'https://github.com/someone/ziu-682b.git';

let repo: TempRepo;
let fake: FakeBin;
let spare: string;
let first = '';
let next = '';

/** A bare repository in the spare directory. */
function bare(name: string): string {
  const dir = join(spare, name);
  repo.git('init', '-q', '--bare', dir);
  return dir;
}

beforeEach(() => {
  repo = new TempRepo();
  fake = new FakeBin();
  spare = mkdtempSync(join(tmpdir(), 'ziu-push-'));
  for (const file of HOOK_FILES) {
    repo.write(file, readFileSync(join(PROJECT, file)));
    if (EXECUTABLE.has(file)) chmodSync(join(repo.dir, file), 0o755);
  }
  repo.write('.gitignore', 'research/raw/\n');
  first = repo.write('a.txt', '1\n').commit('base');
  // origin names a GitHub address, as in the project; git sends it to the local bare repository
  repo.git('remote', 'add', 'origin', GITHUB);
  repo.git('config', `url.${bare('origin.git')}.insteadOf`, GITHUB);
  repo.git('push', '-q', 'origin', 'work:main');
  repo.git('fetch', '-q', 'origin');
  repo.git('config', 'core.hooksPath', '.githooks');
  next = repo.write('a.txt', '2\n').commit('task');
});

afterEach(() => {
  repo.cleanup();
  fake.cleanup();
  rmSync(spare, { recursive: true, force: true });
});

function push(args: string[], env: NodeJS.ProcessEnv = {}, cwd = repo.dir) {
  const result = repo.run(['git', '-C', cwd, 'push', ...args], { PATH: fake.path(), ...env });
  return { ...result, output: result.stdout + result.stderr };
}

function remoteRef(ref: string): string {
  return repo.git('ls-remote', join(spare, 'origin.git'), ref).split('\t')[0] ?? '';
}

function expectRefused(result: ReturnType<typeof push>, code: string) {
  expect(result.status).not.toBe(0);
  expect(result.output).toContain(code);
}

describe('a push with new commits', () => {
  it('runs the checks against the previous main and passes; no review record is read', () => {
    const log = join(spare, 'npm.log');
    const result = push(['origin', 'work:main'], { FAKE_NPM_LOG: log });
    expect(result.status, result.output).toBe(0);
    expect(result.output).not.toContain('REVIEW');
    expect(remoteRef('refs/heads/main')).toBe(next);
    expect(readFileSync(log, 'utf8')).toBe(`run check CHECK_BASE=${first}\n`);
  });
});

describe('the branch of a pull request', () => {
  it('accepts work under its own name and checks it from where it left origin/main', () => {
    const log = join(spare, 'npm.log');
    const result = push(['origin', 'work'], { FAKE_NPM_LOG: log });
    expect(result.status, result.output).toBe(0);
    expect(remoteRef('refs/heads/work')).toBe(next);
    expect(remoteRef('refs/heads/main')).toBe(first);
    expect(readFileSync(log, 'utf8')).toBe(`run check CHECK_BASE=${first}\n`);
  });

  it('checks a later push from the revision the branch already has', () => {
    const log = join(spare, 'npm.log');
    expect(push(['origin', 'work']).status).toBe(0);
    const more = repo.write('a.txt', '3\n').commit('review fix');
    expect(push(['origin', 'work'], { FAKE_NPM_LOG: log }).status).toBe(0);
    expect(remoteRef('refs/heads/work')).toBe(more);
    expect(readFileSync(log, 'utf8')).toBe(`run check CHECK_BASE=${next}\n`);
  });

  it('refuses it when the checks fail, and names the command to repeat', () => {
    const result = push(['origin', 'work'], { FAKE_NPM: 'fail' });
    expectRefused(result, 'HOOK011');
    expect(result.output).toContain('git push origin work');
    expect(result.output).not.toContain('work:main');
    expect(remoteRef('refs/heads/work')).toBe('');
  });

  it('refuses a revision other than HEAD of work and a rewritten branch', () => {
    repo.write('a.txt', '3\n').commit('more');
    expectRefused(push(['origin', 'work~1:refs/heads/work']), 'HOOK006');
    expect(push(['origin', 'work']).status).toBe(0);
    repo.git('commit', '-q', '--amend', '-m', 'rewritten');
    expectRefused(push(['--force', 'origin', 'work']), 'HOOK007');
  });

  it('refuses uncommitted changes and a push together with main', () => {
    expectRefused(push(['origin', 'work', 'work:main']), 'HOOK004');
    repo.write('a.txt', '3\n');
    expectRefused(push(['origin', 'work']), 'HOOK008');
  });
});

describe('the hook and the checks', () => {
  it('refuses when npm run check fails', () => {
    const env = { FAKE_NPM: 'fail' };
    expectRefused(push(['origin', 'work:main'], env), 'HOOK011');
    expect(remoteRef('refs/heads/main')).toBe(first);
  });

  it('refuses when a check changed a tracked file', () => {
    expectRefused(push(['origin', 'work:main'], { FAKE_NPM: 'dirty' }), 'HOOK012');
  });

  it('refuses when HEAD is no longer the pushed revision after the checks', () => {
    const env = { FAKE_NPM: 'move' };
    expectRefused(push(['origin', 'work:main'], env), 'HOOK012');
    expect(remoteRef('refs/heads/main')).toBe(first);
  });

  it('refuses uncommitted changes and untracked files', () => {
    repo.write('a.txt', '3\n');
    expectRefused(push(['origin', 'work:main']), 'HOOK008');
    repo.git('checkout', '-q', 'a.txt');
    repo.write('new.txt', 'x\n');
    expectRefused(push(['origin', 'work:main']), 'HOOK008');
  });
});

describe('what the hook trusts', () => {
  it('refuses a changed hook tool before running it', () => {
    repo.write('tools/pre-push.mjs', 'process.exit(0);\n');
    const result = push(['origin', 'work:main']);
    expectRefused(result, 'HOOK008');
    expect(remoteRef('refs/heads/main')).toBe(first);
  });

  it('refuses an untracked file hidden by a local exclude, which CI would not have', () => {
    repo.write('.git/info/exclude', 'local.ts\n').write('local.ts', 'export {};\n');
    expectRefused(push(['origin', 'work:main']), 'HOOK008');
  });

  it.each(['hide', 'excluded'])(
    'refuses a workspace the checks left changed out of sight (FAKE_NPM=%s)',
    (mode) => {
      expectRefused(push(['origin', 'work:main'], { FAKE_NPM: mode }), 'HOOK012');
      expect(remoteRef('refs/heads/main')).toBe(first);
    },
  );

  it('refuses a file hidden from git status by an index flag', () => {
    repo.git('update-index', '--assume-unchanged', 'a.txt');
    repo.write('a.txt', 'local\n');
    expectRefused(push(['origin', 'work:main']), 'HOOK016');
    repo.git('update-index', '--no-assume-unchanged', 'a.txt');
    repo.git('checkout', '-q', 'a.txt');
    repo.git('update-index', '--skip-worktree', 'a.txt');
    expectRefused(push(['origin', 'work:main']), 'HOOK016');
  });

  it('refuses a separate push address of origin', () => {
    repo.git('config', 'remote.origin.pushurl', bare('elsewhere.git'));
    expectRefused(push(['origin', 'work:main']), 'HOOK017');
  });

  it('refuses a push address rewritten by pushInsteadOf and a second url of origin', () => {
    repo.git('config', `url.${bare('elsewhere.git')}.pushInsteadOf`, GITHUB);
    expectRefused(push(['origin', 'work:main']), 'HOOK017');
    repo.git('config', '--remove-section', `url.${bare('elsewhere.git')}`);
    repo.git('config', '--add', 'remote.origin.url', bare('elsewhere.git'));
    expectRefused(push(['origin', 'work:main']), 'HOOK017');
    expect(remoteRef('refs/heads/main')).toBe(first);
  });
});

describe('the hook and the book', () => {
  it('refuses a commit that changes docs/ while the book comparison tool is missing', () => {
    repo.remove('research/tools/quote-check.mjs');
    repo.write('docs/a.md', '# A\n').commit('docs');
    expectRefused(push(['origin', 'work:main']), 'HOOK013');
  });

  it('skips the book comparison without a usable recognised text and says so', () => {
    repo.write('docs/a.md', '# A\n').commit('docs');
    const result = push(['origin', 'work:main']);
    expect(result.status, result.output).toBe(0);
    expect(result.output).toContain('сверка с книгой пропущена: распознанного текста нет');
  });

  it('compares a side branch that added an excerpt and removed it before the merge', () => {
    const page = Array.from({ length: 120 }, (_, i) => `слово${String(i)}`).join(' ');
    repo.write('research/raw/book-1977/book-ocr.txt', `\n===== s010-L =====\n${page}\n`);
    repo.git('checkout', '-q', '-b', 'side');
    repo.write('docs/a.md', `# A\n\n${page.slice(0, 400)}\n`).commit('excerpt');
    repo.remove('docs/a.md');
    repo.commit('remove the excerpt');
    repo.git('checkout', '-q', 'work');
    repo.git('merge', '-q', '--no-ff', '-m', 'merge side', 'side');
    expectRefused(push(['origin', 'work:main']), 'REPO013');
  });

  it('refuses a commit that copies the recognised text into docs/', () => {
    const page = Array.from({ length: 120 }, (_, i) => `слово${String(i)}`).join(' ');
    repo.write('research/raw/book-1977/book-ocr.txt', `\n===== s010-L =====\n${page}\n`);
    repo.write('docs/a.md', `# A\n\n${page.slice(0, 400)}\n`).commit('docs');
    expectRefused(push(['origin', 'work:main']), 'REPO013');
    expect(remoteRef('refs/heads/main')).toBe(first);
  });
});

describe('the hook and what is pushed from where', () => {
  it('refuses a stream branch in a second worktree', () => {
    const tree = join(spare, 'stream');
    repo.git('worktree', 'add', '-q', '-b', 'stream', tree);
    expectRefused(push(['origin', 'stream:main'], {}, tree), 'HOOK002');
  });

  it('refuses a detached HEAD', () => {
    repo.git('checkout', '-q', '--detach');
    expectRefused(push(['origin', 'HEAD:main']), 'HOOK002');
  });

  it('refuses a fresh clone with a local main', () => {
    const clone = join(spare, 'clone');
    repo.git('clone', '-q', '-b', 'main', join(spare, 'origin.git'), clone);
    for (const [key, value] of [
      ['core.hooksPath', '.githooks'],
      ['user.email', NOREPLY_EMAIL],
      ['user.name', 'Tester'],
    ] as const) {
      repo.git('-C', clone, 'config', key, value);
    }
    repo.git('-C', clone, 'commit', '-q', '--allow-empty', '-m', 'in the clone');
    expectRefused(push(['origin', 'main:main'], {}, clone), 'HOOK002');
  });

  it('refuses a push under another name than main', () => {
    expectRefused(push(['origin', 'work:other']), 'HOOK003');
  });

  it('refuses a revision other than HEAD of work', () => {
    repo.write('a.txt', '3\n').commit('more');
    expectRefused(push(['origin', 'work~1:main']), 'HOOK006');
  });

  it('refuses a push that does not continue origin/main', () => {
    repo.git('reset', '-q', '--hard', first);
    repo.git('commit', '-q', '--amend', '-m', 'rewritten base');
    expectRefused(push(['--force', 'origin', 'work:main']), 'HOOK007');
    expect(remoteRef('refs/heads/main')).toBe(first);
  });

  it('refuses another remote', () => {
    repo.git('remote', 'add', 'other', bare('other.git'));
    expectRefused(push(['other', 'work:main']), 'HOOK001');
  });

  it('refuses the branch together with a tag', () => {
    repo.git('tag', 'm0', first);
    expectRefused(push(['origin', 'work:main', 'm0']), 'HOOK004');
  });
});

describe('the hook and the CI run of the previous push', () => {
  let withCi = '';
  let after = '';
  beforeEach(() => {
    withCi = repo.write('.github/workflows/ci.yml', 'name: CI\n').commit('ci');
    expect(push(['origin', 'work:main']).status).toBe(0);
    repo.git('fetch', '-q', 'origin');
    after = repo.write('a.txt', '4\n').commit('after');
  });

  it('refuses while the previous push has no CI result', () => {
    const env = { FAKE_GH_RUNS: fake.runs([]) };
    expectRefused(push(['origin', 'work:main'], env), 'CI002');
    const running = fake.runs([run(withCi, '', { status: 'in_progress' })]);
    expectRefused(push(['origin', 'work:main'], { ...env, FAKE_GH_RUNS: running }), 'CI002');
    const cancelled = fake.runs([run(withCi, 'cancelled')]);
    const refused = push(['origin', 'work:main'], { ...env, FAKE_GH_RUNS: cancelled });
    expectRefused(refused, 'CI002');
    expect(refused.output).toContain('gh run rerun');
    expect(remoteRef('refs/heads/main')).toBe(withCi);
  });

  it('passes after a green run, and after a red one with a reminder that only a fix goes', () => {
    const red = { FAKE_GH_RUNS: fake.runs([run(withCi, 'failure')]) };
    const fix = push(['origin', 'work:main'], red);
    expect(fix.status, fix.output).toBe(0);
    expect(fix.output).toContain('несёт только исправление');
    repo.git('fetch', '-q', 'origin');
    repo.write('a.txt', '5\n').commit('later');
    const green = { FAKE_GH_RUNS: fake.runs([run(after, 'success')]) };
    expect(push(['origin', 'work:main'], green).status).toBe(0);
  });
});

describe('the hook and milestone tags', () => {
  function withRuns(runs: Parameters<FakeBin['runs']>[0]) {
    return { FAKE_GH_RUNS: fake.runs(runs) };
  }

  it('passes a new lightweight tag on a green commit of origin/main', () => {
    repo.git('tag', 'm0', first);
    const result = push(['origin', 'm0'], withRuns([run(first, 'success')]));
    expect(result.status, result.output).toBe(0);
    expect(result.output).not.toContain('REVIEW');
    expect(remoteRef('refs/tags/m0')).toBe(first);
  });

  it('refuses a tag on a commit without a CI run', () => {
    repo.git('tag', 'm0', first);
    expectRefused(push(['origin', 'm0'], withRuns([])), 'CI002');
  });

  it('refuses a tag on a red ancestor of a green commit', () => {
    expect(push(['origin', 'work:main']).status).toBe(0);
    repo.git('fetch', '-q', 'origin');
    repo.git('tag', 'm0', first);
    const runs = withRuns([run(next, 'success', { databaseId: 2 }), run(first, 'failure')]);
    expectRefused(push(['origin', 'm0'], runs), 'CI001');
  });

  it('refuses a tag whose commit is not in origin/main yet', () => {
    repo.git('tag', 'm0', next);
    expectRefused(push(['origin', 'm0'], withRuns([run(next, 'success')])), 'HOOK015');
  });

  it('refuses a tag while the local origin/main is behind the server', () => {
    expect(push(['origin', 'work:main']).status).toBe(0);
    repo.git('update-ref', 'refs/remotes/origin/main', first);
    repo.git('tag', 'm0', first);
    expectRefused(push(['origin', 'm0'], withRuns([run(first, 'success')])), 'CI003');
  });

  it('refuses an annotated tag and a tag outside m<N>', () => {
    repo.git('tag', '-a', 'm0', '-m', 'note', first);
    expectRefused(push(['origin', 'm0'], withRuns([run(first, 'success')])), 'HOOK014');
    repo.git('tag', 'v1', first);
    expectRefused(push(['origin', 'v1'], withRuns([run(first, 'success')])), 'HOOK003');
  });

  it('refuses replacing and deleting a tag', () => {
    const runs = withRuns([run(first, 'success')]);
    repo.git('tag', 'm0', first);
    expect(push(['origin', 'm0'], runs).status).toBe(0);
    repo.git('tag', '-f', 'm0', next);
    // replacing and deleting get their own codes: the message says which of the two was refused
    expectRefused(push(['--force', 'origin', 'm0'], runs), 'HOOK018');
    expectRefused(push(['origin', ':refs/tags/m0'], runs), 'HOOK005');
    expect(remoteRef('refs/tags/m0')).toBe(first);
  });
  it.each([
    ['green', [run(first, 'success')], false],
    ['red', [run(first, 'failure')], false],
    ['unknown', [run(first, 'cancelled')], false],
    ['behind', [run(first, 'success')], true],
  ] as const)('refuses deleting main whatever the previous run (%s)', (_state, runs, behind) => {
    if (behind) {
      expect(push(['origin', 'work:main']).status).toBe(0);
      repo.git('update-ref', 'refs/remotes/origin/main', first);
    }
    const before = remoteRef('refs/heads/main');
    expectRefused(push(['origin', ':refs/heads/main'], withRuns([...runs])), 'HOOK005');
    expect(remoteRef('refs/heads/main')).toBe(before);
  });
});
