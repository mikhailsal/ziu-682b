// What may not enter the public repository (plan, section 11, «Открытый репозиторий»). The
// forbidden list is written once, here; a test requires every line of it in .gitignore.

/**
 * Private paths: they stay on the owner's machine, and tools/sandbox.sh hides them from dependency
 * code (tools/sandbox.test.ts takes its cases from this list). A directory ends with a slash,
 * `.env*` is a prefix.
 */
export const PRIVATE = [
  'PLAN.md',
  'research/raw/',
  'research/vendor-tools/',
  'ref-photo/',
  '.gstack/',
  '.env*',
];

/** Paths that never enter the repository: the private ones and what the tools build. */
export const FORBIDDEN = [
  ...PRIVATE,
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

const NAME = String.raw`[\p{L}\p{N}._-]+`;
const BARE_END = `(?=$|[\\s"'\`)\\]>,;:])`;
// a web address: its path (https://site/home/page/) is the site's, not a home directory. Only http
// and https: file:, sftp: and ssh: name real paths, also with a host. The address ends at a space or
// at a character that closes it in JSON, Markdown, HTML or CSS, so a path in the next field of a
// one-line file is still read. The colon is matched first and the lookbehind is short, so the scan
// stays linear (a lookbehind over \S* in the home pattern was quadratic on a long line).
const URL_END = String.raw`\s"'<>()[\]{}\x60,;`;
const WEB_ADDRESS = new RegExp(String.raw`(?<=\bhttps?):\/\/[^${URL_END}/][^${URL_END}]*`, 'giu');
/**
 * Absolute paths of a home directory, also with doubled backslashes, forward slashes on Windows and
 * after file://; the account name may be in any alphabet. A bare home directory (no slash after the
 * name) counts unless it continues a longer path such as a URL.
 */
const HOME_PATTERNS = [
  { slash: true, pattern: new RegExp(`/(?:home|Users)/${NAME}/`, 'gmu') },
  { slash: true, pattern: new RegExp(`(?<![\\w.-])/(?:home|Users)/${NAME}${BARE_END}`, 'gmu') },
  {
    slash: false,
    pattern: new RegExp(String.raw`[A-Za-z]:(\\{1,2}|/)Users\1${NAME}(?:\1|${BARE_END})`, 'gmu'),
  },
];
const PATH_CHAR = /[\p{L}\p{N}._/-]/u;
/** What may stand before a relative path: the start, a space, a quote, a bracket, = , ; */
const PATH_START = /^$|[\s"'`([{<=,;]/u;

/**
 * Whether the /home/ or /Users/ at this place continues a relative path (../ui/home/Hero,
 * src/home/x): the path it belongs to starts at a word boundary and not with /. A path after a host
 * (sftp://me@host/home/...), a drive letter with a colon or file:// is an absolute one. A path longer than
 * the walk counts as absolute, so a long line costs linear time and errs on the side of a finding.
 * @param {string} text
 * @param {number} at the index of the slash before home or Users
 */
function continuesRelativePath(text, at) {
  let start = at;
  while (start > 0 && at - start < 256 && PATH_CHAR.test(text[start - 1] ?? '')) start -= 1;
  if (start === at || at - start >= 256 || text[start] === '/') return false;
  return PATH_START.test(text[start - 1] ?? '');
}

/**
 * The first absolute home directory path in the text, or null.
 * @param {string} text
 */
function findHome(text) {
  for (const { slash, pattern } of HOME_PATTERNS) {
    for (const match of text.matchAll(pattern)) {
      if (!slash || !continuesRelativePath(text, match.index)) return match[0];
    }
  }
  return null;
}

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

/**
 * The project's texts that are compared with the book (research/tools/quote-check.mjs): every
 * Markdown file and the catalogue and texts of src/data/.
 * @param {string} path
 */
export function isProse(path) {
  return path.endsWith('.md') || path.startsWith('src/data/');
}

/** GitHub's hidden addresses, the only ones a commit may carry. */
export const NOREPLY = /@users\.noreply\.github\.com$/;

/**
 * GitHub's markers that cancel the CI run of a push: with one in a message main gets no run, and
 * every later push waits for a result that never comes (tools/pre-push.mjs, CI002).
 */
export const CI_SKIP =
  /\[(?:skip ci|ci skip|no ci|skip actions|actions skip)\]|^skip-checks: ?true\s*$/im;

/**
 * Files that must keep the executable bit: git skips a hook without it, with a warning only.
 * .githooks holds hooks only: every file there is a shell script (tools/lint-sh.mjs).
 */
export const EXECUTABLE = ['.githooks', 'tools/sandbox.sh'];

// a whole address, checked after the bounded scan around one at sign: the local part in any
// alphabet or in quotes, the domain in any alphabet; the last label letters, or an
// internationalised domain in its ASCII form (xn--p1ai)
const EMAIL =
  /^(?:[\p{L}\p{N}._%+-]+|"[^"\n]+")@[\p{L}\p{N}-]+(?:\.[\p{L}\p{N}-]+)*\.(?:\p{L}{2,}|xn--[A-Za-z0-9-]+)$/u;
const LOCAL_CHAR = /[\p{L}\p{N}._%+-]/u;
const DOMAIN_CHAR = /[\p{L}\p{N}.-]/u;
/**
 * Endings of a file name, not of a domain: three@0.187.0.tgz in a lock file or a note is a package
 * and its version. Real top-level domains (.md, .sh, .zip) are left out of the list.
 */
const FILE_END = /\.(?:tgz|tar|gz|js|mjs|cjs|jsx|ts|tsx|json|css|html|map|lock|yml|yaml|txt)$/i;
/**
 * Addresses that may appear: GitHub's hidden addresses, the co-author line of the commits, the
 * reserved example domains of the tests and GitHub's SSH user.
 */
const ALLOWED_EMAIL = [
  /@users\.noreply\.github\.com$/i,
  /^noreply@anthropic\.com$/i,
  /@(?:[\w-]+\.)*example\.(?:com|org|net)$/i,
  /^git@github\.com$/i,
];

/**
 * The first e-mail address outside the allowed ones, or null.
 * @param {string} text
 */
export function findEmail(text) {
  // from every @ outwards, at most 64 characters to the left and 255 to the right: a regular
  // expression over the whole text would take quadratic time on a long run of letters
  for (let at = text.indexOf('@'); at !== -1; at = text.indexOf('@', at + 1)) {
    let start = at;
    while (start > 0 && at - start < 64 && LOCAL_CHAR.test(text[start - 1] ?? '')) start -= 1;
    // a quoted local part ("first last"@...) of up to 64 characters on one line
    const open = text[at - 1] === '"' ? text.lastIndexOf('"', at - 2) : -1;
    if (open !== -1 && at - open <= 66) start = open;
    let end = at + 1;
    while (end < text.length && end - at < 256 && DOMAIN_CHAR.test(text[end] ?? '')) end += 1;
    const address = text.slice(start, end).replace(/[.-]+$/, '');
    if (!EMAIL.test(address) || FILE_END.test(address)) continue;
    if (!ALLOWED_EMAIL.some((pattern) => pattern.test(address))) return address;
  }
  return null;
}

export const MEDIA_EXTENSIONS = new Set([
  ...['.png', '.jpg', '.jpeg', '.webp', '.avif', '.gif', '.svg', '.ico'],
  ...['.woff', '.woff2', '.ttf', '.otf'],
  ...['.wav', '.mp3', '.ogg', '.flac'],
  '.pdf',
]);
export const MEDIA_ORIGINS = new Set(['создано в проекте', 'снимок экрана сайта', 'шрифт']);

/**
 * @param {string} text
 * @returns {{ code: string, text: string }[]} what was found, with its message code
 */
export function findSensitive(text) {
  /** @type {{ code: string, text: string }[]} */
  const found = [];
  const local = text.replace(WEB_ADDRESS, ' ');
  const home = findHome(local);
  if (home !== null)
    found.push({ code: 'REPO002', text: `абсолютный путь домашнего каталога «${home}»` });
  for (const { name, pattern } of KEY_PATTERNS) {
    if (pattern.test(text)) found.push({ code: 'REPO003', text: `строка вида «${name}»` });
  }
  const email = findEmail(text);
  if (email !== null) found.push({ code: 'REPO014', text: `адрес почты «${email}»` });
  return found;
}
