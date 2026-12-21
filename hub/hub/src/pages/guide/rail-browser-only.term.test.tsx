// The Guide's section rail in a terminal: its web-only scroll keeping (parts/SectionNav.tsx, a ResizeObserver and the
// rail's computed padding, behind hostEnv().browserPage) touches no browser global here. Without the guard the page did
// not draw at all ("This page could not be drawn", TERM_GLOBAL in SectionNav); a strict-global trap also fails the test.
import { afterEach, expect, test } from 'bun:test';
import { renderPage, type PageSession } from '../../../scripts/term/render';

let s: PageSession | null = null;
afterEach(() => { s?.close(); s = null; });

for (const [cols, rows] of [[80, 24], [120, 40], [200, 50]] as const) {
  test(`${cols}x${rows}: the Guide draws, its index with it`, async () => {
    s = await renderPage({ page: 'guide', cols, rows });
    const frame = await s.settle();
    expect(frame).not.toContain('could not be drawn');
    expect(frame).not.toContain('TERM_GLOBAL');
    expect(frame).toContain('Ask your agent');
  }, 180_000);
}
