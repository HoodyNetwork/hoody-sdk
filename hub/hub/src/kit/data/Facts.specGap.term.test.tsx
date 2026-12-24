// Facts layout="spec" in the terminal: one row a fact, its labels in one column and its values in the next. A rule under
// every fact (the web's) took a row of its own, so eight facts were sixteen rows and the last ones fell off the screen.
// A value as long as the row never touches its label: two cells between them, and the label keeps its words whole.
import { afterEach, expect, test } from 'bun:test';
import { drawTest, type TestTerm } from '../../term/prim/testing';
import { FocusRoot } from '../../term/prim';
import { Facts, type Fact } from './Display';

let t: TestTerm | null = null;
afterEach(() => { t?.renderer.destroy(); t = null; });

const draw = async (items: Fact[], width: number, height = 12): Promise<string[]> => {
  t = await drawTest(<FocusRoot><Facts layout="spec" columns={1} items={items} /></FocusRoot>, { width, height });
  return (await t.settle()).split('\n').map((l) => l.trimEnd()).filter((l) => l !== '');
};

test('40 cells: "Delivery" and a long value keep two cells between them, label whole', async () => {
  const line = (await draw([{ label: 'Delivery', value: 'Instant delivery after the payment clears' }], 40)).find((l) => l.includes('Deliver'))!;
  expect(line).toMatch(/Delivery {2,}\S/);
});

test('three facts are three rows, their values start in one column, and no row is a rule', async () => {
  const lines = await draw([{ label: 'Kind', value: 'Bare metal' }, { label: 'Location', value: 'Singapore' }, { label: 'Datacenter', value: 'SG1', copy: 'SG1' }], 78);
  expect(lines).toEqual(['Kind        Bare metal', 'Location    Singapore', 'Datacenter  SG1  [copy]']);
});

test('a wide fact is the next row of the one column, with no empty row before it', async () => {
  t = await drawTest(<FocusRoot><Facts layout="spec" columns={1} items={[{ label: 'Payment method', value: 'Card' }, { label: 'How you pay', value: 'On the provider\'s page.', wide: true }]} /></FocusRoot>, { width: 78, height: 6 });
  expect((await t.settle()).split('\n').map((l) => l.trimEnd()).slice(0, 2)).toEqual(['Payment method  Card', 'How you pay     On the provider\'s page.']);
});

test('a label longer than 22 cells stays whole while it takes no more than a third of the row, and wraps past that', async () => {
  const label = 'Benachrichtigungen an alle'; // 26 cells: a third of 78
  expect(await draw([{ label, value: 'Ein' }, { label: 'Name', value: 'atlas' }], 78)).toEqual([`${label}  Ein`, `${'Name'.padEnd(26)}  atlas`]);
  t?.renderer.destroy();
  const narrow = await draw([{ label, value: 'Ein' }], 60);
  expect(narrow[0]).toBe('Benachrichtigungen an   Ein');
  expect(narrow[1]).toBe('alle');
});
