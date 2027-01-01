// New chat's hero: the header and the composer box start on one column, as on the web, where NewChat sits the kit
// composer flush in its column. The terminal kept the composer's own dock inset (Composer.term padX), so the box began
// one cell right of the header (at 240x67). NewChat passes the composer's `flush`.
import { afterEach, expect, test } from 'bun:test';
import { renderPage, type PageSession } from '../../../../scripts/term/render';

let s: PageSession | null = null;
afterEach(() => { s?.close(); s = null; });

const colOf = (frame: string, re: RegExp): number => {
  const line = frame.split('\n').find((l) => re.test(l));
  expect(line ?? `(no line matching ${re})`).toMatch(re);
  return line!.search(re);
};

// The list and the hero side by side. At 240 and 200 the page is wider than the box's own widest width (it stood in the middle there), at
// 160 it is narrower.
for (const [cols, rows] of [[240, 67], [200, 50], [160, 45]] as const) {
  test(`${cols}x${rows}: the header, the composer box and its action row start on one column`, async () => {
    s = await renderPage({ page: 'ai', path: '/ai/new?kind=agent', cols, rows });
    const frame = await s.settle();
    const title = colOf(frame, /What should we do\?/);
    expect(colOf(frame, /┌─+/)).toBe(title);
    expect(colOf(frame, /\[\+ Attach/)).toBe(title);
    expect(s.failures).toEqual([]);
    expect(s.trapsAt).toEqual([]);
  }, 240_000);
}
