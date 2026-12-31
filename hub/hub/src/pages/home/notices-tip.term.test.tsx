// The Notifications card on Home without a notice, in the terminal: its tip is read in lines, with its two buttons under it.
import { afterEach, expect, test } from 'bun:test';
import { renderPage, type PageSession } from '../../../scripts/term/render';
import { installTransport, transport } from '../../core/transport';
import { showEveryCard } from './allCards.testing';

let s: PageSession | null = null;
afterEach(() => { s?.close(); s = null; });

/** The account has no notices. */
const noNotices = (): void => {
  const inner = transport();
  installTransport({
    ...inner,
    hoody: (method, url, body, opts, meta) => (method.toUpperCase() === 'GET' && /\/notifications(\?|$)/.test(url)
      ? Promise.resolve({ data: [], pagination: { total: 0, totalPages: 1 } }) : inner.hoody(method, url, body, opts, meta)),
  });
};

for (const cols of [80, 120, 160]) {
  test(`${cols} columns`, async () => {
    s = await renderPage({ page: 'home', cols, rows: 200, afterBoot: async () => { noNotices(); await showEveryCard(); } });
    await s.settle();
    const lines = s.frame.split('\n');
    const to = lines.findIndex((l) => l.includes('How it works') || l.includes('[Set up]'));
    const from = lines.findIndex((l) => l.includes('Notices about'));
    expect(lines[to]).toContain('[Dismiss this tip]');
    expect(from).toBeGreaterThan(-1);
    // The sentence in at most four lines, then the buttons on a line of their own.
    expect(to - from).toBeGreaterThan(0);
    expect(to - from).toBeLessThan(5);
  }, 60_000);
}
