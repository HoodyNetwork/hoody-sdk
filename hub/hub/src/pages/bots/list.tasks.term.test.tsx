// A Bot whose task waits for the person, in the terminal's Bots list: counted under Need you, and its row says that a task waits,
// not only that tasks are active. And a Bot whose agent does not say when it was last active is not called a new one.
import { afterEach, expect, test } from 'bun:test';
import { renderPage, type PageSession } from '../../../scripts/term/render';
import strings from './strings.en.json';

let s: PageSession | null = null;
afterEach(() => { s?.close(); s = null; });
const ONE = strings['bg.waiting_one'].replace('{{count}}', '1');

for (const [cols, rows] of [[80, 24], [120, 40]] as const) {
  test(`${cols}x${rows}: a task that waits counts under Need you, and the row says so`, async () => {
    s = await renderPage({ page: 'bots', fx: 'tasksWaiting', cols, rows });
    const text = await s.settle();
    const lines = text.split('\n');
    // Ledger is paused at its limit; Chief's task waits.
    const at = lines.findIndex((l) => l.includes(strings['strip.needs']));
    expect(at, 'the count above the list').toBeGreaterThan(-1);
    // The numbers under Bots, Need you, Working now and In chat apps.
    expect(lines[at + 1]).toMatch(/\b23\s+2\s+1\s+3\b/);
    // Chief comes first, with what waits and the button that answers it.
    // Between the mark letter and the name: one space, then the two cells kept for a lock (empty on a Bot that is not locked).
    const chief = lines.findIndex((l) => /\bC {3}Chief\b/.test(l));
    expect(chief, 'the row of Chief').toBeGreaterThan(-1);
    expect(chief, 'Chief above Ledger').toBeLessThan(lines.findIndex((l) => /\bL {3}Ledger\b/.test(l)));
    expect(lines[chief]).toContain(strings['status.waiting']);
    expect(lines[chief]).toContain(strings['row.answer']);
    expect(lines[chief + 1]).toContain(ONE);
    expect(s.failures).toEqual([]);
  }, 180_000);
}

test('120x40: tasks at work, and the agent does not say whether they wait: never "Nothing waiting"', async () => {
  s = await renderPage({ page: 'bots', fx: 'tasksUntold', cols: 120, rows: 40 });
  const lines = (await s.settle()).split('\n');
  const at = lines.findIndex((l) => l.includes(strings['strip.needs']));
  expect(at, 'the count above the list').toBeGreaterThan(-1);
  // Nobody is known to need the person, so the number stays 0; the line under it says what is known. (All Bots but the paused one.)
  expect(lines[at + 1]).toMatch(/\b22\s+0\s/);
  expect(lines[at + 2]).toContain(strings['bg.active_other'].replace('{{count}}', '2'));
  expect(lines.join('\n')).not.toContain(strings['strip.needsNone']);
  expect(s.failures).toEqual([]);
}, 180_000);

test('120x40: no last activity told, so no "first message"', async () => {
  s = await renderPage({ page: 'bots', fx: 'activityUnknown', cols: 120, rows: 40 });
  const text = await s.settle();
  expect(text).toContain('Chief');
  expect(text).not.toContain(strings['now.new']);
  expect(s.failures).toEqual([]);
}, 180_000);
