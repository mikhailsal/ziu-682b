// Stand-ins for bwrap, npm and gh put first in PATH by the hook, CI status and check tests.
import { chmodSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { delimiter, join } from 'node:path';

const SCRIPTS: Record<string, string> = {
  // drops the sandbox options up to "--" and runs the command as is
  bwrap: `#!/bin/sh
while [ "$#" -gt 0 ] && [ "$1" != "--" ]; do shift; done
shift
exec "$@"
`,
  // FAKE_NPM=fail fails, FAKE_NPM=dirty changes a tracked file, FAKE_NPM=untracked leaves a new file
  npm: `#!/bin/sh
echo "fake npm: $*"
case "\${FAKE_NPM:-}" in
  fail) echo "fake npm: failing" >&2; exit 1 ;;
  dirty) echo changed >> a.txt ;;
  untracked) echo new > left-behind.txt ;;
  empty) echo "lint:x: нет файлов для проверки" ;;
esac
if [ -n "\${FAKE_NPM_LOG:-}" ]; then echo "$* CHECK_BASE=\${CHECK_BASE:-}" >> "$FAKE_NPM_LOG"; fi
exit 0
`,
  // prints FAKE_GH_RUNS (a JSON file) or an empty list; FAKE_GH_EXIT sets the exit code
  gh: `#!/bin/sh
if [ -n "\${FAKE_GH_EXIT:-}" ]; then echo "fake gh: not logged in" >&2; exit "$FAKE_GH_EXIT"; fi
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
