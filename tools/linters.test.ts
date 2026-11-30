// Self-check of the third-party linters as configured in the project (plan, section 12.6):
// samples with violations in a throwaway repository with the project's configuration files.
import { join } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { PROJECT, TempRepo, linesOf } from './testing/temp-repo';

const BIN = join(PROJECT, 'node_modules', '.bin');
let made: TempRepo;
beforeAll(() => {
  made = new TempRepo({ configs: true });
});
afterAll(() => {
  made.cleanup();
});

function expectFailure(
  result: { status: number | null; output: string },
  file: string,
  rule?: string,
) {
  expect(result.status, result.output).not.toBe(0);
  expect(result.output).toContain(file);
  if (rule !== undefined) expect(result.output).toContain(rule);
}

describe('the linters fail samples with violations', () => {
  it('prettier: a badly formatted file', () => {
    made.write('src/format.ts', 'export   const a = {b:1}\n');
    expectFailure(made.run([join(BIN, 'prettier'), '--check', 'src/format.ts']), 'src/format.ts');
  });

  it('eslint: a type-checked rule', () => {
    made.write('src/lint.ts', 'export function f(x: any) {\n  return x.y;\n}\n');
    expectFailure(made.run([join(BIN, 'eslint'), 'src/lint.ts']), 'src/lint.ts', 'no-explicit-any');
  });

  it('eslint: a function longer than 80 lines', () => {
    const body = linesOf(80, '  console.log(1);');
    made.write('src/long.ts', `export function long(): void {\n${body}}\n`);
    expectFailure(
      made.run([join(BIN, 'eslint'), 'src/long.ts']),
      'src/long.ts',
      'max-lines-per-function',
    );
  });

  it('eslint: nesting deeper than 4', () => {
    const open = ['a', 'b', 'c', 'd', 'e'].map((name) => `if (${name}) {`).join('\n');
    made.write(
      'src/deep.ts',
      `export function deep(a: boolean, b: boolean, c: boolean, d: boolean, e: boolean): void {\n${open}\nconsole.log(1);\n}}}}}\n}\n`,
    );
    expectFailure(made.run([join(BIN, 'eslint'), 'src/deep.ts']), 'src/deep.ts', 'max-depth');
  });

  it('eslint: raw HTML written into the page', () => {
    made.write(
      'src/raw.ts',
      "export function raw(el: HTMLElement): void {\n  el.innerHTML = '<b>x</b>';\n}\n",
    );
    expectFailure(
      made.run([join(BIN, 'eslint'), 'src/raw.ts']),
      'src/raw.ts',
      'no-restricted-syntax',
    );
  });

  it.each([
    [
      'computed innerHTML',
      "export function raw(el: HTMLElement): void {\n  el['innerHTML'] = 'x';\n}\n",
    ],
    ['document.write', "export function raw(): void {\n  document.write('x');\n}\n"],
    [
      'import()',
      "export async function load(): Promise<unknown> {\n  return import('three');\n}\n",
    ],
  ])('eslint: %s in src/', (_label, code) => {
    made.write('src/bypass.ts', code);
    expectFailure(
      made.run([join(BIN, 'eslint'), 'src/bypass.ts']),
      'src/bypass.ts',
      'no-restricted-syntax',
    );
    made.remove('src/bypass.ts');
  });
});

describe('the other linters fail samples with violations', () => {
  it('stylelint: a CSS violation', () => {
    made.write('src/a.css', '.a {\n  colr: red;\n}\n');
    expectFailure(
      made.run([join(BIN, 'stylelint'), 'src/a.css']),
      'src/a.css',
      'property-no-unknown',
    );
  });

  it('html-validate: an invalid page', () => {
    made.write('page.html', '<!doctype html>\n<html><body><div><p>x</div></body></html>\n');
    expectFailure(made.run([join(BIN, 'html-validate'), 'page.html']), 'page.html');
  });

  it('lint:html: an invalid page in any directory', () => {
    made.write('docs/page.html', '<!doctype html>\n<html><body><div><p>x</div></body></html>\n');
    expectFailure(made.run(['tools/lint-html.mjs']), 'docs/page.html');
    made.remove('docs/page.html');
  });

  it('lint:html: an invalid page named like an option', () => {
    made.write('docs/--help.html', '<!doctype html>\n<html><body><div><p>x</div></body></html>\n');
    expectFailure(made.run(['tools/lint-html.mjs']), '--help.html');
    made.remove('docs/--help.html');
  });

  it('markdownlint: a Markdown violation', () => {
    made.write('docs/a.md', '# A\n\n### Skipped level\n');
    expectFailure(made.run([join(BIN, 'markdownlint-cli2'), 'docs/a.md']), 'docs/a.md', 'MD001');
  });

  it('shellcheck: a shell script violation', () => {
    made.write('tools/bad.sh', '#!/usr/bin/env bash\necho $1\n');
    expectFailure(made.run(['tools/lint-sh.mjs']), 'tools/bad.sh', 'SC2086');
  });

  it('shellcheck: a script named like an option is still checked', () => {
    made.write('tools/--severity=error.sh', '#!/usr/bin/env bash\necho $1\n');
    expectFailure(made.run(['tools/lint-sh.mjs']), '--severity=error.sh', 'SC2086');
    made.remove('tools/--severity=error.sh');
  });
});

describe('eslint keeps the layers apart', () => {
  it('eslint: a layer importing what it may not', () => {
    made.write('src/model/index.ts', 'export const m = 1;\n');
    made.write('src/sim/bad.ts', "import { m } from '../model/index';\nexport const s = m;\n");
    expectFailure(
      made.run([join(BIN, 'eslint'), 'src/sim/bad.ts']),
      'src/sim/bad.ts',
      'no-restricted-imports',
    );
  });

  it.each([
    ['react-dom/client'],
    ['three/examples/jsm/loaders/GLTFLoader.js'],
    ['zustand/vanilla'],
  ])(
    'eslint: a layer importing a subpath of a package it may not use (%s)',
    (specifier: string) => {
      made.write('src/sim/sub.ts', `import * as m from '${specifier}';\nexport const s = m;\n`);
      expectFailure(
        made.run([join(BIN, 'eslint'), 'src/sim/sub.ts']),
        'src/sim/sub.ts',
        'no-restricted-imports',
      );
    },
  );
});
