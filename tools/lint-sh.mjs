// npm run lint:sh: shellcheck with every optional check on the shell scripts and the hook.
import { spawnSync } from 'node:child_process';
import { filesUnderRules, repoRoot } from './lib/git.mjs';
import { CheckError, EMPTY_MARKER, ToolFailed, runTool } from './lib/report.mjs';

const REPEAT = 'npm run lint:sh';

/** @param {string} path */
export function isShellScript(path) {
  return path.endsWith('.sh') || path.startsWith('.githooks/');
}

function main() {
  const root = repoRoot();
  const version = spawnSync('shellcheck', ['--version'], { encoding: 'utf8' });
  if (version.error !== undefined || version.status !== 0) {
    throw new CheckError({
      code: 'ENV003',
      place: 'shellcheck',
      problem: 'исполняемый файл shellcheck не найден.',
      fix: 'установите его (sudo apt install shellcheck) и выполните npm run setup.',
      repeat: REPEAT,
    });
  }
  const files = filesUnderRules(root).filter(isShellScript);
  if (files.length === 0) {
    process.stdout.write(`lint:sh: ${EMPTY_MARKER}\n`);
    return [];
  }
  // ./ in front: a file named like an option (--severity=error.sh) would otherwise change the check
  const paths = files.map((path) => `./${path}`);
  const result = spawnSync('shellcheck', ['--enable=all', '--external-sources', ...paths], {
    cwd: root,
    stdio: 'inherit',
  });
  // shellcheck prints its own messages as they are; the check wrapper adds the stage name.
  if (result.status !== 0) throw new ToolFailed();
  return [];
}

await runTool('tools/lint-sh.mjs', main);
