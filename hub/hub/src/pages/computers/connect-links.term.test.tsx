// Connect's program links in a terminal: a row says what a press does and shows the program's address on the same line. An
// address longer than the row ends in "…"; it never loses its end without a sign, and never takes a second line.
import { afterEach, expect, test } from 'bun:test';
import { renderPage, type PageSession } from '../../../scripts/term/render';
import { layoutFaults } from '../../term/prim/layoutcheck';

let s: PageSession | null = null;
afterEach(() => { s?.close(); s = null; });

// Tall enough to draw all ten rows: two across at 120 columns, one at 80.
for (const [cols, rows, across] of [[80, 90, 1], [120, 90, 2]] as const) {
  test(`${cols} columns: every program's address is on its row's line and ends in "…"`, async () => {
    s = await renderPage({ page: 'computers', path: '/computers?sel=atlas.00a1&tab=connect', cols, rows });
    await s.settle();
    // A program's address begins with a masked id; the installer's address of SSH access above does not.
    const lines = s.frame.split('\n').filter((l) => /https:\/\/\w+…/.test(l));
    expect(lines).toHaveLength(10 / across);
    for (const line of lines) {
      const addresses = line.match(/https:\/\/\S+/g) ?? [];
      expect(addresses, line).toHaveLength(across);
      // More of the address than its masked ids' own "…", then the row's.
      for (const a of addresses) expect(a, line).toMatch(/^https:\/\/\w+….+…$/);
      // What a press does stays whole beside it ("New tab" in the terminal's own words, term/app/termWords.json).
      expect(line.split('Outside the Hub ⇗')).toHaveLength(across + 1);
    }
    const faults = layoutFaults((s.renderer as never as { root: never }).root, { cols, rows }).map((f) => `${f.kind} ${f.path}: ${f.detail}`).filter((f) => f.includes('rowMain') || f.includes('connect-links'));
    expect(faults).toEqual([]);
    expect(s.failures).toEqual([]);
  }, 180_000);
}
