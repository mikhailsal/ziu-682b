// Excerpts from the book in the project's texts (plan, section 11, «Открытый репозиторий»; owner's
// decision D2 of the second review: every *.md and src/data/, close copies too): for every given
// commit, the texts it adds or changes are compared with the book's recognised text. A common
// stretch longer than 300 characters, or a window of words longer than that whose three-word runs
// are mostly in the book (a copy through recognition errors), fails with REPO013. The recognised
// text lies in the main working tree (research/raw/ is not in the repository), and a linked one
// reads it from there. Without a usable recognised text (anywhere but the owner's machine) the
// comparison is skipped and says so (owner's decision D3 of the second review: the plan's
// behaviour, the hook does not stop).
// Usage: node research/tools/quote-check.mjs <commit>... Node built-ins only.
import { isUtf8 } from 'node:buffer';
import { existsSync, readFileSync } from 'node:fs';
import { basename, dirname, join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { changedEntries, readObject, repoRoot, tryGit } from '../../tools/lib/git.mjs';
import { formatProblem } from '../../tools/lib/report.mjs';
import { isProse } from '../../tools/repo/rules.mjs';

export const OCR_FILE = join('research', 'raw', 'book-1977', 'book-ocr.txt');
export const LIMIT = 300;
const STEP = 50;
const PROBE = LIMIT - STEP;
/**
 * The share of three-word runs found in the book that makes a window a copy, calibrated on the book:
 * its own pages with 1 % wrong letters score 0.51 and more, with 2 % 0.50 and more in 95 of 100
 * windows; the project's retellings score 0.44 and less.
 */
export const SHARE = 0.5;

/** Latin letters that look like Cyrillic ones (after lower case), and recognition mixes up too. */
const LATIN = 'abcehkmoptxy';
const CYRILLIC = 'авсенкмортху';
const LOOKALIKE = new RegExp(`[${LATIN}]`, 'g');

/**
 * Letters and digits in lower case, every other run as one space; words broken at a line end are
 * joined, invisible format characters (soft hyphen, zero-width space) dropped and Latin lookalikes
 * read as Cyrillic. The same rule for the book and the notes, so spacing, punctuation and mixed
 * alphabets do not hide a match.
 * @param {string} text
 */
export function normalize(text) {
  return text
    .normalize('NFKC')
    .replace(/\p{Cf}/gu, '')
    .replace(/-\s*\n\s*/g, '')
    .toLowerCase()
    .replace(/ё/g, 'е')
    .replace(LOOKALIKE, (letter) => CYRILLIC[LATIN.indexOf(letter)] ?? letter)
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
 * A copy with recognition errors: a run of words of any length over LIMIT where at least SHARE of
 * its three-word runs occur in the book; SHARE is calibrated on the shortest such windows. One wrong
 * letter spoils only the three runs through its word, so a copied paragraph keeps most of them; a
 * retelling in other words keeps few.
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
  // the words [i, end) hold the runs i … end - 3, and their share reaches SHARE exactly when
  // level(end - 2) >= level(i): for every end the start with the lowest level among those that make
  // the window longer than LIMIT decides, in one pass over the note
  const level = (/** @type {number} */ m) => (found[m] ?? 0) - SHARE * m;
  /** @type {{ i: number, j: number, share: number } | null} */
  let best = null;
  let low = -1;
  let next = 0;
  for (let end = 3; end <= words.length; end += 1) {
    for (; next <= end - 3 && span(next, end) > LIMIT; next += 1)
      if (low === -1 || level(next) < level(low)) low = next;
    if (low === -1 || level(end - 2) < level(low)) continue;
    const share = ((found[end - 2] ?? 0) - (found[low] ?? 0)) / (end - 2 - low);
    if (best === null || share > best.share) best = { i: low, j: end, share };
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
 * The main working tree, which holds research/raw/: a linked working tree shares its .git.
 * @param {string} root
 */
export function mainTree(root) {
  const common = tryGit(['rev-parse', '--path-format=absolute', '--git-common-dir'], root)?.trim();
  return common !== undefined && basename(common) === '.git' ? dirname(common) : root;
}

/**
 * @param {string} root
 * @param {string[]} commits
 * @returns {import('../../tools/lib/report.mjs').Problem[] | null} null when there is no usable
 *   recognised text
 */
export function checkCommits(root, commits) {
  const book = readBook(mainTree(root));
  if (book === null) return null;
  /** @type {import('../../tools/lib/report.mjs').Problem[]} */
  const problems = [];
  for (const commit of commits) {
    for (const entry of changedEntries(root, commit)) {
      if (!isProse(entry.path)) continue;
      const bytes = readObject(root, entry.oid);
      // another encoding (UTF-16) would be compared as unrelated text: such a text is refused
      if (!isUtf8(bytes) || bytes.includes(0)) {
        problems.push({
          code: 'REPO013',
          place: `${commit.slice(0, 12)} ${entry.path}`,
          problem: 'текст не в UTF-8 (или с нулевыми байтами): сверить его с книгой нельзя.',
          fix: 'сохраните текст в UTF-8 и соберите коммит заново, пока он не отправлен.',
          repeat: `node research/tools/quote-check.mjs ${commit.slice(0, 12)}`,
        });
        continue;
      }
      const text = normalize(bytes.toString('utf8'));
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
  const problems = checkCommits(repoRoot(), process.argv.slice(2));
  if (problems === null)
    process.stdout.write(
      'сверка с книгой пропущена: распознанного текста нет или в нём нет страниц\n',
    );
  else if (problems.length === 0) process.stdout.write('quote-check: выдержек из книги нет.\n');
  else {
    for (const problem of problems) process.stderr.write(formatProblem(problem) + '\n');
    process.exitCode = 1;
  }
}
