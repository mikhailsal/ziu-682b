// Stand-ins for bwrap, npm and gh put first in PATH by the hook, CI status and check tests.
import { chmodSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { delimiter, join } from 'node:path';
import { EMPTY_MARKER } from '../lib/report.mjs';

const SCRIPTS: Record<string, string> = {
  // drops the sandbox options up to "--" and runs the command as is
  bwrap: `#!/bin/sh
while [ "$#" -gt 0 ] && [ "$1" != "--" ]; do shift; done
shift
exec "$@"
`,
  // FAKE_NPM=fail fails, FAKE_NPM=dirty changes a tracked file, FAKE_NPM=untracked leaves a new file,
  // FAKE_NPM=move commits, so HEAD is no longer the pushed revision, FAKE_NPM=hide marks a.txt
  // assume-unchanged and changes it, FAKE_NPM=excluded leaves a file hidden by .git/info/exclude,
  // FAKE_NPM=hang starts a child that holds the output open (its pid in FAKE_NPM_PID) and waits,
  // FAKE_NPM=signal stops itself with SIGTERM, FAKE_NPM=restage changes only the staged a.txt
  npm: `#!/bin/sh
echo "fake npm: $*"
case "\${FAKE_NPM:-}" in
  fail) echo "fake npm: failing" >&2; exit 1 ;;
  dirty) echo changed >> a.txt ;;
  move) git commit -q --allow-empty -m moved ;;
  untracked) echo new > left-behind.txt ;;
  hide) git update-index --assume-unchanged a.txt && echo hidden >> a.txt ;;
  excluded) echo hidden.txt >> .git/info/exclude && echo new > hidden.txt ;;
  hang) sleep 60 & echo "$!" > "$FAKE_NPM_PID"; sleep 60 ;;
  signal) kill -TERM "$$" ;;
  restage) cp a.txt kept && echo 4 > a.txt && git add a.txt && mv kept a.txt ;;
  empty) echo "lint:x: ${EMPTY_MARKER}" ;;
esac
if [ -n "\${FAKE_NPM_LOG:-}" ]; then echo "$* CHECK_BASE=\${CHECK_BASE:-}" >> "$FAKE_NPM_LOG"; fi
exit 0
`,
  // prints FAKE_GH_RUNS (a JSON file) or an empty list; FAKE_GH_EXIT sets the exit code;
  // FAKE_GH_LOG gets the arguments; FAKE_GH_SEQUENCE names a file of run files, one per call
  gh: `#!/bin/sh
if [ -n "\${FAKE_GH_LOG:-}" ]; then echo "$*" >> "$FAKE_GH_LOG"; fi
if [ -n "\${FAKE_GH_ENV_LOG:-}" ]; then echo "GH_HOST=\${GH_HOST:-} GH_REPO=\${GH_REPO:-}" >> "$FAKE_GH_ENV_LOG"; fi
if [ -n "\${FAKE_GH_EXIT:-}" ]; then echo "fake gh: not logged in" >&2; exit "$FAKE_GH_EXIT"; fi
if [ -n "\${FAKE_GH_SEQUENCE:-}" ]; then
  next=$(head -n 1 "$FAKE_GH_SEQUENCE"); rest=$(tail -n +2 "$FAKE_GH_SEQUENCE")
  if [ -n "$rest" ]; then printf '%s\\n' "$rest" > "$FAKE_GH_SEQUENCE"; fi
  cat "$next"; exit 0
fi
if [ -n "\${FAKE_GH_RUNS:-}" ]; then cat "$FAKE_GH_RUNS"; else echo "[]"; fi
`,
};

export interface FakeRun {
  databaseId: number;
  status: string;
  conclusion: string;
  attempt: number;
  createdAt: string;
  headSha: string;
}

export class FakeBin {
  readonly dir: string;

  constructor(names: string[] = Object.keys(SCRIPTS)) {
    this.dir = mkdtempSync(join(tmpdir(), 'ziu-fake-bin-'));
    for (const name of names) {
      const script = SCRIPTS[name];
      if (script === undefined) throw new Error(`no fake ${name}`);
      writeFileSync(join(this.dir, name), script);
      chmodSync(join(this.dir, name), 0o755);
    }
  }

  /** PATH with the fakes first. */
  path(): string {
    return [this.dir, process.env.PATH ?? ''].join(delimiter);
  }

  /** Writes the runs the fake gh will report and returns the file for FAKE_GH_RUNS. */
  runs(runs: FakeRun[]): string {
    const file = join(this.dir, `runs-${String(Math.random()).slice(2)}.json`);
    writeFileSync(file, JSON.stringify(runs));
    return file;
  }

  /** Writes run lists the fake gh reports one per call (the last repeats); for FAKE_GH_SEQUENCE. */
  sequence(lists: FakeRun[][]): string {
    const file = join(this.dir, `sequence-${String(Math.random()).slice(2)}.txt`);
    writeFileSync(file, lists.map((runs) => this.runs(runs)).join('\n') + '\n');
    return file;
  }

  cleanup(): void {
    rmSync(this.dir, { recursive: true, force: true });
  }
}

/** A run of the CI workflow for a revision. */
export function run(headSha: string, conclusion: string, extra: Partial<FakeRun> = {}): FakeRun {
  return {
    databaseId: 1,
    status: 'completed',
    conclusion,
    attempt: 1,
    createdAt: '2026-11-29T10:00:00Z',
    headSha,
    ...extra,
  };
}
