// Schedules in the terminal: a daily timer whose cron line names two hours shows its one, and no next run where nobody told it
// (the web's twin: timerSays.page.test.tsx).
// drawn: the terminal draws the list and the detail with its own cells, so what stands there is known only from its frame
import { afterEach, expect, test } from 'bun:test';
import { renderPage, type PageSession } from '../../../scripts/term/render';
import strings from './strings.en.json';

let s: PageSession | null = null;
afterEach(() => { s?.close(); s = null; });

async function opened(id: string, ok: (f: string) => boolean): Promise<string> {
  s = await renderPage({ page: 'schedules', fx: 'daily-timers', path: `/schedules?sel=timer%3Auser%2F${id}`, cols: 120, rows: 60, settleMs: 3000 });
  const end = performance.now() + 20_000;
  while (!ok(s.frame) && performance.now() < end) { await new Promise((r) => setTimeout(r, 20)); await s.settle(); }
  return s.frame;
}

test('told by the agent: one time a day', async () => {
  const f = await opened('p1', (x) => /Every day at \d\d:\d\d/.test(x));
  expect(f).toMatch(/Every day at \d\d:\d\d/);
  expect(f).not.toMatch(/\d\d:\d\d and \d\d:\d\d/);
  expect(s!.failures).toEqual([]);
}, 180_000);

test('told by nobody: it does not name a next run', async () => {
  const f = await opened('p2', (x) => x.includes(strings['next.unknown']));
  expect(f).toContain(strings['next.unknown']);
  expect(f).not.toMatch(/\d\d:\d\d and \d\d:\d\d/);
  expect(s!.failures).toEqual([]);
}, 180_000);
