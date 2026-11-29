// The composition check of smoke:dist on sample builds in temporary directories.
import { spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { randomBytes } from 'node:crypto';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { CONTENT_SECURITY_POLICY } from './csp.mjs';
import { CODE_LIMIT, FONT_LIMIT, checkDist } from './dist-check.mjs';

const ESCAPED = CONTENT_SECURITY_POLICY.replaceAll("'", '&#39;');
const INDEX = `<!doctype html><html><head><meta http-equiv="Content-Security-Policy" content="${ESCAPED}">
<script type="module" crossorigin src="./assets/index-a1.js"></script></head><body></body></html>`;

let dir: string;
beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), 'ziu-dist-'));
  put('index.html', INDEX);
  put('assets/index-a1.js', 'console.log(1);');
});
afterEach(() => {
  rmSync(dir, { recursive: true, force: true });
});

function put(path: string, content: string | Buffer) {
  mkdirSync(dirname(join(dir, path)), { recursive: true });
  writeFileSync(join(dir, path), content);
}

function codes() {
  return checkDist(dir).problems.map((problem) => `${problem.code} ${problem.place}`);
}

describe('dist-check', () => {
  it('passes a build with only allowed files', () => {
    expect(codes()).toEqual([]);
  });

  it('refuses a file outside the allowed list and a source map', () => {
    put('assets/index-a1.js.map', '{}');
    put('stand.html', '<p>stand</p>');
    expect(codes()).toEqual(
      expect.arrayContaining(['DIST001 dist/assets/index-a1.js.map', 'DIST001 dist/stand.html']),
    );
  });

  it('refuses the test interface and research material in the code', () => {
    put('assets/index-a1.js', 'window.__ziu = {};');
    put('assets/other-b2.css', '/* research/raw/page.png */');
    expect(codes()).toEqual([
      'DIST002 dist/assets/index-a1.js',
      'DIST002 dist/assets/other-b2.css',
    ]);
  });

  it('refuses an inline script and a missing or different policy', () => {
    put('index.html', INDEX.replace('</head>', '<script>alert(1)</script></head>'));
    expect(codes()).toEqual(['DIST003 dist/index.html']);
    put('index.html', INDEX.replace('default-src &#39;none&#39;', 'default-src *'));
    expect(codes()).toEqual(['DIST004 dist/index.html']);
  });

  it('refuses a source map reference in the code', () => {
    put('assets/index-a1.js', 'console.log(1);\n//# sourceMappingURL=index-a1.js.map\n');
    expect(codes()).toEqual(['DIST002 dist/assets/index-a1.js']);
  });

  it('refuses a home path, a key or an address in the built code', () => {
    // built from parts so that this file itself holds no such string
    const samples = [
      ['', 'home', 'someone', 'x'].join('/'),
      ['ghp', 'A'.repeat(36)].join('_'),
      ['someone', 'mail.test'].join('@'),
    ];
    for (const sample of samples) {
      put('assets/index-a1.js', `console.log(${JSON.stringify(sample)});`);
      expect(codes(), sample).toEqual(['DIST007 dist/assets/index-a1.js']);
    }
  });

  it('refuses compressed code over the budget', () => {
    put('assets/index-a1.js', randomBytes(CODE_LIMIT + 1024).toString('base64'));
    expect(codes()).toEqual(['DIST005 dist/']);
  });

  it('refuses a missing build with DIST006', () => {
    const tool = join(import.meta.dirname, 'dist-check.mjs');
    const result = spawnSync(process.execPath, [tool], { cwd: dir, encoding: 'utf8' });
    expect(result.status).not.toBe(0);
    expect(result.stdout + result.stderr).toContain('DIST006');
  });

  it('refuses fonts over the budget', () => {
    put('assets/font-c3.woff2', randomBytes(FONT_LIMIT + 1));
    expect(codes()).toEqual(['DIST005 dist/']);
  });
});
