// npm run lint:html: html-validate on every HTML file of the repository, not only index.html; a new
// page in another directory is checked too.
import { spawnSync } from 'node:child_process';
import { filesUnderRules, repoRoot } from './lib/git.mjs';
import { EMPTY_MARKER, ToolFailed, runTool } from './lib/report.mjs';

function main() {
  const root = repoRoot();
  const files = filesUnderRules(root).filter((path) => path.endsWith('.html'));
  if (files.length === 0) {
    process.stdout.write(`lint:html: ${EMPTY_MARKER}\n`);
    return [];
  }
  // ./ in front: a file named like an option (--help.html) would otherwise change the check
  const paths = files.map((path) => `./${path}`);
  const result = spawnSync('html-validate', paths, { cwd: root, stdio: 'inherit' });
  // html-validate prints its own messages; the check wrapper adds the stage name
  if (result.status !== 0) throw new ToolFailed();
  return [];
}

await runTool('tools/lint-html.mjs', main);
