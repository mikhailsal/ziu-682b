import { spawnSync } from 'node:child_process';
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { check, resolveConfig } from 'prettier';
import { expect, test } from 'vitest';
import manifest from '../package.json' with { type: 'json' };

function read(path: string): string {
  return readFileSync(join(import.meta.dirname, '..', path), 'utf8');
}

function documentedCommands(path: string): string[] {
  const table =
    read(path)
      .split(/^## Команды$/mu)[1]
      ?.split(/^## /mu)[0] ?? '';
  return table
    .split('\n')
    .filter((line) => line.startsWith('|'))
    .flatMap((line) =>
      Array.from(line.split('|')[1]?.matchAll(/`([^`]+)`/gu) ?? [], ([, name]) => name),
    )
    .flatMap((name) => (name === undefined ? [] : [name.replace(/^npm (?:run )?/u, '')]));
}

test.each(['CLAUDE.md', 'docs/dev.md'])('%s lists each command from package.json', (path) => {
  const documented = new Set(documentedCommands(path));
  const missing = Object.keys(manifest.scripts).filter((script) => !documented.has(script));
  expect(missing).toEqual([]);
});

test('the developer guide lists codes emitted by project tools', () => {
  const guide = read('docs/dev.md');
  const directories = ['.githooks', 'tools', 'research/tools'];
  const codes = new Set<string>();

  for (const directory of directories) {
    const files = readdirSync(join(import.meta.dirname, '..', directory), {
      recursive: true,
      encoding: 'utf8',
    });
    for (const name of files.filter((file) => /(?:\.(?:mjs|sh)|^pre-push)$/u.test(file))) {
      for (const code of read(`${directory}/${name}`).match(
        /\b(?:(?:CHECK|CI|DIST|ENV|HOOK|RAW|REPO|SHOTS|SIZE)\d{3}|INTERNAL)\b/gu,
      ) ?? []) {
        codes.add(code);
      }
    }
  }

  expect(codes.size).toBeGreaterThan(0);
  expect([...codes].filter((code) => !guide.includes(`\`${code}\``)).sort()).toEqual([]);
});

// Markdown tools can ignore the lower-case public plan due to the private PLAN.md rule.
test('the public plan passes formatting and Markdown rules', async () => {
  const path = 'docs/plan.md';
  const source = read(path);
  const config = await resolveConfig(path);
  expect(await check(source, { ...config, filepath: path })).toBe(true);

  const lint = spawnSync('npm', ['run', 'lint:md', '--', '--no-globs', '-'], {
    cwd: join(import.meta.dirname, '..'),
    encoding: 'utf8',
    input: source,
  });
  expect(lint.status, lint.stderr + lint.stdout).toBe(0);
});
