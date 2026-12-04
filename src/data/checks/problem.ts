// A problem found by a data check (plan, sections 11.2 and 12.2): the message names the file, the
// record and the field, carries a code from `docs/dev.md`, says how to fix it and how to repeat.
export interface Problem {
  readonly code: string;
  readonly file: string;
  readonly record: string;
  readonly field: string;
  /** The whole message, ready to print. */
  readonly message: string;
}

const REPEAT = 'npm test -- data';

export function problem(
  code: string,
  file: string,
  record: string,
  field: string,
  what: string,
  fix: string,
): Problem {
  const message =
    `${code} ${file}, запись ${record}, поле ${field}:\n  ${what}\n` +
    `  Исправление: ${fix}\n  Повтор: ${REPEAT}`;
  return { code, file, record, field, message };
}

/** The codes found in a list of problems, for a short summary. */
export function codesOf(problems: readonly Problem[]): string[] {
  return [...new Set(problems.map((item) => item.code))];
}
