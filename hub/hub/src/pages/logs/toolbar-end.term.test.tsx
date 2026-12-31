// Logs on a wide terminal: Live, Refresh and ⋯ end the heading line of "Every line", as on the web. The line's rule runs
// to the card's corner, so the group stands right before it, not somewhere in the middle of a wide line.
import { afterEach, expect, test } from 'bun:test';
import { renderPage, type PageSession } from '../../../scripts/term/render';

let s: PageSession | null = null;
afterEach(() => { s?.close(); s = null; });

for (const [cols, rows] of [[160, 60], [240, 67], [320, 90]] as const) {
  test(`${cols}x${rows}: the Live / Refresh group ends the row`, async () => {
    s = await renderPage({ page: 'logs', cols, rows });
    await s.settle();
    const lines = (await s.settle()).split('\n');
    const bar = lines.find((l) => l.includes('[Refresh]')) ?? '';
    expect(bar).toMatch(/Live +\[Refresh\] +\[⋯\] ?[─┐ ]{0,6}[█▀▄░]?\s*$/u);
    expect(s.failures).toEqual([]);
  }, 180_000);
}
