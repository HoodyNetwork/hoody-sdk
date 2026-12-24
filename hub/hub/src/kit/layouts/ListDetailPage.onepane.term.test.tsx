// One pane showing the detail (the terminal too narrow for both): the page's header is not drawn above "‹ <page>", nor
// views that belong to the list (the web's one-pane rule). A page-level view switch stays where the terminal has the
// rows for it and goes in a short one (SHORT_ROWS, 30): on 24 rows the switch and its rule took two of the rows the
// opened item needs, and what the person came for fell below the screen (Computers). Esc leads back to it. Both panes,
// or no detail: the header is there.
import { afterEach, expect, test } from 'bun:test';
import { drawTest, type TestTerm } from '../../term/prim/testing';
import { Text } from '../../term/prim';
import { routed } from './termHarness';
import { DetailHeader, ListDetailPage, useSelection } from './ListDetailPage';

let t: TestTerm | null = null;
afterEach(() => { t?.renderer.destroy(); t = null; });

const VIEWS = { label: 'Folders', value: 'inbox', onChange: () => {}, items: [{ id: 'inbox', label: 'Inboxtab' }, { id: 'sent', label: 'Senttab' }] };
function Page({ own, detail }: { own: boolean; detail: boolean }) {
  return (
    <ListDetailPage mode="fill" storageKey="t" header={{ title: 'Pagetitle', subtitle: 'Pagesub' }} views={VIEWS} {...(own ? { viewsBelongToList: true } : {})}
      list={<Text>the rows</Text>} detail={detail ? <><DetailHeader title="thing one" /><Text>detail of one</Text></> : null} />
  );
}
const draw = async (path: string, width: number, own = true, height = 20): Promise<string> => {
  const r = routed(() => <Page own={own} detail={path.includes('sel=')} />, path);
  t = await drawTest(r.element, { width, height });
  return t.settle();
};

test('one pane with the detail: no page header, no list views; the way back and the detail are there', async () => {
  const f = await draw('/page?sel=one', 60);
  expect(f, f).toContain('detail of one');
  expect(f, f).toContain('‹ Pagetitle');
  // The page's name only on the way back, never again in a header above it.
  expect(f.split('Pagetitle').length - 1, f).toBe(1);
  expect(f, f).not.toContain('Inboxtab');
});

test('one pane with the detail, 30 rows or more: a page-level view switch (not the list\'s) stays', async () => {
  const f = await draw('/page?sel=one', 60, false, 30);
  expect(f, f).toContain('Inboxtab');
  expect(f.split('Pagetitle').length - 1, f).toBe(1);
});

test('one pane with the detail, under 30 rows: the page-level switch is not above it, and the way back is the first line', async () => {
  const f = await draw('/page?sel=one', 60, false, 24);
  expect(f, f).not.toContain('Inboxtab');
  expect(f.split('\n')[0], f).toContain('‹ Pagetitle');
  expect(f, f).toContain('detail of one');
});

test('under 30 rows, Esc closes the detail and the page-level switch is back over the list', async () => {
  // The page draws its detail from the address, as pages do: Esc clears it.
  function Live() {
    const [sel] = useSelection();
    return <Page own={false} detail={sel !== undefined} />;
  }
  const r = routed(() => <Live />, '/page?sel=one');
  t = await drawTest(r.element, { width: 60, height: 24 });
  expect(await t.settle()).not.toContain('Inboxtab');
  t.mockInput.pressEscape();
  // A lone ESC byte is told apart from an escape sequence by a short wait in the key parser.
  await new Promise((done) => setTimeout(done, 120));
  const f = await t.settle();
  expect(f, f).toContain('Inboxtab');
  expect(f, f).toContain('Senttab');
  expect(f, f).toContain('the rows');
  expect(f, f).not.toContain('detail of one');
});

test('a detail header ends in one blank row, and in none under 30 rows', async () => {
  const gap = (f: string): number => {
    const lines = f.split('\n');
    return lines.findIndex((l) => l.includes('detail of one')) - lines.findIndex((l) => l.includes('thing one')) - 1;
  };
  expect(gap(await draw('/page?sel=one', 60, true, 30))).toBe(1);
  t?.renderer.destroy();
  expect(gap(await draw('/page?sel=one', 60, true, 24))).toBe(0);
});

test('both panes: the header and the views stay', async () => {
  const f = await draw('/page?sel=one', 140);
  expect(f, f).toContain('Pagetitle');
  expect(f, f).not.toContain('‹');
  expect(f, f).toContain('Inboxtab');
});

test('one pane with no detail: the header and the views stay', async () => {
  const f = await draw('/page', 60);
  expect(f, f).toContain('Pagesub');
  expect(f, f).toContain('Inboxtab');
});
