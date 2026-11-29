// npm run check, npm run check:fast and npm run setup in a temporary repository, with npm
// replaced by a stand-in (plan, sections 11.1 and 11.3).
import { copyFileSync, realpathSync, symlinkSync } from 'node:fs';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { STAGES } from './check.mjs';
import { atLeast } from './setup.mjs';
import { FakeBin } from './testing/fake-bin';
import { PROJECT, TempRepo } from './testing/temp-repo';

let repo: TempRepo;
let fake: FakeBin;
beforeEach(() => {
  repo = new TempRepo();
  fake = new FakeBin(['npm']);
  repo.write('a.txt', '1\n').commit('base');
});
afterEach(() => {
  repo.cleanup();
  fake.cleanup();
});

function check(args: string[] = [], env: NodeJS.ProcessEnv = {}) {
  return repo.run(['tools/check.mjs', ...args], { PATH: fake.path(), ...env });
}

describe('npm run check', () => {
  it('runs every stage in order and sums them up', () => {
    const result = check();
    expect(result.status, result.output).toBe(0);
    const order = [...result.stdout.matchAll(/^== (\S+): прошёл/gm)].map((match) => match[1]);
    expect(order).toEqual(STAGES.map((stage) => stage.name));
    expect(result.stdout).toContain(`прошли все этапы (${String(STAGES.length)})`);
  });

  it('drops the slow stages in check:fast', () => {
    const result = check(['--fast']);
    expect(result.status).toBe(0);
    expect(result.stdout).not.toContain('== build');
  });

  it('stops at the first failure and names the repeat command', () => {
    const result = check([], { FAKE_NPM: 'fail' });
    expect(result.status).toBe(1);
    expect(result.stdout).toContain('упал format:check');
    expect(result.stdout).toContain('Повтор этапа: npm run format:check');
    expect(result.stdout).not.toContain('== lint\n');
  });

  it('puts a stage with nothing to check into the summary', () => {
    const result = check([], { FAKE_NPM: 'empty' });
    expect(result.stdout).toMatch(/Сводка: .*lint \(нет файлов для проверки\)/);
  });

  it('fails when the checks leave a changed or new file', () => {
    const dirty = check([], { FAKE_NPM: 'dirty' });
    expect(dirty.status).toBe(1);
    expect(dirty.stderr).toContain('CHECK001');
    repo.git('checkout', '-q', 'a.txt');
    expect(check([], { FAKE_NPM: 'untracked' }).stderr).toContain('CHECK001');
  });

  it('fails when the checks change a file that was already changed or new', () => {
    repo.write('a.txt', '5\n');
    expect(check([], { FAKE_NPM: 'dirty' }).stderr).toContain('CHECK001');
    repo.git('checkout', '-q', 'a.txt');
    repo.write('left-behind.txt', 'old\n');
    expect(check([], { FAKE_NPM: 'untracked' }).stderr).toContain('CHECK001');
    expect(check().stderr).not.toContain('CHECK001');
  });

  it('fails when git cannot read the state of the working tree', () => {
    const result = check([], { GIT_DIR: join(repo.dir, 'no-such-git-dir') });
    expect(result.status).toBe(1);
    expect(result.stderr).toContain('CHECK001');
    expect(result.stderr).toContain('git status или git diff не выполнился');
  });

  it('warns while the hook is not installed', () => {
    expect(check().stderr).toContain('npm run hooks:install');
    repo.git('config', 'core.hooksPath', '.githooks');
    expect(check().stderr).not.toContain('npm run hooks:install');
  });
});

describe('an unexpected failure of a tool', () => {
  it('prints INTERNAL with the stack and ends with code 70', () => {
    const report = pathToFileURL(join(PROJECT, 'tools', 'lib', 'report.mjs')).href;
    const script = `import { runTool } from ${JSON.stringify(report)};
await runTool('tools/x.mjs', () => { throw new Error('boom'); });`;
    const result = repo.run([process.execPath, '--input-type=module', '-e', script]);
    expect(result.status).toBe(70);
    expect(result.stderr).toContain('INTERNAL tools/x.mjs');
    expect(result.stderr).toContain('Error: boom');
  });
});

describe('npm run setup', () => {
  it('passes on a branch named main and prints the rename command', () => {
    copyFileSync(join(PROJECT, '.nvmrc'), join(repo.dir, '.nvmrc'));
    copyFileSync(join(PROJECT, 'package.json'), join(repo.dir, 'package.json'));
    repo.git('branch', '-m', 'work', 'main');
    const result = repo.run(['tools/setup.mjs', '--no-browser']);
    expect(result.status, result.output).toBe(0);
    expect(result.stdout).toContain('git branch -m main work');
    expect(repo.git('config', '--get', 'core.hooksPath').trim()).toBe('.githooks');
  });

  it('fails without shellcheck or with another Node major version', () => {
    copyFileSync(join(PROJECT, 'package.json'), join(repo.dir, 'package.json'));
    repo.write('.nvmrc', '99.0.0\n');
    const old = repo.run(['tools/setup.mjs', '--no-browser']);
    expect(old.status).toBe(1);
    expect(old.output).toMatch(/НЕТ Node\.js/);
    expect(old.output).toContain('ENV001');
    copyFileSync(join(PROJECT, '.nvmrc'), join(repo.dir, '.nvmrc'));
    const bin = new FakeBin([]);
    try {
      for (const tool of ['git', 'npm', 'node']) {
        const found = repo.run(['bash', '-c', `command -v ${tool}`]).stdout.trim();
        symlinkSync(realpathSync(found), join(bin.dir, tool));
      }
      const bare = repo.run(['tools/setup.mjs', '--no-browser'], { PATH: bin.dir });
      expect(bare.status).toBe(1);
      expect(bare.output).toContain('ENV003');
    } finally {
      bin.cleanup();
    }
  });

  it('installs only the hook with --hook-only (npm run hooks:install)', () => {
    const result = repo.run(['tools/setup.mjs', '--hook-only'], { PATH: fake.path() });
    expect(result.status, result.output).toBe(0);
    expect(repo.git('config', '--get', 'core.hooksPath').trim()).toBe('.githooks');
    expect(result.output).not.toContain('Node.js');
    expect(result.output).not.toContain('shellcheck');
  });

  it('compares versions part by part', () => {
    expect(atLeast('v24.22.0', '24.22.0')).toBe(true);
    expect(atLeast('11.10.0', '11.6.0')).toBe(true);
    expect(atLeast('24.9.1', '24.22.0')).toBe(false);
  });
});
