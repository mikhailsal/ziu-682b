// What may not enter the public repository (plan, section 11, «Открытый репозиторий»). The
// forbidden list is written once, here; a test requires every line of it in .gitignore.

/** Paths that stay on the owner's machine: a directory ends with a slash, `.env*` is a prefix. */
export const FORBIDDEN = [
  'PLAN.md',
  'research/raw/',
  'research/vendor-tools/',
  'ref-photo/',
  '.gstack/',
  '.env*',
  'node_modules/',
  'dist/',
  'dist-test/',
  'test-results/',
  'shots/',
  'releases/',
];

/**
 * @param {string} path repository-relative path
 * @returns {string | undefined} the forbidden entry the path falls under
 */
export function forbiddenEntry(path) {
  const name = path.split('/').at(-1) ?? path;
  return FORBIDDEN.find((entry) => {
    if (entry === '.env*') return name.startsWith('.env');
    if (entry.endsWith('/')) return path.startsWith(entry) || path.includes(`/${entry}`);
    return path === entry;
  });
}

/** Absolute paths of a home directory, also with doubled backslashes and after file://. */
const NAME = '[A-Za-z0-9._-]+';
export const HOME_PATTERNS = [
  new RegExp(`/home/${NAME}/`),
  new RegExp(`/Users/${NAME}/`),
  new RegExp(`[A-Za-z]:(\\\\{1,2})Users\\1${NAME}\\1`),
];

/** Strings shaped like access keys. */
export const KEY_PATTERNS = [
  { name: 'закрытый ключ PEM', pattern: /-----BEGIN ([A-Z]+ )*PRIVATE KEY-----/ },
  { name: 'токен GitHub', pattern: /\b(ghp|gho|ghu|ghs|ghr)_[A-Za-z0-9]{36,}/ },
  { name: 'токен GitHub', pattern: /\bgithub_pat_[A-Za-z0-9_]{22,}/ },
  { name: 'ключ AWS', pattern: /\b(AKIA|ASIA)[0-9A-Z]{16}\b/ },
  { name: 'токен Slack', pattern: /\bxox[abposr]-[A-Za-z0-9-]{10,}/ },
];

export const MAX_FILE_BYTES = 1024 * 1024;
export const NOREPLY = /@users\.noreply\.github\.com$/;
export const MEDIA_EXTENSIONS = new Set([
  ...['.png', '.jpg', '.jpeg', '.webp', '.avif', '.gif', '.svg', '.ico'],
  ...['.woff', '.woff2', '.ttf', '.otf'],
  ...['.wav', '.mp3', '.ogg', '.flac'],
  '.pdf',
]);
export const MEDIA_ORIGINS = new Set(['создано в проекте', 'снимок экрана сайта', 'шрифт']);

/** @param {Buffer} content */
export function isBinary(content) {
  return content.subarray(0, 8000).includes(0);
}

/**
 * @param {string} text
 * @returns {string[]} descriptions of what was found
 */
export function findSensitive(text) {
  /** @type {string[]} */
  const found = [];
  for (const pattern of HOME_PATTERNS) {
    const match = pattern.exec(text);
    if (match) found.push(`абсолютный путь домашнего каталога «${match[0]}»`);
  }
  for (const { name, pattern } of KEY_PATTERNS) {
    if (pattern.test(text)) found.push(`строка вида «${name}»`);
  }
  return found;
}
