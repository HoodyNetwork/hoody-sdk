// kit/cron nextRuns: day-field combination (cronie: a field starting with `*` makes both sets required)
// and the 400-year search horizon (leap days, 2100).
import { describe, expect, it } from 'vitest';
import { nextRuns } from './cron';

const days = (expr: string, now: number, count = 5): string[] => {
  const pv = nextRuns(expr, now, 0, count);
  if (!pv.ok) throw new Error('not ok');
  return pv.runs.map((t) => new Date(t).toISOString().slice(0, 10));
};

describe('kit/cron nextRuns day fields', () => {
  const now = Date.UTC(2026, 10, 1, 0, 0); // a Sunday, the first of November

  it('applies a stepped day-of-month with a starred weekday', () => {
    expect(days('0 9 */2 * *', now)).toEqual(['2026-11-01', '2026-11-03', '2026-11-05', '2026-11-07', '2026-11-09']);
  });

  it('applies a stepped weekday with a starred day-of-month', () => {
    // */2 over 0-7 = {0,2,4,6,(7=0)}: Sun, Tue, Thu, Sat
    expect(days('0 9 * * */2', now)).toEqual(['2026-11-01', '2026-11-03', '2026-11-05', '2026-11-07', '2026-11-08']);
  });

  it('requires both when one field is a stepped star and the other is restricted', () => {
    // day */2 (odd dates) AND Monday
    expect(days('0 9 */2 * 1', now, 3)).toEqual(['2026-11-09', '2026-11-23', '2026-12-07']);
  });

  it('matches either when both day fields are restricted', () => {
    // the 15th OR any Monday
    expect(days('0 9 15 * 1', now, 4)).toEqual(['2026-11-02', '2026-11-09', '2026-11-15', '2026-11-16']);
  });
});

describe('kit/cron nextRuns horizon', () => {
  it('finds five successive leap days', () => {
    expect(days('0 9 29 2 *', Date.UTC(2026, 10, 23))).toEqual(['2028-02-29', '2032-02-29', '2036-02-29', '2040-02-29', '2044-02-29']);
  });

  it('does not call a leap-day schedule never across the 2100 gap', () => {
    const pv = nextRuns('0 9 29 2 *', Date.UTC(2097, 0, 1), 0, 2);
    expect(pv).toEqual({ ok: true, never: false, runs: [Date.UTC(2104, 1, 29, 9), Date.UTC(2108, 1, 29, 9)] });
  });

  it('still says never for an impossible date', () => {
    expect(nextRuns('0 9 30 2 *', Date.UTC(2026, 10, 23), 0, 5)).toEqual({ ok: true, never: true, runs: [] });
  });
});

describe('kit/cron nextRuns at the edges of the Date range', () => {
  const MAX = 8.64e15;
  it('ends at the last date JavaScript holds instead of searching on forever', () => {
    const pv = nextRuns('0 0 * * *', MAX - 2 * 86400000 - 1, 0, 5);
    expect(pv.ok).toBe(true);
    if (!pv.ok) return;
    expect(pv.runs.length).toBeGreaterThan(0);
    expect(pv.runs.length).toBeLessThan(5);
    expect(pv.runs.every((t) => t <= MAX)).toBe(true);
  });

  it('a run later in the last day JavaScript holds, or pushed past it by the zone, is never returned', () => {
    for (const [expr, offset] of [['1 0 * * *', 0], ['0 0,1 * * *', 0], ['0 0 * * *', -3600]] as const) {
      const pv = nextRuns(expr, MAX - 1, offset, 3);
      expect(pv.ok).toBe(true);
      if (!pv.ok) continue;
      for (const at of pv.runs) expect(() => new Date(at).toISOString(), `${expr} ${offset}`).not.toThrow();
    }
  });

  it('a month skip in a year 0-99 stays in that year (Date.UTC would read it as 19xx)', () => {
    const start = new Date(0);
    start.setUTCFullYear(50, 0, 1);
    const pv = nextRuns('0 9 1 6 *', start.getTime(), 0, 1);
    expect(pv.ok).toBe(true);
    if (!pv.ok) return;
    expect(new Date(pv.runs[0] as number).getUTCFullYear()).toBe(50);
    expect(new Date(pv.runs[0] as number).getUTCMonth()).toBe(5);
  });
});
