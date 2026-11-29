// The composition part of smoke:dist (plan, sections 7.5 and 16): dist/ holds only the allowed
// files, nothing of the test build, no source maps, no inline scripts, the exact content security
// policy, and the compressed code and fonts stay within their budgets.
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative, sep } from 'node:path';
import { pathToFileURL } from 'node:url';
import { gzipSync } from 'node:zlib';
import { CONTENT_SECURITY_POLICY } from './csp.mjs';
import { CheckError, runTool } from './lib/report.mjs';
import { findSensitive } from './repo/rules.mjs';

/** Files a usual build may contain. */
export const ALLOWED = [/^index\.html$/, /^assets\/[\w-]+\.(?:js|css)$/, /^assets\/[\w-]+\.woff2$/];
/** Strings that belong to the test build, the research materials or the tests. */
export const FORBIDDEN_TEXT = [
  '__ziu',
  'sourceMappingURL',
  'research/raw',
  'ref-photo',
  'tests/fixtures',
];
export const CODE_LIMIT = 1.5 * 1024 * 1024;
export const FONT_LIMIT = 300 * 1024;

/** @typedef {import('./lib/report.mjs').Problem} Problem */

/**
 * @param {string} dir
 * @returns {string[]} paths relative to dir with forward slashes
 */
function listFiles(dir) {
  /** @type {string[]} */
  const found = [];
  for (const entry of readdirSync(dir, { recursive: true, encoding: 'utf8' })) {
    const full = join(dir, entry);
    if (statSync(full).isFile()) found.push(relative(dir, full).split(sep).join('/'));
  }
  return found.sort();
}

/** @param {string} code @param {string} place @param {string} what @param {string} fix */
function problem(code, place, what, fix) {
  return { code, place, problem: what, fix, repeat: 'npm run build && npm run smoke:dist' };
}

/**
 * @param {string} html
 * @returns {Problem[]}
 */
export function checkIndex(html) {
  /** @type {Problem[]} */
  const problems = [];
  for (const match of html.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script>/g)) {
    if (!/\bsrc=/.test(match[1] ?? '') || (match[2] ?? '').trim() !== '') {
      problems.push(
        problem(
          'DIST003',
          'dist/index.html',
          'встроенный сценарий в index.html.',
          'код идёт отдельным файлом из assets/.',
        ),
      );
    }
  }
  const meta = /<meta http-equiv="Content-Security-Policy" content="([^"]*)"/.exec(html);
  const policy = meta?.[1]
    ?.replaceAll('&#39;', "'")
    .replaceAll('&quot;', '"')
    .replaceAll('&amp;', '&');
  if (policy !== CONTENT_SECURITY_POLICY) {
    problems.push(
      problem(
        'DIST004',
        'dist/index.html',
        `политика содержимого «${policy ?? 'нет'}» не совпадает с tools/csp.mjs.`,
        'политику задаёт модуль tools/csp.mjs через vite.config.ts.',
      ),
    );
  }
  return problems;
}

/**
 * @param {string} dir the build directory
 * @returns {{ problems: Problem[], code: number, fonts: number }}
 */
export function checkDist(dir) {
  /** @type {Problem[]} */
  const problems = [];
  let code = 0;
  let fonts = 0;
  for (const file of listFiles(dir)) {
    const content = readFileSync(join(dir, file));
    const place = `dist/${file}`;
    if (!ALLOWED.some((pattern) => pattern.test(file))) {
      problems.push(
        problem(
          'DIST001',
          place,
          'файла нет в списке разрешённых.',
          'уберите его из сборки или добавьте шаблон в ALLOWED (tools/dist-check.mjs) с объяснением.',
        ),
      );
    }
    if (file.endsWith('.woff2')) fonts += content.length;
    else {
      code += gzipSync(content, { level: 9 }).length;
      const text = content.toString('utf8');
      // the build is the public artifact: no home path, key or address may reach it either
      for (const found of findSensitive(text)) {
        problems.push(
          problem(
            'DIST007',
            place,
            `в обычной сборке ${found.text}.`,
            'уберите строку из исходного кода или из зависимости, которая её приносит.',
          ),
        );
      }
      for (const needle of FORBIDDEN_TEXT.filter((item) => text.includes(item))) {
        problems.push(
          problem(
            'DIST002',
            place,
            `в обычной сборке есть «${needle}».`,
            'служебный код и материалы тестов входят только в тестовую сборку.',
          ),
        );
      }
    }
    if (file === 'index.html') problems.push(...checkIndex(content.toString('utf8')));
  }
  if (code > CODE_LIMIT) {
    problems.push(
      problem(
        'DIST005',
        'dist/',
        `сжатый код ${String(code)} байт, предел ${String(CODE_LIMIT)}.`,
        'уменьшите код; предел меняет только владелец.',
      ),
    );
  }
  if (fonts > FONT_LIMIT) {
    problems.push(
      problem(
        'DIST005',
        'dist/',
        `шрифты ${String(fonts)} байт, предел ${String(FONT_LIMIT)}.`,
        'уменьшите набор начертаний; предел меняет только владелец.',
      ),
    );
  }
  return { problems, code, fonts };
}

/** @returns {Problem[]} */
function main() {
  const dir = join(process.cwd(), 'dist');
  try {
    statSync(join(dir, 'index.html'));
  } catch {
    throw new CheckError(problem('DIST006', 'dist/', 'сборки нет.', 'выполните npm run build.'));
  }
  const result = checkDist(dir);
  if (result.problems.length === 0) {
    const sizes = `сжатый код ${String(result.code)} байт, шрифты ${String(result.fonts)} байт`;
    process.stdout.write(`dist: состав в порядке; ${sizes}.\n`);
  }
  return result.problems;
}

if (process.argv[1] !== undefined && import.meta.url === pathToFileURL(process.argv[1]).href) {
  await runTool('tools/dist-check.mjs', main);
}
