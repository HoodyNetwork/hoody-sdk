// The terminal approval card names the computer its decision goes to when the host says which, in the reverse-video headline
// as on the web ("Allow this action on cedar?"); no host, or a host naming none, keeps the plain headline.
import { expect, test } from 'bun:test';
import { drawTest } from '../../term/prim/testing';
import { Box, FocusRoot } from '../../term/prim';
import { GateCard, GateComputer, type GateView } from './GateCard';
import strings from './Conversation.strings.en.json';

const GATE: GateView = { kind: 'confirm', risk: 'writes files', tool: 'bash', params: { command: 'npm run build' }, offerSession: true };
const card = (computer: string | null) => {
  const c = <GateCard gate={GATE} pending={false} unknown={false} typing={false} onDecide={() => {}} onAnswer={() => {}} onCheck={() => {}} />;
  return <FocusRoot><Box width={76}>{computer === null ? c : <GateComputer.Provider value={computer}>{c}</GateComputer.Provider>}</Box></FocusRoot>;
};
const named = (computer: string) => strings['agent.allowTitleOn'].replace('{{computer}}', computer);

test('a host naming the computer: the headline says it', async () => {
  const t = await drawTest(card('cedar'), { width: 80, height: 20 });
  try {
    expect(await t.settle()).toContain(named('cedar'));
  } finally { t.renderer.destroy(); }
});

test('no host, or a host naming none: the plain headline', async () => {
  for (const c of [null, '']) {
    const t = await drawTest(card(c), { width: 80, height: 20 });
    try {
      const frame = await t.settle();
      expect(frame).toContain(strings['agent.allowTitle']);
      expect(frame).not.toContain(named('').trim().replace(/ ?\?$/, ''));
    } finally { t.renderer.destroy(); }
  }
});
