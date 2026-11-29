import { chmodSync, existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { delimiter, join } from 'node:path';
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
    const root = '/work/ziu';
    const path = [
      '/work/ziu/node_modules/.bin',
      '/work/node_modules/.bin',
      '/opt/npm/lib/node_modules/npm/node_modules/@npmcli/run-script/lib/node-gyp-bin',
      '/work/ziu/tools',
      '/work/ziu',
      '.',
      '/usr/local/bin',
      '/usr/bin',
      '/work/ziu-other/bin',
    ].join(delimiter);
    expect(hostPath(path, root).split(delimiter)).toEqual([
      '/usr/local/bin',
      '/usr/bin',
      '/work/ziu-other/bin',
    ]);
  });

  it('does not start a git planted in node_modules/.bin', () => {
    repo = new TempRepo();
    const bin = join(repo.dir, 'node_modules', '.bin');
    const marker = join(repo.dir, 'planted-ran');
    mkdirSync(bin, { recursive: true });
    writeFileSync(join(bin, 'git'), `#!/bin/sh\necho ran > '${marker}'\nexit 1\n`);
    chmodSync(join(bin, 'git'), 0o755);
    const path = `${bin}${delimiter}${process.env.PATH ?? ''}`;
    for (const tool of ['tools/ci-status.mjs', 'tools/review-gate.mjs']) {
      repo.run([tool], { PATH: path });
      expect(existsSync(marker), tool).toBe(false);
    }
  });

  it('starts the host-side npm scripts with the node that runs npm, not one found on PATH', () => {
    const scripts = (
      JSON.parse(readFileSync(join(PROJECT, 'package.json'), 'utf8')) as {
        scripts: Record<string, string>;
      }
    ).scripts;
    for (const name of ['setup', 'ci:status', 'review:status', 'hooks:install']) {
      expect(scripts[name], name).toMatch(/^"\$npm_node_execpath" tools\//);
    }
  });
});
