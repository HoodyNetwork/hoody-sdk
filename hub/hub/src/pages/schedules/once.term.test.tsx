// Schedules in the terminal: a timer that runs once says when, then how it ended, and nothing of the times its entry rings at
// (the web's twin: once.test.tsx).
import { afterEach, expect, test } from 'bun:test';
import { renderPage, type PageSession } from '../../../scripts/term/render';
import strings from './strings.en.json';

let s: PageSession | null = null;
afterEach(() => { s?.close(); s = null; });

async function until(ok: (f: string) => boolean, ms = 20_000): Promise<string> {
  const end = performance.now() + ms;
  while (!ok(s!.frame) && performance.now() < end) { await new Promise((r) => setTimeout(r, 250)); await s!.settle(); }
  return s!.frame;
}

const CASES = [
  { what: 'missed', id: 'o3', says: [strings['last.once_missed'], strings['next.over']], switch: false },
  { what: 'done', id: 'o2', says: [strings['last.once_done'], strings['next.over']], switch: false },
  { what: 'cut off', id: 'o4', says: [strings['last.once_cut'], strings['next.over']], switch: false },
  { what: 'still to come', id: 'o1', says: ['Once, '], switch: true },
] as const;

test('a command: no Change of the time zone, as the terminal has no Settings of a computer to do it in', async () => {
  s = await renderPage({ page: 'schedules', path: '/schedules?sel=cron%3Auser%2Fa3', cols: 120, rows: 60, settleMs: 3000 });
  const f = await until((x) => x.includes(strings['detail.history']));
  expect(f).toContain(strings['detail.history']);
  expect(f).not.toMatch(new RegExp(`\\b${strings['d.zoneChange']}\\b`));
}, 180_000);

for (const [cols, rows] of [[80, 24], [120, 40]] as const) {
  for (const c of CASES) {
    test(`${cols}x${rows}: ${c.what}`, async () => {
      s = await renderPage({ page: 'schedules', fx: 'once-timers', path: `/schedules?sel=timer%3Auser%2F${c.id}`, cols, rows, settleMs: 3000 });
      const f = await until((x) => c.says.every((w) => x.includes(w)));
      for (const w of c.says) expect(f).toContain(w);
      expect(f.includes(strings['fact.enabled']), f).toBe(c.switch);
      expect(f).not.toContain('0,15,30,45');
      expect(f).not.toContain(strings['detail.history']);
      expect(s.failures).toEqual([]);
      expect(f).not.toContain('could not be drawn');
    }, 180_000);
  }
}
