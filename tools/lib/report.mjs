// Messages of the repository's own tools (plan, section 11.2). Node built-ins only: the hook and
// the commands that run outside the sandbox use this module too.

/**
 * @typedef {object} Problem
 * @property {string} code stable code, e.g. SIZE001
 * @property {string} place file, record or field
 * @property {string} problem what is wrong, with the actual and the allowed value
 * @property {string} fix what to do
 * @property {string} repeat command that repeats the check
 */

/** What a stage prints when it found nothing to check; npm run check puts it into the summary. */
export const EMPTY_MARKER = 'нет файлов для проверки';

/** A failure that stops the tool at once with one message. */
export class CheckError extends Error {
  /** @param {Problem} problem */
  constructor(problem) {
    super(`${problem.code} ${problem.place}: ${problem.problem}`);
    this.name = 'CheckError';
    this.problem = problem;
  }
}

/** A failure a third-party tool has already reported in its own words. */
export class ToolFailed extends Error {
  constructor() {
    super('the tool has reported the failure');
    this.name = 'ToolFailed';
  }
}

/**
 * @param {Problem} problem
 * @returns {string}
 */
export function formatProblem(problem) {
  return [
    `${problem.code} ${problem.place}: ${problem.problem}`,
    `  Исправление: ${problem.fix}`,
    `  Повтор: ${problem.repeat}`,
  ].join('\n');
}

/**
 * Runs a tool: prints every problem to stderr and exits 1 if there are any; an unexpected
 * failure gets the INTERNAL code and the whole stack.
 * @param {string} tool name shown in an INTERNAL message
 * @param {() => Promise<Problem[]> | Problem[]} main
 */
export async function runTool(tool, main) {
  try {
    const problems = await main();
    for (const problem of problems) process.stderr.write(formatProblem(problem) + '\n\n');
    process.exitCode = problems.length === 0 ? 0 : 1;
  } catch (error) {
    if (error instanceof ToolFailed) {
      process.exitCode = 1;
      return;
    }
    if (error instanceof CheckError) {
      process.stderr.write(formatProblem(error.problem) + '\n');
      process.exitCode = 1;
      return;
    }
    const stack = error instanceof Error ? (error.stack ?? error.message) : String(error);
    process.stderr.write(`INTERNAL ${tool}: непредвиденный сбой инструмента.\n`);
    process.stderr.write(`  Контекст: Node ${process.version}\n${stack}\n`);
    process.exitCode = 70;
  }
}
