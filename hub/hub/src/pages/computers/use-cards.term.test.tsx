// Computers Overview "Open on <computer>" in a terminal: each program row renders its full actions row
// ("⧉ copy [QR] [Put Terminal on Board]") cleanly at narrow, medium and wide terminal widths without layout faults.
import { afterEach, expect, test } from 'bun:test';
import { renderPage, type PageSession } from '../../../scripts/term/render';
import { layoutFaults } from '../../term/prim/layoutcheck';

let s: PageSession | null = null;
afterEach(() => { s?.close(); s = null; });

for (const [cols, rows] of [[80, 48], [120, 40], [240, 67]] as const) {
  test(`${cols}x${rows}: Open on atlas renders every program row and actions whole`, async () => {
    s = await renderPage({ page: 'computers', path: '/computers?sel=atlas.00a1', cols, rows });
    const frame = await s.settle();
    const lines = frame.split('\n');
    const first = lines.find((l) => l.includes('[Put Terminal on Board]') && l.includes('⧉ copy [QR]')) ?? '';
    expect(first).toContain('⧉ copy [QR] [Put Terminal on Board]');
    const faults = layoutFaults((s.renderer as never as { root: never }).root, { cols, rows }).map((f) => `${f.kind} ${f.path}`).filter((f) => /rowActions|PressRow/.test(f));
    expect(faults).toEqual([]);
    expect(s.failures).toEqual([]);
  }, 180_000);
}
