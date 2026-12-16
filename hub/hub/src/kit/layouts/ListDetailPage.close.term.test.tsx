// A fill-mode detail whose page sets `closeDetail` carries a Close button beside Hide list in the terminal too (wide, both
// panes showing): pressing it clears the selection. Left off there is none.
import { afterEach, expect, test } from 'bun:test';
import { drawTest, type TestTerm } from '../../term/prim/testing';
import { Text } from '../../term/prim';
import { routed } from './termHarness';
import { DetailHeader, ListDetailPage } from './ListDetailPage';
import { getByRole, queryByRole, semanticsOf, act } from '../../term/prim/semantics';

let t: TestTerm | null = null;
afterEach(() => { t?.renderer.destroy(); t = null; });

function Page({ closeDetail }: { closeDetail?: boolean }) {
  return (
    <ListDetailPage mode="fill" storageKey="t" {...(closeDetail ? { closeDetail } : {})} header={{ title: 'Things' }} list={<Text>the rows</Text>} detail={<><DetailHeader title="thing one" /><Text>detail of one</Text></>} />
  );
}
const draw = async (closeDetail: boolean) => {
  const r = routed(() => <Page closeDetail={closeDetail} />, '/page?sel=one');
  t = await drawTest(r.element, { width: 110, height: 14 });
  await t.settle();
  return r;
};
const tree = () => semanticsOf(t!.renderer as never);

test('closeDetail: a Close button after Hide list, and pressing it clears the selection', async () => {
  const r = await draw(true);
  const close = getByRole(tree(), 'button', { name: 'Close details' });
  act(close, 'press');
  await t!.settle();
  expect((r.router.state.location.search as Record<string, string>).sel).toBeUndefined();
});

test('left off, the header has no Close', async () => {
  await draw(false);
  expect(queryByRole(tree(), 'button', { name: 'Close details' })).toBeNull();
  expect(getByRole(tree(), 'button', { name: /Hide list/ })).toBeDefined();
});
