// Logic of the pre-push hook .githooks/pre-push (plan, section 11, item 3, and section 16, «Отправки»).
// Runs outside the sandbox and calls the checks through it: Node built-ins only.
import { spawnSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { ciStatus } from './ci-status.mjs';
import { ZERO, classify, hookProblem, parseUpdates } from './hook/updates.mjs';
import { changedFiles, git, repoRoot, tryGit, useHostPath } from './lib/git.mjs';
import { formatProblem } from './lib/report.mjs';
import { isProse } from './repo/rules.mjs';

const QUOTE_TIMEOUT_MS = 10 * 60_000;

/** @typedef {import('./lib/report.mjs').Problem} Problem */

/** The checks get the same limit as the CI job (30 minutes), so a stalled stage ends the push. */
const CHECK_TIMEOUT_MS = 30 * 60_000;

/**
 * Changes and untracked files, the latter by .gitignore alone: a file hidden by a local exclude
 * (.git/info/exclude, core.excludesFile) would be checked here and be missing in CI.
 * @param {string} root
 */
function workingTreeState(root) {
  const changed = git(['status', '--porcelain', '--untracked-files=no'], root);
  const untracked = git(['ls-files', '--others', '--exclude-per-directory=.gitignore'], root);
  return (changed + untracked).trim();
}

/**
 * @param {string} root
 * @returns {Problem | null}
 */
function checkWorkspace(root) {
  const branch = tryGit(['symbolic-ref', '--quiet', '--short', 'HEAD'], root)?.trim() ?? '';
  if (branch !== 'work') {
    return hookProblem(
      'HOOK002',
      branch === '' ? 'HEAD (отделён)' : `ветка ${branch}`,
      'отправка идёт только из рабочей ветки work основного рабочего каталога.',
      'перейдите в ветку work (в свежем клоне: git branch -m main work), ветки потоков сначала сливаются в work.',
    );
  }
  // an index entry marked assume-unchanged or skip-worktree hides a changed file from git status
  const hidden = git(['ls-files', '-v', '-z'], root)
    .split('\0')
    .find((line) => line !== '' && !line.startsWith('H '));
  if (hidden !== undefined) {
    return hookProblem(
      'HOOK016',
      hidden.slice(2),
      'у файла в индексе отметка assume-unchanged или skip-worktree: его изменения не видны git status, и проверки шли бы не по отправляемому.',
      `снимите отметку: git update-index --no-assume-unchanged --no-skip-worktree -- ${hidden.slice(2)}`,
    );
  }
  const state = workingTreeState(root);
  if (state !== '') {
    return hookProblem(
      'HOOK008',
      state.split('\n')[0] ?? '',
      'в рабочем каталоге есть незакоммиченные изменения или неотслеживаемые файлы вне .gitignore.',
      'закоммитьте или уберите изменения: проверяется ровно то, что отправляется.',
    );
  }
  return null;
}

/**
 * @param {string} root
 * @param {import('./hook/updates.mjs').Update} update
 * @param {'main' | 'work'} target the branch in origin; work is the branch of a pull request
 * @returns {Problem | null}
 */
function checkBranchShape(root, update, target) {
  const head = git(['rev-parse', 'HEAD'], root).trim();
  if (update.localRef !== 'refs/heads/work' || update.localSha !== head) {
    return hookProblem(
      'HOOK006',
      `${update.localRef} → ${target}`,
      `в ${target} отправляется не локальная ветка work на её HEAD.`,
      'отправляйте git push origin work:main (для запроса на слияние git push origin work) из ветки work.',
    );
  }
  // the first push of the pull request branch creates it: there is nothing to continue yet
  if (target === 'work' && update.remoteSha === ZERO) return null;
  const continues =
    update.remoteSha !== ZERO &&
    tryGit(['merge-base', '--is-ancestor', update.remoteSha, update.localSha], root) !== null;
  if (!continues) {
    return hookProblem(
      'HOOK007',
      update.remoteSha.slice(0, 12),
      `отправка не продолжает origin/${target} (удалённая ревизия не предок отправляемой).`,
      `получите origin (git fetch origin) и продолжите работу поверх origin/${target}; принудительная отправка требует согласия владельца.`,
    );
  }
  return null;
}

/**
 * The previous push must have a CI result: after a red run the next push carries only the fix
 * (CLAUDE.md, «Ветка и отправка»), while the result is unknown nothing is pushed. A remote main
 * without the CI file has no run to wait for.
 * @param {string} root
 * @param {import('./hook/updates.mjs').Update} update
 * @returns {Promise<Problem | null>}
 */
async function checkPreviousRun(root, update) {
  if (tryGit(['cat-file', '-e', `${update.remoteSha}:.github/workflows/ci.yml`], root) === null)
    return null;
  const result = await ciStatus({ revision: update.remoteSha, cwd: root, wait: false });
  if (result.outcome === 'success') return null;
  if (result.outcome === 'red') {
    process.stdout.write(
      `pre-push: прогон CI прошлой отправки ${update.remoteSha.slice(0, 12)} красный (${result.detail}): эта отправка несёт только исправление.\n`,
    );
    return null;
  }
  return {
    code: 'CI002',
    place: `origin/main ${update.remoteSha.slice(0, 12)}`,
    problem: `итог CI прошлой отправки неизвестен: ${result.detail}.`,
    fix: 'отправки нет, пока итог неизвестен; повторите позже, через час без итога сообщите владельцу.',
    repeat: `npm run ci:status ${update.remoteSha.slice(0, 12)}`,
  };
}

/**
 * The comparison with the book's recognised text for every pushed commit that changes a text
 * (*.md, src/data/).
 * @param {string} root
 * @param {import('./hook/updates.mjs').Update} update
 * @returns {Problem | null}
 */
function checkQuotes(root, update) {
  // every outgoing commit, without path limiting: history simplification would drop a side branch
  // that added an excerpt and removed it before the merge, and those commits become public too
  const commits = git(['rev-list', '--reverse', `${update.remoteSha}..${update.localSha}`], root)
    .split('\n')
    .filter((line) => line !== '')
    .filter((commit) => changedFiles(root, commit).some((path) => isProse(path)));
  if (commits.length === 0) return null;
  const tool = join(root, 'research', 'tools', 'quote-check.mjs');
  if (!existsSync(tool)) {
    return hookProblem(
      'HOOK013',
      'research/tools/quote-check.mjs',
      'отправка меняет тексты (*.md, src/data/), а инструмента сверки с книгой нет.',
      'восстановите research/tools/quote-check.mjs из истории репозитория (git checkout HEAD -- research/tools).',
    );
  }
  // a comparison that hangs stops the push instead of holding it (status null: not run to the end)
  const result = spawnSync(process.execPath, [tool, ...commits], {
    cwd: root,
    stdio: 'inherit',
    timeout: QUOTE_TIMEOUT_MS,
  });
  return result.status === 0
    ? null
    : hookProblem(
        'REPO013',
        'тексты (*.md, src/data/)',
        'сверка с распознанным текстом книги нашла выдержку или не выполнилась (вывод выше).',
        'перескажите найденное и соберите коммит заново, пока он не отправлен; затем нужно новое ревью.',
      );
}

/**
 * @param {string} root
 * @param {import('./hook/updates.mjs').Update} update
 * @returns {Problem | null}
 */
function runChecks(root, update) {
  const atPushed = () => git(['rev-parse', 'HEAD'], root).trim() === update.localSha;
  const moved = hookProblem(
    'HOOK012',
    'рабочий каталог',
    'HEAD уже не отправляемая ревизия или изменились отслеживаемые файлы: проверено бы было не то, что уходит.',
    'не меняйте ветку и файлы во время отправки; проверки не пишут в отслеживаемые файлы.',
  );
  if (!atPushed()) return moved;
  const result = spawnSync(
    join(root, 'tools', 'sandbox.sh'),
    ['--required', 'npm', 'run', 'check'],
    {
      cwd: root,
      stdio: ['ignore', 'inherit', 'inherit'],
      env: { ...process.env, CHECK_BASE: update.remoteSha },
      timeout: CHECK_TIMEOUT_MS,
    },
  );
  if (result.status !== 0) {
    const how =
      result.signal === null ? `код ${String(result.status)}` : `остановлены: ${result.signal}`;
    return hookProblem(
      'HOOK011',
      'npm run check',
      `проверки не прошли (${how}, вывод выше).`,
      'исправьте упавший этап; обход хука (--no-verify) требует согласия владельца.',
    );
  }
  // the same workspace rules as before the checks: the branch, the index flags and the tree
  return atPushed() && checkWorkspace(root) === null ? null : moved;
}

/**
 * The branch of a pull request (origin/work) gets the checks of a push into main, counted from the
 * newest revision origin already has: the branch itself, or the place where it left origin/main.
 * CI does not run on it; it runs on main after the merge.
 * @param {string} root
 * @param {import('./hook/updates.mjs').Update} update
 * @returns {Problem | null}
 */
function checkReview(root, update) {
  const base =
    update.remoteSha === ZERO
      ? (tryGit(['merge-base', 'refs/remotes/origin/main', update.localSha], root)?.trim() ?? '')
      : update.remoteSha;
  if (base === '') {
    return hookProblem(
      'HOOK007',
      'origin/main',
      'ветка запроса на слияние не продолжает origin/main: общей ревизии нет.',
      'получите origin (git fetch origin) и продолжите работу поверх origin/main.',
    );
  }
  const since = { ...update, remoteSha: base };
  return checkQuotes(root, since) ?? runChecks(root, since);
}

/**
 * @param {string} root
 * @param {string} name
 * @param {import('./hook/updates.mjs').Update} update
 * @returns {Promise<Problem | null>}
 */
async function checkTag(root, name, update) {
  /** @param {string} code @param {string} problem @param {string} fix */
  const tagProblem = (code, problem, fix) => ({
    ...hookProblem(code, name, problem, fix),
    repeat: `git push origin ${name}`,
  });
  if (update.remoteSha !== ZERO) {
    return tagProblem(
      'HOOK018',
      'метка уже есть в origin: замена метки запрещена.',
      'замена и удаление меток требуют отдельного согласия владельца.',
    );
  }
  if (tryGit(['cat-file', '-t', update.localRef], root)?.trim() !== 'commit') {
    return tagProblem(
      'HOOK014',
      'метка не лёгкая (у неё своё сообщение).',
      `поставьте лёгкую метку: git tag -d ${name} && git tag ${name} <коммит>.`,
    );
  }
  const local = tryGit(['rev-parse', '--verify', '--quiet', 'origin/main'], root)?.trim() ?? '';
  const server = (tryGit(['ls-remote', 'origin', 'refs/heads/main'], root) ?? '').split('\t')[0];
  if (local === '' || local !== server?.trim()) {
    return tagProblem(
      'CI003',
      'локальная origin/main не совпадает с сервером: по ней нельзя судить, отправлен ли коммит метки.',
      'выполните git fetch origin и повторите отправку метки.',
    );
  }
  if (tryGit(['merge-base', '--is-ancestor', update.localSha, 'origin/main'], root) === null) {
    return tagProblem(
      'HOOK015',
      'коммит метки ещё не в origin/main.',
      'сначала отправьте main и дождитесь успешного npm run ci:status.',
    );
  }
  const result = await ciStatus({ revision: update.localSha, cwd: root, wait: false });
  if (result.outcome !== 'success') {
    return {
      code: result.outcome === 'red' ? 'CI001' : 'CI002',
      place: name,
      problem: `прогон CI по коммиту метки не успешен: ${result.detail}.`,
      fix: 'метка ставится на коммит, для которого npm run ci:status успешен.',
      repeat: `npm run ci:status ${update.localSha.slice(0, 12)}`,
    };
  }
  return null;
}

/**
 * @param {string} remoteName
 * @param {string} input
 * @returns {Promise<Problem | null>}
 */
export async function prePush(remoteName, input) {
  const root = repoRoot();
  const classified = classify(parseUpdates(input));
  if ('problem' in classified) return classified.problem;
  const [item] = classified.items;
  if (item === undefined) return null;
  if (remoteName !== 'origin') {
    return hookProblem(
      'HOOK001',
      remoteName,
      'отправка идёт не в origin.',
      'отправляйте только в origin: git push origin work:main.',
    );
  }
  // a separate push address (pushurl, url.*.pushInsteadOf) or a second url would publish somewhere
  // else than the repository whose CI is read
  const urls = (/** @type {string[]} */ push) =>
    (tryGit(['remote', 'get-url', ...push, '--all', 'origin'], root) ?? '')
      .split('\n')
      .filter(Boolean);
  const [fetchUrls, pushUrls] = [urls([]), urls(['--push'])];
  if (fetchUrls.length !== 1 || pushUrls.length !== 1 || fetchUrls[0] !== pushUrls[0]) {
    return hookProblem(
      'HOOK017',
      'адрес origin',
      'у origin несколько адресов или свой адрес отправки: метки и main ушли бы не туда, чей CI проверяется.',
      'оставьте один адрес: git config --get-regexp "^(remote\\.origin\\.(url|pushurl)|url\\.)" покажет лишние.',
    );
  }
  const workspace = checkWorkspace(root);
  if (workspace !== null) return workspace;
  if (item.kind === 'tag') return checkTag(root, item.name, item.update);
  if (item.kind === 'review') {
    const problem = checkBranchShape(root, item.update, 'work') ?? checkReview(root, item.update);
    return problem === null ? null : { ...problem, repeat: 'git push origin work' };
  }
  const shape = checkBranchShape(root, item.update, 'main');
  if (shape !== null) return shape;
  return (
    (await checkPreviousRun(root, item.update)) ??
    checkQuotes(root, item.update) ??
    runChecks(root, item.update)
  );
}

if (process.argv[1] !== undefined && import.meta.url === pathToFileURL(process.argv[1]).href) {
  useHostPath();
  const problem = await prePush(process.argv[2] ?? '', readFileSync(0, 'utf8'));
  if (problem !== null) {
    process.stderr.write(formatProblem(problem) + '\n');
    process.exitCode = 1;
  }
}
