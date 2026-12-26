// GateCard.term: an approval that does not hold the whole call says so above its choices; Allow once, Allow for this session and the key
// y wait, Deny does not (the web's twin: GateCard.part.test.tsx).
import { afterEach, expect, test } from 'bun:test';
import { drawTest, type TestTerm } from '../../term/prim/testing';
import { Box, FocusRoot } from '../../term/prim';
import { focusedNode, queryAllByRole, semanticsOf } from '../../term/prim/semantics';
import { GateCard, type GateChoice } from './GateCard';
import { withGateArm } from './gateArm';

let restore: (() => void) | null = null;
afterEach(() => { restore?.(); restore = null; });
const nodes = (t: TestTerm) => semanticsOf(t.renderer as never);
async function tabTo(t: TestTerm, want: string): Promise<void> {
  for (let i = 0; i < 10; i++) {
    t.mockInput.pressTab();
    await t.settle();
    if (focusedNode(nodes(t))?.name === want) return;
  }
  throw new Error(`Tab never reached "${want}"`);
}

test('a card without the whole call: the ways to it are there, nothing allows, Deny answers', async () => {
  restore = withGateArm(0);
  const decided: GateChoice[] = [];
  let read = 0;
  const t = await drawTest(
    <FocusRoot><Box width={78}>
      <GateCard
        gate={{ kind: 'confirm', risk: '', detail: 'bash: make all…', offerSession: true }}
        part={{ text: 'Only the beginning', ways: [{ label: 'Read it again', onPress: () => { read += 1; } }] }}
        pending={false} unknown={false} typing={false} onDecide={(c) => decided.push(c)} onAnswer={() => {}} onCheck={() => {}}
      />
    </Box></FocusRoot>,
    { width: 80, height: 22 },
  );
  const f = await t.settle();
  expect(f.indexOf('Only the beginning')).toBeGreaterThan(-1);
  expect(f.indexOf('Only the beginning')).toBeLessThan(f.indexOf('[Deny'));
  const off = queryAllByRole(nodes(t), 'button').filter((b) => b.states.disabled).map((b) => b.name);
  expect(off).toEqual(['Allow once', 'Allow for this session']);
  await tabTo(t, 'Read it again');
  t.mockInput.pressEnter();
  await t.settle();
  expect(read).toBe(1);
  await tabTo(t, 'Deny');
  t.mockInput.pressKey('y');
  await t.settle();
  expect(decided).toEqual([]);
  t.mockInput.pressKey('n');
  await t.settle();
  expect(decided).toEqual(['deny']);
  t.renderer.destroy();
});

test.each([
  ['written as it runs, every line of it, and Allow once can be pressed', '**make**\nmake install', ['**make**', 'make install'], []],
  ['a character the screen would hide is marked and waits for the tick', 'rm notes.txt\u200b', ['rm notes.txt⟨U+200B⟩'], ['Allow once']],
])('a card with its whole text and no parameters: %s', async (_what, text, drawn, off) => {
  restore = withGateArm(0);
  const t = await drawTest(
    <FocusRoot><Box width={78}>
      <GateCard gate={{ kind: 'confirm', risk: '', tool: 'bash', text }} pending={false} unknown={false} typing={false} onDecide={() => {}} onAnswer={() => {}} onCheck={() => {}} />
    </Box></FocusRoot>,
    { width: 80, height: 24 },
  );
  const f = await t.settle();
  for (const line of drawn) expect(f, f).toContain(line);
  expect(queryAllByRole(nodes(t), 'button').filter((b) => b.states.disabled).map((b) => b.name), f).toEqual(off);
  t.renderer.destroy();
});
