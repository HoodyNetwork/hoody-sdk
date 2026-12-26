// A list beside its detail whose questions stand under it only while nothing is open (Loops, TODO): opening a row draws the table
// again. The table then stands on the row that opened, not on the one closed before it, so Enter acts on the open row.
import { afterEach, expect, test } from 'bun:test';
import { Text } from '@term/prim';
import { drawTest, type TestTerm } from '../../term/prim/testing';
import { DataTable } from '../data/DataTable';
import { ListDetailPage, useSelection } from './ListDetailPage';
import { routed } from './termHarness';
import { __resetKeptScroll } from './termScroll';

let t: TestTerm | null = null;
afterEach(() => { t?.renderer.destroy(); t = null; __resetKeptScroll(); });

const ROWS = Array.from({ length: 5 }, (_, i) => ({ id: `r${i}`, name: `row-${i}` }));
let go: (id: string | undefined) => void = () => {};
const entered: string[] = [];
function Page() {
  const [sel, setSel] = useSelection();
  go = (id) => setSel(id);
  return (
    <ListDetailPage mode="side" storageKey="t" header={{ title: 'Things' }} faq={sel === undefined ? { items: [{ id: 'a', q: 'First question?', a: 'Yes.' }] } : undefined}
      list={<DataTable label="Things" data={ROWS} columns={[{ id: 'name', header: 'Name', accessorKey: 'name' }]} getRowId={(r) => r.id} activeId={sel} onRowAction={(r) => { entered.push(r.id); setSel(r.id); }} />}
      detail={sel === undefined ? null : <Text>{`detail of ${sel}`}</Text>} />
  );
}

test('open a row, close it: the list stands on the row that was open; open another: Enter acts on that one', async () => {
  entered.length = 0;
  t = await drawTest(routed(() => <Page />).element, { width: 160, height: 30 });
  await t.settle();
  go('r3');
  expect(await t.settle()).toContain('detail of r3');
  go(undefined);
  let frame = await t.settle();
  // The questions are back, folded under their one line.
  expect(frame).toContain('Questions');
  expect(frame).toMatch(/▌\s*row-3/);
  go('r1');
  frame = await t.settle();
  expect(frame).toContain('detail of r1');
  expect(frame).toMatch(/▌\s*row-1/);
  t.mockInput.pressEnter();
  frame = await t.settle();
  expect(entered).toEqual(['r1']);
  expect(frame).toContain('detail of r1');
});
