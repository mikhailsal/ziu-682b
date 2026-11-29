// npm run lint:repo: what the public repository holds, file by file and commit by commit
// (plan, section 11, «Открытый репозиторий»).
import { createHash } from 'node:crypto';
import { existsSync, readFileSync, statSync } from 'node:fs';
import { extname, join } from 'node:path';
import { pathToFileURL } from 'node:url';
import {
  changedFiles,
  commitInfo,
  commitsToCheck,
  readBlob,
  repoRoot,
  trackedFiles,
} from './lib/git.mjs';
import { CheckError, runTool } from './lib/report.mjs';
import { checkWorkflow } from './repo/ci-rules.mjs';
import {
  FORBIDDEN,
  MAX_FILE_BYTES,
  MEDIA_EXTENSIONS,
  MEDIA_ORIGINS,
  NOREPLY,
  findSensitive,
  forbiddenEntry,
} from './repo/rules.mjs';

const REPEAT = 'npm run lint:repo';
const MEDIA_LIST = 'docs/media.json';

/** @typedef {import('./lib/report.mjs').Problem} Problem */
/** @typedef {{ path: string, origin: string, sha256: string, license?: string }} MediaEntry */

/**
 * @param {string} code
 * @param {string} place
 * @param {string} problem
 * @param {string} fix
 * @returns {Problem}
 */
function problem(code, place, problem, fix) {
  return { code, place, problem, fix, repeat: REPEAT };
}

/**
 * @param {string | null} text
 * @param {string} place
 * @returns {Map<string, MediaEntry>}
 */
export function parseMedia(text, place) {
  if (text === null) return new Map();
  const fail = (/** @type {string} */ message) =>
    new CheckError(
      problem(
        'REPO011',
        place,
        message,
        'приведите файл к виду {"files": [{"path", "origin", "sha256"}]}.',
      ),
    );
  /** @type {unknown} */
  let data;
  try {
    data = JSON.parse(text);
  } catch (error) {
    throw fail(`файл не разбирается как JSON (${String(error)}).`);
  }
  const files = /** @type {{ files?: unknown }} */ (data).files;
  if (!Array.isArray(files)) throw fail('нет массива files.');
  /** @type {Map<string, MediaEntry>} */
  const map = new Map();
  for (const raw of /** @type {unknown[]} */ (files)) {
    const entry = /** @type {MediaEntry} */ (raw);
    if (
      typeof entry.path !== 'string' ||
      typeof entry.sha256 !== 'string' ||
      !MEDIA_ORIGINS.has(entry.origin)
    ) {
      throw fail(
        `запись ${JSON.stringify(raw)}: нужны path, sha256 и origin из перечня (${[...MEDIA_ORIGINS].join(', ')}).`,
      );
    }
    if (entry.origin === 'шрифт' && (typeof entry.license !== 'string' || entry.license === '')) {
      throw fail(`запись ${entry.path}: у шрифта нет поля license.`);
    }
    map.set(entry.path, entry);
  }
  return map;
}

/**
 * Checks one file's content wherever it comes from (the working tree or a commit).
 * @param {string} path
 * @param {Buffer} content
 * @param {Map<string, MediaEntry>} media
 * @param {string} where
 * @returns {Problem[]}
 */
export function checkFile(path, content, media, where) {
  const place = where === '' ? path : `${path} (${where})`;
  /** @type {Problem[]} */
  const problems = [];
  const entry = forbiddenEntry(path);
  if (entry !== undefined) {
    problems.push(
      problem(
        'REPO001',
        place,
        `путь из запретного перечня (${entry}) отслеживается.`,
        'уберите файл из индекса (git rm --cached), путь стоит в .gitignore; уже отправленное не переписывается без согласия владельца (риск 26).',
      ),
    );
  }
  if (content.length > MAX_FILE_BYTES && path !== 'package-lock.json') {
    problems.push(
      problem(
        'REPO004',
        place,
        `${String(content.length)} байт, предел 1 МБ (${String(MAX_FILE_BYTES)}).`,
        'не кладите в репозиторий крупные файлы: уменьшите файл или держите его вне репозитория.',
      ),
    );
  }
  if (MEDIA_EXTENSIONS.has(extname(path).toLowerCase()))
    problems.push(...checkMedia(path, content, media, place));
  // every file, media and binary ones too (an SVG is text, a picture keeps paths in its metadata);
  // the patterns are ASCII, so a byte-for-byte decoding finds them in any encoding of that kind
  for (const found of findSensitive(content.toString('latin1'))) {
    problems.push(
      problem(
        found.startsWith('абсолютный') ? 'REPO002' : 'REPO003',
        place,
        `${found}.`,
        'уберите строку: пути пишутся от корня репозитория, ключей в проекте нет.',
      ),
    );
  }
  if (/\.ya?ml$/.test(path)) {
    if (!path.startsWith('.github/workflows/')) {
      problems.push(
        problem(
          'REPO009',
          place,
          'файл YAML вне .github/workflows/.',
          'настройки пишутся в JSON; YAML допускается только для файла CI.',
        ),
      );
    } else {
      for (const violation of checkWorkflow(content.toString('utf8'))) {
        problems.push(
          problem(
            'REPO008',
            place,
            `${violation}.`,
            'приведите файл CI к правилам раздела 11 плана (docs/plan.md).',
          ),
        );
      }
    }
  }
  return problems;
}

/**
 * @param {string} path
 * @param {Buffer} content
 * @param {Map<string, MediaEntry>} media
 * @param {string} place
 * @returns {Problem[]}
 */
function checkMedia(path, content, media, place) {
  const entry = media.get(path);
  const sum = createHash('sha256').update(content).digest('hex');
  if (entry === undefined) {
    return [
      problem(
        'REPO005',
        place,
        `медиафайл не записан в ${MEDIA_LIST}.`,
        `впишите запись с путём, происхождением и суммой ${sum}; чужие фотографии и сканы в репозиторий не идут.`,
      ),
    ];
  }
  if (entry.sha256 !== sum) {
    return [
      problem(
        'REPO005',
        place,
        `контрольная сумма ${sum} не совпадает с записанной ${entry.sha256}.`,
        `обновите запись в ${MEDIA_LIST}, если файл заменён намеренно.`,
      ),
    ];
  }
  return [];
}

/**
 * @param {string} root
 * @returns {Problem[]}
 */
function checkSettings(root) {
  /** @type {Problem[]} */
  const problems = [];
  const npmrc = join(root, '.npmrc');
  const npmrcText = existsSync(npmrc) ? readFileSync(npmrc, 'utf8') : '';
  const scriptLines = npmrcText
    .split('\n')
    .map((line) => line.trim())
    .filter((line) => /^ignore-scripts\s*=/i.test(line));
  if (scriptLines.length === 0 || scriptLines.some((line) => !/=\s*true$/i.test(line))) {
    problems.push(
      problem(
        'REPO007',
        '.npmrc',
        'нет строки ignore-scripts=true или другая строка ignore-scripts её отменяет: сценарии установки пакетов включены.',
        'впишите ignore-scripts=true; то, что нужно пакету после установки, делает npm run setup.',
      ),
    );
  }
  const gitignore = join(root, '.gitignore');
  const ignored = new Set(
    (existsSync(gitignore) ? readFileSync(gitignore, 'utf8') : '')
      .split('\n')
      .map((line) => line.trim()),
  );
  for (const entry of FORBIDDEN.filter((line) => !ignored.has(line))) {
    problems.push(
      problem(
        'REPO010',
        '.gitignore',
        `нет строки ${entry} из запретного перечня.`,
        `впишите строку ${entry} в .gitignore.`,
      ),
    );
  }
  return problems;
}

/**
 * @param {string} root
 * @param {string} commit
 * @returns {Problem[]}
 */
function checkCommit(root, commit) {
  const where = `коммит ${commit.slice(0, 12)}`;
  const mediaBlob = readBlob(root, commit, MEDIA_LIST);
  const media = parseMedia(
    mediaBlob === null ? null : mediaBlob.toString('utf8'),
    `${MEDIA_LIST} (${where})`,
  );
  /** @type {Problem[]} */
  const problems = [];
  for (const path of changedFiles(root, commit)) {
    const content = readBlob(root, commit, path);
    if (content !== null) problems.push(...checkFile(path, content, media, where));
  }
  const info = commitInfo(root, commit);
  for (const found of findSensitive(info.message)) {
    problems.push(
      problem(
        found.startsWith('абсолютный') ? 'REPO002' : 'REPO003',
        `сообщение (${where})`,
        `${found}.`,
        'пока коммит не отправлен, исправьте сообщение (git commit --amend или пересборка локальных коммитов).',
      ),
    );
  }
  const people = [
    { role: 'автора', email: info.authorEmail },
    { role: 'коммиттера', email: info.committerEmail },
  ];
  for (const { role, email } of people) {
    if (!NOREPLY.test(email)) {
      problems.push(
        problem(
          'REPO006',
          where,
          `адрес ${role} ${email} не из users.noreply.github.com.`,
          'задайте git config user.email адрес вида <id>+<login>@users.noreply.github.com и пересоберите коммит.',
        ),
      );
    }
  }
  return problems;
}

async function main() {
  const root = repoRoot();
  const mediaFile = join(root, MEDIA_LIST);
  const media = parseMedia(
    existsSync(mediaFile) ? readFileSync(mediaFile, 'utf8') : null,
    MEDIA_LIST,
  );
  const problems = checkSettings(root);
  for (const path of trackedFiles(root)) {
    const full = join(root, path);
    if (statSync(full).isFile()) problems.push(...checkFile(path, readFileSync(full), media, ''));
  }
  for (const commit of commitsToCheck(root, 'REPO012', REPEAT))
    problems.push(...checkCommit(root, commit));
  return Promise.resolve(problems);
}

if (process.argv[1] !== undefined && import.meta.url === pathToFileURL(process.argv[1]).href) {
  await runTool('tools/check-repo.mjs', main);
}
