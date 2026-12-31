// The cards other pages give Home list their rows with the kit's WidgetRow. A row takes a second line when the card
// gets narrower; the control that has the focus in that row keeps it across the change (it was mounted again, so the
// focus was dropped and Enter pressed nothing).
//
// | # | Card | Control | One line at | Two lines at |
// |---|---|---|---|---|
// | 1 | Bots | the row's Review action | 100 columns | 110 columns (the cards stand side by side; the row stays on one line and keeps focus) |
// | 2 | Notifications | the row's link | 120 columns | 110 columns |
// | 3 | Billing | the server's link | 130 columns | 110 columns (concise pill stays on one line and keeps focus) |
import { afterEach, expect, test } from 'bun:test';
import { renderPage, type PageSession } from '../../../scripts/term/render';
import { focusedNode, semanticsOf, type SemNode } from '../../term/prim/semantics';
import { showEveryCard } from './allCards.testing';

let s: PageSession | null = null;
afterEach(() => { s?.close(); s = null; });

const tree = (): SemNode[] => { const r = s!.renderer as unknown as { root: never; stdin: never }; return semanticsOf({ root: r.root, stdin: r.stdin }); };
const focused = (): SemNode | undefined => focusedNode(tree()) ?? undefined;
/** The row's lines: the line that names it and the one under it, without the cards beside it. */
const rowAt = (words: string): { first: string; second: string } => {
  const lines = s!.frame.split('\n');
  const y = lines.findIndex((l) => l.includes(words));
  expect(y, words).toBeGreaterThan(-1);
  const x = lines[y]!.indexOf(words);
  const end = (l: string): number => { const e = l.slice(x).search(/[│┃║]/); return e < 0 ? l.length : x + e; };
  return { first: lines[y]!.slice(x, end(lines[y]!)), second: (lines[y + 1] ?? '').slice(x, end(lines[y + 1] ?? '')) };
};

for (const c of [
  { card: 'Bots', role: 'button', name: 'Review', row: 'Chief · atlas', phrase: 'Needs you', one: 100, two: 110, wraps: false },
  { card: 'Notifications', role: 'link', name: 'Notice about one of your servers', row: 'Notice about one of your servers', phrase: '1 hour ago', one: 120, two: 110, wraps: true },
  { card: 'Billing', role: 'link', name: 'Bright Lynx', row: 'Bright Lynx  ', phrase: 'On hold', one: 130, two: 110, wraps: false },
] as const) {
  test(`${c.card}: the focused ${c.role} of a row keeps the focus when the row ${c.wraps ? 'takes a second line' : 'resizes'}`, async () => {
    s = await renderPage({ page: 'home', cols: c.one, rows: 90, afterBoot: showEveryCard });
    await s.settle();
    for (let i = 0; i < 200 && !(focused()?.role === c.role && focused()?.name === c.name); i++) await s.keys.press('tab');
    expect(focused()?.name).toBe(c.name);
    // One line: the phrase stands beside the name.
    expect(rowAt(c.row).first).toContain(c.phrase);
    await s.resize(c.two, 90);
    await s.settle();
    if (c.wraps) {
      // Two lines: the phrase moved under it.
      expect(rowAt(c.row).first).not.toContain(c.phrase);
      expect(rowAt(c.row).second).toContain(c.phrase);
    } else {
      expect(rowAt(c.row).first).toContain(c.phrase);
    }
    expect(focused()?.role).toBe(c.role);
    expect(focused()?.name).toBe(c.name);
    // And back.
    await s.resize(c.one, 90);
    await s.settle();
    expect(rowAt(c.row).first).toContain(c.phrase);
    expect(focused()?.name).toBe(c.name);
    expect(s.failures).toEqual([]);
  }, 240_000);
}
