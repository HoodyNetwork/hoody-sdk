// A dashboard for a screen on a wall (`screen`) hides the Hub's menu in the browser. A terminal has no such menu to hide: the
// dashboard opens like any other. It threw TERM_GLOBAL there (useChromeHidden read `document`), and the page was gone.
// drawn: the page crashed only while a terminal drew it with the Hub's menu around it, which no logic test does
import { afterEach, expect, test } from 'bun:test';
import { renderPage } from '../../../scripts/term/render';

let s: Awaited<ReturnType<typeof renderPage>> | null = null;
afterEach(() => { s?.close(); s = null; });

for (const [cols, rows] of [[80, 24], [120, 40]] as const) {
  test(`a dashboard for a wall opens in a terminal of ${cols} x ${rows}`, async () => {
    s = await renderPage({ page: 'dashboards', path: '/dashboards/wall', cols, rows });
    const frame = await s.settle();
    expect(s.traps).toEqual([]);
    expect(s.failures).toEqual([]);
    expect(frame).toContain('Shop wall');
    expect(frame).toContain('Orders today');
  }, 60_000);
}
