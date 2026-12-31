// The terminal's Bots list comes to rest at every width. One more Bot in view brought the page's scrollbar, whose cell made a Bot's
// words take a line more, and that Bot went out of view again: the page drew itself without end (term/prim/Scroll.ts BAR_TURNS).
import { afterEach, expect, test } from 'bun:test';
import { renderPage, type PageSession } from '../../../scripts/term/render';

let s: PageSession | null = null;
afterEach(() => { s?.close(); s = null; });

for (const fx of ['colours', 'agentSignInEnded', 'manyQueued'] as const) {
  test(`120x40, ${fx}: the list rests, with whole Bots and its pager in view`, async () => {
    s = await renderPage({ page: 'bots', fx, cols: 120, rows: 40 });
    expect(s.settled, s.pendingText).toBe(true);
    expect(s.frame).toContain('Chief');
    expect(s.frame).toContain('of 23');
    expect(s.failures).toEqual([]);
  }, 180_000);
}

for (const [fx, rows] of [['colours', 40], ['manyQueued', 30], ['idle', 36]] as const) {
  test(`${fx}, ${rows} rows: rests at every width from 78 to 140`, async () => {
    s = await renderPage({ page: 'bots', fx, cols: 78, rows });
    const restless: string[] = s.settled ? [] : ['78'];
    for (let cols = 79; cols <= 140; cols++) {
      await s.resize(cols, rows);
      if (!s.settled) restless.push(String(cols));
    }
    expect(restless).toEqual([]);
  }, 900_000);
}
