// What the research copies should hold, from research/manifest.json, and what is missing or broken
// (task 0.5). The shell scripts ask it what to fetch or recognise and check the result with it.
// Usage: node inventory.mjs mirror|mirror-check|spreads|ocr|book-check <out_dir>
// RESEARCH_MANIFEST names another manifest (the tests use it). Node built-ins only.
import {
  existsSync,
  openSync,
  readFileSync,
  readSync,
  closeSync,
  readdirSync,
  statSync,
} from 'node:fs';
import { basename, join } from 'node:path';
import { pathToFileURL } from 'node:url';

/**
 * @typedef {{ base: string, pages: string[], images: string[], missing: Record<string, string> }} Site
 * @typedef {{ pdf: string, spreads: number, pages: number }} Book
 * @typedef {{ eltroll2: Site, book: Book }} Manifest
 */

/** @returns {Manifest} */
export function readManifest() {
  const file = process.env.RESEARCH_MANIFEST ?? join(import.meta.dirname, '..', 'manifest.json');
  const parsed = /** @type {unknown} */ (JSON.parse(readFileSync(file, 'utf8')));
  return /** @type {Manifest} */ (parsed);
}

/** @param {string} file @param {number} count */
function head(file, count) {
  const fd = openSync(file, 'r');
  try {
    const buffer = Buffer.alloc(count);
    const read = readSync(fd, buffer, 0, count, 0);
    return buffer.subarray(0, read);
  } finally {
    closeSync(fd);
  }
}

/** @param {string} file */
function size(file) {
  return existsSync(file) ? statSync(file).size : 0;
}

/** A saved page is usable when it is HTML; an image when its first bytes are JPEG, PNG or GIF. */
export function isImage(/** @type {string} */ file) {
  if (size(file) === 0) return false;
  const bytes = head(file, 4);
  const hex = bytes.toString('hex');
  return (
    hex.startsWith('ffd8ff') || hex === '89504e47' || bytes.toString('latin1').startsWith('GIF8')
  );
}

export function isPage(/** @type {string} */ file) {
  return size(file) > 0 && /<html|<!doctype html/i.test(head(file, 2048).toString('latin1'));
}

/**
 * Lines "page|image <url> <file>" for everything missing or broken; known missing images are skipped.
 * @param {Manifest} manifest
 * @param {string} out
 */
export function mirrorPlan(manifest, out) {
  const site = manifest.eltroll2;
  /** @type {string[]} */
  const lines = [];
  for (const page of site.pages) {
    const file = join(out, 'pages', `${page}.html`);
    if (!isPage(file)) lines.push(`page ${site.base}${page} ${file}`);
  }
  for (const image of site.images) {
    const file = join(out, 'img', basename(image));
    if (!isImage(file)) lines.push(`image ${site.base}img/${image} ${file}`);
  }
  return lines;
}

/**
 * Pages of the book split from the spreads, and their recognised text still missing.
 * @param {string} out
 */
export function ocrPlan(out) {
  const pages = existsSync(join(out, 'pages')) ? readdirSync(join(out, 'pages')) : [];
  return pages
    .filter((name) => name.endsWith('.jpg'))
    .sort()
    .map((name) => ({ image: join(out, 'pages', name), base: join(out, 'ocr', name.slice(0, -4)) }))
    .filter(
      (page) =>
        size(`${page.base}.txt`) === 0 || readFileSync(`${page.base}.txt`, 'utf8').trim() === '',
    );
}

/** @param {string} out @param {string} dir @param {string} suffix */
function count(out, dir, suffix) {
  return existsSync(join(out, dir))
    ? readdirSync(join(out, dir)).filter((n) => n.endsWith(suffix)).length
    : 0;
}

/**
 * @param {Manifest} manifest
 * @param {string} out
 * @returns {string[]} what is wrong with the book copy
 */
export function bookProblems(manifest, out) {
  const { spreads, pages } = manifest.book;
  /** @type {string[]} */
  const problems = [];
  const haveSpreads = count(out, 'spreads', '.jpg');
  if (haveSpreads !== spreads)
    problems.push(`spreads: ${String(haveSpreads)} из ${String(spreads)}`);
  const havePages = count(out, 'pages', '.jpg');
  if (havePages !== pages) problems.push(`pages: ${String(havePages)} из ${String(pages)}`);
  for (const page of ocrPlan(out)) problems.push(`нет распознанного текста: ${page.image}`);
  return problems;
}

/** @param {string} command @param {string} out */
function run(command, out) {
  const manifest = readManifest();
  /** @type {Record<string, () => string[]>} */
  const commands = {
    mirror: () => mirrorPlan(manifest, out),
    // image and text base of every page, each ended by a zero byte: a path may hold spaces
    ocr: () => ocrPlan(out).flatMap((page) => [page.image, page.base]),
  };
  const listed = commands[command];
  if (listed !== undefined) return { lines: listed(), problems: [] };
  if (command === 'mirror-check')
    return {
      lines: [],
      // "kind url file": the file is the rest of the line, a path may hold spaces
      problems: mirrorPlan(manifest, out).map(
        (l) => `не скачано: ${l.split(' ').slice(2).join(' ')}`,
      ),
    };
  if (command === 'book-check') return { lines: [], problems: bookProblems(manifest, out) };
  if (command === 'spreads') {
    const ok = count(out, 'spreads', '.jpg') === manifest.book.spreads;
    return { lines: [], problems: ok ? [] : ['spreads'] };
  }
  return null;
}

if (process.argv[1] !== undefined && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const [command = '', out] = process.argv.slice(2);
  const result = out === undefined ? null : run(command, out);
  if (result === null) {
    process.stderr.write(
      'RES001 inventory.mjs: неизвестная команда или нет каталога.\n  Пример: node inventory.mjs mirror research/raw/eltroll2\n',
    );
    process.exitCode = 2;
  } else {
    const end = command === 'ocr' ? '\0' : '\n';
    for (const line of result.lines) process.stdout.write(`${line}${end}`);
    if (result.problems.length > 0 && command !== 'spreads') {
      for (const problem of result.problems)
        process.stderr.write(`RES002 ${out ?? ''}: ${problem}\n`);
      process.stderr.write(
        '  Исправление: запустите скрипт ещё раз; сбойные файлы названы выше.\n',
      );
    }
    if (result.problems.length > 0) process.exitCode = 1;
  }
}
