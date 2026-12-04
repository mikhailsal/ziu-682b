// Follows a drawn outline in a greyscale image where it is free of other lines. Used for the second,
// independent digitization of the body curves. Input: a binary PGM (P5) and a JSON description of
// scan windows; output: traced points as JSON, in pixel coordinates (pixel i has its centre at i).
//
// A window scans rows (the result is one x per row) or columns (one y per column) from a chosen
// side. In every scan line the first dark run gives a candidate; its centre is a darkness-weighted
// mean with one pixel of margin for the anti-aliased edges, so it is sub-pixel. Candidates are linked
// into chains: a candidate joins the chain whose last point is nearest, if it is no further than
// `maxJump` (per scan line, scaled by the lines skipped); otherwise it starts a new chain. The
// longest chain is the outline. Crossing dimension lines and stray details break continuity, so they
// end up in short chains and are dropped, never traced.
//
// Window fields: id, x0, y0, x1, y1 (inclusive pixel rectangle), scan ("rows" | "cols"),
// from ("left" | "right" for rows, "top" | "bottom" for cols), and optional dark (default 110),
// maxRun (longest accepted dark run, default 8), maxJump (default 2.5), every (keep each n-th
// scan line of the result, default 1).
// Usage: node research/tools/trace-outline.mjs <image.pgm> <windows.json> [out.json]
import { readFileSync, writeFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';

/**
 * @typedef {{ width: number, height: number, data: Uint8Array }} Gray
 * @typedef {[number, number]} Pair
 * @typedef {{ id: string, x0: number, y0: number, x1: number, y1: number, scan: "rows" | "cols",
 *   from: "left" | "right" | "top" | "bottom", dark?: number, maxRun?: number, maxJump?: number,
 *   every?: number }} Win
 * @typedef {{ id: string, scan: string, points: Pair[], candidates: number, kept: number }} Traced
 */

/** @param {number | undefined} byte */
const isSpace = (byte) => byte !== undefined && (byte === 0x20 || (byte >= 0x09 && byte <= 0x0d));

/**
 * Parses a binary PGM (P5, maxval 255) into { width, height, data }.
 * @param {Buffer} buffer
 * @returns {Gray}
 */
export function parsePgm(buffer) {
  let pos = 0;
  const token = () => {
    for (;;) {
      while (pos < buffer.length && isSpace(buffer[pos])) pos += 1;
      if (buffer[pos] !== 0x23) break;
      while (pos < buffer.length && buffer[pos] !== 0x0a) pos += 1;
    }
    const start = pos;
    while (pos < buffer.length && !isSpace(buffer[pos])) pos += 1;
    return buffer.toString('latin1', start, pos);
  };
  if (token() !== 'P5') throw new Error('PGM001: only binary PGM (P5) is supported');
  const width = Number(token());
  const height = Number(token());
  const maxval = Number(token());
  if (maxval !== 255) throw new Error('PGM002: maxval must be 255');
  pos += 1;
  const data = buffer.subarray(pos, pos + width * height);
  if (data.length !== width * height) throw new Error('PGM003: the pixel data is truncated');
  return { width, height, data };
}

/**
 * Encodes a greyscale image as a binary PGM.
 * @param {number} width
 * @param {number} height
 * @param {Uint8Array} data
 */
export function encodePgm(width, height, data) {
  return Buffer.concat([
    Buffer.from(`P5\n${String(width)} ${String(height)}\n255\n`),
    Buffer.from(data),
  ]);
}

/**
 * The first dark run along a line of values (ordered from the scan side), as a centre index or null.
 * @param {number[]} values
 * @param {number} dark
 * @param {number} maxRun
 * @returns {number | null}
 */
export function firstRun(values, dark, maxRun) {
  let i = 0;
  while (i < values.length) {
    if ((values[i] ?? 255) >= dark) {
      i += 1;
      continue;
    }
    let j = i;
    while (j < values.length && (values[j] ?? 255) < dark) j += 1;
    if (j - i <= maxRun) {
      let sum = 0;
      let weight = 0;
      for (let k = Math.max(0, i - 1); k <= Math.min(values.length - 1, j); k += 1) {
        const w = 255 - (values[k] ?? 255);
        sum += w * k;
        weight += w;
      }
      return sum / weight;
    }
    i = j;
  }
  return null;
}

/**
 * The pixel values of one scan line of a window, ordered from the scan side, and the index mapping.
 * @param {Gray} img
 * @param {Win} win
 * @param {number} line
 */
function scanLine(img, win, line) {
  const rows = win.scan === 'rows';
  const reverse = win.from === 'right' || win.from === 'bottom';
  const lo = rows ? win.x0 : win.y0;
  const hi = rows ? win.x1 : win.y1;
  /** @type {number[]} */
  const values = [];
  for (let c = lo; c <= hi; c += 1) {
    values.push(
      rows ? (img.data[line * img.width + c] ?? 255) : (img.data[c * img.width + line] ?? 255),
    );
  }
  if (reverse) values.reverse();
  return { values, toCoord: (/** @type {number} */ idx) => (reverse ? hi - idx : lo + idx) };
}

/**
 * Links candidates [line, position] into chains and returns the longest one.
 * @param {Pair[]} candidates
 * @param {number} maxJump
 * @returns {Pair[]}
 */
export function longestChain(candidates, maxJump) {
  /** @type {Pair[][]} */
  const chains = [];
  for (const [line, pos] of candidates) {
    /** @type {Pair[] | null} */
    let best = null;
    let bestDist = Infinity;
    for (const chain of chains) {
      const [lastLine, lastPos] = chain[chain.length - 1] ?? [line, pos];
      const dist = Math.abs(pos - lastPos);
      if (dist <= maxJump * (line - lastLine) && dist < bestDist) {
        best = chain;
        bestDist = dist;
      }
    }
    if (best) best.push([line, pos]);
    else chains.push([[line, pos]]);
  }
  return chains.reduce((a, b) => (b.length > a.length ? b : a), /** @type {Pair[]} */ ([]));
}

/** @param {number} v */
function round(v) {
  return Math.round(v * 100) / 100;
}

/**
 * Traces one window; returns { id, scan, points: [[x, y]...], candidates, kept }.
 * @param {Gray} img
 * @param {Win} win
 * @returns {Traced}
 */
export function traceWindow(img, win) {
  const dark = win.dark ?? 110;
  const maxRun = win.maxRun ?? 8;
  const rows = win.scan === 'rows';
  /** @type {Pair[]} */
  const candidates = [];
  const first = rows ? win.y0 : win.x0;
  const last = rows ? win.y1 : win.x1;
  for (let line = first; line <= last; line += 1) {
    const { values, toCoord } = scanLine(img, win, line);
    const idx = firstRun(values, dark, maxRun);
    if (idx === null) continue;
    const lo = Math.floor(idx);
    const a = toCoord(lo);
    const b = toCoord(Math.min(lo + 1, values.length - 1));
    candidates.push([line, a + (b - a) * (idx - lo)]);
  }
  const chain = longestChain(candidates, win.maxJump ?? 2.5);
  const every = win.every ?? 1;
  const points = chain
    .filter((_, i) => i % every === 0)
    .map(([line, pos]) => /** @type {Pair} */ (rows ? [round(pos), line] : [line, round(pos)]));
  return { id: win.id, scan: win.scan, points, candidates: candidates.length, kept: chain.length };
}

/**
 * Traces every window of a description { windows: [...] }.
 * @param {Gray} img
 * @param {{ windows: Win[] }} description
 */
export function traceAll(img, description) {
  return { windows: description.windows.map((win) => traceWindow(img, win)) };
}

/** @param {string[]} argv */
function main(argv) {
  const [imagePath, windowsPath, outPath] = argv;
  if (!imagePath || !windowsPath) {
    process.stderr.write('Usage: trace-outline.mjs <image.pgm> <windows.json> [out.json]\n');
    return 2;
  }
  const img = parsePgm(readFileSync(imagePath));
  /** @type {unknown} */
  const raw = JSON.parse(readFileSync(windowsPath, 'utf8'));
  const description = /** @type {{ windows: Win[] }} */ (raw);
  const result = traceAll(img, description);
  const text = `${JSON.stringify(result)}\n`;
  if (outPath) writeFileSync(outPath, text);
  else process.stdout.write(text);
  return 0;
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href)
  process.exitCode = main(process.argv.slice(2));
