import {
  chmodSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  symlinkSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { delimiter, dirname, join, relative, resolve } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { hostPath } from './lib/git.mjs';
import { PROJECT, TempRepo } from './testing/temp-repo';

let repo: TempRepo | undefined;
afterEach(() => {
  repo?.cleanup();
  repo = undefined;
});

describe('the tools that run on the host and PATH', () => {
  it('drops node_modules/.bin, node-gyp-bin and every directory of the repository', () => {
    const base = mkdtempSync(join(tmpdir(), 'ziu-path-'));
    try {
      const root = join(base, 'ziu');
      const dir = (path: string) => {
        mkdirSync(join(base, path), { recursive: true });
        return join(base, path);
      };
      const kept = [dir('usr/bin'), dir('ziu-other/bin')];
      // a directory outside the repository that is a link into it, and links that do not resolve
      symlinkSync(dir('ziu/tools'), join(base, 'alias'));
      symlinkSync(join(root, 'later'), join(base, 'dangling'));
      const path = [
        dir('ziu/node_modules/.bin'),
        dir('node_modules/.bin'),
        dir('npm/node_modules/@npmcli/run-script/lib/node-gyp-bin'),
        join(root, 'tools'),
        root,
        '.',
        kept[0],
        join(base, 'alias'),
        join(base, 'dangling'),
        join(base, 'missing'),
        kept[1],
      ].join(delimiter);
      expect(hostPath(path, root).split(delimiter)).toEqual(kept);
    } finally {
      rmSync(base, { recursive: true, force: true });
    }
  });

  it('does not start a git planted in node_modules/.bin', () => {
    repo = new TempRepo();
    const bin = join(repo.dir, 'node_modules', '.bin');
    const marker = join(repo.dir, 'planted-ran');
    mkdirSync(bin, { recursive: true });
    writeFileSync(join(bin, 'git'), `#!/bin/sh\necho ran > '${marker}'\nexit 1\n`);
    chmodSync(join(bin, 'git'), 0o755);
    const path = `${bin}${delimiter}${process.env.PATH ?? ''}`;
    for (const tool of ['tools/ci-status.mjs', 'tools/review-gate.mjs', 'tools/check.mjs']) {
      repo.run([tool], { PATH: path });
      expect(existsSync(marker), tool).toBe(false);
    }
  });

  it.each([false, true])(
    'starts no git, node or bash planted in the repository from the hook (through a link: %s)',
    (throughLink) => {
      repo = new TempRepo();
      const planted = join(repo.dir, throughLink ? 'bin' : join('node_modules', '.bin'));
      const outside = mkdtempSync(join(tmpdir(), 'ziu-alias-'));
      const bin = throughLink ? join(outside, 'alias') : planted;
      if (throughLink) {
        mkdirSync(planted, { recursive: true });
        symlinkSync(planted, bin);
      }
      const marker = join(repo.dir, 'planted-ran');
      mkdirSync(planted, { recursive: true });
      for (const name of ['git', 'node', 'bash', 'grep']) {
        writeFileSync(join(planted, name), `#!/bin/sh\necho ${name} >> '${marker}'\nexit 0\n`);
        chmodSync(join(planted, name), 0o755);
      }
      repo.write('.githooks/pre-push', readFileSync(join(PROJECT, '.githooks', 'pre-push')));
      chmodSync(join(repo.dir, '.githooks', 'pre-push'), 0o755);
      repo.run([join(repo.dir, '.githooks', 'pre-push'), 'origin', 'x'], {
        PATH: `${bin}${delimiter}${process.env.PATH ?? ''}`,
      });
      rmSync(outside, { recursive: true, force: true });
      expect(existsSync(marker) ? readFileSync(marker, 'utf8') : '').toBe('');
    },
  );
});

describe('what the host-side tools load and start', () => {
  it('reaches only host-side files, which import node: built-ins, from the host-side tools', () => {
    const host =
      /^(tools\/(pre-push|review-gate|ci-status|setup|check)\.mjs|tools\/(hook|lib)\/[^/]+\.mjs|tools\/repo\/rules\.mjs|research\/tools\/[^/]+\.mjs)$/;
    const queue = ['pre-push', 'review-gate', 'ci-status', 'setup', 'check'].map(
      (name) => `tools/${name}.mjs`,
    );
    queue.push('research/tools/quote-check.mjs', 'research/tools/inventory.mjs');
    const seen = new Set<string>();
    for (let file = queue.pop(); file !== undefined; file = queue.pop()) {
      if (seen.has(file)) continue;
      seen.add(file);
      const text = readFileSync(join(PROJECT, file), 'utf8');
      const imports = /^(?:import|export)\b[^;]*?\bfrom\s+'([^']+)'|^import\s+'([^']+)'/gm;
      for (const match of text.matchAll(imports)) {
        const spec = match[1] ?? match[2] ?? '';
        if (spec.startsWith('node:')) continue;
        expect(spec.startsWith('.'), `${file} imports ${spec}`).toBe(true);
        queue.push(relative(PROJECT, resolve(dirname(join(PROJECT, file)), spec)));
      }
    }
    expect([...seen].filter((file) => !host.test(file))).toEqual([]);
  });

  it('starts the host-side npm scripts with the node that runs npm, not one found on PATH', () => {
    const scripts = (
      JSON.parse(readFileSync(join(PROJECT, 'package.json'), 'utf8')) as {
        scripts: Record<string, string>;
      }
    ).scripts;
    for (const name of [
      'setup',
      'ci:status',
      'review:status',
      'hooks:install',
      'check',
      'check:fast',
    ]) {
      expect(scripts[name], name).toMatch(/^"\$npm_node_execpath" tools\//);
    }
  });
});
