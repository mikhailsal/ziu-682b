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
  // as in .gitignore: a name without a slash matches at any depth, `.env*` any path component
  const parts = path.split('/');
  return FORBIDDEN.find((entry) => {
    if (entry === '.env*') return parts.some((part) => part.startsWith('.env'));
    if (entry.endsWith('/')) return path.startsWith(entry) || path.includes(`/${entry}`);
    return parts.includes(entry);
  });
}

/**
 * Absolute paths of a home directory, also with doubled backslashes and after file://; a bare home
 * directory without a trailing slash counts too, unless it is part of a longer path such as a URL.
 */
const NAME = '[A-Za-z0-9._-]+';
const BARE_END = String.raw`(?=$|[\s"'\`)\]>,;:])`;
export const HOME_PATTERNS = [
  new RegExp(`/home/${NAME}/`),
  new RegExp(`/Users/${NAME}/`),
  new RegExp(`[A-Za-z]:(\\\\{1,2})Users\\1${NAME}\\1`),
  new RegExp(`(?<![\\w.-])/home/${NAME}${BARE_END}`, 'm'),
  new RegExp(`(?<![\\w.-])/Users/${NAME}${BARE_END}`, 'm'),
];

/** Strings shaped like access keys. */
export const KEY_PATTERNS = [
  { name: 'закрытый ключ PEM', pattern: /-----BEGIN ([A-Z]+ )*PRIVATE KEY-----/ },
  { name: 'токен GitHub', pattern: /\b(ghp|gho|ghu|ghs|ghr)_[A-Za-z0-9]{36,}/ },
  { name: 'токен GitHub', pattern: /\bgithub_pat_[A-Za-z0-9_]{22,}/ },
  { name: 'ключ AWS', pattern: /\b(AKIA|ASIA)[0-9A-Z]{16}\b/ },
  { name: 'токен Slack', pattern: /\bxox[abposr]-[A-Za-z0-9-]{10,}/ },
  { name: 'ключ Anthropic или OpenAI', pattern: /\bsk-(ant|proj)-[A-Za-z0-9_-]{20,}/ },
  { name: 'ключ Google', pattern: /\bAIza[0-9A-Za-z_-]{35}(?![0-9A-Za-z_-])/ },
  { name: 'токен npm', pattern: /\bnpm_[A-Za-z0-9]{36}\b/ },
  { name: 'токен бота Telegram', pattern: /\b\d{8,10}:AA[A-Za-z0-9_-]{33}(?![A-Za-z0-9_-])/ },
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
