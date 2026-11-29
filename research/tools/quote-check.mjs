// Verbatim excerpts from the book in docs/ (plan, section 11, «Открытый репозиторий»): for every
// given commit, the files of docs/ it adds or changes are compared with the book's recognised text;
// a common stretch longer than 300 characters fails with REPO013. Without the recognised text
// (anywhere but the owner's machine) the comparison is skipped and says so.
// Usage: node research/tools/quote-check.mjs <commit>... Node built-ins only: it runs in the hook.
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { changedFiles, readBlob, repoRoot } from '../../tools/lib/git.mjs';
import { formatProblem } from '../../tools/lib/report.mjs';

export const OCR_FILE = join('research', 'raw', 'book-1977', 'book-ocr.txt');
export const LIMIT = 300;
const STEP = 50;
const PROBE = LIMIT - STEP;

/**
 * Letters and digits in lower case, every other run as one space; words broken at a line end are
 * joined. The same rule for the book and the notes, so spacing and punctuation do not hide a match.
 * @param {string} text
 */
export function normalize(text) {
  return text
    .normalize('NFKC')
    .replace(/\u00ad/g, '')
    .replace(/-\s*\n\s*/g, '')
    .toLowerCase()
    .replace(/ё/g, 'е')
    .replace(/[^\p{L}\p{N}]+/gu, ' ');
}

/**
 * The book as one normalised text in page order, so an excerpt across a page break is found too
 * (a word hyphenated at the end of a page is joined), with the start of every page and an index of
 * probes every STEP characters.
 * @param {string} ocr
 */
export function indexBook(ocr) {
  /** @type {{ page: string, start: number }[]} */
  const pages = [];
  let text = '';
  const parts = ocr.split(/^===== (\S+) =====$/m).slice(1);
  for (let k = 0; k < parts.length; k += 2) {
    const raw = parts[k + 1] ?? '';
    if (text !== '' && !/-\s*$/.test(parts[k - 1] ?? '')) text += ' ';
    pages.push({ page: parts[k] ?? '', start: text.length });
    text += normalize(raw).trim();
  }
  /** @type {Map<string, number[]>} */
  const probes = new Map();
  for (let at = 0; at + PROBE <= text.length; at += STEP) {
    const key = text.slice(at, at + PROBE);
    const list = probes.get(key);
    if (list === undefined) probes.set(key, [at]);
    else list.push(at);
  }
  return { pages, text, probes };
}

/**
 * The page that holds a position of the joined text.
 * @param {ReturnType<typeof indexBook>} book
 * @param {number} at
 */
function pageAt(book, at) {
  let found = book.pages[0]?.page ?? '';
  for (const page of book.pages) {
    if (page.start > at) break;
    found = page.page;
  }
  return found;
}

/**
 * The longest common stretch through a probe hit, or null when none is longer than LIMIT.
 * @param {ReturnType<typeof indexBook>} book
 * @param {string} text the note, already normalised
 * @returns {{ page: string, length: number, excerpt: string } | null}
 */
export function findQuote(book, text) {
  const ocr = book.text;
  for (let i = 0; i + PROBE <= text.length; i += 1) {
    for (const at of book.probes.get(text.slice(i, i + PROBE)) ?? []) {
      let back = 0;
      while (i - back > 0 && at - back > 0 && text[i - back - 1] === ocr[at - back - 1]) back += 1;
      let ahead = PROBE;
      while (i + ahead < text.length && text[i + ahead] === ocr[at + ahead]) ahead += 1;
      const length = back + ahead;
      if (length > LIMIT) {
        return {
          page: pageAt(book, at - back),
          length,
          excerpt: text.slice(i - back, i - back + 60),
        };
      }
    }
  }
  return null;
}

/**
 * @param {string} root
 * @param {string[]} commits
 * @returns {import('../../tools/lib/report.mjs').Problem[] | null} null when there is no recognised text
 */
export function checkCommits(root, commits) {
  const ocrPath = join(root, OCR_FILE);
  if (!existsSync(ocrPath)) return null;
  const book = indexBook(readFileSync(ocrPath, 'utf8'));
  /** @type {import('../../tools/lib/report.mjs').Problem[]} */
  const problems = [];
  for (const commit of commits) {
    for (const path of changedFiles(root, commit).filter((name) => name.startsWith('docs/'))) {
      const blob = readBlob(root, commit, path);
      const found = blob === null ? null : findQuote(book, normalize(blob.toString('utf8')));
      if (found === null) continue;
      problems.push({
        code: 'REPO013',
        place: `${commit.slice(0, 12)} ${path}`,
        problem: `совпадение с распознанным текстом книги длиной ${String(found.length)} знаков (страница ${found.page}), предел ${String(LIMIT)}: «${found.excerpt}…».`,
        fix: 'перескажите это место своими словами и соберите коммит заново, пока он не отправлен; затем нужно новое ревью.',
        repeat: `node research/tools/quote-check.mjs ${commit.slice(0, 12)}`,
      });
    }
  }
  return problems;
}

if (process.argv[1] !== undefined && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const problems = checkCommits(repoRoot(), process.argv.slice(2));
  if (problems === null)
    process.stdout.write('сверка с книгой пропущена: распознанного текста нет\n');
  else if (problems.length === 0) process.stdout.write('quote-check: выдержек из книги нет.\n');
  else {
    for (const problem of problems) process.stderr.write(formatProblem(problem) + '\n');
    process.exitCode = 1;
  }
}
