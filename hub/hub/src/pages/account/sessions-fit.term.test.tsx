// The ended sessions at 80 columns: the columns that stay keep their words whole (the time it ended, the address and
// country); a lower-priority column never takes the cells that would cut them.
import { afterEach, expect, test } from 'bun:test';
import { renderPage, type PageSession } from '../../../scripts/term/render';

let s: PageSession | null = null;
afterEach(() => { s?.close(); s = null; });

test('ended sessions at 80x24: what stays is whole', async () => {
  s = await renderPage({ page: 'account', cols: 80, rows: 70, path: '/account?state=ended&section=sessions' });
  const f = s.frame;
  const row = f.split('\n').find((l) => l.includes('Firefox on Linux'))!;
  expect(row).not.toContain('…');
  // It ended 20 full days and some hours before the terminal's fixed clock (scripts/term/clock.ts).
  expect(row).toContain('20 days ago  198.51.100.7 · DE');
}, 180_000);
