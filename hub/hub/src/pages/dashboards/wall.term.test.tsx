// A dashboard for a screen on a wall (`screen`) hides the Hub's menu in the browser. A terminal has no such menu to hide: the
// dashboard opens like any other. It threw TERM_GLOBAL there (useChromeHidden read `document`), and the page was gone.
// drawn: the page crashed only while a terminal drew it with the Hub's menu around it, which no logic test does
import { afterEach, expect, test } from 'bun:test';
import { renderPage } from '../../../scripts/term/render';

let s: Awaited<ReturnType<typeof renderPage>> | null = null;
afterEach(() => { s?.close(); s = null; });

for (const [cols, rows] of [[80, 24], [120, 40]] as const) {
  test(`a dashboard for a wall opens in a terminal of ${cols} x ${rows}`, async () => {
    s = await renderPage({ page: 'dashboards', path: '/dashboards/room', cols, rows });
    const frame = await s.settle();
    expect(s.traps).toEqual([]);
    expect(s.failures).toEqual([]);
    // The sample with `place: 'screen'` that a terminal's list holds (fixtures.ts `room`): its name and one of its tiles.
    expect(frame).toContain('Team room');
    expect(frame).toContain('Visitors now');
  }, 60_000);
}
