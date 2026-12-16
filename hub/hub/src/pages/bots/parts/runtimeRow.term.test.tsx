// A Bot's Activity draws the update message across the full row below its heading.
import { afterEach, expect, test } from 'bun:test';
import { renderPage, type PageSession } from '../../../../scripts/term/render';

const TEXT = 'Task "Read deploy log" started on atlas.';
let s: PageSession | null = null;
afterEach(() => { s?.close(); s = null; });

for (const [cols, rows] of [[120, 40], [80, 24], [200, 50]] as const) {
  test(`${cols}x${rows}: the runtime row's text is one whole line`, async () => {
    s = await renderPage({ page: 'bots', cols, rows });
    await s.settle();
    await s.keys.press('enter');
    let f = await s.settle();
    // Bring the row on screen: Load older is above it; the log opens at its end, the row is a few rows up.
    const input = (s.renderer as unknown as { stdin: { emit(event: 'data', data: Buffer): void } }).stdin;
    const wheel = Buffer.from(`\x1b[<64;${Math.floor(cols / 2)};${Math.floor(rows / 2)}M`);
    for (let i = 0; i < 16 && !(f.includes('Update') && f.includes(TEXT)); i++) { input.emit('data', wheel); f = await s.settle(); }
    expect(f).toContain('Update');
    expect(f).toContain(TEXT);
    expect(s.trapsAt).toEqual([]);
  }, 240_000);
}
