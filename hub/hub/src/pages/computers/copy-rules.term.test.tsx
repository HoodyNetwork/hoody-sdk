// Copying a computer in a terminal: the two boxes for the source's firewall rules and network setting are drawn, ticked, with
// their lines, and a box can be cleared with the keyboard (its line then says what the copy is missing).
import { afterEach, expect, test } from 'bun:test';
import { renderPage, type PageSession } from '../../../scripts/term/render';
import { act, queryAllByRole, semanticsOf, type Role, type SemNode } from '../../term/prim/semantics';
import rules from './parts/CopyRules.strings.en.json';
import strings from './strings.en.json';

let s: PageSession | null = null;
afterEach(() => { s?.close(); s = null; });

const tree = (): SemNode[] => { const r = s!.renderer as unknown as { root: never; stdin: never }; return semanticsOf({ root: r.root, stdin: r.stdin }); };
const flat = (ns: SemNode[], out: SemNode[] = []): SemNode[] => { for (const n of ns) { out.push(n); flat(n.children, out); } return out; };
/** Said anywhere on the page, whatever the line breaks. */
const says = (text: string): boolean => flat(tree()).some((n) => `${n.name} ${n.description ?? ''}`.replace(/\s+/g, ' ').includes(text));
async function find(role: Role, name: string | RegExp): Promise<SemNode> {
  let n = queryAllByRole(tree(), role, { name })[0];
  for (let i = 0; i < 8 && !n; i++) { await s!.settle(); n = queryAllByRole(tree(), role, { name })[0]; }
  expect(n, `${role} ${String(name)}`).toBeDefined();
  return n!;
}
async function press(role: Role, name: string | RegExp): Promise<void> {
  act(await find(role, name), 'press');
  await s!.settle();
}
const line = (k: keyof typeof rules) => rules[k].replaceAll('{{name}}', 'atlas');
const box = (k: 'firewall' | 'network') => find('checkbox', rules[k]);

for (const [cols, rows] of [[120, 40], [80, 24]] as const) {
  test(`${cols}x${rows}: Make a copy shows both boxes ticked, and one can be cleared`, async () => {
    // atlas has a network setting here (a block), so both boxes are there.
    s = await renderPage({ page: 'computers', path: '/computers?sel=atlas.00a1', fx: 'netSettingBlocks', cols, rows });
    await s.settle();
    // The detail's own menu (the kit names it "More actions").
    await press('button', 'More actions');
    await press('menuitem', strings['menu.copy']);
    expect((await box('firewall')).states.checked).toBe(true);
    expect((await box('network')).states.checked).toBe(true);
    expect(says(line('firewall.on'))).toBe(true);
    expect(says(line('network.on'))).toBe(true);
    act(await box('firewall'), 'press');
    await s.settle();
    expect((await box('firewall')).states.checked).toBe(false);
    expect(says(line('firewall.off'))).toBe(true);
    expect((await box('network')).states.checked).toBe(true);
    expect(s.failures).toEqual([]);
    expect(s.trapsAt).toEqual([]);
    expect(s.placeholders.rendered).toEqual([]);
  }, 180_000);
}
