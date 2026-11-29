// A saved HTML page to plain text (built-ins only). Usage: node html2text.mjs <file.html>
// Ported from the former html2text.py (task 0.5): the same rules, so the notes' references hold.
import { readFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';

const ENTITIES = {
  amp: '&',
  lt: '<',
  gt: '>',
  quot: '"',
  apos: "'",
  nbsp: '\u00a0',
  laquo: '«',
  raquo: '»',
  mdash: '\u2014',
  ndash: '\u2013',
  hellip: '…',
  copy: '©',
  reg: '®',
  deg: '°',
  plusmn: '±',
  times: '×',
  middot: '·',
  shy: '\u00ad',
  bull: '•',
  frac12: '½',
  sup2: '²',
  sup3: '³',
  micro: 'µ',
  divide: '÷',
  Oslash: 'Ø',
  oslash: 'ø',
  acute: '´',
  euro: '€',
  prime: '′',
  Prime: '″',
};

/** @param {Uint8Array} raw */
function decode(raw) {
  try {
    return new TextDecoder('utf-8', { fatal: true }).decode(raw);
  } catch {
    return new TextDecoder('windows-1251').decode(raw);
  }
}

/** @param {string} text */
function unescape(text) {
  return text.replace(
    /&(#x[0-9a-f]+|#[0-9]+|[a-z][a-z0-9]*);/gi,
    (whole, /** @type {string} */ name) => {
      if (name.startsWith('#')) {
        const code =
          name[1] === 'x' || name[1] === 'X' ? parseInt(name.slice(2), 16) : Number(name.slice(1));
        return Number.isFinite(code) && code > 0 && code <= 0x10ffff
          ? String.fromCodePoint(code)
          : whole;
      }
      return /** @type {Record<string, string>} */ (ENTITIES)[name] ?? whole;
    },
  );
}

/** @param {Uint8Array} raw */
export function toText(raw) {
  let doc = decode(raw);
  doc = doc.replace(/<(script|style|noscript)\b.*?<\/\1>/gis, ' ');
  doc = doc.replace(/<img\b[^>]*?src\s*=\s*["']([^"']+)["'][^>]*>/gi, ' [IMG $1] ');
  doc = doc.replace(/<a\b[^>]*?href\s*=\s*["']([^"'#][^"']*)["'][^>]*>/gi, ' [A $1] ');
  doc = doc.replace(/<(br|\/p|\/div|\/tr|\/h[1-6]|\/li|\/table)\b[^>]*>/gi, '\n');
  doc = doc.replace(/<[^>]+>/g, ' ');
  doc = unescape(doc);
  doc = doc.replace(/[ \t\r\f\v]+/g, ' ');
  doc = doc.replace(/\n\s*\n+/g, '\n');
  return doc.trim();
}

if (process.argv[1] !== undefined && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const file = process.argv[2];
  if (file === undefined) {
    process.stderr.write(
      'RES001 html2text.mjs: не задан файл.\n  Пример: node html2text.mjs page.html\n',
    );
    process.exitCode = 2;
  } else {
    process.stdout.write(toText(readFileSync(file)) + '\n');
  }
}
