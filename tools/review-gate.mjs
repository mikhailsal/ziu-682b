// npm run review:status and the review check of the pre-push hook (plan, section 11, «Проверка
// записи ревью в хуке»). Runs outside the sandbox: Node built-ins only.
import { spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { userInfo } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { ZERO_REVISION, tryGit, useHostPath } from './lib/git.mjs';
import { formatProblem } from './lib/report.mjs';

/** Home from the user database, not from HOME: the reader cannot be swapped through the environment. */
const HOME = userInfo().homedir;
/** The gstack command that reads the review log. */
export const REVIEW_READ = join(HOME, '.claude', 'skills', 'gstack', 'bin', 'gstack-review-read');
/** gstack version the output samples in tests/fixtures/review-read.json were taken with (task 0.3). */
export const SAMPLES_GSTACK_VERSION = '1.103.3.0';
const TIMEOUT_MS = 60_000;
const SHA = /^[0-9a-f]{40}$/;
const SECTIONS = ['---CONFIG---', '---HEAD---', '---WTREE---', '---TREE---', '---DIRTY---'];

/**
 * @typedef {object} ReviewQuery
 * @property {string[]} command the review log reader and its arguments
 * @property {string} cwd repository
 * @property {string} remoteSha remote main before the push
 * @property {string} pushedSha the revision being pushed
 * @property {number} [timeoutMs]
 */

/** @param {string} reason */
function reviewProblem(reason) {
  return {
    code: 'REVIEW',
    place: 'журнал ревью кода (gstack)',
    problem: reason,
    fix: 'закоммитьте правки задачи, запустите ревью кода (/review) и отправьте содержимое с чистой записью; в своей копии без gstack хук снимается командой git config --unset core.hooksPath (docs/dev.md).',
    repeat: 'npm run review:status',
  };
}

function versionNote() {
  let current = 'неизвестна';
  try {
    current = readFileSync(join(HOME, '.claude', 'skills', 'gstack', 'VERSION'), 'utf8').trim();
  } catch {
    // the version file is missing: the note says so
  }
  return ` Образцы вывода сняты с gstack ${SAMPLES_GSTACK_VERSION}, установлен ${current}; переснятие образцов описано в docs/dev.md («Образцы журнала ревью»).`;
}

/**
 * Where a line equal to the marker starts, or -1.
 * @param {string} text
 * @param {string} marker
 */
function lineAt(text, marker) {
  if (text.startsWith(`${marker}\n`) || text === marker) return 0;
  const at = text.indexOf(`\n${marker}\n`);
  if (at >= 0) return at + 1;
  return text.endsWith(`\n${marker}`) ? text.length - marker.length : -1;
}

/**
 * Splits the reader's output into its review rows and the working-tree fingerprint the freshness
 * was judged against; null when the layout is not the known one.
 * @param {string} stdout
 * @returns {{ rows: string[], wtree: string } | null}
 */
export function splitOutput(stdout) {
  let rest = stdout;
  // the first marker counts only as a whole line, so a row whose text holds it does not end the
  // rows; gstack writes the later ones right after a value, without a line break
  const head = lineAt(rest, SECTIONS[0] ?? '');
  if (head < 0) return null;
  const rows = rest
    .slice(0, head)
    .split('\n')
    .filter((line) => line !== '');
  rest = rest.slice(head);
  /** @type {string[]} the value after each marker */
  const values = [];
  for (const section of SECTIONS) {
    const at = rest.indexOf(section);
    if (at < 0) return null;
    if (section !== SECTIONS[0]) values.push(rest.slice(0, at).trim());
    rest = rest.slice(at + section.length);
  }
  const wtree = values[2] ?? '';
  if (rows.length === 1 && rows[0] === 'NO_REVIEWS') return { rows: [], wtree };
  return { rows, wtree };
}

/**
 * The last code-review row; any row after it that does not parse makes the log unreadable.
 * @param {string[]} rows
 * @returns {{ record: Record<string, unknown> | null } | { unparsed: string }}
 */
export function lastReview(rows) {
  // from the newest row back to the newest review: a broken row older than it does not matter
  for (const row of [...rows].reverse()) {
    /** @type {unknown} */
    let parsed;
    try {
      parsed = JSON.parse(row);
    } catch {
      return { unparsed: row.slice(0, 80) };
    }
    if (typeof parsed !== 'object' || parsed === null || Array.isArray(parsed)) {
      return { unparsed: row.slice(0, 80) };
    }
    const rec = /** @type {Record<string, unknown>} */ (parsed);
    if (rec.skill === 'review') return { record: rec };
  }
  return { record: null };
}

/**
 * @param {string} cwd
 * @param {string} older
 * @param {string} newer
 */
function isAncestor(cwd, older, newer) {
  return tryGit(['merge-base', '--is-ancestor', older, newer], cwd) !== null;
}

/**
 * The four conditions on the record (plan, section 11).
 * @param {Record<string, unknown>} record
 * @param {ReviewQuery} query
 * @returns {string | null} the reason for a refusal
 */
export function judgeRecord(record, query) {
  if (typeof record.status !== 'string' || record.status !== 'clean') {
    return `у последней записи ревью итог ${JSON.stringify(record.status)}, а не clean: есть нерешённые замечания.`;
  }
  if (record.completed !== true) return 'последнее ревью не завершено (completed не true).';
  const freshness = record.review_freshness;
  const status =
    typeof freshness === 'object' && freshness !== null
      ? /** @type {Record<string, unknown>} */ (freshness).status
      : undefined;
  if (typeof status !== 'string')
    return 'в записи нет признака review_freshness.status.' + versionNote();
  if (status !== 'CURRENT')
    return `содержимое изменилось после ревью (review_freshness: ${status}).`;
  const commit = record.commit_full;
  if (typeof commit !== 'string' || !SHA.test(commit)) {
    return 'в записи нет полной ревизии commit_full.' + versionNote();
  }
  const zero = query.remoteSha === ZERO_REVISION;
  const afterRemote =
    zero || (commit !== query.remoteSha && isAncestor(query.cwd, query.remoteSha, commit));
  if (!afterRemote || !isAncestor(query.cwd, commit, query.pushedSha)) {
    return `запись сделана на ревизии ${commit.slice(0, 12)}: до прошлой отправки или вне отправляемой цепочки.`;
  }
  return null;
}

/**
 * The reader's environment: home from the user database and none of the variables that choose
 * another log, state directory, runtime or repository (GSTACK_STATE_ROOT and the like).
 */
export function readerEnv() {
  /** @type {NodeJS.ProcessEnv} */
  const env = { HOME };
  for (const [name, value] of Object.entries(process.env)) {
    if (!/^(GSTACK_|CLAUDE_PLUGIN_|BUN_|XDG_|GIT_)/.test(name) && name !== 'HOME')
      env[name] = value;
  }
  return env;
}

/**
 * Checks that the current content has a clean code-review record for this push.
 * @param {ReviewQuery} query
 * @returns {import('./lib/report.mjs').Problem | null}
 */
export function checkReview(query) {
  const [program = '', ...args] = query.command;
  const result = spawnSync(program, args, {
    cwd: query.cwd,
    env: readerEnv(),
    encoding: 'utf8',
    maxBuffer: 64 * 1024 * 1024,
    timeout: query.timeoutMs ?? TIMEOUT_MS,
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  if (result.error !== undefined) {
    const timedOut = /** @type {NodeJS.ErrnoException} */ (result.error).code === 'ETIMEDOUT';
    return reviewProblem(
      timedOut
        ? `команда чтения журнала ${program} не ответила за ${String((query.timeoutMs ?? TIMEOUT_MS) / 1000)} с.`
        : `команда чтения журнала ${program} не найдена или не запускается (${result.error.message}).`,
    );
  }
  if (result.status !== 0) {
    return reviewProblem(`команда чтения журнала завершилась с кодом ${String(result.status)}.`);
  }
  if (result.stderr.includes('malformed review row')) {
    return reviewProblem('в журнале есть неразобранная строка.' + versionNote());
  }
  const split = splitOutput(result.stdout);
  if (split === null)
    return reviewProblem('вывод команды чтения журнала не разобран.' + versionNote());
  const last = lastReview(split.rows);
  if ('unparsed' in last) {
    return reviewProblem(
      `после последней пригодной записи стоит неразобранная строка «${last.unparsed}».` +
        versionNote(),
    );
  }
  if (last.record === null) return reviewProblem('записи ревью кода для ветки work нет.');
  const reason = judgeRecord(last.record, query);
  if (reason !== null) return reviewProblem(reason);
  // CURRENT holds for the tree the reader saw, which must be the tree being pushed
  const tree = tryGit(['rev-parse', `${query.pushedSha}^{tree}`], query.cwd)?.trim() ?? '';
  if (split.wtree !== tree) {
    return reviewProblem(
      `ревью сверено с рабочим деревом ${split.wtree.slice(0, 12) || 'неизвестным'}, а отправляется дерево ${tree.slice(0, 12)}: содержимое менялось во время проверки.`,
    );
  }
  return null;
}

function main() {
  useHostPath();
  const cwd = process.cwd();
  const remoteSha =
    tryGit(['rev-parse', '--verify', '--quiet', 'origin/main'], cwd)?.trim() ?? ZERO_REVISION;
  const pushedSha = tryGit(['rev-parse', 'HEAD'], cwd)?.trim() ?? '';
  const problem = checkReview({ command: [REVIEW_READ], cwd, remoteSha, pushedSha });
  if (problem === null) {
    process.stdout.write(
      `review:status: чистая запись ревью для ${pushedSha.slice(0, 12)} есть.\n`,
    );
    return;
  }
  process.stderr.write(formatProblem(problem) + '\n');
  process.exitCode = 1;
}

if (process.argv[1] !== undefined && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main();
}
