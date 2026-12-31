// Notifications' inbox gives a notice's sentence room: in the feed it has the row's whole width under the title and
// wraps onto the lines it needs, never cut after two or three words (as it was in a 19-cell column beside Kind).
import { afterEach, expect, test } from 'bun:test';
import { renderPage, type PageSession } from '../../../scripts/term/render';

let s: PageSession | null = null;
afterEach(() => { s?.close(); s = null; });

test('at 120x40 a sentence reads whole under its title, wrapped and never cut', async () => {
  s = await renderPage({ page: 'notifications', fx: 'many', cols: 120, rows: 40 });
  const screen = await s.settle();
  // The page's pane (right of the sidebar's rule), its scrollbar and marks dropped, as one run of words.
  const flat = screen.split('\n').map((l) => (l.split('│').pop() ?? '').replace(/[█░▌]/g, ' ')).join(' ').replace(/\s+/g, ' ');
  expect(flat).toContain('atlas stopped after running out of memory. Start it again from Computers, or open the logs to see what happened.');
  expect(flat).toContain('Your rental of cedar ends on Oct 26. Extend it from Market to keep your computers running.');
  // The first line of a sentence is longer than the 28 cells a phrase needs.
  const first = screen.split('\n').find((l) => l.includes('atlas stopped after running out of memory'));
  expect(first).toBeDefined();
  expect(first!.slice(first!.indexOf('atlas stopped after')).replace(/[█░ ]+$/, '').length).toBeGreaterThanOrEqual(28);
  expect(s.trapsAt).toEqual([]);
  expect(s.failures).toEqual([]);
}, 240_000);

test('at 80 columns every title shows whole', async () => {
  // 29 rows: the chats that wait and the list's controls stand above the list, and the fifth notice (the longest title)
  // starts on its 13th line.
  s = await renderPage({ page: 'notifications', fx: 'many', cols: 80, rows: 29 });
  const screen = await s.settle();
  expect(screen).toContain('Storage share granite expires tomorrow');
  expect(screen).toContain('Server proud-koala rental ends in 3 days');
  expect(s.trapsAt).toEqual([]);
  expect(s.failures).toEqual([]);
}, 240_000);
