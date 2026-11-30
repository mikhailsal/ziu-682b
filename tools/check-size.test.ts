// Self-check of npm run size (plan, section 12.6): each kind of violation is made in a throwaway
// repository, and the check must fail with the message code and the file name.
import { execFileSync } from 'node:child_process';
import { symlinkSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { TempRepo, linesOf } from './testing/temp-repo';

const TOOL = 'tools/check-size.mjs';
const ZERO = '0'.repeat(40);
const CONSENT = { approvedBy: 'владелец', date: '2026-11-29', reason: 'проба' };

let repos: TempRepo[] = [];
function repo(): TempRepo {
  const made = new TempRepo();
  repos.push(made);
  return made;
}
afterEach(() => {
  for (const made of repos) made.cleanup();
  repos = [];
});

function allowlist(entries: object[]): string {
  return JSON.stringify({ entries }, null, 2) + '\n';
}

function expectFailure(
  result: { status: number | null; output: string },
  code: string,
  place: string,
) {
  expect(result.status, result.output).not.toBe(0);
  expect(result.output).toContain(code);
  expect(result.output).toContain(place);
}

describe('size limits', () => {
  it('passes a repository within the limits', () => {
    const made = repo().write('src/a.ts', linesOf(500)).write('tests/a.test.ts', linesOf(1000));
    made.write('tools/a.sh', linesOf(80, 'true')).commit('ok');
    const result = made.run([TOOL]);
    expect(result.status, result.output).toBe(0);
  });

  it.each([
    'src/x.ts',
    'src/x.tsx',
    'src/x.js',
    'tools/x.mjs',
    'src/x.css',
    'index.html',
    'scripts/x.mjs',
    'docs/x.ts',
  ])('fails a source file of 501 lines: %s', (path) => {
    const made = repo().write(path, linesOf(501));
    expectFailure(made.run([TOOL]), 'SIZE001', path);
  });

  it('fails a text fixture under tests/ of 1001 lines', () => {
    const made = repo().write('tests/fixtures/big.json', linesOf(1001, '"x",'));
    made.commit('fixture');
    expectFailure(made.run([TOOL]), 'SIZE001', 'tests/fixtures/big.json');
  });

  it('fails an allowlist that is not in its form (SIZE008) and an entry for a missing file (SIZE009)', () => {
    const broken = repo().write('tools/size-allowlist.json', '{"entries": "x"}\n');
    broken.commit('broken');
    expectFailure(broken.run([TOOL]), 'SIZE008', 'tools/size-allowlist.json');
    const missing = repo().write('src/big.ts', linesOf(600));
    missing.write('tools/size-allowlist.json', allowlist([{ path: 'src/big.ts', lines: 600 }]));
    missing.commit('exception');
    missing.remove('src/big.ts').commit('file gone');
    expectFailure(missing.run([TOOL]), 'SIZE009', 'src/big.ts');
  });

  it('fails a test file of 1001 lines', () => {
    const made = repo().write('src/x.test.ts', linesOf(1001));
    expectFailure(made.run([TOOL]), 'SIZE001', 'src/x.test.ts');
  });

  it.each(['tools/x.sh', '.githooks/pre-push'])('fails a shell script of 81 lines: %s', (path) => {
    const made = repo().write(path, linesOf(81, 'true'));
    expectFailure(made.run([TOOL]), 'SIZE002', path);
  });

  it.each(['.github/workflows/ci.yml', '.github/workflows/ci.yaml'])(
    'counts the CI file as a source file: %s',
    (path) => {
      const made = repo().write(path, linesOf(501, 'a: 1'));
      expectFailure(made.run([TOOL]), 'SIZE001', path);
    },
  );
});

describe('files without checks and broken inputs', () => {
  it('fails a tracked file in a language without a linter', () => {
    const made = repo().write('research/tools/x.py', 'print(1)\n');
    made.commit('python');
    expectFailure(made.run([TOOL]), 'SIZE007', 'research/tools/x.py');
  });

  it('takes the settings files at the root only: a nested .npmrc is a file without checks', () => {
    const made = repo().write('.npmrc', 'engine-strict=true\n').write('src/.npmrc', 'registry=x\n');
    made.commit('npmrc');
    const result = made.run([TOOL]);
    expectFailure(result, 'SIZE007', 'src/.npmrc');
    expect(result.output).not.toContain('SIZE007 .npmrc');
  });

  it('counts a link by the name it holds and skips a pipe instead of hanging on it', () => {
    const made = repo().write('src/target.txt', linesOf(600));
    symlinkSync('target.txt', join(made.dir, 'src', 'link.ts'));
    execFileSync('mkfifo', [join(made.dir, 'src', 'pipe.ts')]);
    const result = made.run([TOOL]);
    expect(result.status, result.output).toBe(0);
  });

  it.each([['null'], ['{"entries": [null]}']])(
    'fails an allowlist %s with SIZE008, not an internal error',
    (text) => {
      const made = repo().write('tools/size-allowlist.json', `${text}\n`);
      made.commit('broken');
      const result = made.run([TOOL]);
      expectFailure(result, 'SIZE008', 'tools/size-allowlist.json');
      expect(result.output).not.toContain('INTERNAL');
    },
  );
});

describe('the allowlist of exceptions', () => {
  it('fails a new entry without the consent fields', () => {
    const made = repo().write('src/big.ts', linesOf(600));
    made.write('tools/size-allowlist.json', allowlist([{ path: 'src/big.ts', lines: 600 }]));
    expectFailure(made.run([TOOL]), 'SIZE005', 'src/big.ts');
  });

  it('accepts a new entry with the consent fields and prints it', () => {
    const made = repo().write('src/big.ts', linesOf(600));
    made.write(
      'tools/size-allowlist.json',
      allowlist([{ path: 'src/big.ts', lines: 600, ...CONSENT }]),
    );
    const result = made.run([TOOL]);
    expect(result.status, result.output).toBe(0);
    expect(result.stdout).toContain('src/big.ts: 600 строк; approvedBy: владелец');
  });

  it.each([
    ['without', {}],
    ['with', CONSENT],
  ])('fails a grown number %s the consent fields', (_label, fields) => {
    const made = repo().write('src/big.ts', linesOf(600));
    made.write(
      'tools/size-allowlist.json',
      allowlist([{ path: 'src/big.ts', lines: 600, ...CONSENT }]),
    );
    made.commit('exception');
    made.write('src/big.ts', linesOf(610));
    made.write(
      'tools/size-allowlist.json',
      allowlist([{ path: 'src/big.ts', lines: 610, ...fields }]),
    );
    expectFailure(made.run([TOOL]), 'SIZE004', 'src/big.ts');
  });
});

describe('the allowlist across commits', () => {
  it('fails a number grown in the middle of a chain and reduced at its end', () => {
    const made = repo().write('src/big.ts', linesOf(600));
    made.write(
      'tools/size-allowlist.json',
      allowlist([{ path: 'src/big.ts', lines: 600, ...CONSENT }]),
    );
    made.commit('exception');
    made.write('src/big.ts', linesOf(650));
    made.write(
      'tools/size-allowlist.json',
      allowlist([{ path: 'src/big.ts', lines: 650, ...CONSENT }]),
    );
    const grown = made.commit('grow');
    made.write('src/big.ts', linesOf(600));
    made.write(
      'tools/size-allowlist.json',
      allowlist([{ path: 'src/big.ts', lines: 600, ...CONSENT }]),
    );
    made.commit('shrink');
    expectFailure(made.run([TOOL]), 'SIZE004', grown.slice(0, 12));
  });

  it('treats a renamed file with an exception as a new entry', () => {
    const made = repo().write('src/big.ts', linesOf(600));
    made.write(
      'tools/size-allowlist.json',
      allowlist([{ path: 'src/big.ts', lines: 600, ...CONSENT }]),
    );
    made.commit('exception');
    made.remove('src/big.ts').write('src/huge.ts', linesOf(600));
    made.write('tools/size-allowlist.json', allowlist([{ path: 'src/huge.ts', lines: 600 }]));
    expectFailure(made.run([TOOL]), 'SIZE005', 'src/huge.ts');
  });

  it('fails a file that grew past its recorded size', () => {
    const made = repo().write('src/big.ts', linesOf(601));
    made.write(
      'tools/size-allowlist.json',
      allowlist([{ path: 'src/big.ts', lines: 600, ...CONSENT }]),
    );
    expectFailure(made.run([TOOL]), 'SIZE003', 'src/big.ts');
  });

  it('requires the record to shrink with the file', () => {
    const made = repo().write('src/big.ts', linesOf(590));
    made.write(
      'tools/size-allowlist.json',
      allowlist([{ path: 'src/big.ts', lines: 600, ...CONSENT }]),
    );
    const result = made.run([TOOL]);
    expectFailure(result, 'SIZE003', 'src/big.ts');
    expect(result.output).toContain('590');
  });
});

describe('a shrinking exception', () => {
  it('passes a record reduced together with its file', () => {
    const made = repo().write('src/big.ts', linesOf(600));
    made.write(
      'tools/size-allowlist.json',
      allowlist([{ path: 'src/big.ts', lines: 600, ...CONSENT }]),
    );
    made.commit('exception');
    made.write('src/big.ts', linesOf(590));
    made.write(
      'tools/size-allowlist.json',
      allowlist([{ path: 'src/big.ts', lines: 590, ...CONSENT }]),
    );
    made.commit('shrink');
    const result = made.run([TOOL]);
    expect(result.status, result.output).toBe(0);
  });
});

describe('the commits to check', () => {
  it('fails when the CHECK_BASE revision is not in the local store', () => {
    const made = repo().write('src/a.ts', linesOf(1));
    made.commit('one');
    expectFailure(made.run([TOOL], { CHECK_BASE: 'f'.repeat(40) }), 'SIZE006', 'git fetch origin');
  });

  it('checks the whole history for a zero base revision', () => {
    const made = repo().write('src/big.ts', linesOf(600));
    made.write('tools/size-allowlist.json', allowlist([{ path: 'src/big.ts', lines: 600 }]));
    const first = made.commit('exception without consent');
    made.write('README.md', 'x\n');
    const second = made.commit('later');
    made.git('update-ref', 'refs/remotes/origin/main', second);
    made.write(
      'tools/size-allowlist.json',
      allowlist([{ path: 'src/big.ts', lines: 600, ...CONSENT }]),
    );
    made.commit('consent added later');
    expect(made.run([TOOL], { CHECK_BASE: second }).status).toBe(0);
    expectFailure(made.run([TOOL], { CHECK_BASE: ZERO }), 'SIZE005', first.slice(0, 12));
  });
});

describe('exemptions that cannot be added by the back door', () => {
  it('fails a merge that brings back a larger number from a side branch', () => {
    const made = repo().write('src/big.ts', linesOf(600));
    made.write(
      'tools/size-allowlist.json',
      allowlist([{ path: 'src/big.ts', lines: 600, ...CONSENT }]),
    );
    const base = made.commit('exception');
    made.write('src/big.ts', linesOf(550));
    made.write(
      'tools/size-allowlist.json',
      allowlist([{ path: 'src/big.ts', lines: 550, ...CONSENT }]),
    );
    made.commit('shrink');
    made.git('checkout', '-q', '-b', 'side', base);
    made.git('merge', '-q', '-s', 'ours', '-m', 'merge keeping 600', 'work');
    const merge = made.git('rev-parse', 'HEAD').trim();
    expectFailure(made.run([TOOL]), 'SIZE004', merge.slice(0, 12));
  });

  it('does not take a path away from the limits through .prettierignore', () => {
    const made = repo().write('.prettierignore', 'package-lock.json\nsrc/\n');
    made.write('src/big.ts', linesOf(600)).commit('ignored');
    expectFailure(made.run([TOOL]), 'SIZE001', 'src/big.ts');
  });

  it('exempts a licence text only when it is plain text', () => {
    const made = repo().write('fonts/OFL.txt', 'SIL Open Font License\n');
    made.commit('licence');
    expect(made.run([TOOL]).status).toBe(0);
    made.write('fonts/LICENSE-photo.txt', Buffer.from([0xff, 0xd8, 0xff, 0x00, 0x10]));
    made.commit('a picture named as a licence');
    expectFailure(made.run([TOOL]), 'SIZE007', 'fonts/LICENSE-photo.txt');
  });

  it('does not wait on a tracked licence replaced by a pipe', () => {
    const made = repo().write('fonts/OFL.txt', 'SIL Open Font License\n');
    made.commit('licence');
    made.remove('fonts/OFL.txt');
    execFileSync('mkfifo', [join(made.dir, 'fonts', 'OFL.txt')]);
    const result = made.run([TOOL]);
    // a pipe is no licence text: the file counts as one without checks instead of hanging the run
    expectFailure(result, 'SIZE007', 'fonts/OFL.txt');
  });
});
