// A side pane whose page sets `detailStays` has no Close in the terminal either, and Esc closes nothing while both panes show.
// Too narrow for both, the pane is the only one, and Esc leads back as ever.
import { afterEach, expect, test } from 'bun:test';
import { drawTest, type TestTerm } from '../../term/prim/testing';
import { Text } from '../../term/prim';
import { queryByRole, semanticsOf } from '../../term/prim/semantics';
import { DetailHeader, ListDetailPage } from './ListDetailPage';
import { routed } from './termHarness';

let t: TestTerm | null = null;
afterEach(() => { t?.renderer.destroy(); t = null; });

const draw = async (stays: boolean, width: number) => {
  const r = routed(() => (
    <ListDetailPage mode="side" {...(stays ? { detailStays: true } : {})} header={{ title: 'Things' }} list={<Text>the rows</Text>} detail={<><DetailHeader title="thing one" /><Text>detail of one</Text></>} />
  ), '/page?sel=one');
  t = await drawTest(r.element, { width, height: 14 });
  await t.settle();
  return () => (r.router.state.location.search as Record<string, string>).sel;
};
const hasClose = () => queryByRole(semanticsOf(t!.renderer as never), 'button', { name: 'Close details' }) !== null;
const escape = async () => { t!.mockInput.pressEscape(); await t!.settle(); };

test('beside the list it has no Close and Esc leaves it open', async () => {
  const sel = await draw(true, 130);
  expect(hasClose()).toBe(false);
  await escape();
  expect(sel()).toBe('one');
});

test('left off, it has its Close and Esc closes it', async () => {
  const sel = await draw(false, 130);
  expect(hasClose()).toBe(true);
  await escape();
  expect(sel()).toBeUndefined();
});

test('as the only pane Esc leads back to the list', async () => {
  const sel = await draw(true, 60);
  await escape();
  expect(sel()).toBeUndefined();
});
