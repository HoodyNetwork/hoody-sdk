// Faq.term remembers a landing on the history entry itself (nav useLandedMark, as the web's Faq): the person lands on
// answer A, closes it, follows a link to answer B, then goes Back. A is not opened again and the focus is not taken
// from where the person left it.
import { afterEach, expect, test } from 'bun:test';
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

const items = [
  { id: 'what', q: 'What is it?', a: 'A thing.' },
  { id: 'cost', q: 'What does it cost?', a: 'Nothing.' },
];
function Page() {
  return (
    <Box dir="column" height={20}><PageBody>
      <Text>FAQ page</Text>
      <Button>Elsewhere</Button>
      <Faq faq={{ items }} />
    </PageBody></Box>
  );
}

test('Back to an entry that already landed neither reopens its answer nor takes the focus', async () => {
  const r = routed(() => <Page />);
  t = await drawTest(r.element, { width: 80, height: 20 });
  await t.settle();
  await r.router.navigate({ to: '/page', hash: 'faq-cost' } as never);
  await t.settle();
  await tick();
  let frame = await t.settle();
  expect(frame).toContain('Nothing.');
  // The person closes A, then a link lands on B.
  act(getByRole(tree(), 'button', { name: 'What does it cost?' }), 'press');
  await t.settle();
  await r.router.navigate({ to: '/page', hash: 'faq-what' } as never);
  await t.settle();
  await tick();
  frame = await t.settle();
  expect(frame).toContain('A thing.');
  act(getByRole(tree(), 'button', { name: 'Elsewhere' }), 'focus');
  await t.settle();
  // Back to A's entry.
  r.router.history.back();
  await t.settle();
  await tick();
  frame = await t.settle();
  expect(frame).not.toContain('Nothing.');
  expect(focusedNode(tree())?.name).toBe('Elsewhere');
});
