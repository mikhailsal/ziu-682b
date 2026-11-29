// The npm rules of npm run lint:repo (plan, section 11): install scripts off, packages only from
// the registry with a sha512 sum, one lock file in the current format. Node built-ins only.
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

const REGISTRY = 'https://registry.npmjs.org/';

/** @typedef {import('../lib/report.mjs').Problem} Problem */
/** @typedef {{ lockfileVersion?: unknown, packages?: Record<string, { resolved?: unknown, integrity?: unknown, link?: unknown }> }} LockFile */

/** @param {unknown} value */
const isObject = (value) => typeof value === 'object' && value !== null && !Array.isArray(value);

/**
 * @param {string} code
 * @param {string} place
 * @param {string} problem
 * @param {string} fix
 * @returns {Problem}
 */
function problem(code, place, problem, fix) {
  return { code, place, problem, fix, repeat: 'npm run lint:repo' };
}

/**
 * The npm settings and the lock file: install scripts off, every package from the registry with a
 * sha512 sum, so npm ci (with the network on) fetches only what the lock file names.
 * @param {string} root
 * @returns {Problem[]}
 */
export function checkNpm(root) {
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
  // npm ci prefers npm-shrinkwrap.json: a second lock file would install what nobody checked
  if (existsSync(join(root, 'npm-shrinkwrap.json')))
    return [
      problem(
        'REPO016',
        'npm-shrinkwrap.json',
        'второй файл блокировки: npm ci ставит пакеты по нему, а проверяется package-lock.json.',
        'удалите npm-shrinkwrap.json; пакеты описывает только package-lock.json.',
      ),
    ];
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
  // the old format keeps packages under dependencies: an empty check would pass it
  if (
    typeof lock.lockfileVersion !== 'number' ||
    lock.lockfileVersion < 2 ||
    !isObject(lock.packages)
  )
    return [
      fail(
        'файл',
        'формат старше lockfileVersion 2 или нет раздела packages: пересоздайте его (npm install).',
      ),
    ];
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
