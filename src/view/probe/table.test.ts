import { describe, expect, it } from 'vitest';
import type { CheckResult } from './kit';
import { controlRow, formatTable, rowFrom } from './table';

const ok: CheckResult = { name: 'a', x: 1, y: 2, expected: 'x', got: 'x', ok: true };
const bad: CheckResult = { name: 'b', x: 3, y: 4, expected: 'x', got: 'y', ok: false };

describe('probe table', () => {
  it('answers да only when every point holds', () => {
    expect(rowFrom('r', 'row', [ok, ok]).answer).toBe('да');
    expect(rowFrom('r', 'row', [ok, bad]).answer).toBe('нет');
    expect(rowFrom('r', 'row', []).answer).toBe('нет');
  });

  it('marks a control row', () => {
    expect(controlRow('c', 'control', [bad]).control).toBe(true);
  });

  it('prints failed points, and all points on request', () => {
    const rows = [rowFrom('r', 'row', [ok, bad], 'note')];
    const brief = formatTable(rows, false);
    expect(brief).toContain('нет | r | row');
    expect(brief).toContain('note');
    expect(brief).toContain('- b (3, 4)');
    expect(brief).not.toContain('+ a');
    expect(formatTable(rows, true)).toContain('+ a (1, 2)');
  });
});
