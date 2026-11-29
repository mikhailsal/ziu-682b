// Tests of the checks sandbox tools/sandbox.sh (plan, section 16, «Песочница проверок»).
import { spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { homedir, tmpdir, userInfo } from 'node:os';
import { dirname, join } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { PRIVATE } from './repo/rules.mjs';

const SCRIPT = join(import.meta.dirname, 'sandbox.sh');
// every private path of tools/repo/rules.mjs, at the root and deeper: .gitignore keeps these names
// out at any depth, so a path added there is tested here without a second list
const PRIVATE_DIRS = PRIVATE.filter((entry) => entry.endsWith('/')).map((entry) =>
  entry.slice(0, -1),
);
const PRIVATE_FILES = PRIVATE.filter((entry) => !entry.endsWith('/')).map((entry) =>
  entry.replace('*', '.local'),
);
const HIDDEN_DIRS = [...PRIVATE_DIRS, ...PRIVATE_DIRS.map((dir) => `docs/sub/${dir}`)];
const HIDDEN_FILES = [...PRIVATE_FILES, ...PRIVATE_FILES.map((file) => `notes/${file}`)];

function bwrapWorks(): boolean {
  const probe = spawnSync('bwrap', ['--ro-bind', '/', '/', 'true'], { stdio: 'ignore' });
  return probe.status === 0;
}

interface Result {
  status: number | null;
  stdout: string;
  stderr: string;
}

function run(project: string, args: string[], env: NodeJS.ProcessEnv = process.env): Result {
  const result = spawnSync(join(project, 'tools', 'sandbox.sh'), args, {
    cwd: project,
    encoding: 'utf8',
    env,
  });
  return { status: result.status, stdout: result.stdout, stderr: result.stderr };
}

/** A throwaway project with the script, a git repository and the directories the sandbox hides. */
function makeProject(): string {
  const project = mkdtempSync(join(tmpdir(), 'ziu-sandbox-'));
  mkdirSync(join(project, 'tools'));
  writeFileSync(join(project, 'tools', 'sandbox.sh'), readFileSync(SCRIPT), { mode: 0o755 });
  spawnSync('git', ['init', '-q', project]);
  for (const hidden of HIDDEN_DIRS) {
    mkdirSync(join(project, hidden), { recursive: true });
    writeFileSync(join(project, hidden, 'secret.txt'), 'not for dependency code\n');
  }
  for (const file of HIDDEN_FILES) {
    mkdirSync(dirname(join(project, file)), { recursive: true });
    writeFileSync(join(project, file), 'not for dependency code\n');
  }
  mkdirSync(join(project, '.githooks'));
  writeFileSync(join(project, '.githooks', 'pre-push'), '#!/bin/sh\n', { mode: 0o755 });
  writeFileSync(join(project, 'tools', 'other.mjs'), '// a tool\n');
  return project;
}

/** PATH with bash and dirname only, so `command -v bwrap` fails. */
function pathWithoutBwrap(root: string): string {
  const bin = join(root, 'bin-no-bwrap');
  mkdirSync(bin);
  for (const tool of ['bash', 'dirname']) {
    const found = spawnSync('bash', ['-c', `command -v ${tool}`], { encoding: 'utf8' });
    symlinkSync(found.stdout.trim(), join(bin, tool));
  }
  return bin;
}

let project = '';
beforeAll(() => {
  project = makeProject();
});
afterAll(() => {
  rmSync(project, { recursive: true, force: true });
});

describe('sandbox.sh without a command or without bwrap', () => {
  it('refuses to run without a command (ENV010)', () => {
    const result = run(project, ['--net']);
    expect(result.status).toBe(2);
    expect(result.stderr).toContain('ENV010');
  });

  it('runs the command directly and says so when bwrap is missing', () => {
    const env = { ...process.env, PATH: pathWithoutBwrap(mkdtempSync(join(project, 'p-'))) };
    const result = run(project, ['bash', '-c', 'echo direct'], env);
    expect(result.status).toBe(0);
    expect(result.stdout).toBe('direct\n');
    expect(result.stderr).toContain('без песочницы');
  });

  it('refuses to run without HOME (ENV011)', () => {
    const env = { ...process.env };
    delete env.HOME;
    const result = run(project, ['bash', '-c', 'echo must-not-run'], env);
    expect(result.status).not.toBe(0);
    expect(result.stdout).toBe('');
    expect(result.stderr).toContain('ENV011');
  });

  it('refuses with HOOK010 in --required mode when bwrap is missing', () => {
    const env = { ...process.env, PATH: pathWithoutBwrap(mkdtempSync(join(project, 'q-'))) };
    const result = run(project, ['--required', 'bash', '-c', 'echo must-not-run'], env);
    expect(result.status).toBe(1);
    expect(result.stdout).toBe('');
    expect(result.stderr).toContain('HOOK010');
  });
});

const inside = (script: string, extra: string[] = []): Result =>
  run(project, [...extra, 'bash', '-c', script], { ...process.env, GH_TOKEN: 'sentinel-token' });

describe.skipIf(!bwrapWorks())('sandbox.sh isolation', () => {
  it.each([[[]], [['--net']]])('hides the private paths (mode %j)', (mode: string[]) => {
    for (const hidden of HIDDEN_DIRS) {
      const result = inside(`cat ${hidden}/secret.txt`, mode);
      expect(result.status, hidden).not.toBe(0);
    }
    for (const file of HIDDEN_FILES) expect(inside(`cat ${file}`, mode).stdout, file).toBe('');
    expect(inside('ls -A "$HOME"', mode).stdout).not.toContain('.config');
  });

  it('hides the host sockets under /run, the resolver too without the network', () => {
    expect(inside(`ls -A /run/user/${String(process.getuid?.() ?? 0)}`).stdout).toBe('');
    expect(inside('test -e /run/docker.sock').status).not.toBe(0);
    expect(inside('test -e /run/systemd/resolve').status).not.toBe(0);
  });

  it.each([[[]], [['--net']]])(
    'keeps the hook and this script read-only, the other tools writable (mode %j)',
    (mode: string[]) => {
      expect(inside('echo x >> .githooks/pre-push', mode).status).not.toBe(0);
      expect(inside('echo x >> tools/sandbox.sh', mode).status).not.toBe(0);
      expect(inside('echo "// x" >> tools/other.mjs', mode).status).toBe(0);
    },
  );

  it('leaves only Node, the npm cache and the browsers in the home directory', () => {
    const result = inside('ls -A "$HOME"');
    expect(result.status).toBe(0);
    const nodePrefix = dirname(dirname(process.execPath));
    const allowed = new Set(['.npm', '.cache']);
    for (const path of [nodePrefix, project]) {
      if (path.startsWith(homedir() + '/'))
        allowed.add(path.slice(homedir().length + 1).split('/')[0] ?? '');
    }
    const entries = result.stdout.split('\n').filter((line) => line !== '');
    expect(entries.filter((entry) => !allowed.has(entry))).toEqual([]);
    expect(inside('test -e "$HOME/.config/gh"').status).not.toBe(0);
  });

  it('passes no secrets through the environment, and CHECK_BASE and CI through', () => {
    expect(inside('printf %s "${GH_TOKEN:-}"').stdout).toBe('');
    const env = { ...process.env, CHECK_BASE: 'a'.repeat(40), CI: 'true' };
    const result = run(project, ['bash', '-c', 'printf "%s %s" "$CHECK_BASE" "$CI"'], env);
    expect(result.stdout).toBe(`${'a'.repeat(40)} true`);
  });

  it("hides the account's own home when HOME is set to another directory", () => {
    const account = userInfo().homedir;
    const home = mkdtempSync(join(project, 'other-home-'));
    const env = { ...process.env, HOME: home };
    const result = run(project, ['bash', '-c', `ls -A '${account}'`], env);
    expect(result.status, result.stderr).toBe(0);
    // only the way to what is bound back: the project, Node and the other home
    const allowed = new Set<string>();
    for (const path of [dirname(dirname(process.execPath)), project, home]) {
      if (path.startsWith(account + '/'))
        allowed.add(path.slice(account.length + 1).split('/')[0] ?? '');
    }
    const entries = result.stdout.split('\n').filter((line) => line !== '');
    expect(entries.filter((entry) => !allowed.has(entry))).toEqual([]);
  });
});

describe.skipIf(!bwrapWorks())('sandbox.sh, git and the network', () => {
  it('keeps .git read-only and the project writable', () => {
    expect(inside('touch .git/probe').status).not.toBe(0);
    expect(inside('touch probe && rm probe').status).toBe(0);
  });

  it('shows no git history to dependency code that has the network', () => {
    // a stash or an amended commit can still hold a private file in the object store
    expect(inside('ls -A .git').stdout).toContain('HEAD');
    expect(inside('ls -A .git', ['--net']).stdout).toBe('');
  });

  it('has no network in checks mode', () => {
    const connect =
      "require('node:net').connect(80, '192.0.2.1').on('error', e => { console.log(e.code); process.exit(0); });";
    const result = inside(`node -e "${connect}"`);
    expect(result.stdout.trim()).toBe('ENETUNREACH');
  });

  it('returns the exit code of the command', () => {
    expect(inside('exit 7').status).toBe(7);
  });

  it('refuses a Node whose directory holds the home directory (ENV012)', () => {
    const home = mkdtempSync(join(project, 'home-'));
    mkdirSync(join(home, 'bin'));
    writeFileSync(join(home, 'bin', 'node'), `#!/bin/sh\nexec ${process.execPath} "$@"\n`, {
      mode: 0o755,
    });
    const env = {
      ...process.env,
      HOME: home,
      PATH: `${join(home, 'bin')}:${process.env.PATH ?? ''}`,
    };
    const result = run(project, ['bash', '-c', 'echo must-not-run'], env);
    expect(result.status).toBe(1);
    expect(result.stdout).toBe('');
    expect(result.stderr).toContain('ENV012');
  });
});
