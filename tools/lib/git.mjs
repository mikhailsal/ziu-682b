// Git helpers shared by the size check, the repository check and the hook. Node built-ins only.
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { CheckError } from './report.mjs';

export const ZERO_REVISION = '0'.repeat(40);

/**
 * Replacement refs are ignored: git push sends the original objects, so the checks read those.
 * @param {string} cwd
 * @returns {import('node:child_process').ExecFileSyncOptionsWithBufferEncoding}
 */
function options(cwd) {
  return {
    cwd,
    encoding: 'buffer',
    env: { ...process.env, GIT_NO_REPLACE_OBJECTS: '1' },
    maxBuffer: 256 * 1024 * 1024,
    stdio: ['ignore', 'pipe', 'pipe'],
  };
}

/**
 * @param {string[]} args
 * @param {string} [cwd]
 * @returns {Buffer}
 */
export function gitBytes(args, cwd = process.cwd()) {
  return execFileSync('git', args, options(cwd));
}

/**
 * @param {string[]} args
 * @param {string} [cwd]
 * @returns {string}
 */
export function git(args, cwd = process.cwd()) {
  return gitBytes(args, cwd).toString('utf8');
}

/**
 * @param {string[]} args
 * @param {string} [cwd]
 * @returns {string | null} stdout, or null when git fails
 */
export function tryGit(args, cwd = process.cwd()) {
  try {
    return git(args, cwd);
  } catch {
    return null;
  }
}

/** @returns {string} */
export function repoRoot() {
  return git(['rev-parse', '--show-toplevel']).trim();
}

/** @param {string} output */
function lines(output) {
  return output.split('\n').filter((line) => line !== '');
}

/**
 * Commits to check, oldest first: with CHECK_BASE, the commits after it (a zero revision means the
 * whole history); without it, the commits after origin/main, or the whole history while there is
 * no origin. A CHECK_BASE revision missing from the local store is an error, not an empty base.
 * @param {string} root
 * @param {string} code message code for an unavailable base, e.g. SIZE006
 * @param {string} repeat command that repeats the check
 * @returns {string[]}
 */
export function commitsToCheck(root, code, repeat) {
  if (tryGit(['rev-parse', '--verify', '--quiet', 'HEAD'], root) === null) return [];
  const base = process.env.CHECK_BASE ?? '';
  let range = ['HEAD'];
  if (base !== '' && base !== ZERO_REVISION) {
    if (tryGit(['cat-file', '-e', `${base}^{commit}`], root) === null) {
      throw new CheckError({
        code,
        place: `CHECK_BASE=${base}`,
        problem: 'базовой ревизии нет в локальном хранилище, проверяемые коммиты не определить.',
        fix: 'получите историю командой git fetch origin (в CI нужна полная история).',
        repeat,
      });
    }
    range = [`${base}..HEAD`];
  } else if (base === '' && tryGit(['rev-parse', '--verify', '--quiet', 'origin/main'], root)) {
    range = ['origin/main..HEAD'];
  }
  return lines(git(['rev-list', '--reverse', ...range], root));
}

/**
 * @param {string} root
 * @param {string} commit
 * @returns {string | null}
 */
export function firstParent(root, commit) {
  const parents = git(['rev-list', '--parents', '-n', '1', commit], root).trim().split(' ');
  return parents[1] ?? null;
}

/**
 * Files a commit adds or changes (renames count as an addition), against its first parent.
 * @param {string} root
 * @param {string} commit
 * @returns {string[]}
 */
export function changedFiles(root, commit) {
  const args = ['diff-tree', '-r', '--root', '--no-commit-id', '--no-renames', '-z'];
  const parent = firstParent(root, commit);
  const out = git(parent === null ? [...args, commit] : [...args, parent, commit], root);
  const fields = out.split('\0').filter((field) => field !== '');
  /** @type {string[]} */
  const paths = [];
  for (let i = 0; i < fields.length; i += 2) {
    const status = (fields[i] ?? '').split(' ').at(-1) ?? '';
    const path = fields[i + 1];
    if (path !== undefined && !status.startsWith('D')) paths.push(path);
  }
  return paths;
}

/**
 * @param {string} root
 * @param {string} commit
 * @param {string} path
 * @returns {Buffer | null}
 */
export function readBlob(root, commit, path) {
  try {
    return gitBytes(['show', `${commit}:${path}`], root);
  } catch {
    return null;
  }
}

/**
 * Tracked files that exist in the working tree.
 * @param {string} root
 * @returns {string[]}
 */
export function trackedFiles(root) {
  return git(['ls-files', '-z'], root)
    .split('\0')
    .filter((path) => path !== '' && existsSync(join(root, path)));
}

/**
 * Files outside .gitignore (tracked and untracked) that exist in the working tree, minus the
 * paths .prettierignore keeps away from the rules.
 * @param {string} root
 * @returns {string[]}
 */
export function filesUnderRules(root) {
  const held = readHeld(root);
  return git(['ls-files', '-z', '--cached', '--others', '--exclude-standard'], root)
    .split('\0')
    .filter((path) => path !== '' && existsSync(join(root, path)))
    .filter((path) => !held.some((entry) => isUnder(path, entry)))
    .filter((path, index, all) => all.indexOf(path) === index);
}

/** @param {string} root */
function readHeld(root) {
  const file = join(root, '.prettierignore');
  if (!existsSync(file)) return [];
  return lines(readFileSync(file, 'utf8'))
    .map((line) => line.trim())
    .filter((line) => !line.startsWith('#') && line !== 'package-lock.json');
}

/**
 * @param {string} path
 * @param {string} entry a path, or a directory with a trailing slash
 */
function isUnder(path, entry) {
  return entry.endsWith('/') ? path.startsWith(entry) : path === entry;
}

/**
 * @param {string} root
 * @param {string} commit
 * @returns {{ authorEmail: string, committerEmail: string, message: string }}
 */
export function commitInfo(root, commit) {
  const out = git(['show', '-s', '--format=%ae%x00%ce%x00%B', commit], root);
  const [authorEmail = '', committerEmail = '', message = ''] = out.split('\0');
  return { authorEmail, committerEmail, message };
}
