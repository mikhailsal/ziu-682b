// What a push carries, read from the pre-push hook's input, and the rules on its composition
// (plan, section 11, item 3). Node built-ins only.

import { ZERO_REVISION as ZERO } from '../lib/git.mjs';

export { ZERO };
const MAIN = 'refs/heads/main';
/** The branch of a pull request into main: the working branch under its own name. */
const REVIEW = 'refs/heads/work';
const TAG = /^refs\/tags\/(m[0-6]|mk)$/;

/**
 * @typedef {{ localRef: string, localSha: string, remoteRef: string, remoteSha: string }} Update
 * @typedef {{ kind: 'branch' | 'review', update: Update } | { kind: 'tag', name: string, update: Update }} Classified
 */

/**
 * @param {string} input the hook's standard input
 * @returns {Update[]}
 */
export function parseUpdates(input) {
  return input
    .split('\n')
    .map((line) => line.trim())
    .filter((line) => line !== '')
    .map((line) => {
      const [localRef = '', localSha = '', remoteRef = '', remoteSha = ''] = line.split(' ');
      return { localRef, localSha, remoteRef, remoteSha };
    });
}

/**
 * @param {string} code
 * @param {string} place
 * @param {string} problem
 * @param {string} fix
 * @returns {import('../lib/report.mjs').Problem}
 */
export function hookProblem(code, place, problem, fix) {
  return { code, place, problem, fix, repeat: 'git push origin work:main' };
}

/**
 * Sorts the updates into the one allowed shape: main alone, the pull request branch alone, or one
 * milestone tag alone.
 * @param {Update[]} updates
 * @returns {{ items: Classified[] } | { problem: import('../lib/report.mjs').Problem }}
 */
export function classify(updates) {
  /** @type {Classified[]} */
  const items = [];
  for (const update of updates) {
    if (update.localSha === ZERO) {
      return {
        problem: hookProblem(
          'HOOK005',
          update.remoteRef,
          'отправка удаляет ветку или метку в origin.',
          'удаление веток и меток в origin требует отдельного согласия владельца.',
        ),
      };
    }
    const tag = TAG.exec(update.remoteRef);
    if (update.remoteRef === MAIN) items.push({ kind: 'branch', update });
    else if (update.remoteRef === REVIEW) items.push({ kind: 'review', update });
    else if (tag?.[1] !== undefined) items.push({ kind: 'tag', name: tag[1], update });
    else {
      return {
        problem: hookProblem(
          'HOOK003',
          update.remoteRef,
          'в origin уходят только ветка main, ветка work для запроса на слияние и метки вех m0–m6 и mk.',
          'отправляйте работу как git push origin work:main или, для запроса на слияние, git push origin work; метку вехи отдельной командой.',
        ),
      };
    }
  }
  if (items.length > 1) {
    return {
      problem: hookProblem(
        'HOOK004',
        items.map((item) => item.update.remoteRef).join(', '),
        'одной командой отправляется больше одной ссылки (ветка вместе с меткой или несколько меток).',
        'отправьте ветку и каждую метку отдельной командой.',
      ),
    };
  }
  return { items };
}
