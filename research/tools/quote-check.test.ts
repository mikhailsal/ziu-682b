// The comparison of docs/ with the book's recognised text, on a sample text.
import { describe, expect, it } from 'vitest';
import { TempRepo } from '../../tools/testing/temp-repo';
import {
  LIMIT,
  OCR_FILE,
  checkCommits,
  findQuote,
  findSimilar,
  indexBook,
  normalize,
} from './quote-check.mjs';

/** A sample page of "recognised text": distinct words, so only a real copy matches. */
function samplePage(seed: number, words: number): string {
  return Array.from({ length: words }, (_, i) => `слово${String(seed)}x${String(i)}`).join(' ');
}

const PAGE = samplePage(1, 200);
const OCR = `\n===== s010-L =====\n${samplePage(0, 50)}\n===== s010-R =====\n${PAGE}\n`;
const BOOK = indexBook(OCR);

describe('quote-check', () => {
  it('normalises case, ё, punctuation and words broken at a line end', () => {
    expect(normalize('Ёмкость — «Давле-\n ние», 5 кгс/см²!')).toBe('емкость давление 5 кгс см2 ');
  });

  it('finds a copied stretch longer than the limit and names the page', () => {
    const copied = normalize(PAGE).slice(100, 100 + LIMIT + 40);
    const note = `Пересказ своими словами. ${copied.toUpperCase()} Конец.`;
    const found = findQuote(BOOK, normalize(note));
    expect(found?.page).toBe('s010-R');
    expect(found?.length).toBeGreaterThan(LIMIT);
  });

  it('lets a stretch of exactly the limit through', () => {
    const copied = normalize(PAGE).slice(100, 100 + LIMIT);
    // the letter ж is not in the sample, so the match cannot grow past the copied stretch
    expect(findQuote(BOOK, normalize(`жжж${copied}жжж`))).toBeNull();
    expect(
      findQuote(BOOK, normalize(`жжж${normalize(PAGE).slice(100, 101 + LIMIT)}жжж`)),
    ).not.toBeNull();
  });

  it('finds a stretch across a page break and names the page it starts on', () => {
    const left = normalize(samplePage(0, 50)).trim();
    const right = normalize(PAGE);
    const across = `${left.slice(-200)} ${right.slice(0, 200)}`;
    const found = findQuote(BOOK, normalize(`жжж ${across} жжж`));
    expect(found?.page).toBe('s010-L');
    expect(found?.length).toBeGreaterThan(LIMIT);
  });

  it('joins a word hyphenated at the end of a page', () => {
    const book = indexBook(
      `===== a =====\n${samplePage(3, 30)} трол-\n===== b =====\nлейбус ${samplePage(4, 30)}\n`,
    );
    const note = `${samplePage(3, 30).slice(-200)} троллейбус ${samplePage(4, 30).slice(0, 200)}`;
    expect(findQuote(book, normalize(note))?.length).toBeGreaterThan(LIMIT);
  });
});

describe('quote-check and close copies', () => {
  it('finds a close copy through recognition errors that breaks every exact stretch', () => {
    // one wrong letter in every eighth word: no exact stretch reaches the limit
    const words = normalize(PAGE).trim().split(' ').slice(20, 90);
    const noisy = words.map((word, i) => (i % 8 === 3 ? `${word.slice(0, -1)}ж` : word)).join(' ');
    expect(findQuote(BOOK, normalize(noisy))).toBeNull();
    const found = findSimilar(BOOK, normalize(`Начало заметки. ${noisy} Конец.`));
    expect(found?.page).toBe('s010-R');
    expect(found?.share).toBeGreaterThan(0.5);
  });

  it('lets a retelling with the same words in another order through', () => {
    const words = normalize(PAGE).trim().split(' ').slice(20, 90);
    const shuffled = words.map((_, i) => words[(i * 7) % words.length] ?? '').join(' ');
    expect(findSimilar(BOOK, normalize(shuffled))).toBeNull();
  });
});

describe('quote-check and unrelated notes', () => {
  it('finds nothing in an unrelated note', () => {
    expect(findQuote(BOOK, normalize(samplePage(2, 200)))).toBeNull();
    expect(findSimilar(BOOK, normalize(samplePage(2, 200)))).toBeNull();
  });

  it('fails without a usable book text only when the book is required', () => {
    const repo = new TempRepo();
    try {
      const commit = repo.write('docs/a.md', 'заметка\n').commit('docs');
      expect(checkCommits(repo.dir, [commit])).toBeNull();
      expect(checkCommits(repo.dir, [commit], { requireBook: true })?.[0]?.code).toBe('REPO013');
      for (const text of ['', 'текст без отметок страниц\n', '===== s001-A =====\nкоротко\n']) {
        repo.write(OCR_FILE, text);
        expect(checkCommits(repo.dir, [commit], { requireBook: true })?.[0]?.place).toBe(OCR_FILE);
      }
      repo.write(OCR_FILE, OCR);
      expect(checkCommits(repo.dir, [commit], { requireBook: true })).toEqual([]);
      const copied = normalize(PAGE).slice(0, LIMIT + 100);
      const notes = repo.write('research/notes.md', copied).write('src/a.ts', copied).commit('x');
      const found = checkCommits(repo.dir, [notes]);
      expect(found?.map((problem) => problem.place)).toEqual([
        `${notes.slice(0, 12)} research/notes.md`,
      ]);
    } finally {
      repo.cleanup();
    }
  });
});
