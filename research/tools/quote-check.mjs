// Excerpts from the book in the project's texts (plan, section 11, «Открытый репозиторий»; owner's
// decision D2 of the second review: every *.md and src/data/, close copies too): for every given
// commit, the texts it adds or changes are compared with the book's recognised text. A common
// stretch longer than 300 characters, or a window of that length whose three-word runs are mostly
// in the book (a copy through recognition errors), fails with REPO013. Without the recognised text
// (anywhere but the owner's machine) the comparison is skipped and says so; with --require-book
// (the hook passes it) a missing or unusable text is a failure.
// Usage: node research/tools/quote-check.mjs [--require-book] <commit>... Node built-ins only.
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { changedEntries, readObject, repoRoot } from '../../tools/lib/git.mjs';
import { formatProblem } from '../../tools/lib/report.mjs';
import { isProse } from '../../tools/repo/rules.mjs';

export const OCR_FILE = join('research', 'raw', 'book-1977', 'book-ocr.txt');
export const LIMIT = 300;
const STEP = 50;
const PROBE = LIMIT - STEP;
/** The share of three-word runs found in the book that makes a window a copy (calibrated below). */
export const SHARE = 0.5;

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
  /** @type {Map<string, number>} where each three-word run of the book first starts */
  const triples = new Map();
  const words = wordsOf(text);
  for (let k = 0; k + 2 < words.length; k += 1) {
    const key = tripleAt(words, k);
    if (!triples.has(key)) triples.set(key, words[k]?.at ?? 0);
  }
  /** @type {Map<string, number[]>} */
  const probes = new Map();
  for (let at = 0; at + PROBE <= text.length; at += STEP) {
    const key = text.slice(at, at + PROBE);
    const list = probes.get(key);
    if (list === undefined) probes.set(key, [at]);
    else list.push(at);
  }
  return { pages, text, probes, triples };
}

/**
 * The words of a normalised text with their positions.
 * @param {string} text
 * @returns {{ word: string, at: number }[]}
 */
function wordsOf(text) {
  return [...text.matchAll(/[^ ]+/g)].map((match) => ({ word: match[0], at: match.index }));
}

/** @param {{ word: string }[]} words @param {number} k */
function tripleAt(words, k) {
  return `${words[k]?.word ?? ''} ${words[k + 1]?.word ?? ''} ${words[k + 2]?.word ?? ''}`;
}

/**
 * A copy with recognition errors: a window of the note longer than LIMIT where at least SHARE of
 * its three-word runs occur in the book. One wrong letter spoils only the three runs through its
 * word, so a copied paragraph keeps most of them; a retelling in other words keeps few.
 * @param {ReturnType<typeof indexBook>} book
 * @param {string} text the note, already normalised
 * @returns {{ page: string, length: number, share: number, excerpt: string } | null}
 */
export function findSimilar(book, text) {
  const words = wordsOf(text);
  const found = [0];
  for (let k = 0; k + 2 < words.length; k += 1)
    found.push((found[k] ?? 0) + (book.triples.has(tripleAt(words, k)) ? 1 : 0));
  /** @param {number} i @param {number} j */
  const span = (i, j) => {
    const last = words[j - 1];
    return last === undefined ? 0 : last.at + last.word.length - (words[i]?.at ?? 0);
  };
  /** @type {{ i: number, j: number, share: number } | null} */
  let best = null;
  let j = 0;
  for (let i = 0; i + 2 < words.length; i += 1) {
    j = Math.max(j, i + 3);
    while (j <= words.length && span(i, j) <= LIMIT) j += 1;
    if (j > words.length) break;
    const share = ((found[j - 2] ?? 0) - (found[i] ?? 0)) / (j - 2 - i);
    if (share >= SHARE && (best === null || share > best.share)) best = { i, j, share };
  }
  if (best === null) return null;
  let hit = best.i;
  while (!book.triples.has(tripleAt(words, hit))) hit += 1;
  const start = words[best.i]?.at ?? 0;
  return {
    page: pageAt(book, book.triples.get(tripleAt(words, hit)) ?? 0),
    length: span(best.i, best.j),
    share: best.share,
    excerpt: text.slice(start, start + 60),
  };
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
 * The book's text, or null when it is missing or holds no page with a stretch long enough to
 * compare (an empty file, a file without page marks).
 * @param {string} root
 */
export function readBook(root) {
  const ocrPath = join(root, OCR_FILE);
  if (!existsSync(ocrPath)) return null;
  const book = indexBook(readFileSync(ocrPath, 'utf8'));
  return book.pages.length === 0 || book.probes.size === 0 ? null : book;
}

/**
 * @param {string} root
 * @param {string[]} commits
 * @param {{ requireBook?: boolean }} [options]
 * @returns {import('../../tools/lib/report.mjs').Problem[] | null} null when there is no usable
 *   recognised text and it is not required
 */
export function checkCommits(root, commits, options = {}) {
  const book = readBook(root);
  if (book === null) {
    if (options.requireBook !== true) return null;
    return [
      {
        code: 'REPO013',
        place: OCR_FILE,
        problem:
          'распознанного текста книги нет или в нём нет страниц: тексты (*.md, src/data/) не с чем сверить.',
        fix: 'восстановите текст командой research/tools/book_ocr.sh (research/README.md); отправка текстов без сверки требует согласия владельца.',
        repeat: 'git push origin work:main',
      },
    ];
  }
  /** @type {import('../../tools/lib/report.mjs').Problem[]} */
  const problems = [];
  for (const commit of commits) {
    for (const entry of changedEntries(root, commit)) {
      if (!isProse(entry.path)) continue;
      const text = normalize(readObject(root, entry.oid).toString('utf8'));
      const exact = findQuote(book, text);
      const close = exact === null ? findSimilar(book, text) : null;
      if (exact === null && close === null) continue;
      const what =
        exact === null
          ? `близкая копия распознанного текста книги: в окне ${String(close?.length)} знаков ${String(Math.round((close?.share ?? 0) * 100))} % трёхсловных сочетаний из книги (порог ${String(SHARE * 100)} %), страница ${close?.page ?? ''}`
          : `совпадение с распознанным текстом книги длиной ${String(exact.length)} знаков (страница ${exact.page}), предел ${String(LIMIT)}`;
      problems.push({
        code: 'REPO013',
        place: `${commit.slice(0, 12)} ${entry.path}`,
        problem: `${what}: «${(exact ?? close)?.excerpt ?? ''}…».`,
        fix: 'перескажите это место своими словами и соберите коммит заново, пока он не отправлен; затем нужно новое ревью.',
        repeat: `node research/tools/quote-check.mjs ${commit.slice(0, 12)}`,
      });
    }
  }
  return problems;
}

if (process.argv[1] !== undefined && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const args = process.argv.slice(2);
  const requireBook = args.includes('--require-book');
  const commits = args.filter((arg) => arg !== '--require-book');
  const problems = checkCommits(repoRoot(), commits, { requireBook });
  if (problems === null)
    process.stdout.write('сверка с книгой пропущена: распознанного текста нет\n');
  else if (problems.length === 0) process.stdout.write('quote-check: выдержек из книги нет.\n');
  else {
    for (const problem of problems) process.stderr.write(formatProblem(problem) + '\n');
    process.exitCode = 1;
  }
}
