// A folded tab strip (more tabs than its row holds) keeps the keys' focus on the tab they move to, also one that was
// out of view until the strip folded around it; "n ›" and "‹ n" open the nearest tab out of view on their side.
import { expect, test } from 'bun:test';
import { useState } from 'react';
import { drawTest } from '../../term/prim/testing';
import { Box, FocusRoot } from '../../term/prim';
import { act, focusedNode, queryAllByRole, semanticsOf, type SemNode } from '../../term/prim/semantics';
import { TabStrip } from './termTabs';

const items = ['Overview', 'Programs', 'Terminal', 'Network', 'Backups', 'Storage'].map((label) => ({ id: label.toLowerCase(), label }));
function Strip() {
  const [v, setV] = useState('overview');
  return <Box width={40} dir="column"><TabStrip items={items} value={v} onChange={setV} label="Sections" /></Box>;
}
const draw = () => drawTest(<FocusRoot><Strip /></FocusRoot>, { width: 40, height: 4 });
const selected = (ns: SemNode[]): string[] => ns.flatMap((n) => [...(n.role === 'tab' && n.states.selected ? [n.name] : []), ...selected(n.children)]);

test('End and Left on a folded strip: the focus is on the tab they open', async () => {
  const t = await draw();
  try {
    let f = await t.settle();
    expect(f).toContain('›'); // folded: the last tabs are out of view
    const tree = () => semanticsOf(t.renderer as never);
    act(queryAllByRole(tree(), 'tab', { name: 'Overview' })[0]!, 'focus');
    await t.settle();
    t.mockInput.pressKey('END'); f = await t.settle();
    expect(selected(tree())).toEqual(['Storage']);
    expect(focusedNode(tree())?.name).toBe('Storage');
    t.mockInput.pressArrow('left'); f = await t.settle();
    expect(selected(tree())).toEqual(['Backups']);
    expect(focusedNode(tree())?.name).toBe('Backups');
  } finally { t.renderer.destroy(); }
});

test('a click on "n ›" opens the nearest tab out of view on the right, "‹ n" the nearest on the left', async () => {
  const t = await draw();
  try {
    let f = await t.settle();
    const tree = () => semanticsOf(t.renderer as never);
    const at = (re: RegExp) => { const lines = f.split('\n'); const y = lines.findIndex((l) => re.test(l)); return { x: lines[y]!.search(re), y }; };
    const shownBefore = selected(tree());
    expect(shownBefore).toEqual(['Overview']);
    const right = at(/\d ›/);
    const hiddenRight = items.find((x) => !f.split('\n')[0]!.includes(x.label))!;
    await t.mockMouse.click(right.x, right.y); f = await t.settle();
    expect(selected(tree())).toEqual([hiddenRight.label]);
    const left = at(/‹ \d/);
    expect(left.y).toBeGreaterThanOrEqual(0);
    const row = f.split('\n')[0]!;
    const hiddenLeft = [...items].reverse().find((x) => !row.includes(x.label) && items.indexOf(x) < items.findIndex((y) => y.label === hiddenRight.label))!;
    await t.mockMouse.click(left.x, left.y); f = await t.settle();
    expect(selected(tree())).toEqual([hiddenLeft.label]);
  } finally { t.renderer.destroy(); }
});
