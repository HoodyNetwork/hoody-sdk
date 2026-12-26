// Refresh in the terminal's Referrals header, before the first earning too: the empty Monthly table draws no toolbar to
// hold it (the web's: refresh.test.tsx). A press reads the program once more.
import { afterEach, expect, test } from 'bun:test';
import { renderPage, type PageSession } from '../../../scripts/term/render';
import { act, queryAllByRole, semanticsOf, type SemNode } from '../../term/prim/semantics';
import strings from './strings.en.json';

let s: PageSession | null = null;
afterEach(() => { s?.close(); s = null; });
const refreshes = (): SemNode[] => {
  const r = s!.renderer as unknown as { root: never; stdin: never };
  return queryAllByRole(semanticsOf({ root: r.root, stdin: r.stdin }), 'button', { name: strings.refresh });
};

for (const [cols, rows] of [[120, 40], [80, 24]] as const) {
  test(`${cols}x${rows}: no earnings yet, one Refresh in the header reads the program again`, async () => {
    let reads = 0;
    s = await renderPage({
      page: 'referrals',
      fx: 'noMonthly',
      cols,
      rows,
      wrapHoody: (inner) => async (method, url, body, opts, meta) => {
        if (method.toUpperCase() === 'GET' && /\/referrals\/me$/.test(url.split('?')[0]!)) reads++;
        return inner(method, url, body, opts, meta);
      },
    });
    await s.settle();
    expect(refreshes()).toHaveLength(1);
    const before = reads;
    expect(before).toBeGreaterThan(0);
    act(refreshes()[0]!, 'press');
    await s.settle();
    expect(reads).toBe(before + 1);
    expect(s.failures).toEqual([]);
    expect(s.trapsAt).toEqual([]);
  }, 240_000);
}
