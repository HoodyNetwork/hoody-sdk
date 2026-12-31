// A terminal draws a workflow's row, not its card: while one runs, Stop run stands in the row and Run waits in its menu.
import { afterEach, expect, test } from 'bun:test';
import { renderPage, type PageSession } from '../../../../../scripts/term/render';
import runs from './Runs.strings.en.json';

let s: PageSession | null = null;
afterEach(() => { s?.close(); s = null; });

test('/ai/auto/workflows at 120x40: a running workflow offers Stop run', async () => {
  s = await renderPage({ page: 'ai', path: '/ai/auto/workflows', cols: 120, rows: 40, settleMs: 3000 });
  for (const end = performance.now() + 20_000; !s.frame.includes(runs['act.cancel']) && performance.now() < end;) { await new Promise((r) => setTimeout(r, 250)); await s.settle(); }
  expect(s.frame).toContain(runs['act.cancel']);
  expect(s.failures).toEqual([]);
}, 120_000);
