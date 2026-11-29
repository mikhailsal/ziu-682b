// Tests of the review check (plan, section 12.6): the log reader is passed as an argument and
// replays real gstack output taken by the task 0.3 probe (tests/fixtures/review-read.json).
import { readFileSync, writeFileSync } from 'node:fs';
import { userInfo } from 'node:os';
import { join } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { checkReview, lastReview, splitOutput } from './review-gate.mjs';
import { PROJECT, TempRepo } from './testing/temp-repo';

interface Sample {
  stdout: string;
  stderr: string;
  exit: number;
}
const FIXTURE = JSON.parse(
  readFileSync(join(PROJECT, 'tests', 'fixtures', 'review-read.json'), 'utf8'),
) as { samples: Record<string, Sample> };

function sample(name: string): Sample {
  const found = FIXTURE.samples[name];
  if (found === undefined) throw new Error(`no sample ${name}`);
  return found;
}

/** The record lines of a sample, with the probe's revision replaced by a revision of the test. */
function rows(name: string, commit: string): string[] {
  const { stdout } = sample(name);
  const head = stdout.slice(0, stdout.indexOf('---CONFIG---'));
  return head
    .split('\n')
    .filter((line) => line !== '' && line !== 'NO_REVIEWS')
    .map((line) => {
      const record = JSON.parse(line) as Record<string, unknown>;
      return JSON.stringify({ ...record, commit_full: commit });
    });
}

/** The reader's sections, with the working tree it saw set to the pushed tree of the test. */
function trailer(tree = pushedTree): string {
  const { stdout } = sample('clean');
  return stdout
    .slice(stdout.indexOf('---CONFIG---'))
    .replace(/---WTREE---\n[0-9a-f]+/, `---WTREE---\n${tree}`);
}

let made: TempRepo;
let remote = '';
let reviewed = '';
let pushed = '';
let side = '';
let pushedTree = '';
beforeAll(() => {
  made = new TempRepo();
  remote = made.write('a.txt', '1\n').commit('remote main');
  reviewed = made.write('a.txt', '2\n').commit('task');
  pushed = made.write('a.txt', '3\n').commit('review fixes');
  pushedTree = made.git('rev-parse', `${pushed}^{tree}`).trim();
  made.git('checkout', '-q', '-b', 'side', remote);
  side = made.write('b.txt', '1\n').commit('side');
  made.git('checkout', '-q', 'work');
});
afterAll(() => {
  made.cleanup();
});

/** A reader that prints the given output and exits with the given code. */
function reader(stdout: string, stderr = '', exit = 0): string[] {
  const file = join(made.dir, `reader-${String(Math.random()).slice(2)}.json`);
  writeFileSync(file, JSON.stringify({ stdout, stderr, exit }));
  const script =
    "const o = JSON.parse(require('fs').readFileSync(process.argv[1], 'utf8'));" +
    'process.stdout.write(o.stdout); process.stderr.write(o.stderr); process.exit(o.exit);';
  return [process.execPath, '-e', script, file];
}

function check(command: string[], timeoutMs?: number) {
  return checkReview({
    command,
    cwd: made.dir,
    remoteSha: remote,
    pushedSha: pushed,
    ...(timeoutMs === undefined ? {} : { timeoutMs }),
  });
}

function expectRefusal(result: ReturnType<typeof checkReview>, words: string) {
  expect(result?.code).toBe('REVIEW');
  expect(result?.problem).toContain(words);
}

describe('the review check', () => {
  it('passes a clean current record made for this push', () => {
    expect(check(reader(rows('clean', reviewed).join('\n') + '\n' + trailer()))).toBeNull();
  });

  it('refuses an empty log', () => {
    expectRefusal(check(reader(sample('empty').stdout)), 'записи ревью кода');
  });

  it('refuses a record with unresolved findings', () => {
    const [line = ''] = rows('clean', reviewed);
    const record = { ...(JSON.parse(line) as object), status: 'issues_found' };
    expectRefusal(check(reader(JSON.stringify(record) + '\n' + trailer())), 'нерешённые');
  });

  it('refuses an unfinished review (UNVERIFIED)', () => {
    const line = rows('incomplete', reviewed).at(-1) ?? '';
    const record = { ...(JSON.parse(line) as object), status: 'clean' };
    expectRefusal(check(reader(JSON.stringify(record) + '\n' + trailer())), 'не завершено');
    const completed = { ...record, completed: true };
    expectRefusal(check(reader(JSON.stringify(completed) + '\n' + trailer())), 'UNVERIFIED');
  });

  it('refuses a record for other content (STALE)', () => {
    expectRefusal(check(reader(rows('edited', reviewed).join('\n') + '\n' + trailer())), 'STALE');
  });

  it('refuses the clean record of the previous push when the content came back', () => {
    expectRefusal(check(reader(rows('clean', remote).join('\n') + '\n' + trailer())), 'до прошлой');
  });

  it('refuses a record made on a revision outside the pushed chain', () => {
    expectRefusal(
      check(reader(rows('clean', side).join('\n') + '\n' + trailer())),
      'вне отправляемой',
    );
  });

  it('refuses a current record when the reader saw another tree than the pushed one', () => {
    const out = rows('clean', reviewed).join('\n') + '\n' + trailer('b'.repeat(40));
    expectRefusal(check(reader(out)), 'менялось во время проверки');
  });

  it('starts the reader without the variables that choose another log', () => {
    const seen = join(made.dir, 'reader-env.json');
    const script =
      "require('fs').writeFileSync(process.argv[1], JSON.stringify([process.env.GSTACK_STATE_ROOT ?? null, process.env.GSTACK_HOME ?? null, process.env.HOME]));";
    const saved = { ...process.env };
    Object.assign(process.env, {
      GSTACK_STATE_ROOT: '/tmp/forged',
      GSTACK_HOME: '/tmp/forged',
      HOME: '/tmp/other',
    });
    try {
      check([process.execPath, '-e', script, seen]);
    } finally {
      for (const name of ['GSTACK_STATE_ROOT', 'GSTACK_HOME', 'HOME']) {
        if (saved[name] === undefined) Reflect.deleteProperty(process.env, name);
        else process.env[name] = saved[name];
      }
    }
    expect(JSON.parse(readFileSync(seen, 'utf8'))).toEqual([null, null, userInfo().homedir]);
  });

  it('refuses an older clean record followed by a failed one', () => {
    const lines = [...rows('clean', reviewed), ...rows('incomplete', reviewed)];
    expectRefusal(check(reader(lines.join('\n') + '\n' + trailer())), 'нерешённые');
  });

  it('refuses an older clean record followed by an unparsed line', () => {
    const lines = [...rows('clean', reviewed), '{not json'];
    expectRefusal(check(reader(lines.join('\n') + '\n' + trailer())), 'неразобранная');
  });
});

describe('the fields of a review record', () => {
  it.each([
    ['without commit_full', { commit_full: undefined }, 'commit_full'],
    ['with a short commit_full', { commit_full: 'abc123' }, 'commit_full'],
    ['without review_freshness', { review_freshness: undefined }, 'review_freshness'],
  ])('refuses a clean record %s', (_label, change, words) => {
    const [line = ''] = rows('clean', reviewed);
    const record = { ...(JSON.parse(line) as object), ...change };
    expectRefusal(check(reader(JSON.stringify(record) + '\n' + trailer())), words);
  });

  it('takes any record in the pushed chain when origin has no main yet', () => {
    const out = reader(rows('clean', remote).join('\n') + '\n' + trailer());
    const zero = checkReview({
      command: out,
      cwd: made.dir,
      remoteSha: '0'.repeat(40),
      pushedSha: pushed,
    });
    expect(zero).toBeNull();
    const outside = reader(rows('clean', side).join('\n') + '\n' + trailer());
    const refused = checkReview({
      command: outside,
      cwd: made.dir,
      remoteSha: '0'.repeat(40),
      pushedSha: pushed,
    });
    expect(refused?.code).toBe('REVIEW');
  });

  it('refuses when the reader reports a malformed row', () => {
    const out = rows('clean', reviewed).join('\n') + '\n' + trailer();
    expectRefusal(
      check(reader(out, 'gstack-review-read: skipping malformed review row\n')),
      'неразобранная',
    );
  });
});

describe('the review check and the log reader', () => {
  it('refuses a missing command', () => {
    expectRefusal(check([join(made.dir, 'no-such-reader')]), 'не найдена');
  });

  it('refuses a command that hangs', () => {
    expectRefusal(
      check([process.execPath, '-e', 'setTimeout(() => {}, 10000)'], 500),
      'не ответила',
    );
  });

  it('refuses a non-zero exit even with usable output', () => {
    const out = rows('clean', reviewed).join('\n') + '\n' + trailer();
    expectRefusal(check(reader(out, '', 1)), 'кодом 1');
  });

  it('refuses output it cannot parse and names the sample version', () => {
    const result = check(reader('something else\n'));
    expectRefusal(result, 'не разобран');
    expect(result?.problem).toContain('1.103.3.0');
  });

  it('keeps samples of every state taken by the probe', () => {
    const names = [
      'empty',
      'clean',
      'edited',
      'edited-committed',
      'other-branch',
      'interrupted',
      'incomplete',
    ];
    expect(Object.keys(FIXTURE.samples).sort()).toEqual([...names].sort());
    expect(check(reader(sample('other-branch').stdout))?.problem).toContain('записи ревью кода');
  });
});

describe('reading the rows of the log', () => {
  const review = JSON.stringify({ skill: 'review', status: 'clean' });

  it('ignores a broken row older than the newest review and stops at one after it', () => {
    expect(lastReview(['not json', review])).toEqual({
      record: { skill: 'review', status: 'clean' },
    });
    expect(lastReview([review, 'not json'])).toEqual({ unparsed: 'not json' });
    expect(lastReview([review, JSON.stringify({ skill: 'qa' })])).toHaveProperty(
      'record.skill',
      'review',
    );
  });

  it('takes a section marker only as a whole line', () => {
    const row = JSON.stringify({ skill: 'review', note: 'a ---CONFIG--- b' });
    const layout = ['---CONFIG---', 'c', '---HEAD---', 'h', '---WTREE---', 'w', '---TREE---', 't'];
    const stdout = [row, ...layout, '---DIRTY---', ''].join('\n');
    expect(splitOutput(stdout)).toEqual({ rows: [row], wtree: 'w' });
  });
});
