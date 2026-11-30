// Git helpers shared by the size check, the repository check and the hook. Node built-ins only.
import { isUtf8 } from 'node:buffer';
import { execFileSync } from 'node:child_process';
import { existsSync, realpathSync } from 'node:fs';
import { delimiter, isAbsolute, join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { CheckError } from './report.mjs';

export const ZERO_REVISION = '0'.repeat(40);

/** @param {string} dir @returns {string | null} the directory with every link resolved, or null */
function realDir(dir) {
  try {
    return realpathSync(dir);
  } catch {
    return null;
  }
}

/**
 * PATH without the directories npm run puts in front (node_modules/.bin, node-gyp-bin) and without
 * any directory of the repository or relative entry. Dependency code in the sandbox can write there,
 * so a tool that runs on the host must not start a git, gh or npm it finds there (CLAUDE.md,
 * «Песочница»). Each entry is also taken with its links resolved: a directory outside that links into
 * the repository is dropped, and so is one that does not resolve, since it may later.
 * @param {string} path
 * @param {string} root
 */
export function hostPath(path, root) {
  const roots = [resolve(root), realDir(root) ?? resolve(root)];
  const banned = (/** @type {string} */ dir) =>
    /[\\/](node_modules|node-gyp-bin)([\\/]|$)/.test(dir) ||
    roots.some((top) => {
      const rel = relative(top, resolve(dir));
      return rel === '' || (!rel.startsWith('..') && !isAbsolute(rel));
    });
  return path
    .split(delimiter)
    .filter((dir) => {
      if (!isAbsolute(dir) || banned(dir)) return false;
      const real = realDir(dir);
      return real !== null && !banned(real);
    })
    .join(delimiter);
}

/** Applies hostPath to this process: the first call of every tool that runs outside the sandbox. */
export function useHostPath() {
  const root = fileURLToPath(new URL('../..', import.meta.url));
  process.env.PATH = hostPath(process.env.PATH ?? '', root);
}
/** Files kept away from the size and language rules: the lock file is written by npm. */
const EXEMPT = ['package-lock.json'];

/**
 * Replacement refs are ignored: git push sends the original objects, so the checks read those.
 * @param {string} cwd
 * @returns {import('node:child_process').ExecFileSyncOptionsWithBufferEncoding}
 */
function options(cwd) {
  return {
    cwd,
    encoding: 'buffer',
    // no prompt for a password on a terminal; a stalled remote stops after two minutes
    env: { ...process.env, GIT_NO_REPLACE_OBJECTS: '1', GIT_TERMINAL_PROMPT: '0' },
    maxBuffer: 256 * 1024 * 1024,
    timeout: 120_000,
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
 * @returns {string[]}
 */
export function parents(root, commit) {
  return git(['rev-list', '--parents', '-n', '1', commit], root).trim().split(' ').slice(1);
}

/**
 * @param {string} root
 * @param {string} commit
 * @returns {string | null}
 */
export function firstParent(root, commit) {
  return parents(root, commit)[0] ?? null;
}

/**
 * The NUL-separated fields of git output, as raw bytes.
 * @param {Buffer} out
 * @returns {Buffer[]}
 */
function fieldsOf(out) {
  /** @type {Buffer[]} */
  const fields = [];
  for (let start = 0; start < out.length;) {
    const end = out.indexOf(0, start);
    const stop = end === -1 ? out.length : end;
    if (stop > start) fields.push(out.subarray(start, stop));
    start = stop + 1;
  }
  return fields;
}

/** @typedef {{ path: string, utf8: boolean, oid: string }} Entry */

/**
 * Files a commit adds or changes (renames count as an addition), against its first parent, with
 * the object each one holds; a path that is not valid UTF-8 is marked, not dropped.
 * @param {string} root
 * @param {string} commit
 * @returns {Entry[]}
 */
export function changedEntries(root, commit) {
  const args = ['diff-tree', '-r', '--root', '--no-commit-id', '--no-renames', '--no-abbrev', '-z'];
  const parent = firstParent(root, commit);
  const fields = fieldsOf(
    gitBytes(parent === null ? [...args, commit] : [...args, parent, commit], root),
  );
  /** @type {Entry[]} */
  const entries = [];
  for (let i = 0; i + 1 < fields.length; i += 2) {
    // ":old-mode new-mode old-oid new-oid status", then the path
    const [, mode = '', , oid = '', status = ''] = (fields[i]?.toString('latin1') ?? '').split(' ');
    const raw = /** @type {Buffer} */ (fields[i + 1]);
    if (status.startsWith('D') || mode === '160000') continue;
    entries.push({ path: raw.toString('utf8'), utf8: isUtf8(raw), oid });
  }
  return entries;
}

/**
 * @param {string} root
 * @param {string} commit
 * @returns {string[]}
 */
export function changedFiles(root, commit) {
  return changedEntries(root, commit).map((entry) => entry.path);
}

/**
 * A stored object by its hash; a failure to read it is an error, not an empty file.
 * @param {string} root
 * @param {string} oid
 * @returns {Buffer}
 */
export function readObject(root, oid) {
  return gitBytes(['cat-file', 'blob', oid], root);
}

/**
 * A file of a commit, or null when the commit has no such path; other failures are errors.
 * @param {string} root
 * @param {string} commit
 * @param {string} path
 * @returns {Buffer | null}
 */
export function readBlob(root, commit, path) {
  if (tryGit(['cat-file', '-e', `${commit}:${path}`], root) === null) return null;
  return gitBytes(['show', `${commit}:${path}`], root);
}

/**
 * Paths of the index, each marked when it is not valid UTF-8.
 * @param {string} root
 * @returns {{ path: string, utf8: boolean }[]}
 */
export function indexPaths(root) {
  return fieldsOf(gitBytes(['ls-files', '-z'], root)).map((raw) => ({
    path: raw.toString('utf8'),
    utf8: isUtf8(raw),
  }));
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
 * Files outside .gitignore (tracked and untracked) that exist in the working tree, minus the fixed
 * exempt list; a formatter's ignore file does not take a path away from the size rules.
 * @param {string} root
 * @returns {string[]}
 */
export function filesUnderRules(root) {
  const paths = git(['ls-files', '-z', '--cached', '--others', '--exclude-standard'], root)
    .split('\0')
    .filter((path) => path !== '' && existsSync(join(root, path)) && !EXEMPT.includes(path));
  return [...new Set(paths)];
}

/**
 * @typedef {{ authorName: string, authorEmail: string, committerName: string,
 *   committerEmail: string, message: string, headers: string }} CommitInfo
 * headers: the commit object's other header lines (mergetag with an embedded tag and its tagger,
 * encoding, signatures), which a push publishes as well
 */

/**
 * @param {string} root
 * @param {string} commit
 * @returns {CommitInfo}
 */
export function commitInfo(root, commit) {
  const out = git(['show', '-s', '--format=%an%x00%ae%x00%cn%x00%ce%x00%B', commit], root);
  const [authorName = '', authorEmail = '', committerName = '', committerEmail = '', message = ''] =
    out.split('\0');
  const raw = git(['cat-file', 'commit', commit], root);
  const end = raw.indexOf('\n\n');
  const headers = (end === -1 ? raw : raw.slice(0, end))
    .split('\n')
    .filter((line) => !/^(tree|parent|author|committer) /.test(line))
    .join('\n');
  return { authorName, authorEmail, committerName, committerEmail, message, headers };
}
