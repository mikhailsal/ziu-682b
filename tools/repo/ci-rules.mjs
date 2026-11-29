// Rules of the CI file (plan, section 11): parsed YAML, not a search for strings.
import { parse } from 'yaml';

const ALLOWED_ACTIONS = new Set([
  'actions/checkout',
  'actions/setup-node',
  'actions/cache',
  'actions/upload-artifact',
]);
const PINNED = /^([\w.-]+\/[\w.-]+)@([0-9a-f]{40})$/;
// only these: a step such as npm run fix before the check would rewrite what is being checked
const NPM_COMMAND = /^npm (ci|run setup|run check)$/;
const CHECK_BASE_EXPRESSION = '${{ github.event.before }}';
/** Keys a job and a step may have: no continue-on-error, if, shell, env or working-directory. */
const JOB_KEYS = new Set(['name', 'runs-on', 'timeout-minutes', 'env', 'steps', 'permissions']);
const STEP_KEYS = new Set(['name', 'uses', 'with', 'run', 'if']);
/** Top-level keys: no workflow env, defaults or concurrency that change how the check runs. */
const TOP_KEYS = new Set(['name', 'on', 'permissions', 'jobs']);
const RUN_ORDER = ['npm ci', 'npm run setup', 'npm run check'];
/** @type {(value: unknown) => boolean} */
const anyString = (value) => typeof value === 'string' && value !== '';
/**
 * The inputs each action may get, with their allowed values: checkout takes the pushed commit
 * itself (no ref, repository or path), the artifact holds only the test traces.
 * @type {Record<string, Record<string, (value: unknown) => boolean>>}
 */
const WITH_RULES = {
  'actions/checkout': {
    'fetch-depth': (value) => value === 0,
    'persist-credentials': (value) => value === false,
  },
  'actions/setup-node': {
    'node-version-file': (value) => value === '.nvmrc',
    cache: (value) => value === 'npm',
  },
  'actions/cache': { path: (value) => value === '~/.cache/ms-playwright', key: anyString },
  'actions/upload-artifact': {
    name: anyString,
    path: (value) => value === 'test-results/',
    'retention-days': (value) =>
      Number.isInteger(value) && Number(value) >= 1 && Number(value) <= 7,
    'if-no-files-found': (value) => value === 'ignore' || value === 'error' || value === 'warn',
  },
};

/**
 * @param {unknown} value
 * @returns {value is Record<string, unknown>}
 */
function isRecord(value) {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

/**
 * @param {string} text the workflow file
 * @returns {string[]} violations, empty when the file follows the rules
 */
export function checkWorkflow(text) {
  /** @type {unknown} */
  let doc;
  try {
    doc = parse(text);
  } catch (error) {
    return [`файл не разбирается как YAML (${String(error)})`];
  }
  if (!isRecord(doc)) return ['в файле нет описания задания'];
  const workflow = /** @type {Record<string, unknown>} */ (doc);
  return [
    ...Object.keys(workflow)
      .filter((key) => !TOP_KEYS.has(key))
      .map((key) => `лишний ключ верхнего уровня ${key}: разрешены name, on, permissions, jobs`),
    ...checkEvents(workflow.on),
    ...checkPermissions(workflow.permissions),
    ...checkJobs(workflow.jobs, text),
    ...checkExpressions(text),
    ...checkDecoded(doc),
    ...(text.includes('secrets.') ? ['файл обращается к secrets.'] : []),
  ];
}

/** @param {unknown} on */
function checkEvents(on) {
  if (!isRecord(on)) return ['события заданы не словарём: нужно только push в main'];
  const events = Object.keys(/** @type {object} */ (on));
  const extra = events.filter((event) => event !== 'push');
  const problems = extra.map((event) => `лишнее событие ${event}: разрешено только push в main`);
  const push = /** @type {Record<string, unknown>} */ (on).push;
  const branches = isRecord(push)
    ? /** @type {Record<string, unknown>} */ (push).branches
    : undefined;
  if (!Array.isArray(branches) || branches.length !== 1 || branches[0] !== 'main') {
    problems.push('событие push должно быть только для ветки main');
  }
  // paths, paths-ignore or tags would let a push to main go without a run
  const filters = isRecord(push) ? Object.keys(/** @type {object} */ (push)) : [];
  for (const key of filters.filter((name) => name !== 'branches'))
    problems.push(`у события push лишний фильтр ${key}: разрешён только branches`);
  return problems;
}

/** @param {unknown} permissions */
function checkPermissions(permissions) {
  const ok =
    isRecord(permissions) &&
    Object.keys(/** @type {object} */ (permissions)).length === 1 &&
    /** @type {Record<string, unknown>} */ (permissions).contents === 'read';
  return ok ? [] : ['права файла должны быть ровно permissions: contents: read'];
}

/**
 * @param {unknown} jobs
 * @param {string} text
 */
function checkJobs(jobs, text) {
  if (!isRecord(jobs) || Object.keys(jobs).length === 0) return ['в файле нет заданий'];
  /** @type {string[]} */
  const problems = [];
  for (const [name, raw] of Object.entries(/** @type {Record<string, unknown>} */ (jobs))) {
    const job = isRecord(raw) ? /** @type {Record<string, unknown>} */ (raw) : {};
    if ('permissions' in job)
      problems.push(`у задания ${name} свои права: права задаются только на уровне файла`);
    if (job['runs-on'] !== 'ubuntu-24.04')
      problems.push(`задание ${name} идёт не на образе ubuntu-24.04`);
    const timeout = job['timeout-minutes'];
    if (typeof timeout !== 'number' || timeout > 30)
      problems.push(`у задания ${name} нет предела timeout-minutes не больше 30`);
    for (const key of Object.keys(job).filter((k) => !JOB_KEYS.has(k)))
      problems.push(`у задания ${name} лишний ключ ${key}`);
    // CHECK_BASE: the revision before the push, so every pushed commit is checked
    const env = isRecord(job.env) ? /** @type {Record<string, unknown>} */ (job.env) : {};
    if (Object.keys(env).length !== 1 || env.CHECK_BASE !== CHECK_BASE_EXPRESSION)
      problems.push(`env задания ${name} должна быть ровно CHECK_BASE: ${CHECK_BASE_EXPRESSION}`);
    const steps = Array.isArray(job.steps) ? /** @type {unknown[]} */ (job.steps) : [];
    for (const step of steps) problems.push(...checkStep(isRecord(step) ? step : {}, text));
    const checks = steps.filter((step) => isRecord(step) && step.run === 'npm run check');
    if (checks.length !== 1)
      problems.push(`в задании ${name} нужен ровно один шаг run: npm run check без условия`);
    // the code first, then install, setup and check once each and in this order
    const runs = steps.flatMap((step) => (isRecord(step) && 'run' in step ? [step.run] : []));
    if (runs.join(' → ') !== RUN_ORDER.join(' → '))
      problems.push(`в задании ${name} команды npm идут не как ${RUN_ORDER.join(' → ')}`);
    const first = isRecord(steps[0]) ? steps[0].uses : undefined;
    if (typeof first !== 'string' || !first.startsWith('actions/checkout@'))
      problems.push(`в задании ${name} первый шаг не получение кода actions/checkout`);
  }
  return problems;
}

/**
 * @param {Record<string, unknown>} step
 * @param {string} text
 */
function checkStep(step, text) {
  /** @type {string[]} */
  const problems = [];
  const uses = step.uses;
  const run = step.run;
  // GitHub refuses a step with both or neither, so the file would not run at all
  if ('uses' in step === 'run' in step)
    problems.push('у шага должно быть ровно одно из uses и run');
  if (typeof uses === 'string') {
    const pinned = PINNED.exec(uses);
    const action = pinned?.[1] ?? uses.split('@')[0] ?? uses;
    if (!ALLOWED_ACTIONS.has(action)) problems.push(`действие ${uses} не из организации actions`);
    if (pinned === null) problems.push(`действие ${uses} не закреплено полным хэшем коммита`);
    else if (!new RegExp(`${uses.replace(/[.*+?^${}()|[\]\\/]/g, '\\$&')} # v\\d`).test(text)) {
      problems.push(`у действия ${uses} нет комментария с версией`);
    }
    const settings = isRecord(step.with) ? /** @type {Record<string, unknown>} */ (step.with) : {};
    if (action === 'actions/checkout' && settings['persist-credentials'] !== false) {
      problems.push('получение кода без persist-credentials: false сохраняет учётные данные');
    }
    // without the whole history CHECK_BASE is not in the clone and the check cannot start
    if (action === 'actions/checkout' && settings['fetch-depth'] !== 0)
      problems.push('получение кода без fetch-depth: 0 берёт неполную историю');
    // without it the repository's default keeps the traces longer than seven days
    if (action === 'actions/upload-artifact' && !('retention-days' in settings))
      problems.push('у сохранения трасс нет retention-days от 1 до 7');
    const rules = WITH_RULES[action] ?? {};
    for (const [key, value] of Object.entries(settings)) {
      const allowed = rules[key];
      if (allowed === undefined) problems.push(`у действия ${action} лишний параметр ${key}`);
      else if (!allowed(value))
        problems.push(`у действия ${action} параметр ${key}: ${JSON.stringify(value)} не разрешён`);
    }
  }
  if (run !== undefined && (typeof run !== 'string' || !NPM_COMMAND.test(run.trim()))) {
    problems.push(`шаг run ${JSON.stringify(run)} не одна команда npm`);
  }
  if (step.if !== undefined && step.if !== 'failure()' && step.if !== '${{ failure() }}') {
    problems.push(`условие шага ${JSON.stringify(step.if)} вне разрешённого failure()`);
  }
  const upload = typeof uses === 'string' && uses.startsWith('actions/upload-artifact@');
  if (step.if !== undefined && !upload) {
    problems.push('условие failure() разрешено только у шага сохранения трасс upload-artifact');
  }
  for (const key of Object.keys(step).filter((k) => !STEP_KEYS.has(k)))
    problems.push(`у шага лишний ключ ${key}`);
  return problems;
}

/** @param {string} text */
function checkExpressions(text) {
  const expressions = text.match(/\$\{\{[^}]*\}\}/g) ?? [];
  const conditions = text.match(/^\s*(- )?if:/gm) ?? [];
  const other = expressions.filter(
    (expression) => expression !== CHECK_BASE_EXPRESSION && expression !== '${{ failure() }}',
  );
  /** @type {string[]} */
  const problems = other.map((expression) => `выражение ${expression} сверх двух разрешённых`);
  const checkBase = expressions.filter((expression) => expression === CHECK_BASE_EXPRESSION).length;
  if (checkBase > 1 || conditions.length > 1) {
    problems.push(
      'выражений больше двух: ревизия до отправки для CHECK_BASE и одно условие failure()',
    );
  }
  return problems;
}

/**
 * Every key and string of the parsed file. GitHub evaluates the decoded value, so an expression
 * written with YAML escapes (\x24{{ ... }}) is found here and not in the raw text.
 * @param {unknown} node
 * @returns {string[]}
 */
function strings(node) {
  if (typeof node === 'string') return [node];
  if (Array.isArray(node)) return node.flatMap(strings);
  if (!isRecord(node)) return [];
  return Object.entries(node).flatMap(([key, value]) => [key, ...strings(value)]);
}

/** @param {unknown} doc */
function checkDecoded(doc) {
  const decoded = strings(doc);
  const expressions = decoded.flatMap((value) => value.match(/\$\{\{[\s\S]*?\}\}/g) ?? []);
  const other = expressions.filter(
    (expression) => expression !== CHECK_BASE_EXPRESSION && expression !== '${{ failure() }}',
  );
  /** @type {string[]} */
  const problems = other.map((expression) => `выражение ${expression} в раскодированном значении`);
  if (decoded.some((value) => value.includes('secrets')))
    problems.push('раскодированное значение обращается к secrets');
  return problems;
}
