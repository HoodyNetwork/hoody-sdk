// The Schedules page on its fixtures, as the terminal draws it: behaviour here; the frames of every fixture state at
// both sizes are page goldens (src/pages/schedules/term-golden, written by `bun scripts/term/check.ts --page schedules`
// on a frozen clock). The two frames below pin the three layout symptoms (cells running together, stacked header).
import { afterAll, afterEach, expect, test } from 'bun:test';
import { renderPage, type PageSession } from '../../../scripts/term/render';

// One mount per process at a time (TERM_SESSION_ACTIVE): each test closes its session before the next opens one.
const sessions: PageSession[] = [];
const closeAll = (): void => { for (const s of sessions.splice(0)) s.close(); };
afterEach(closeAll);
afterAll(closeAll);

/** The table's lines: from its header on, without the shell's sidebar. The stored frames of this page are its own goldens
 *  on a frozen clock; here the clock runs, and the rows are sorted by their next run, so another minute is another order. */
function tableOf(frame: string): { head: string; rows: string[] } {
  const lines = frame.split('\n').map((l) => { const c = l.indexOf('│'); return (c >= 0 && c < 30 ? l.slice(c + 1) : l).trimEnd(); });
  const y = lines.findIndex((l) => /Next run ↑\s+Name\s+.*Last result/.test(l));
  expect(y, frame).toBeGreaterThan(0);
  return { head: lines[y]!, rows: lines.slice(y + 1).filter((l) => /[✓✗·!] (Worked|Failed|Ran|Skipped|Not run yet|No results)/.test(l)) };
}

/** One header line, and every row's cells under it: the name and the result start in their header's columns. */
function whole(frame: string): string[] {
  const { head, rows } = tableOf(frame);
  const name = head.indexOf('Name'), result = head.indexOf('Last result');
  expect(rows.length, frame).toBeGreaterThan(8);
  for (const r of rows) {
    // A blank cell before each column: no two cells run together (a name's warning mark stands in the name's own column).
    expect(r.slice(name - 2, name), r).toBe('  ');
    expect(r.slice(name).trim(), r).not.toBe('');
    expect(r[result - 1], r).toBe(' ');
    expect(r.slice(result), r).toMatch(/^[✓✗·!] (Worked|Failed|Ran|Skipped|Not run yet|No results)/);
  }
  return rows;
}

test('schedules at 120x40: the real table inside the shell, no stand-in drawn', async () => {
  const s = await renderPage({ page: 'schedules', cols: 120, rows: 40 });
  sessions.push(s);
  expect(s.failures).toEqual([]);
  expect(s.placeholders.rendered).toEqual([]);
  expect(s.frame).toContain('ping-api');
  const rows = whole(s.frame);
  expect(rows).toHaveLength(15);
  // Wide enough for the switch of each schedule.
  expect(rows.some((r) => r.includes('[■ on ]')), s.frame).toBe(true);
}, 60_000);

test('schedules at 80x24: no sidebar, fewer columns', async () => {
  const s = await renderPage({ page: 'schedules', cols: 80, rows: 24 });
  sessions.push(s);
  expect(s.failures).toEqual([]);
  expect(s.frame).not.toContain('AI & Bots');
  const rows = whole(s.frame);
  expect(rows.some((r) => r.includes('[■ on ]')), s.frame).toBe(false);
}, 60_000);

// With the shell's sidebar a 120-column body has room for one pane: the detail takes the list's place under the back
// row ("‹ Schedules  Esc"), which is its only way back. Close details belongs to a pane drawn beside the list.
test('Down, Enter opens the detail in place of the list; Esc brings the list back', async () => {
  const s = await renderPage({ page: 'schedules', cols: 120, rows: 40 });
  sessions.push(s);
  await s.keys.press('down');
  await s.keys.press('enter');
  expect(s.frame).toContain('‹ Schedules  Esc');
  // Edit at its foot; Run now is in the menu beside its name.
  expect(s.frame).toContain('[Edit]');
  expect(s.frame).not.toContain('[Close details]');
  expect(s.failures).toEqual([]);
  await s.keys.press('escape');
  expect(s.frame).not.toContain('‹ Schedules  Esc');
  expect(s.frame).not.toContain('[Edit]');
  expect(s.frame).toContain('ping-api');
}, 60_000);
