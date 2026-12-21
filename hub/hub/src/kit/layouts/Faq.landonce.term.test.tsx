// Faq.term lands once per history entry, as the web's (`landed`). A page that builds its items on every render
// (account's `pageFaq(t)`) gives a new array each time; a later render neither reopens the item nor moves the focus back
// to it from wherever the person moved it.
import { afterEach, expect, test } from 'bun:test';
import { useState } from 'react';
import { drawTest, type TestTerm } from '../../term/prim/testing';
import { Box, Text } from '../../term/prim';
import { act, focusedNode, getByRole, semanticsOf, type SemRoot } from '../../term/prim/semantics';
import { Button } from '../controls/Button';
import { Faq } from './Faq';
import { routed } from './termHarness';
import { PageBody } from './termScroll';

let t: TestTerm | null = null;
afterEach(() => { t?.renderer.destroy(); t = null; });
const tree = () => semanticsOf(t!.renderer as unknown as SemRoot);
const tick = () => new Promise((r) => setTimeout(r, 20));

let bump: () => void = () => {};
function Page() {
  const [n, setN] = useState(0);
  bump = () => setN((x) => x + 1);
  // A fresh items array on every render, as a page building its questions from `t`.
  const items = [
    { id: 'what', q: 'What is it?', a: 'A thing.' },
    { id: 'cost', q: 'What does it cost?', a: 'Nothing.' },
  ];
  return (
    <Box dir="column" height={20}><PageBody>
      <Text>{`render ${n}`}</Text>
      <Button>Elsewhere</Button>
      <Faq faq={{ items }} />
    </PageBody></Box>
  );
}

test('a re-render after the landing neither moves the focus back nor reopens a closed answer', async () => {
  const r = routed(() => <Page />);
  t = await drawTest(r.element, { width: 80, height: 20 });
  await t.settle();
  await r.router.navigate({ to: '/page', hash: 'faq-cost' } as never);
  await t.settle();
  await tick();
  let frame = await t.settle();
  expect(frame).toContain('Nothing.');
  expect(focusedNode(tree())?.name).toBe('What does it cost?');
  // The person closes the answer and moves on.
  act(getByRole(tree(), 'button', { name: 'What does it cost?' }), 'press');
  await t.settle();
  act(getByRole(tree(), 'button', { name: 'Elsewhere' }), 'focus');
  await t.settle();
  expect(focusedNode(tree())?.name).toBe('Elsewhere');
  bump();
  await t.settle();
  await tick();
  frame = await t.settle();
  expect(frame).toContain('render 1');
  expect(focusedNode(tree())?.name).toBe('Elsewhere');
  expect(frame).not.toContain('Nothing.');
});
