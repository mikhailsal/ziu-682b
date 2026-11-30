// The research tools (task 0.5): html2text, the manifest check and both shell scripts with
// stand-in curl, pdfimages, identify, convert and tesseract.
import { spawnSync } from 'node:child_process';
import {
  chmodSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { delimiter, join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { toText } from './html2text.mjs';

const TOOLS = import.meta.dirname;
const JPEG = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0, 0]);
const HTML = '<!DOCTYPE html><html><body><p>Страница</p></body></html>';
const FAKES: Record<string, string> = {
  // answers from FAKE_CURL_MAP (url -> [code, type, body in base64]); requests go to FAKE_CURL_LOG
  curl: `#!/usr/bin/env node
const fs = require('fs');
const args = process.argv.slice(2);
const out = args[args.indexOf('-o') + 1];
const url = args[args.length - 1];
fs.appendFileSync(process.env.FAKE_CURL_LOG, url + '\\n');
const [code, type, body] = JSON.parse(fs.readFileSync(process.env.FAKE_CURL_MAP, 'utf8'))[url] ?? [404, 'text/html', 'Not Found'];
fs.writeFileSync(out, Buffer.from(body, 'base64'));
process.stdout.write(code + ' ' + type);
`,
  pdfimages: `#!/bin/sh
for n in 000 001; do echo "$n" > "$3-$n.jpg"; done
`,
  identify: `#!/bin/sh
case "$3" in *s-000.jpg) printf '200 100' ;; *) printf '100 200' ;; esac
`,
  convert: `#!/bin/sh
out="$5"; echo L > "$(echo "$out" | sed 's/%d/0/')"; echo R > "$(echo "$out" | sed 's/%d/1/')"
`,
};
const TESSERACT = `#!/bin/sh
case "$1" in *"\${FAKE_OCR_EMPTY:-none}"*) : > "$2.txt" ;; *) echo "текст $(basename "$1")" > "$2.txt" ;; esac
if [ -n "\${FAKE_OCR_LOG:-}" ]; then echo "$2" >> "\${FAKE_OCR_LOG}"; fi
`;

let dir: string;
let bin: string;
beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), 'ziu-research-'));
  bin = join(dir, 'bin');
  mkdirSync(join(dir, 'vendor', 'tess', 'usr', 'bin'), { recursive: true });
  mkdirSync(bin);
  for (const [name, script] of Object.entries(FAKES)) writeExecutable(join(bin, name), script);
  writeExecutable(join(dir, 'vendor', 'tess', 'usr', 'bin', 'tesseract'), TESSERACT);
  const manifest = {
    eltroll2: {
      base: 'https://site.test/',
      pages: ['A.php'],
      images: ['d/one.jpg', 'd/two.jpg'],
      missing: { 'd/gone.jpg': '404' },
    },
    book: { pdf: 'book.pdf', spreads: 2, pages: 3 },
  };
  writeFileSync(join(dir, 'manifest.json'), JSON.stringify(manifest));
  // the stand-in pdfimages ignores the PDF, but book_ocr.sh reads its sum
  writeFileSync(join(dir, 'book.pdf'), 'книга\n');
});
afterEach(() => {
  rmSync(dir, { recursive: true, force: true });
});

function writeExecutable(file: string, content: string) {
  writeFileSync(file, content);
  chmodSync(file, 0o755);
}

function answers(map: Record<string, [number, string, string | Buffer]>) {
  const encoded = Object.fromEntries(
    Object.entries(map).map(([url, [code, type, body]]) => [
      url,
      [code, type, Buffer.from(body).toString('base64')],
    ]),
  );
  writeFileSync(join(dir, 'curl-map.json'), JSON.stringify(encoded));
}

function script(name: string, args: string[], env: NodeJS.ProcessEnv = {}) {
  const result = spawnSync(join(TOOLS, name), args, {
    encoding: 'utf8',
    env: {
      ...process.env,
      PATH: [bin, process.env.PATH ?? ''].join(delimiter),
      RESEARCH_MANIFEST: join(dir, 'manifest.json'),
      FAKE_CURL_MAP: join(dir, 'curl-map.json'),
      FAKE_CURL_LOG: join(dir, 'curl.log'),
      MIRROR_DELAY: '0',
      ...env,
    },
  });
  return { status: result.status, output: result.stdout + result.stderr };
}

function requests(): string[] {
  const log = join(dir, 'curl.log');
  return existsSync(log) ? readFileSync(log, 'utf8').trim().split('\n') : [];
}

describe('html2text', () => {
  it('keeps the text, the image and link markers and decodes entities', () => {
    const page =
      '<p>Ток&nbsp;&divide;&#1040;</p><script>x()</script><img src="a.jpg"><a href="/b">b</a>';
    expect(toText(Buffer.from(page))).toBe('Ток\u00a0÷А\n [IMG a.jpg] [A /b] b');
  });

  it('reads a page in windows-1251', () => {
    expect(toText(Buffer.from([0xd2, 0xee, 0xea]))).toBe('Ток');
  });
});

describe('mirror_eltroll2.sh', () => {
  const out = () => join(dir, 'mirror');

  it('names a failed download, never asks for the known missing image, and a rerun mends it', () => {
    answers({
      'https://site.test/A.php': [200, 'text/html; charset=utf-8', HTML],
      'https://site.test/img/d/one.jpg': [200, 'image/jpeg', JPEG],
      'https://site.test/img/d/two.jpg': [404, 'text/html', 'Not Found'],
    });
    const first = script('mirror_eltroll2.sh', [out()]);
    expect(first.status).toBe(1);
    expect(first.output).toMatch(/RES003 \S*two\.jpg: загрузка .* код 404/);
    expect(existsSync(join(out(), 'img', 'two.jpg'))).toBe(false);
    expect(readFileSync(join(out(), 'pages', 'A.php.txt'), 'utf8')).toBe('Страница\n');
    expect(requests().some((url) => url.includes('gone'))).toBe(false);

    answers({ 'https://site.test/img/d/two.jpg': [200, 'image/jpeg', JPEG] });
    writeFileSync(join(dir, 'curl.log'), '');
    const second = script('mirror_eltroll2.sh', [out()]);
    expect(second.status, second.output).toBe(0);
    expect(requests()).toEqual(['https://site.test/img/d/two.jpg']);
  });

  it('names the whole path of a missing file in a directory whose path holds spaces', () => {
    answers({
      'https://site.test/A.php': [200, 'text/html; charset=utf-8', HTML],
      'https://site.test/img/d/one.jpg': [200, 'image/jpeg', JPEG],
      'https://site.test/img/d/two.jpg': [404, 'text/html', 'Not Found'],
    });
    const spaced = join(dir, 'the mirror');
    const result = script('mirror_eltroll2.sh', [spaced]);
    expect(result.output).toContain(`не скачано: ${join(spaced, 'img', 'two.jpg')}`);
  });

  it('refetches an error page saved under an image name and refuses a wrong type', () => {
    answers({
      'https://site.test/A.php': [200, 'text/html', HTML],
      'https://site.test/img/d/one.jpg': [200, 'text/html', HTML],
      'https://site.test/img/d/two.jpg': [200, 'image/jpeg', JPEG],
    });
    mkdirSync(join(out(), 'img'), { recursive: true });
    writeFileSync(join(out(), 'img', 'two.jpg'), '<html>404 Not Found</html>');
    const result = script('mirror_eltroll2.sh', [out()]);
    expect(result.status).toBe(1);
    expect(result.output).toMatch(/RES003 \S*one\.jpg: .*тип text\/html/);
    expect(requests()).toContain('https://site.test/img/d/two.jpg');
  });
});

describe('book_ocr.sh', () => {
  const out = () => join(dir, 'book');
  const run = (env: NodeJS.ProcessEnv = {}) =>
    script('book_ocr.sh', [join(dir, 'book.pdf'), out(), join(dir, 'vendor')], env);

  it('names a page with empty recognised text, and a rerun recognises only that page', () => {
    const first = run({ FAKE_OCR_EMPTY: 's001-A' });
    expect(first.status).toBe(1);
    expect(first.output).toMatch(/RES004 \S*s001-A\.jpg: распознанный текст пуст/);
    expect(first.output).toContain('нет распознанного текста');
    expect(existsSync(join(out(), 'ocr', 's000-L.txt'))).toBe(true);
    expect(existsSync(join(out(), 'book-ocr.txt'))).toBe(false);

    const second = run();
    expect(second.status, second.output).toBe(0);
    const text = readFileSync(join(out(), 'book-ocr.txt'), 'utf8');
    expect(text).toContain('===== s000-L =====\nтекст s000-L.jpg');
    expect(text).toContain('===== s001-A =====\nтекст s001-A.jpg');
  });

  it('cuts a spread again when only its left half is there', () => {
    expect(run().status).toBe(0);
    rmSync(join(out(), 'pages', 's000-R.jpg'));
    rmSync(join(out(), 'ocr', 's000-R.txt'));
    const again = run();
    expect(again.status, again.output).toBe(0);
    expect(readFileSync(join(out(), 'book-ocr.txt'), 'utf8')).toContain('===== s000-R =====');
  });

  it('keeps the last complete text when a rerun fails', () => {
    expect(run().status).toBe(0);
    const complete = readFileSync(join(out(), 'book-ocr.txt'), 'utf8');
    rmSync(join(out(), 'ocr', 's001-A.txt'));
    expect(run({ FAKE_OCR_EMPTY: 's001-A' }).status).toBe(1);
    expect(readFileSync(join(out(), 'book-ocr.txt'), 'utf8')).toBe(complete);
  });

  it('recognises the book in a directory whose path holds spaces', () => {
    const spaced = join(dir, 'the book copy');
    const result = script('book_ocr.sh', [join(dir, 'book.pdf'), spaced, join(dir, 'vendor')]);
    expect(result.status, result.output).toBe(0);
    expect(readFileSync(join(spaced, 'book-ocr.txt'), 'utf8')).toContain('===== s001-A =====');
  });

  it('does not publish a text whose page marks do not match the pages', () => {
    expect(run().status).toBe(0);
    const complete = readFileSync(join(out(), 'book-ocr.txt'), 'utf8');
    writeFileSync(join(out(), 'ocr', 's009-A.txt'), 'текст страницы, которой нет\n');
    expect(run().status).toBe(1);
    expect(readFileSync(join(out(), 'book-ocr.txt'), 'utf8')).toBe(complete);
  });

  it('writes each page text under a name of its own process, outside ocr/', () => {
    const log = join(dir, 'ocr-bases.log');
    expect(run({ FAKE_OCR_LOG: log }).status).toBe(0);
    const bases = readFileSync(log, 'utf8').trim().split('\n');
    expect(bases.length).toBeGreaterThan(1);
    for (const base of bases) expect(base).toMatch(/\/ocr-part\/s\d{3}-[ALR]\.\d+$/);
    expect(new Set(bases.map((base) => base.split('.').pop())).size).toBe(bases.length);
  });

  it('starts again from the images when the PDF is another file', () => {
    expect(run().status).toBe(0);
    writeFileSync(join(out(), 'ocr', 's000-L.txt'), 'текст прежней книги\n');
    writeFileSync(join(dir, 'book.pdf'), 'другой файл\n');
    const again = run();
    expect(again.status, again.output).toBe(0);
    expect(readFileSync(join(out(), 'book-ocr.txt'), 'utf8')).not.toContain('прежней книги');
  });

  it('refuses a call without its arguments', () => {
    expect(script('book_ocr.sh', []).output).toContain('RES001');
    expect(script('mirror_eltroll2.sh', []).output).toContain('RES001');
  });
});
