// GateCard.term: what else waits for a decision has a row of its own at the top of the card, above the call, whole on a narrow
// screen too (the web's twin: GateCard.waits.test.tsx).
import { expect, test } from 'bun:test';
import { drawTest } from '../../term/prim/testing';
import { Box, FocusRoot } from '../../term/prim';
import { GateCard, type GateView } from './GateCard';
import strings from './Conversation.strings.en.json';

const GATE: GateView = { kind: 'confirm', risk: 'writes files', tool: 'bash', params: { command: 'npm run build' }, offerSession: true };
const WAITS = 'A message is waiting for this decision';
const card = (width: number, o: { waits?: string; pending?: boolean }) => (
  <FocusRoot><Box width={width}>
    <GateCard gate={GATE} pending={o.pending ?? false} unknown={false} typing={false} {...(o.waits ? { waits: o.waits } : {})} onDecide={() => {}} onAnswer={() => {}} onCheck={() => {}} />
  </Box></FocusRoot>
);
async function frame(width: number, o: { waits?: string; pending?: boolean }): Promise<string> {
  const t = await drawTest(card(width, o), { width: width + 2, height: 24 });
  try { return await t.settle(); } finally { t.renderer.destroy(); }
}

test('the row is there, above the call, and the frame still says that the card needs the person', async () => {
  for (const width of [76, 44]) {
    const f = await frame(width, { waits: WAITS });
    expect(f, f).toContain(strings['agent.needsYou']);
    expect(f, f).toContain(WAITS);
    expect(f.indexOf(WAITS), f).toBeLessThan(f.indexOf('npm run build'));
  }
});

test('nothing waits, or the decision is on its way: no such row', async () => {
  expect(await frame(76, {})).not.toContain(WAITS);
  expect(await frame(76, { waits: WAITS, pending: true })).not.toContain(WAITS);
});
