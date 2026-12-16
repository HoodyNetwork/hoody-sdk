// One pane showing the detail (the terminal too narrow for both): the page's header is not drawn above "‹ <page>", nor
// views that belong to the list (the web's one-pane rule); a page-level view switch stays. Both panes, or
// no detail: the header is there.
import { afterEach, expect, test } from 'bun:test';
import { drawTest, type TestTerm } from '../../term/prim/testing';
import { Text } from '../../term/prim';
import { routed } from './termHarness';
import { DetailHeader, ListDetailPage } from './ListDetailPage';

let t: TestTerm | null = null;
afterEach(() => { t?.renderer.destroy(); t = null; });

const VIEWS = { label: 'Folders', value: 'inbox', onChange: () => {}, items: [{ id: 'inbox', label: 'Inboxtab' }, { id: 'sent', label: 'Senttab' }] };
function Page({ own, detail }: { own: boolean; detail: boolean }) {
  return (
    <ListDetailPage mode="fill" storageKey="t" header={{ title: 'Pagetitle', subtitle: 'Pagesub' }} views={VIEWS} {...(own ? { viewsBelongToList: true } : {})}
      list={<Text>the rows</Text>} detail={detail ? <><DetailHeader title="thing one" /><Text>detail of one</Text></> : null} />
  );
}
const draw = async (path: string, width: number, own = true): Promise<string> => {
  const r = routed(() => <Page own={own} detail={path.includes('sel=')} />, path);
  t = await drawTest(r.element, { width, height: 20 });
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

test('one pane with the detail: a page-level view switch (not the list\'s) stays', async () => {
  const f = await draw('/page?sel=one', 60, false);
  expect(f, f).toContain('Inboxtab');
  expect(f.split('Pagetitle').length - 1, f).toBe(1);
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
