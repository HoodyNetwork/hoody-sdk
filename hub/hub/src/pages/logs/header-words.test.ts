// Vitest: the words of the header line and of a script run's row.
// - The header counts what failed; when more events had a problem than failed, it counts those too, so the count of
//   kinds of problem beside it (every kind, failed or not) never reads as kinds of failure.
// - A script run that failed is never worded "ran": it says failed, with the short reason the run left.
import { describe, expect, it } from 'vitest';
import { DEFAULT_VIEW, sentence, titleOf, type DataItem } from './logic';
import strings from './strings.en.json';
import tr from './strings.tr.json';

const table = strings as Record<string, string>;
const t = (k: string, v?: Record<string, unknown>) => {
  const n = v && typeof v.count === 'number' ? (v.count === 1 ? '_one' : '_other') : '';
  return (table[k + n] ?? table[k] ?? k).replace(/\{\{(\w+)\}\}/g, (_, x: string) => String(v?.[x] ?? ''));
};
const base = { v: DEFAULT_VIEW, err: false, loading: false, rows: 50, moreRows: false, t, clock: () => '' };

describe('Logs header line: failed and problems', () => {
  it('counts the problems beside the failures when some problems did not fail', () => {
    const line = sentence({ ...base, stats: { total: 400, failed: 3, problems: 37 }, kinds: 7 });
    expect(line).toContain('3 ');
    expect(line).toContain('37 had a problem');
    expect(line).toContain('7 kinds of problem.');
  });

  it('keeps the short line when every problem is a failure', () => {
    const line = sentence({ ...base, stats: { total: 400, failed: 3, problems: 3 }, kinds: 2 });
    expect(line).not.toContain('had a problem');
    expect(line).toContain('failed in the last hour.');
  });
});

describe('Logs header line in Turkish', () => {
  it('the problems are a total of their own, never "of them" (of the failures)', () => {
    const line = (tr as Record<string, string>)['sum.failedProblems']!;
    // "tanesinde" (in N of them) made 99 problems read as a part of 55 failures.
    expect(line).not.toMatch(/tanesinde/);
    expect(line).toContain('{{problems}}');
    expect(line).toContain('{{count}}');
  });
});

describe('a script run in the list', () => {
  const run = (row: Record<string, unknown>): DataItem => ({ kind: 'script', k: 's1', t: 0, row: { path: '/srv/deploy-site.sh', ...row } as never });

  it('a failed run says failed with its short reason, never "ran"', () => {
    expect(titleOf(run({ outcome: 'failed', error: 'exit status 2' }), t)).toBe('deploy-site.sh: failed (exit status 2)');
    expect(titleOf(run({ outcome: 'failed' }), t)).toBe('deploy-site.sh: failed');
  });

  it('a long or many-line reason is left out of the row title', () => {
    expect(titleOf(run({ outcome: 'failed', error: 'x'.repeat(41) }), t)).toBe('deploy-site.sh: failed');
    expect(titleOf(run({ outcome: 'failed', error: 'a\nb' }), t)).toBe('deploy-site.sh: failed');
  });

  it('a run that was turned away says so; a run that went well ran', () => {
    expect(titleOf(run({ outcome: 'turned_away' }), t)).toBe('deploy-site.sh: turned away');
    expect(titleOf(run({ outcome: 'ok' }), t)).toBe('deploy-site.sh: ran');
  });
});
