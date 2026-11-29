// The comparison of docs/ with the book's recognised text, on a sample text.
import { execFileSync } from 'node:child_process';
import { rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { TempRepo } from '../../tools/testing/temp-repo';
import {
  LIMIT,
  OCR_FILE,
  SHARE,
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

  it('finds a copy whose share reaches the limit only in a window longer than the shortest', () => {
    // six long words: every five-word window (the shortest over the limit) has one of three runs in
    // the book, the whole six-word window two of four
    const word = (k: number) => `кусок${String(k)}`.padEnd(60, 'ы');
    const w = [0, 1, 2, 3, 4, 5].map(word);
    const book = indexBook(
      `\n===== s020-L =====\n${samplePage(7, 40)} ${w.slice(0, 3).join(' ')} разрыв ${w.slice(3).join(' ')} ${samplePage(8, 40)}\n`,
    );
    const note = normalize(w.join(' '));
    expect(findQuote(book, note)).toBeNull();
    expect(findSimilar(book, note)?.share).toBe(0.5);
  });

  it('finds a qualifying window of any length, as a search over every window does', () => {
    let seed = 11;
    const random = () => (seed = (seed * 1103515245 + 12345) % 2 ** 31) / 2 ** 31;
    for (let trial = 0; trial < 300; trial += 1) {
      const lengths = Array.from({ length: 4 + Math.floor(random() * 12) }, () =>
        Math.ceil(random() * (random() < 0.5 ? 30 : 250)),
      );
      const words = lengths.map((length, k) => `ж${String(k)}`.padEnd(length + 2, 'ы'));
      const kept = words.map((word, k) => (random() < 0.5 ? word : `з${String(k)}з`));
      const book = indexBook(`\n===== s030-L =====\n${kept.join(' ')}\n`);
      const note = normalize(words.join(' '));
      // every window of words longer than the limit, by its runs found in the book
      const runs = words.slice(2).map((_, k) => book.triples.has(words.slice(k, k + 3).join(' ')));
      let any = false;
      for (let i = 0; i < words.length; i += 1)
        for (let end = i + 3; end <= words.length; end += 1) {
          const span = words.slice(i, end).join(' ').length;
          const hits = runs.slice(i, end - 2).filter(Boolean).length;
          if (span > LIMIT && hits >= SHARE * (end - 2 - i)) any = true;
        }
      expect(findSimilar(book, note) !== null, `trial ${String(trial)}`).toBe(any);
    }
  });

  it('reads zero-width characters and Latin lookalikes in a copy as the book has them', () => {
    const copied = normalize(PAGE).slice(100, 100 + LIMIT + 40);
    const hidden = copied.replace(/о/g, 'o').replace(/в/g, 'в\u200b');
    expect(findQuote(BOOK, normalize(hidden))).not.toBeNull();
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

  it('reads the recognised text of the main working tree from a linked one', () => {
    const repo = new TempRepo();
    const linked = `${repo.dir}-linked`;
    try {
      repo.write('.gitignore', 'research/raw/\n').write('docs/a.md', 'заметка\n').commit('base');
      repo.write(OCR_FILE, OCR);
      repo.git('worktree', 'add', '-q', '-b', 'stream', linked);
      const copied = normalize(PAGE).slice(0, LIMIT + 100);
      writeFileSync(join(linked, 'docs', 'b.md'), copied);
      execFileSync('git', ['add', '-A'], { cwd: linked });
      execFileSync('git', ['commit', '-q', '-m', 'copy'], { cwd: linked });
      const commit = execFileSync('git', ['rev-parse', 'HEAD'], { cwd: linked, encoding: 'utf8' });
      expect(checkCommits(linked, [commit.trim()])?.map((problem) => problem.code)).toEqual([
        'REPO013',
      ]);
    } finally {
      rmSync(linked, { recursive: true, force: true });
      repo.cleanup();
    }
  });

  it('skips the comparison without a usable book text and compares every text with one', () => {
    const repo = new TempRepo();
    try {
      const commit = repo.write('docs/a.md', 'заметка\n').commit('docs');
      expect(checkCommits(repo.dir, [commit])).toBeNull();
      for (const text of ['', 'текст без отметок страниц\n', '===== s001-A =====\nкоротко\n']) {
        repo.write(OCR_FILE, text);
        expect(checkCommits(repo.dir, [commit])).toBeNull();
      }
      repo.write(OCR_FILE, OCR);
      expect(checkCommits(repo.dir, [commit])).toEqual([]);
      const copied = normalize(PAGE).slice(0, LIMIT + 100);
      const notes = repo.write('research/notes.md', copied).write('src/a.ts', copied).commit('x');
      const found = checkCommits(repo.dir, [notes]);
      expect(found?.map((problem) => problem.place)).toEqual([
        `${notes.slice(0, 12)} research/notes.md`,
      ]);
      // a copy saved as UTF-16 would normalise to unrelated text: it is refused instead
      const wide = Buffer.concat([Buffer.from([0xff, 0xfe]), Buffer.from(copied, 'utf16le')]);
      const utf16 = repo.write('docs/wide.md', wide).commit('wide');
      expect(checkCommits(repo.dir, [utf16])?.map((problem) => problem.problem)).toEqual([
        'текст не в UTF-8 (или с нулевыми байтами): сверить его с книгой нельзя.',
      ]);
    } finally {
      repo.cleanup();
    }
  });
});
