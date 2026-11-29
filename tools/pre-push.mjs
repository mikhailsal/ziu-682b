// Logic of the pre-push hook .githooks/pre-push (plan, section 11, item 3, and section 16, «Отправки»).
// Runs outside the sandbox and calls the checks through it: Node built-ins only.
import { spawnSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { ciStatus } from './ci-status.mjs';
import { ZERO, classify, hookProblem, parseUpdates } from './hook/updates.mjs';
import { changedFiles, git, repoRoot, tryGit } from './lib/git.mjs';
import { formatProblem } from './lib/report.mjs';
import { REVIEW_READ, checkReview } from './review-gate.mjs';

/** @typedef {import('./lib/report.mjs').Problem} Problem */

/** The checks get the same limit as the CI job (30 minutes), so a stalled stage ends the push. */
const CHECK_TIMEOUT_MS = 30 * 60_000;

/** @param {string} root */
function workingTreeState(root) {
  return git(['status', '--porcelain', '--untracked-files=all'], root).trim();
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
 * @returns {Problem | null}
 */
function checkBranchShape(root, update) {
  const head = git(['rev-parse', 'HEAD'], root).trim();
  if (update.localRef !== 'refs/heads/work' || update.localSha !== head) {
    return hookProblem(
      'HOOK006',
      `${update.localRef} → main`,
      'в main отправляется не локальная ветка work на её HEAD.',
      'отправляйте git push origin work:main из ветки work.',
    );
  }
  const continues =
    update.remoteSha !== ZERO &&
    tryGit(['merge-base', '--is-ancestor', update.remoteSha, update.localSha], root) !== null;
  if (!continues) {
    return hookProblem(
      'HOOK007',
      update.remoteSha.slice(0, 12),
      'отправка не продолжает origin/main (удалённая ревизия не предок отправляемой).',
      'получите origin (git fetch origin) и продолжите работу поверх origin/main; принудительная отправка требует согласия владельца.',
    );
  }
  return null;
}

/**
 * @param {string} root
 * @param {import('./hook/updates.mjs').Update} update
 * @returns {Problem | null}
 */
function checkReviewOrSkip(root, update) {
  const skip = process.env.ZIU_REVIEW_SKIP ?? '';
  if (skip !== '' && skip === update.localSha) {
    process.stdout.write(
      `pre-push: ревью кода не проверялось: ZIU_REVIEW_SKIP=${skip.slice(0, 12)} (согласие владельца на эту отправку).\n`,
    );
    return null;
  }
  return checkReview({
    command: [REVIEW_READ],
    cwd: root,
    remoteSha: update.remoteSha,
    pushedSha: update.localSha,
  });
}

/**
 * The comparison with the book's recognised text for every pushed commit that changes docs/.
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
    .filter((commit) => changedFiles(root, commit).some((path) => path.startsWith('docs/')));
  if (commits.length === 0) return null;
  const tool = join(root, 'research', 'tools', 'quote-check.mjs');
  if (!existsSync(tool)) {
    return hookProblem(
      'HOOK013',
      'research/tools/quote-check.mjs',
      'отправка меняет docs/, а инструмента сверки с книгой нет.',
      'восстановите research/tools/quote-check.mjs из истории репозитория (git checkout HEAD -- research/tools).',
    );
  }
  const result = spawnSync(process.execPath, [tool, ...commits], { cwd: root, stdio: 'inherit' });
  return result.status === 0
    ? null
    : hookProblem(
        'REPO013',
        'docs/',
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
  return atPushed() && workingTreeState(root) === '' ? null : moved;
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
      'HOOK005',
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
  const workspace = checkWorkspace(root);
  if (workspace !== null) return workspace;
  if (item.kind === 'tag') return checkTag(root, item.name, item.update);
  return (
    checkBranchShape(root, item.update) ??
    checkReviewOrSkip(root, item.update) ??
    checkQuotes(root, item.update) ??
    runChecks(root, item.update)
  );
}

const problem = await prePush(process.argv[2] ?? '', readFileSync(0, 'utf8'));
if (problem !== null) {
  process.stderr.write(formatProblem(problem) + '\n');
  process.exitCode = 1;
}
