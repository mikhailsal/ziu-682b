// npm run lint:repo: what the public repository holds, file by file and commit by commit
// (plan, section 11, «Открытый репозиторий»).
import { createHash } from 'node:crypto';
import { accessSync, constants, existsSync, readFileSync, statSync } from 'node:fs';
import { extname, join } from 'node:path';
import { pathToFileURL } from 'node:url';
import {
  changedEntries,
  commitInfo,
  commitsToCheck,
  git,
  indexPaths,
  readBlob,
  readObject,
  repoRoot,
} from './lib/git.mjs';
import { CheckError, runTool } from './lib/report.mjs';
import { checkWorkflow } from './repo/ci-rules.mjs';
import {
  CI_SKIP,
  EXECUTABLE,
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
const REGISTRY = 'https://registry.npmjs.org/';
const NO_SECRETS =
  'уберите строку: пути пишутся от корня репозитория, ключей и личных адресов в проекте нет (разрешены users.noreply.github.com и example.org).';

/** @typedef {import('./lib/report.mjs').Problem} Problem */
/** @typedef {{ path: string, origin: string, sha256: string, license?: string }} MediaEntry */
/** @typedef {{ packages?: Record<string, { resolved?: unknown, integrity?: unknown, link?: unknown }> }} LockFile */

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
  for (const found of findSensitive(path))
    problems.push(problem(found.code, place, `в имени файла ${found.text}.`, NO_SECRETS));
  for (const found of sensitiveContent(content))
    problems.push(problem(found.code, place, `${found.text}.`, NO_SECRETS));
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
 * Every file, media and binary ones too (an SVG is text, a picture keeps paths in its metadata).
 * The patterns are ASCII, so a byte-for-byte decoding finds them in UTF-8 and the one-byte
 * encodings; a file with zero bytes is read as UTF-16 in both byte orders as well.
 * @param {Buffer} content
 */
function sensitiveContent(content) {
  const texts = [content.toString('latin1')];
  if (content.includes(0)) {
    texts.push(content.toString('utf16le'), content.subarray(1).toString('utf16le'));
  }
  const found = texts.flatMap((text) => findSensitive(text));
  return found.filter(
    (item, index) => found.findIndex((other) => other.text === item.text) === index,
  );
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
  const problems = [...checkNpm(root), ...checkIgnoreFile(root), ...checkModes(root)];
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
 * The npm settings and the lock file: install scripts off, every package from the registry with a
 * sha512 sum, so npm ci (with the network on) fetches only what the lock file names.
 * @param {string} root
 * @returns {Problem[]}
 */
function checkNpm(root) {
  /** @type {Problem[]} */
  const problems = [];
  const npmrc = join(root, '.npmrc');
  const npmrcText = existsSync(npmrc) ? readFileSync(npmrc, 'utf8') : '';
  const allLines = npmrcText.split('\n').map((line) => line.trim());
  // only the lines before the first [section] are the top-level settings npm applies
  const section = allLines.findIndex((line) => line.startsWith('['));
  const topLines = section === -1 ? allLines : allLines.slice(0, section);
  const isScripts = (/** @type {string} */ line) => /^ignore-scripts\s*=/i.test(line);
  const scriptLines = allLines.filter(isScripts);
  const topScripts = topLines.filter(isScripts);
  if (
    topScripts.length === 0 ||
    topScripts.length !== scriptLines.length ||
    scriptLines.some((line) => !/=\s*true$/i.test(line))
  ) {
    problems.push(
      problem(
        'REPO007',
        '.npmrc',
        'нет строки ignore-scripts=true или другая строка ignore-scripts её отменяет: сценарии установки пакетов включены.',
        'впишите ignore-scripts=true в начало файла, вне разделов [...]; то, что нужно пакету после установки, делает npm run setup.',
      ),
    );
  }
  for (const line of allLines) {
    if (/registry\s*=/i.test(line) && line.split('=').slice(1).join('=').trim() !== REGISTRY) {
      problems.push(
        problem(
          'REPO016',
          '.npmrc',
          `строка «${line}» меняет реестр пакетов.`,
          `пакеты берутся только из ${REGISTRY}: уберите строку.`,
        ),
      );
    }
  }
  return [...problems, ...checkLock(root)];
}

/**
 * @param {string} root
 * @returns {Problem[]}
 */
function checkLock(root) {
  const file = join(root, 'package-lock.json');
  if (!existsSync(file)) return [];
  const fail = (/** @type {string} */ name, /** @type {string} */ what) =>
    problem(
      'REPO016',
      `package-lock.json: ${name}`,
      what,
      `ставьте пакеты только из ${REGISTRY} (npm install имя@версия), без ссылок на git, файлы и другие адреса.`,
    );
  /** @type {unknown} */
  let parsed;
  try {
    parsed = JSON.parse(readFileSync(file, 'utf8'));
  } catch (error) {
    return [fail('файл', `не разбирается как JSON (${String(error)}).`)];
  }
  const lock = /** @type {LockFile} */ (parsed);
  /** @type {Problem[]} */
  const problems = [];
  for (const [name, entry] of Object.entries(lock.packages ?? {})) {
    if (name === '') continue;
    const { resolved, integrity, link } = entry;
    if (link !== undefined)
      problems.push(fail(name, 'пакет ссылается на каталог, а не на реестр.'));
    else if (typeof resolved !== 'string' || !resolved.startsWith(REGISTRY))
      problems.push(fail(name, `адрес пакета ${JSON.stringify(resolved)} не из реестра npm.`));
    else if (typeof integrity !== 'string' || !integrity.startsWith('sha512-'))
      problems.push(fail(name, 'у пакета нет суммы integrity sha512.'));
  }
  return problems;
}

/**
 * The formatter's ignore file holds only the lock file: another line would take files away from
 * the format check without a word.
 * @param {string} root
 * @returns {Problem[]}
 */
function checkIgnoreFile(root) {
  const file = join(root, '.prettierignore');
  const extra = (existsSync(file) ? readFileSync(file, 'utf8') : '')
    .split('\n')
    .map((line) => line.trim())
    .filter((line) => line !== '' && !line.startsWith('#') && line !== 'package-lock.json');
  return extra.map((line) =>
    problem(
      'REPO017',
      '.prettierignore',
      `строка «${line}» снимает файлы с проверки форматирования.`,
      'в .prettierignore стоит только package-lock.json; исключение для других файлов вносит владелец.',
    ),
  );
}

/**
 * The hook and the sandbox keep the executable bit in the index and in the working tree.
 * @param {string} root
 * @returns {Problem[]}
 */
function checkModes(root) {
  return git(['ls-files', '-s', '-z', '--', ...EXECUTABLE], root)
    .split('\0')
    .filter((row) => row !== '')
    .flatMap((row) => {
      const [info = '', path = ''] = row.split('\t');
      let runnable = true;
      try {
        accessSync(join(root, path), constants.X_OK);
      } catch {
        runnable = !existsSync(join(root, path));
      }
      if (info.startsWith('100755 ') && runnable) return [];
      return [
        problem(
          'REPO019',
          path,
          'файл без права на исполнение: git пропустит хук с одним предупреждением, а хук не запустит песочницу.',
          `верните право: chmod +x ${path} && git update-index --chmod=+x ${path}, затем коммит.`,
        ),
      ];
    });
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
  for (const entry of changedEntries(root, commit)) {
    if (!entry.utf8) problems.push(notUtf8(entry.path, where));
    problems.push(...checkFile(entry.path, readObject(root, entry.oid), media, where));
  }
  const info = commitInfo(root, commit);
  for (const found of findSensitive(`${info.authorName}\n${info.committerName}`)) {
    problems.push(
      problem(
        found.code,
        `имя автора или коммиттера (${where})`,
        `${found.text}.`,
        'задайте git config user.name без адреса и путей и пересоберите коммит.',
      ),
    );
  }
  for (const found of findSensitive(info.message)) {
    problems.push(
      problem(
        found.code,
        `сообщение (${where})`,
        `${found.text}.`,
        'пока коммит не отправлен, исправьте сообщение (git commit --amend или пересборка локальных коммитов).',
      ),
    );
  }
  const skip = CI_SKIP.exec(info.message);
  if (skip !== null) {
    problems.push(
      problem(
        'REPO018',
        `сообщение (${where})`,
        `метка «${skip[0].trim()}» отменяет прогон CI на GitHub: итога для этой отправки не будет, и хук остановит все следующие (CI002).`,
        'уберите метку, пока коммит не отправлен (git commit --amend или пересборка локальных коммитов).',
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

/**
 * @param {string} path
 * @param {string} where
 * @returns {Problem}
 */
function notUtf8(path, where) {
  return problem(
    'REPO015',
    where === '' ? path : `${path} (${where})`,
    'имя файла не в UTF-8.',
    'переименуйте файл: имена путей пишутся в UTF-8.',
  );
}

async function main() {
  const root = repoRoot();
  const mediaFile = join(root, MEDIA_LIST);
  const media = parseMedia(
    existsSync(mediaFile) ? readFileSync(mediaFile, 'utf8') : null,
    MEDIA_LIST,
  );
  const problems = checkSettings(root);
  for (const { path, utf8 } of indexPaths(root)) {
    if (!utf8) problems.push(notUtf8(path, ''));
    const full = join(root, path);
    if (existsSync(full) && statSync(full).isFile())
      problems.push(...checkFile(path, readFileSync(full), media, ''));
  }
  for (const commit of commitsToCheck(root, 'REPO012', REPEAT))
    problems.push(...checkCommit(root, commit));
  return Promise.resolve(problems);
}

if (process.argv[1] !== undefined && import.meta.url === pathToFileURL(process.argv[1]).href) {
  await runTool('tools/check-repo.mjs', main);
}
