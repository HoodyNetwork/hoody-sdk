// Tabs.term, as the web's:
// - a warned tab (TabItem.warn: computers' Permissions "no access rules") draws the warn mark after its label and has
//   the sentence as its description;
// - `after` shares the strip's row: its cells are taken off the tabs' room, so it is never pushed past the row's end.
import { afterEach, expect, test } from 'bun:test';
import { drawTest, type TestTerm } from '../../term/prim/testing';
import { FocusRoot, Text } from '../../term/prim';
import { getByRole, semanticsOf, type SemRoot } from '../../term/prim/semantics';
import { Tabs } from './Tabs';

let t: TestTerm | null = null;
afterEach(() => { t?.renderer.destroy(); t = null; });
const tree = () => semanticsOf(t!.renderer as unknown as SemRoot);
const WARN = 'Nobody else can reach this computer: it has no access rules.';

test('a warned tab shows the warn mark and is described by the warning; the others are not', async () => {
  const items = [
    { id: 'a', label: 'Overview', content: <Text>body</Text> },
    { id: 'b', label: 'Permissions', warn: WARN, content: <Text>rules</Text> },
  ];
  t = await drawTest(<FocusRoot><Tabs label="Computer" items={items} value="a" onChange={() => {}} /></FocusRoot>, { width: 80, height: 6 });
  const frame = await t.settle();
  expect(frame).toContain('Permissions !');
  expect(getByRole(tree(), 'tab', { name: 'Permissions' }).description).toBe(WARN);
  expect(getByRole(tree(), 'tab', { name: 'Overview' }).description).toBeUndefined();
});

test('after: the strip leaves room for it, so it is drawn whole at the row end', async () => {
  const items = ['One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight'].map((x) => ({ id: x, label: x }));
  t = await drawTest(<FocusRoot><Tabs label="Boards" items={items} value="One" onChange={() => {}} after={<Text>[+ NEWBOARD]</Text>} /></FocusRoot>, { width: 40, height: 4 });
  const frame = await t.settle();
  const strip = frame.split('\n')[0] ?? '';
  expect(strip).toContain('[+ NEWBOARD]');
  // Tabs past the room are counted at the end ("n ›"), not drawn under `after`.
  expect(strip).toMatch(/\d ›/);
});
