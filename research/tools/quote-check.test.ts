// The comparison of docs/ with the book's recognised text, on a sample text.
import { describe, expect, it } from 'vitest';
import { LIMIT, findQuote, indexBook, normalize } from './quote-check.mjs';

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

  it('finds nothing in an unrelated note', () => {
    expect(findQuote(BOOK, normalize(samplePage(2, 200)))).toBeNull();
  });
});
