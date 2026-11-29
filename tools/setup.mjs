// npm run setup: the environment check and the one-time preparation (plan, section 11.3);
// --no-browser skips the browser download (the setup test uses it), --hook-only only installs the
// hook (npm run hooks:install). It runs
// outside the sandbox (it writes core.hooksPath into .git/config): Node built-ins only.
import { spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { repoRoot, tryGit, useHostPath } from './lib/git.mjs';

/** @typedef {{ item: string, ok: boolean, note: string, fatal?: boolean }} Line */

/**
 * @param {string} version e.g. v24.22.0 or 24.22.0
 * @returns {number[]}
 */
function parts(version) {
  return version
    .replace(/^v/, '')
    .split('.')
    .map((part) => Number.parseInt(part, 10));
}

/**
 * @param {string} actual
 * @param {string} minimum
 */
export function atLeast(actual, minimum) {
  const a = parts(actual);
  const b = parts(minimum);
  for (let i = 0; i < 3; i += 1) {
    const x = a[i] ?? 0;
    const y = b[i] ?? 0;
    if (x !== y) return x > y;
  }
  return true;
}

/** @param {string} command @param {string[]} args */
function output(command, args) {
  const result = spawnSync(command, args, { encoding: 'utf8' });
  return result.status === 0 ? result.stdout.trim() : null;
}

/**
 * @param {string} root
 * @returns {Line[]}
 */
export function checkVersions(root) {
  const wanted = readFileSync(join(root, '.nvmrc'), 'utf8').trim();
  const node = process.version;
  const sameMajor = parts(node)[0] === parts(wanted)[0];
  const npm = output('npm', ['--version']) ?? 'нет';
  /** @type {unknown} */
  const manifest = JSON.parse(readFileSync(join(root, 'package.json'), 'utf8'));
  const { engines } = /** @type {{ engines: { npm: string } }} */ (manifest);
  const npmMinimum = engines.npm.replace(/^>=\s*/, '');
  return [
    {
      item: 'Node.js',
      ok: sameMajor && atLeast(node, wanted),
      note: `${node}, нужна ${wanted} из .nvmrc (nvm install)`,
      fatal: true,
    },
    {
      item: 'npm',
      ok: npm !== 'нет' && atLeast(npm, npmMinimum),
      note: `${npm}, нужна ${npmMinimum} или новее (engines в package.json)`,
      fatal: true,
    },
  ];
}

/**
 * Checks the branch, shellcheck and bwrap, and installs the hook (sets core.hooksPath).
 * @param {string} root
 * @returns {Line[]}
 */
export function prepareWorkspace(root) {
  const branch = tryGit(['symbolic-ref', '--quiet', '--short', 'HEAD'], root)?.trim() ?? '';
  const hooked = tryGit(['config', 'core.hooksPath', '.githooks'], root) !== null;
  const shellcheck = output('shellcheck', ['--version']);
  const bwrap = output('bwrap', ['--version']);
  return [
    {
      item: 'рабочая ветка',
      ok: true,
      note:
        branch === 'work'
          ? 'work'
          : `сейчас ${branch || 'HEAD отделён'}; рабочая ветка называется work: git branch -m main work`,
    },
    {
      item: 'хук pre-push',
      ok: hooked,
      note: hooked ? 'core.hooksPath=.githooks' : 'не удалось записать core.hooksPath',
      fatal: true,
    },
    {
      item: 'shellcheck',
      ok: shellcheck !== null,
      note:
        shellcheck === null
          ? 'ENV003 не найден: sudo apt install shellcheck'
          : (shellcheck.split('\n')[1] ?? 'есть'),
      fatal: true,
    },
    {
      item: 'песочница bwrap',
      ok: true,
      note: bwrap ?? 'не найдена: проверки идут без песочницы, хук отправку не пропустит',
    },
  ];
}

/**
 * Chromium and WebKit for Playwright. On the owner's machine the download runs in the sandbox with the
 * network on; CI installs it directly together with the system libraries (--with-deps).
 * @param {string} root
 * @returns {Line}
 */
function installBrowser(root) {
  // only on a GitHub runner: CI=true alone in a local shell would install outside the sandbox
  const inCi = process.env.CI === 'true' && process.env.GITHUB_ACTIONS === 'true';
  const command = inCi
    ? ['npx', 'playwright', 'install', '--with-deps', 'chromium', 'webkit']
    : [
        join(root, 'tools', 'sandbox.sh'),
        '--net',
        'npx',
        'playwright',
        'install',
        'chromium',
        'webkit',
      ];
  const [program = '', ...args] = command;
  const result = spawnSync(program, args, { cwd: root, stdio: ['ignore', 'inherit', 'inherit'] });
  return {
    item: 'Chromium и WebKit для Playwright',
    ok: result.status === 0,
    note: result.status === 0 ? 'установлен' : `установка не прошла: ${command.join(' ')}`,
    fatal: true,
  };
}

function main() {
  useHostPath();
  const root = repoRoot();
  const hookOnly = process.argv.includes('--hook-only');
  const lines = hookOnly
    ? prepareWorkspace(root).filter((line) => line.item === 'хук pre-push')
    : [...checkVersions(root), ...prepareWorkspace(root)];
  if (!hookOnly && !process.argv.includes('--no-browser')) lines.push(installBrowser(root));
  for (const line of lines) {
    process.stdout.write(`${line.ok ? 'ок ' : 'НЕТ'} ${line.item}: ${line.note}\n`);
  }
  const failed = lines.filter((line) => !line.ok && line.fatal === true);
  if (failed.length > 0) {
    process.stderr.write(
      `ENV001 npm run setup: не готово: ${failed.map((line) => line.item).join(', ')}.\n`,
    );
    process.stderr.write(
      '  Исправление: выполните подсказки в строках «НЕТ» выше.\n  Повтор: npm run setup\n',
    );
    process.exitCode = 1;
    return;
  }
  process.stdout.write('setup: готово.\n');
}

if (process.argv[1] !== undefined && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main();
}
