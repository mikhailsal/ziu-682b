// npm run ci:status [revision]: the CI run for a revision of main, four outcomes (plan, section
// 11, item 3). Runs outside the sandbox: Node built-ins only.
import { spawnSync } from 'node:child_process';
import { setTimeout as sleep } from 'node:timers/promises';
import { pathToFileURL } from 'node:url';
import { tryGit, useHostPath } from './lib/git.mjs';
import { formatProblem } from './lib/report.mjs';

export const EXIT = { success: 0, red: 1, unknown: 2, behind: 3 };
/**
 * Conclusions that mean the checks failed. Any other one but success (cancelled, skipped,
 * action_required, stale, neutral, a new one) checked nothing to the end: unknown until a rerun
 * (owner's decision D5 of the third review).
 */
const RED = new Set(['failure', 'timed_out', 'startup_failure']);
const WORKFLOW = 'ci.yml';
const GH_TIMEOUT_MS = 60_000;

/** The address forms of a GitHub repository: HTTPS, SSH (also over port 443) and scp-like. */
const GITHUB_URL = [
  /^https:\/\/github\.com\/([\w.-]+\/[\w.-]+?)(?:\.git)?\/?$/,
  /^ssh:\/\/git@(?:ssh\.)?github\.com(?::\d+)?\/([\w.-]+\/[\w.-]+?)(?:\.git)?\/?$/,
  /^git@github\.com:([\w.-]+\/[\w.-]+?)(?:\.git)?\/?$/,
];

/** @param {string} url @returns {string | null} owner/name of a GitHub address */
function githubRepo(url) {
  for (const pattern of GITHUB_URL) {
    const found = pattern.exec(url)?.[1];
    if (found !== undefined) return found;
  }
  return null;
}

/**
 * owner/name of the GitHub repository a push to origin reaches, or null for another kind of address
 * (then the outcome is unknown: gh is never left to pick a repository on its own). The push goes to
 * the address after url.*.insteadOf, so CI is read there; a rewrite to a local path (a mirror, the
 * hook tests' bare repository) reaches no public repository and keeps the configured one.
 * @param {string} cwd
 */
export function originRepo(cwd) {
  const configured = tryGit(['config', '--get', 'remote.origin.url'], cwd)?.trim() ?? '';
  const effective = tryGit(['remote', 'get-url', '--push', 'origin'], cwd)?.trim() ?? '';
  const local = effective.startsWith('/') || effective.startsWith('file://');
  return local ? githubRepo(configured) : githubRepo(effective);
}

/**
 * @typedef {{ databaseId: number, status: string, conclusion: string, attempt: number, createdAt: string, headSha: string }} Run
 * @typedef {{ outcome: 'success' | 'red' | 'unknown', detail: string, run?: Run }} Outcome
 */

/**
 * The newest push run of the CI workflow for exactly this revision (its latest attempt).
 * @param {string} gh
 * @param {string} sha
 * @param {string} cwd
 * @returns {{ run: Run | null } | { error: string }}
 */
export function findRun(gh, sha, cwd) {
  const fields = 'databaseId,status,conclusion,attempt,createdAt,headSha';
  // runs of main in the repository behind origin only, not of a fork or another branch
  const repo = originRepo(cwd);
  if (repo === null) {
    return {
      error: 'адрес origin не распознан как репозиторий GitHub (https, ssh или git@github.com)',
    };
  }
  const args = ['run', 'list', '--workflow', WORKFLOW, '--event', 'push', '--branch', 'main'];
  // the host named in full and GH_HOST and GH_REPO dropped: either would send gh to another server
  // or repository, whose green run for the same commit would then count
  args.push('--repo', `github.com/${repo}`);
  const env = Object.fromEntries(
    Object.entries(process.env).filter(([name]) => name !== 'GH_HOST' && name !== 'GH_REPO'),
  );
  const result = spawnSync(gh, [...args, '--commit', sha, '--json', fields, '--limit', '20'], {
    cwd,
    env,
    encoding: 'utf8',
    timeout: GH_TIMEOUT_MS,
  });
  if (result.error !== undefined) {
    const timedOut = /** @type {NodeJS.ErrnoException} */ (result.error).code === 'ETIMEDOUT';
    return {
      error: timedOut
        ? `команда ${gh} не ответила за ${String(GH_TIMEOUT_MS / 1000)} с`
        : `команда ${gh} не найдена или не запускается`,
    };
  }
  if (result.status !== 0) {
    const line = result.stderr.split('\n').find((text) => text.trim() !== '') ?? '';
    return { error: `gh завершился с кодом ${String(result.status)}: ${line}` };
  }
  /** @type {unknown} */
  let parsed;
  try {
    parsed = JSON.parse(result.stdout);
  } catch {
    return { error: 'ответ gh не разобран как JSON' };
  }
  if (!Array.isArray(parsed)) return { error: 'ответ gh не список прогонов' };
  const runs = /** @type {Run[]} */ (parsed).filter((run) => run.headSha === sha);
  runs.sort((a, b) => b.createdAt.localeCompare(a.createdAt) || b.attempt - a.attempt);
  return { run: runs[0] ?? null };
}

/**
 * @param {object} options
 * @param {string} options.revision full revision of main
 * @param {string} [options.gh] the gh command
 * @param {string} [options.cwd]
 * @param {boolean} [options.wait] wait for the run to appear and to finish
 * @param {number} [options.appearMs]
 * @param {number} [options.finishMs]
 * @param {number} [options.pollMs]
 * @returns {Promise<Outcome>}
 */
export async function ciStatus(options) {
  const { revision, gh = 'gh', cwd = process.cwd(), wait = true } = options;
  const appearMs = options.appearMs ?? 3 * 60_000;
  const finishMs = options.finishMs ?? 35 * 60_000;
  const pollMs = options.pollMs ?? 10_000;
  const started = Date.now();
  for (;;) {
    const found = findRun(gh, revision, cwd);
    if ('error' in found) return { outcome: 'unknown', detail: found.error };
    const elapsed = Date.now() - started;
    if (found.run === null) {
      if (!wait || elapsed >= appearMs) {
        return { outcome: 'unknown', detail: `прогона CI для ${revision.slice(0, 12)} нет` };
      }
    } else if (found.run.status === 'completed') {
      const { conclusion, databaseId } = found.run;
      const detail = `прогон ${String(databaseId)}, попытка ${String(found.run.attempt)}: ${conclusion}`;
      if (conclusion === 'success') return { outcome: 'success', detail, run: found.run };
      if (!RED.has(conclusion)) {
        return {
          outcome: 'unknown',
          detail: `${detail}, проверки не прошли до конца; перезапуск: gh run rerun ${String(databaseId)}`,
          run: found.run,
        };
      }
      return { outcome: 'red', detail, run: found.run };
    } else if (!wait || elapsed >= finishMs) {
      return {
        outcome: 'unknown',
        detail: `прогон ${String(found.run.databaseId)} не завершён (${found.run.status})`,
      };
    }
    await sleep(pollMs);
  }
}

/** @param {Outcome['outcome'] | 'behind'} outcome @param {string} detail */
function report(outcome, detail) {
  if (outcome === 'success') {
    process.stdout.write(`ci:status: успешен (${detail}).\n`);
    return;
  }
  const problems = {
    red: {
      code: 'CI001',
      problem: `прогон красный (${detail}).`,
      fix: 'следующая отправка несёт только исправление и проходит ревью, как любая другая.',
    },
    unknown: {
      code: 'CI002',
      problem: `итог неизвестен: ${detail}.`,
      fix: 'отправки нет; повторите команду позже, если итог не появился за час, сообщите владельцу (gh auth status проверяет вход).',
    },
    behind: { code: 'CI003', problem: detail, fix: 'выполните git fetch origin.' },
  };
  const chosen = problems[outcome];
  process.stderr.write(
    formatProblem({ ...chosen, place: 'CI', repeat: 'npm run ci:status' }) + '\n',
  );
}

async function main() {
  useHostPath();
  const cwd = process.cwd();
  let revision = process.argv[2];
  if (revision === undefined) {
    const local = tryGit(['rev-parse', '--verify', '--quiet', 'origin/main'], cwd)?.trim() ?? '';
    const server =
      (tryGit(['ls-remote', 'origin', 'refs/heads/main'], cwd) ?? '').split('\t')[0]?.trim() ?? '';
    if (server === '') {
      report('unknown', 'сервер не ответил на git ls-remote origin');
      process.exitCode = EXIT.unknown;
      return;
    }
    if (local !== server) {
      report(
        'behind',
        `локальная origin/main ${local.slice(0, 12)} отстаёт от сервера ${server.slice(0, 12)}.`,
      );
      process.exitCode = EXIT.behind;
      return;
    }
    revision = local;
  } else {
    revision =
      tryGit(['rev-parse', '--verify', '--quiet', `${revision}^{commit}`], cwd)?.trim() ?? revision;
  }
  const result = await ciStatus({ revision });
  report(result.outcome, result.detail);
  process.exitCode = EXIT[result.outcome];
}

if (process.argv[1] !== undefined && import.meta.url === pathToFileURL(process.argv[1]).href) {
  await main();
}
