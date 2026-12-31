// The row of words over a list (Kinds.tsx: Needs you, To do, Done) is one line in the terminal. As a box that scrolls sideways it took all
// the height, and To-dos, Skills and Memory looked empty: their lists stood a page further down.
import { afterEach, expect, test } from 'bun:test';
import { renderPage, type PageSession } from '../../../../scripts/term/render';

let s: PageSession | null = null;
afterEach(() => { s?.close(); s = null; });

for (const [path, row, first] of [
  ['/ai/auto/todos', /Needs you +\d+ +To do +\d+/, 'Decide the release date'],
  ['/ai/knowledge/skills', /All +\d+ +Needs you +\d+/, 'release-notes'],
  ['/ai/knowledge/memory', /\bAll +\d+ +my-app +\d+ +General +\d+/, 'things remembered'],
] as const) {
  test(`${path} at 120x40: the row of words, and the list right under it on the first screen`, async () => {
    s = await renderPage({ page: 'ai', path, cols: 120, rows: 40, settleMs: 3000 });
    for (const end = performance.now() + 20_000; !s.frame.includes(first) && performance.now() < end;) { await new Promise((r) => setTimeout(r, 250)); await s.settle(); }
    expect(s.frame).toMatch(row);
    expect(s.frame).toContain(first);
    expect(s.failures).toEqual([]);
  }, 120_000);
}
