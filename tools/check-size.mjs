// npm run size: file size limits and the allowlist of exceptions (plan, section 11, item 2).
import { isUtf8 } from 'node:buffer';
import { existsSync, lstatSync, readFileSync, readlinkSync } from 'node:fs';
import { extname, join } from 'node:path';
import { pathToFileURL } from 'node:url';
import {
  commitsToCheck,
  filesUnderRules,
  parents,
  readBlob,
  repoRoot,
  trackedFiles,
  tryGit,
} from './lib/git.mjs';
import { CheckError, runTool } from './lib/report.mjs';

const REPEAT = 'npm run size';
const ALLOWLIST = 'tools/size-allowlist.json';
const LIMITS = { source: 500, test: 1000, shell: 80 };
const SOURCE_EXTENSIONS = new Set(['.ts', '.tsx', '.js', '.mjs', '.css', '.html', '.sh']);
const CONSENT_FIELDS = /** @type {const} */ (['approvedBy', 'date', 'reason']);

/** Extensions that have a linter and a formatter in this repository, or a content check. */
const COVERED_EXTENSIONS = new Set([
  ...SOURCE_EXTENSIONS,
  ...['.md', '.json', '.jsonc', '.yml', '.yaml'],
  ...['.png', '.jpg', '.jpeg', '.webp', '.avif', '.gif', '.svg', '.ico'],
  ...['.woff', '.woff2', '.ttf', '.otf', '.wav', '.mp3', '.ogg', '.flac', '.pdf'],
]);
/** Settings files at the root only: npm also reads an .npmrc in a subdirectory, which no rule checks. */
const CONFIG_FILES = new Set(['.gitignore', '.npmrc', '.nvmrc', '.prettierignore']);
const LICENSE_TEXT = /(^|\/)(LICENSE|OFL)[^/]*\.txt$/;

/**
 * @typedef {{ path: string, lines: number, approvedBy?: string, date?: string, reason?: string }} Entry
 */

/** @param {string} path */
export function isTestFile(path) {
  return /\.test\.tsx?$/.test(path) || path.startsWith('tests/');
}

/** @param {string} path */
function isShell(path) {
  return path.endsWith('.sh') || path.startsWith('.githooks/');
}

/** @param {string} path */
export function inScope(path) {
  if (/^\.github\/workflows\/[^/]+\.ya?ml$/.test(path)) return true;
  if (path.startsWith('.githooks/')) return true;
  // everything in tests/ is a test file (CLAUDE.md), its text fixtures too
  if (path.startsWith('tests/') && COVERED_EXTENSIONS.has(extname(path))) return true;
  // a source file anywhere in the repository: a new directory does not slip past the limits
  return SOURCE_EXTENSIONS.has(extname(path));
}

/** @param {string} path */
export function limitFor(path) {
  if (isShell(path)) return LIMITS.shell;
  return isTestFile(path) ? LIMITS.test : LIMITS.source;
}

/** @param {Buffer | string} content */
export function countLines(content) {
  const text = content.toString();
  if (text === '') return 0;
  const newlines = text.split('\n').length - 1;
  return text.endsWith('\n') ? newlines : newlines + 1;
}

/**
 * @param {string | null} text
 * @param {string} place
 * @returns {Map<string, Entry>}
 */
export function parseAllowlist(text, place) {
  if (text === null) return new Map();
  const fail = (/** @type {string} */ problem) =>
    new CheckError({
      code: 'SIZE008',
      place,
      problem,
      fix: `приведите файл к виду {"entries": [{"path", "lines", "approvedBy", "date", "reason"}]}.`,
      repeat: REPEAT,
    });
  /** @type {unknown} */
  let data;
  try {
    data = JSON.parse(text);
  } catch (error) {
    throw fail(`файл не разбирается как JSON (${String(error)}).`);
  }
  const entries =
    typeof data === 'object' && data !== null
      ? /** @type {{ entries?: unknown }} */ (data).entries
      : null;
  if (!Array.isArray(entries)) throw fail('нет массива entries.');
  /** @type {Map<string, Entry>} */
  const map = new Map();
  for (const raw of /** @type {unknown[]} */ (entries)) {
    const entry = /** @type {Entry} */ (typeof raw === 'object' && raw !== null ? raw : {});
    if (typeof entry.path !== 'string' || !Number.isInteger(entry.lines)) {
      throw fail(`запись ${JSON.stringify(raw)} без строки path или целого lines.`);
    }
    map.set(entry.path, entry);
  }
  return map;
}

/**
 * The allowlist rules between a list and the list it follows (a commit and its first parent, or
 * the working tree and HEAD): a number never grows; a new entry needs the consent fields.
 * @param {Map<string, Entry>} list
 * @param {Map<string, Entry>} previous
 * @param {string} where commit or «рабочий каталог»
 * @returns {import('./lib/report.mjs').Problem[]}
 */
export function compareAllowlists(list, previous, where) {
  /** @type {import('./lib/report.mjs').Problem[]} */
  const problems = [];
  for (const entry of list.values()) {
    const before = previous.get(entry.path);
    const place = `${ALLOWLIST} (${where}), запись ${entry.path}`;
    if (before !== undefined && entry.lines > before.lines) {
      problems.push({
        code: 'SIZE004',
        place,
        problem: `число выросло с ${String(before.lines)} до ${String(entry.lines)}; исключение может только уменьшаться.`,
        fix: 'разделите файл по ответственности. Предел и список исключений без согласия владельца не меняются (CLAUDE.md, «Пределы размеров»).',
        repeat: REPEAT,
      });
    }
    const missing = CONSENT_FIELDS.filter((field) => !nonEmpty(entry[field]));
    if (before === undefined && missing.length > 0) {
      problems.push({
        code: 'SIZE005',
        place,
        problem: `новая запись без полей ${missing.join(', ')} (переименование файла тоже новая запись).`,
        fix: 'новое исключение вносится только после прямого согласия владельца; иначе разделите файл.',
        repeat: REPEAT,
      });
    }
  }
  return problems;
}

/** @param {unknown} value */
function nonEmpty(value) {
  return typeof value === 'string' && value.trim() !== '';
}

/**
 * What git would store for a path: a file's bytes, a link's target name; null for anything else (a
 * pipe or a device), which git does not store and reading would hang on.
 * @param {string} full
 * @returns {Buffer | null}
 */
function storedContent(full) {
  const stat = lstatSync(full);
  if (stat.isSymbolicLink()) return Buffer.from(readlinkSync(full));
  return stat.isFile() ? readFileSync(full) : null;
}

/**
 * @param {string} root
 * @param {Map<string, Entry>} list
 * @returns {import('./lib/report.mjs').Problem[]}
 */
function checkWorkingTree(root, list) {
  /** @type {import('./lib/report.mjs').Problem[]} */
  const problems = [];
  for (const path of filesUnderRules(root).filter(inScope)) {
    const content = storedContent(join(root, path));
    if (content === null) continue;
    const lines = countLines(content);
    const limit = limitFor(path);
    const entry = list.get(path);
    const kind = isShell(path)
      ? 'shell-скрипта и хука'
      : isTestFile(path)
        ? 'файла теста'
        : 'исходного файла';
    if (entry === undefined && lines > limit) {
      problems.push({
        code: isShell(path) ? 'SIZE002' : 'SIZE001',
        place: path,
        problem: `${String(lines)} строк, предел для ${kind} ${String(limit)}.`,
        fix: isShell(path)
          ? 'перенесите логику в скрипт на Node: shell-скрипт и хук не длиннее 80 строк целиком.'
          : 'разделите файл по ответственности. Предел и список исключений без согласия владельца не меняются (CLAUDE.md, «Пределы размеров»).',
        repeat: REPEAT,
      });
    }
    if (entry !== undefined && lines !== entry.lines) {
      problems.push(entrySizeProblem(path, lines, entry.lines, limit));
    }
  }
  for (const entry of list.values()) {
    if (!existsSync(join(root, entry.path))) {
      problems.push({
        code: 'SIZE009',
        place: `${ALLOWLIST}, запись ${entry.path}`,
        problem: 'файла с таким путём нет.',
        fix: 'удалите запись; переименованный файл получает новую запись только с согласия владельца.',
        repeat: REPEAT,
      });
    }
  }
  return problems;
}

/**
 * @param {string} path
 * @param {number} lines
 * @param {number} recorded
 * @param {number} limit
 */
function entrySizeProblem(path, lines, recorded, limit) {
  const grew = lines > recorded;
  let fix = `запишите в ${ALLOWLIST} новое число ${String(lines)}.`;
  if (grew) fix = 'разделите файл по ответственности: исключение может только уменьшаться.';
  else if (lines <= limit)
    fix = `удалите запись из ${ALLOWLIST}: файл уже в пределе ${String(limit)}.`;
  return {
    code: 'SIZE003',
    place: path,
    problem: `${String(lines)} строк, в списке исключений записано ${String(recorded)}.`,
    fix,
    repeat: REPEAT,
  };
}

/**
 * A licence text is plain UTF-8 without zero bytes: a picture renamed LICENSE.txt is not one.
 * @param {string} file
 */
function isPlainText(file) {
  // a link or a pipe is no licence text, and reading a pipe would wait for a writer
  if (!existsSync(file) || !lstatSync(file).isFile()) return false;
  const content = readFileSync(file);
  return !content.includes(0) && isUtf8(content);
}

/**
 * @param {string} root
 * @returns {import('./lib/report.mjs').Problem[]}
 */
function checkLanguages(root) {
  return trackedFiles(root)
    .filter((path) => {
      // .githooks holds shell scripts only, which shellcheck reads (tools/lint-sh.mjs)
      if (CONFIG_FILES.has(path) || path.startsWith('.githooks/')) return false;
      if (LICENSE_TEXT.test(path) && isPlainText(join(root, path))) return false;
      return !COVERED_EXTENSIONS.has(extname(path));
    })
    .map((path) => ({
      code: 'SIZE007',
      place: path,
      problem: `для языка файла (${extname(path) || 'без расширения'}) в репозитории нет линтера и форматирования.`,
      fix: 'новый язык появляется только вместе со своими проверками; перепишите файл на TypeScript или JavaScript.',
      repeat: REPEAT,
    }));
}

/**
 * @param {string} root
 * @param {string | null} commit
 * @returns {Map<string, Entry>}
 */
function allowlistAt(root, commit) {
  if (commit === null) return new Map();
  const blob = readBlob(root, commit, ALLOWLIST);
  return parseAllowlist(
    blob === null ? null : blob.toString('utf8'),
    `${ALLOWLIST} в ${commit.slice(0, 12)}`,
  );
}

/** @param {Map<string, Entry>} list */
function printEntries(list) {
  if (list.size === 0) {
    process.stdout.write('Исключений размеров нет.\n');
    return;
  }
  process.stdout.write('Исключения размеров (с полями согласия):\n');
  for (const entry of list.values()) {
    const consent = CONSENT_FIELDS.map((field) => `${field}: ${entry[field] ?? '-'}`).join('; ');
    process.stdout.write(`  ${entry.path}: ${String(entry.lines)} строк; ${consent}\n`);
  }
}

async function main() {
  const root = repoRoot();
  const file = join(root, ALLOWLIST);
  const list = parseAllowlist(existsSync(file) ? readFileSync(file, 'utf8') : null, ALLOWLIST);
  const problems = [...checkWorkingTree(root, list), ...checkLanguages(root)];
  const commits = commitsToCheck(root, 'SIZE006', REPEAT);
  for (const commit of commits) {
    const where = `коммит ${commit.slice(0, 12)}`;
    // against every parent: a merge may not bring back a larger number from a side branch
    const committed = allowlistAt(root, commit);
    const before = parents(root, commit);
    // a root commit is compared with an empty list, so its entries are new ones
    for (const parent of before.length === 0 ? [null] : before)
      problems.push(...compareAllowlists(committed, allowlistAt(root, parent), where));
  }
  const head = tryGit(['rev-parse', '--verify', '--quiet', 'HEAD'], root) === null ? null : 'HEAD';
  problems.push(...compareAllowlists(list, allowlistAt(root, head), 'рабочий каталог'));
  printEntries(list);
  return Promise.resolve(problems);
}

if (process.argv[1] !== undefined && import.meta.url === pathToFileURL(process.argv[1]).href) {
  await runTool('tools/check-size.mjs', main);
}
