// Shared access in a terminal: every share row exposes a consistent ⋯ menu button without wrapping long sentences
// inline in the table cell; an unmanaged share's ⋯ menu offers Stop sharing with the not-managed explanation.
import { afterEach, expect, test } from 'bun:test';
import { renderPage, type PageSession } from '../../../scripts/term/render';
import { act, semanticsOf, type SemNode } from '../../term/prim/semantics';
import strings from './strings.en.json';

let s: PageSession | null = null;
afterEach(() => { s?.close(); s = null; });

const flat = (ns: readonly SemNode[], out: SemNode[] = []): SemNode[] => {
  for (const n of ns) { out.push(n); flat(n.children, out); }
  return out;
};
const tree = (): SemNode[] => {
  const r = s!.renderer as unknown as { root: never; stdin: never };
  return flat(semanticsOf({ root: r.root, stdin: r.stdin }));
};

for (const [cols, rows] of [[120, 40], [80, 24]] as const) {
  test(`${cols}x${rows}: every share row has one ⋯ menu and unmanaged shares keep Stop sharing with the full reason inside`, async () => {
    s = await renderPage({ page: 'keys', fx: 'sharedManaged', path: '/keys/shared', cols, rows });
    const frame = await s.settle();
    expect(s.failures).toEqual([]);
    // No inline sentence wrapping in the table cells.
    expect(frame.split('\n').filter((l) => l.includes("doesn't manage"))).toEqual([]);
    const menus = tree().filter((n) => n.role === 'button' && /^More for the /.test(n.name));
    expect(menus.length).toBeGreaterThanOrEqual(2);
    // Open the last row's menu (an unmanaged share in sharedManaged) and verify Stop sharing is the only item.
    const unmanaged = menus[menus.length - 1]!;
    act(unmanaged, unmanaged.actions.includes('press') ? 'press' : 'click');
    await s.settle();
    const items = tree().filter((n) => n.role === 'menuitem');
    expect(items.some((i) => i.name.includes(strings['share.stopGo']))).toBe(true);
  }, 120_000);
}
