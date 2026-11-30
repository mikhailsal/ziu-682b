// npm run check and npm run check:fast: every stage in order with its time, a stop at the first
// failure and a summary (plan, section 11.1).
import { spawn } from 'node:child_process';
import { createHash } from 'node:crypto';
import { lstatSync, readFileSync, readlinkSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import { tryGit, useHostPath } from './lib/git.mjs';
import { EMPTY_MARKER as EMPTY } from './lib/report.mjs';

/** Stages of npm run check in their order; check:fast drops the ones marked slow. */
export const STAGES = [
  { name: 'format:check' },
  { name: 'lint' },
  { name: 'lint:css' },
  { name: 'lint:sh' },
  { name: 'lint:md' },
  { name: 'lint:html' },
  { name: 'typecheck' },
  { name: 'size' },
  { name: 'lint:repo' },
  { name: 'test' },
  { name: 'build', slow: true },
  { name: 'smoke:dist', slow: true },
  { name: 'e2e', slow: true },
];

/** One stage gets the CI job's whole limit (30 minutes): a stage that hangs ends the run. */
const STAGE_TIMEOUT_MS = 30 * 60_000;

/**
 * Stops the stage's whole process group: a test runner or a server it started would otherwise
 * keep the output pipes open, and the stage would never close.
 * @param {import('node:child_process').ChildProcess} child
 * @param {NodeJS.Signals} signal
 */
function stopGroup(child, signal) {
  try {
    if (child.pid !== undefined) process.kill(-child.pid, signal);
  } catch {
    // the group is already gone
  }
}

/**
 * Runs one stage in its own process group, passing its output through and noting whether it had
 * nothing to check. At the limit the whole group is stopped; Ctrl-C stops it too.
 * @param {string} name
 * @param {number} limitMs
 * @returns {Promise<{ code: number, empty: boolean }>}
 */
export function runStage(name, limitMs = STAGE_TIMEOUT_MS) {
  return new Promise((resolve) => {
    const child = spawn('npm', ['run', '-s', name], {
      stdio: ['ignore', 'pipe', 'pipe'],
      detached: true,
    });
    let timedOut = false;
    const timer = setTimeout(() => {
      timedOut = true;
      stopGroup(child, 'SIGKILL');
    }, limitMs);
    const interrupt = () => {
      stopGroup(child, 'SIGTERM');
      process.exit(130);
    };
    process.once('SIGINT', interrupt);
    process.once('SIGTERM', interrupt);
    let empty = false;
    for (const [stream, target] of /** @type {const} */ ([
      [child.stdout, process.stdout],
      [child.stderr, process.stderr],
    ])) {
      // the marker may arrive split between two chunks, so the tail of the last one is kept
      let tail = '';
      stream.setEncoding('utf8');
      stream.on('data', (/** @type {string} */ chunk) => {
        if ((tail + chunk).includes(EMPTY)) empty = true;
        tail = (tail + chunk).slice(-EMPTY.length);
        target.write(chunk);
      });
    }
    child.on('close', (code, signal) => {
      clearTimeout(timer);
      process.off('SIGINT', interrupt);
      process.off('SIGTERM', interrupt);
      const limit = `${String(Math.round(limitMs / 60_000))} мин`;
      if (timedOut)
        process.stderr.write(`CHECK002 этап ${name} остановлен: прошёл предел ${limit}.\n`);
      else if (signal !== null)
        process.stderr.write(`CHECK002 этап ${name} остановлен сигналом ${signal}.\n`);
      resolve({ code: timedOut || signal !== null ? 1 : (code ?? 1), empty });
    });
  });
}

/** @param {number} ms */
function seconds(ms) {
  return `${(ms / 1000).toFixed(1)} с`;
}

/**
 * Tracked changes and untracked files outside .gitignore, by content: a stage that changes an
 * already changed file changes the fingerprint too. Checks must leave it as it was.
 * @returns {string | null} null when git cannot read the tree
 */
function treeState() {
  const hash = createHash('sha256');
  // a failed git is no state at all: two failures would otherwise look like an unchanged tree
  const status = tryGit(['status', '--porcelain', '--untracked-files=all']);
  const diff = tryGit(['diff', 'HEAD', '--binary']);
  // the index on its own: a stage that changes only what is staged keeps the other two the same
  const staged = tryGit(['diff', '--cached', '--binary']);
  if (status === null || diff === null || staged === null) return null;
  hash.update(status);
  hash.update(diff);
  hash.update(staged);
  const untracked = tryGit(['ls-files', '--others', '--exclude-standard', '-z']) ?? '';
  for (const path of untracked.split('\0').filter((entry) => entry !== '')) {
    hash.update(`\0${path}\0`);
    hash.update(untrackedContent(path));
  }
  return hash.digest('hex');
}

/**
 * What an untracked file holds, read without following it: a link by the name it holds, a file by
 * its bytes, a pipe or a device by its kind (reading one would wait or never end).
 * @param {string} path
 * @returns {Buffer | string}
 */
function untrackedContent(path) {
  try {
    const stat = lstatSync(path);
    if (stat.isSymbolicLink()) return `ссылка ${readlinkSync(path)}`;
    return stat.isFile() ? readFileSync(path) : `не файл ${String(stat.mode)}`;
  } catch {
    return 'не читается';
  }
}

/** @param {string} text */
function say(text) {
  process.stdout.write(text);
}

/**
 * @param {typeof STAGES} stages
 * @returns {Promise<{ passed: string[], failed?: string }>}
 */
async function runStages(stages) {
  /** @type {string[]} */
  const passed = [];
  for (const stage of stages) {
    const stageStart = Date.now();
    say(`== ${stage.name}\n`);
    const result = await runStage(stage.name);
    const took = seconds(Date.now() - stageStart);
    if (result.code !== 0) {
      say(`== ${stage.name}: упал (${took})\n\n`);
      return { passed, failed: stage.name };
    }
    say(`== ${stage.name}: прошёл (${took})${result.empty ? `, ${EMPTY}` : ''}\n`);
    passed.push(result.empty ? `${stage.name} (${EMPTY})` : stage.name);
  }
  return { passed };
}

async function main() {
  useHostPath();
  const fast = process.argv.includes('--fast');
  const stages = STAGES.filter((stage) => !fast || stage.slow !== true);
  if (tryGit(['config', '--get', 'core.hooksPath'])?.trim() !== '.githooks') {
    process.stderr.write(
      'Предупреждение: хук pre-push не установлен. Установка: npm run hooks:install\n',
    );
  }
  const started = Date.now();
  const before = treeState();
  const { passed, failed } = await runStages(stages);
  const total = `Всего: ${seconds(Date.now() - started)}\n`;
  if (failed !== undefined) {
    say(`Сводка: прошли ${passed.join(', ') || 'нет'}; упал ${failed}.\n`);
    say(`Повтор этапа: npm run ${failed}\n${total}`);
    process.exitCode = 1;
    return;
  }
  const after = treeState();
  if (before === null || after !== before) {
    process.stderr.write(
      (before === null || after === null
        ? 'CHECK001 рабочий каталог: git status или git diff не выполнился, состояние не с чем сравнить.\n'
        : 'CHECK001 рабочий каталог: проверки изменили отслеживаемые файлы или оставили неотслеживаемые вне .gitignore.\n') +
        '  Исправление: git status покажет файлы; этап, который пишет в репозиторий, нужно исправить.\n' +
        `  Повтор: npm run ${fast ? 'check:fast' : 'check'}\n`,
    );
    process.exitCode = 1;
    return;
  }
  say(`\nСводка: прошли все этапы (${String(passed.length)}): ${passed.join(', ')}.\n${total}`);
}

if (process.argv[1] !== undefined && import.meta.url === pathToFileURL(process.argv[1]).href) {
  await main();
}
