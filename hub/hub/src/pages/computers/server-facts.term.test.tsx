// A computer's Overview in the terminal, Where it runs: the server's name is whole, and its plan and size stand under it. In
// one row that does not wrap, the plan cut the name ("Swift Ott…") and ran out of the card.
import { afterEach, expect, test } from 'bun:test';
import { renderPage, type PageSession } from '../../../scripts/term/render';
import { layoutFaults } from '../../term/prim/layoutcheck';

let s: PageSession | null = null;
afterEach(() => { s?.close(); s = null; });

for (const [cols, rows] of [[80, 90], [120, 60]] as const) {
  test(`${cols} columns: the server's name is whole, its plan under it, nothing past its box`, async () => {
    s = await renderPage({ page: 'computers', path: '/computers?sel=atlas.00a1', cols, rows });
    const lines = (await s.settle()).split('\n');
    const at = lines.findIndex((l) => /\bServer +SG Swift Otter(?: |$)/.test(l));
    expect(at, s.frame).toBeGreaterThan(-1);
    expect(lines[at]).not.toContain('Large plan');
    expect(lines[at + 1]).toContain('Large plan');
    expect(layoutFaults(s.renderer.root as never, { cols, rows }).filter((f) => f.kind === 'cut' || f.kind === 'overdraw')).toEqual([]);
    expect(s.failures).toEqual([]);
  }, 240_000);
}
