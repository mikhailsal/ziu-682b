// The table of combinations the probe answers (ENG 18): one row per combination, «да» or «нет»,
// and the named screen points behind the answer.
import type { CheckResult } from './kit';

export type Answer = 'да' | 'нет';

export interface Row {
  id: string;
  title: string;
  answer: Answer;
  /** For a control row the answer that proves the point (parity counting must fail). */
  control?: boolean;
  checks: CheckResult[];
  note?: string;
}

/** The answer is «да» when every check holds. */
export function rowFrom(id: string, title: string, checks: CheckResult[], note?: string): Row {
  const row: Row = {
    id,
    title,
    answer: checks.length > 0 && checks.every((check) => check.ok) ? 'да' : 'нет',
    checks,
  };
  if (note !== undefined) row.note = note;
  return row;
}

/** A control row: it shows that a rejected variant really fails; its answer is expected to be «нет». */
export function controlRow(id: string, title: string, checks: CheckResult[], note?: string): Row {
  return { ...rowFrom(id, title, checks, note), control: true };
}

/** The table as text: one line per combination, then the failed or named points. */
export function formatTable(rows: readonly Row[], withPoints: boolean): string {
  const lines: string[] = [];
  for (const row of rows) {
    const mark = row.control === true ? ' (контроль)' : '';
    lines.push(`${row.answer.padEnd(3)} | ${row.id} | ${row.title}${mark}`);
    if (row.note !== undefined) lines.push(`      ${row.note}`);
    for (const check of row.checks) {
      if (!withPoints && check.ok) continue;
      const where = check.x < 0 ? '' : ` (${String(check.x)}, ${String(check.y)})`;
      lines.push(
        `      ${check.ok ? '+' : '-'} ${check.name}${where}: ждали ${check.expected}, получили ${check.got}`,
      );
    }
  }
  return lines.join('\n');
}
