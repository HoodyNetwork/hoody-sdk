// Faq.term marks a history entry as landed only once its landing took (the question focused). A landing on a question
// that is hidden at that moment (its pane not shown) does not count: once the question shows, Back to that entry lands
// on it for real, and the focus goes to the question.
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

const items = [
  { id: 'what', q: 'What is it?', a: 'A thing.' },
  { id: 'cost', q: 'What does it cost?', a: 'Nothing.' },
];
function Page() {
  const [hidden, setHidden] = useState(true);
  return (
    <Box dir="column" height={20}><PageBody>
      <Text>FAQ page</Text>
      <Button onPress={() => setHidden(false)}>Show</Button>
      <Box dir="column" hidden={hidden}><Faq faq={{ items }} /></Box>
    </PageBody></Box>
  );
}

test('a landing on a hidden question is not marked; Back to it once shown lands and focuses it', async () => {
  const r = routed(() => <Page />);
  t = await drawTest(r.element, { width: 80, height: 20 });
  await t.settle();
  act(getByRole(tree(), 'button', { name: 'Show' }), 'focus');
  await t.settle();
  // Both links land while the questions are hidden: neither landing can take.
  await r.router.navigate({ to: '/page', hash: 'faq-cost' } as never);
  await t.settle();
  await tick();
  await r.router.navigate({ to: '/page', hash: 'faq-what' } as never);
  await t.settle();
  await tick();
  await t.settle();
  expect(focusedNode(tree())?.name).toBe('Show');
  act(getByRole(tree(), 'button', { name: 'Show' }), 'press');
  await t.settle();
  // Back to the first entry: its landing never took, so it lands now.
  r.router.history.back();
  await t.settle();
  await tick();
  const frame = await t.settle();
  expect(frame).toContain('Nothing.');
  expect(focusedNode(tree())?.name).toBe('What does it cost?');
});
