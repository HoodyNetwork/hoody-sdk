// GateCard.term: a helper's card is answered like the main agent's and names the helper; a Strict chat's card without the chat's
// approvals says who has them and takes them over by keyboard, and the Enter meant for Take over never answers the approval.
import { afterEach, expect, test } from 'bun:test';
import { useState } from 'react';
import { drawTest, type TestTerm } from '../../term/prim/testing';
import { Box, FocusRoot } from '../../term/prim';
import { focusedNode, semanticsOf } from '../../term/prim/semantics';
import { GateCard, type CardProps, type GateChoice, type GateView } from './GateCard';
import { withGateArm } from './gateArm';

const GATE: GateView = { kind: 'confirm', risk: 'writes files', tool: 'bash', params: { command: 'make' }, offerSession: true };
let restore: (() => void) | null = null;
afterEach(() => { restore?.(); restore = null; });

const name = (t: TestTerm) => focusedNode(semanticsOf(t.renderer as never))?.name;
async function tabTo(t: TestTerm, want: string): Promise<void> {
  for (let i = 0; i < 8; i++) {
    t.mockInput.pressTab();
    await t.settle();
    if (name(t) === want) return;
  }
  throw new Error(`Tab never reached "${want}"`);
}
const draw = (p: Partial<CardProps>, decided: GateChoice[]) => drawTest(
  <FocusRoot><Box width={78}><GateCard gate={GATE} pending={false} unknown={false} typing={false} onDecide={(c) => decided.push(c)} onAnswer={() => {}} onCheck={() => {}} {...p} /></Box></FocusRoot>,
  { width: 80, height: 22 },
);

test('a helper\'s approval names the helper and takes every choice it offers', async () => {
  restore = withGateArm(0);
  const decided: GateChoice[] = [];
  const t = await draw({ helper: { name: 'reviewer' } }, decided);
  const f = await t.settle();
  expect(f).toContain('Asked by a helper: reviewer');
  // What the wider choice covers, before the press: the whole chat, not this helper alone.
  expect(f.replace(/[\s│┃|]+/g, ' ')).toContain('every later command in this chat runs without asking. This counts for the main agent and all its helpers.');
  await tabTo(t, 'Allow for this session');
  t.mockInput.pressEnter();
  await t.settle();
  expect(decided).toEqual(['session']);
  t.renderer.destroy();
});

test('a helper\'s approval that offers no session has none', async () => {
  restore = withGateArm(0);
  const t = await draw({ helper: { name: '' }, gate: { ...GATE, offerSession: false } }, []);
  const f = await t.settle();
  expect(f).toContain('Asked by a helper.');
  expect(f).toContain('[Allow once');
  expect(f).not.toContain('Allow for this session');
  t.renderer.destroy();
});

test('Take over asks once; when the approvals come, the same Enter answers nothing, a later one does', async () => {
  let now = 1_000;
  restore = withGateArm(600, () => now);
  const decided: GateChoice[] = [];
  let takes = 0, give = () => {};
  function Host() {
    const [held, setHeld] = useState(false);
    give = () => setHeld(true);
    return (
      <FocusRoot><Box width={78}>
        <GateCard gate={GATE} pending={false} unknown={false} typing={false} onDecide={(c) => decided.push(c)} onAnswer={() => {}} onCheck={() => {}}
          {...(held ? {} : { unavailable: 'Not now.', hold: { text: 'Held by another window.', take: { label: 'Take over', busy: false, onPress: () => { takes += 1; } } } })} />
      </Box></FocusRoot>
    );
  }
  const t = await drawTest(<Host />, { width: 80, height: 22 });
  now += 5_000;
  const f = await t.settle();
  expect(f).toContain('Held by another window.');
  expect(f).toContain('[Take over]');
  expect(f).not.toContain('Not now.');
  t.mockInput.pressKey('y');
  await t.settle();
  expect(decided).toEqual([]);
  await tabTo(t, 'Take over');
  t.mockInput.pressEnter();
  await t.settle();
  expect(takes).toBe(1);
  give();
  expect(await t.settle()).not.toContain('[Take over]');
  expect(name(t), 'the keyboard is on the card, on no choice').not.toMatch(/Allow|Deny/);
  now += 100;
  t.mockInput.pressEnter();
  t.mockInput.pressKey('y');
  await t.settle();
  await tabTo(t, 'Allow once');
  t.mockInput.pressEnter();
  await t.settle();
  expect(decided).toEqual([]);
  now += 600;
  t.mockInput.pressEnter();
  await t.settle();
  expect(decided).toEqual(['once']);
  t.renderer.destroy();
});
