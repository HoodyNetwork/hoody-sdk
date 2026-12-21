// Schedules, a failed schedule's last-result line and its History: the line gives the failed run's time as History's
// row for that run does (the schedule's clock and zone), never a relative time of its own ("19 days ago" over a
// History that says "Today 16:53" for the same run).
import { afterEach, expect, test } from 'bun:test';
import { renderPage, type PageSession } from '../../../scripts/term/render';

let s: PageSession | null = null;
afterEach(() => { s?.close(); s = null; });

async function until(ok: (f: string) => boolean, ms = 20_000): Promise<string> {
  const end = performance.now() + ms;
  while (!ok(s!.frame) && performance.now() < end) { await new Promise((r) => setTimeout(r, 250)); await s!.settle(); }
  return s!.frame;
}

test('120x40: the failed-run line and History name the same time for the newest failed run', async () => {
  s = await renderPage({ page: 'schedules', path: '/schedules?sel=cron%3Auser%2Fa3', cols: 120, rows: 40, settleMs: 3000 });
  const f = await until((x) => x.includes('See output') && /▸ \S/.test(x));
  const lines = f.split('\n');
  const line = lines.find((l) => l.includes('See output'));
  // The first History row: its time is the text between the toggle and the result.
  const first = lines.find((l) => /▸ /.test(l));
  expect(line, f).toBeDefined();
  expect(first, f).toBeDefined();
  const time = /▸ (.+?)\s{2,}/.exec(first!)?.[1]?.trim();
  expect(time, f).toBeTruthy();
  expect(line).toContain(time!);
  expect(s.failures).toEqual([]);
  expect(f).not.toContain('could not be drawn');
}, 180_000);
