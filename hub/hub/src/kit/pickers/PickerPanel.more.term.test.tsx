// PickerPanel in the terminal over the first part of a longer list (`more`), as on the web (PickerPanel.more.test.tsx): the line
// that the rest is loading, "so far" instead of "no match", the missing rest with Try again, and only the first rows drawn.
import { afterEach, expect, test } from 'bun:test';
import { drawTest, type TestTerm } from '../../term/prim/testing';
import { FocusRoot } from '../../term/prim';
import { PickerPanel, type ListMore, type PickerItem } from './PickerPanel';

let t: TestTerm | null = null;
afterEach(() => { t?.renderer.destroy(); t = null; });

const many = (n: number): PickerItem[] => Array.from({ length: n }, (_, i) => ({ id: `p${i}`, label: `project-${i}` }));
const draw = async (items: PickerItem[], more?: ListMore) => {
  t = await drawTest(<FocusRoot><PickerPanel label="Project" mode="single" value={[]} onChange={() => {}} searchable maxRows={5} items={items} more={more} /></FocusRoot>, { width: 90, height: 20 });
  return t.settle();
};
const search = async (words: string) => { t!.mockInput.pressTab(); await t!.settle(); await t!.mockInput.typeText(words); return t!.settle(); };

test('while the rest loads: a line says so, and a search without a match says "so far"', async () => {
  const screen = await draw(many(3), { state: 'loading' });
  expect(screen).toContain('Still loading the rest');
  expect(screen).toContain('project-2');
  const after = await search('zebra');
  expect(after).toContain('No match for "zebra" so far. The rest is still loading.');
});

test('the rest failed to load: the rows stay, with the failure and Try again', async () => {
  const screen = await draw(many(3), { state: 'missing', error: { kind: 'unavailable', status: 500 }, onRetry: () => {} });
  expect(screen).toContain("The rest of the list didn't load.");
  expect(screen).toContain('Try again');
  expect(screen).toContain('project-0');
});

test('thousands of rows: the line under them says how to find the others, and a search reaches the last', async () => {
  const screen = await draw(many(1572));
  expect(screen).toContain('The first 200 are shown. Search to find the others.');
  const after = await search('1571');
  expect(after).toContain('project-1571');
  expect(after).not.toContain('Search to find the others');
});
