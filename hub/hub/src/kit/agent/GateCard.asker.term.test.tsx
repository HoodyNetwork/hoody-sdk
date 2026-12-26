// GateCard.term with a host that names who asks (gateAsker.ts): the heading says who and what, the reason and what one answer covers
// stand behind "Why am I asked?", and one of several says which it is. The frame still says it needs the person.
import { describe, expect, test } from 'bun:test';
import { act, useState } from 'react';
import { drawTest } from '../../term/prim/testing';
import { Box, FocusRoot } from '../../term/prim';
import { TextField } from '../forms/fields';
import { GateDraftKey, GateDrafts, type GateDraftStore } from './gateDraft';
import { GateAsker, GateCard, type GateAskerView, type GateView } from './GateCard';
import K from './Conversation.strings.en.json';

const gate: GateView = { kind: 'confirm', risk: '', tool: 'bash', params: { command: 'npm run build' } };
const nothing = (): void => {};
const card = (asker: GateAskerView | null) => (
  <FocusRoot><Box width={76}><GateAsker.Provider value={asker}><GateCard gate={gate} pending={false} unknown={false} typing onDecide={nothing} onAnswer={nothing} onCheck={nothing} /></GateAsker.Provider></Box></FocusRoot>
);

const frame = async (asker: GateAskerView | null): Promise<string> => {
  const t = await drawTest(card(asker), { width: 80, height: 26 });
  try { return await t.settle(); } finally { t.renderer.destroy(); }
};

describe('a card that names who asks', () => {
  test('who, what, which of several; the reason is folded', async () => {
    const out = await frame({ name: 'Chief', task: 'Deploy the shop', why: 'A rule asks.', place: { n: 2, of: 3, onPrevious: nothing, onNext: nothing } });
    expect(out).toContain(K['agent.asker.bash'].replace('{{who}}', 'Chief'));
    expect(out).toContain(K['agent.asker.task'].replace('{{task}}', 'Deploy the shop'));
    expect(out).toContain('2 of 3');
    expect(out).toContain(K['agent.asker.why']);
    expect(out).toContain(K['agent.needsYou']);
    expect(out).not.toContain('A rule asks.');
    expect(out).not.toContain(K['agent.coversCall']);
  });
  test('nobody named: as before', async () => {
    const out = await frame(null);
    expect(out).toContain(K['agent.allowTitle']);
    expect(out).toContain(K['agent.coversCall']);
    expect(out).not.toContain(K['agent.asker.why']);
  });
});

const question: GateView = { kind: 'question', risk: '', tool: '', question: 'Which branch?', options: [], offerSession: false } as unknown as GateView;
const kept = [
  ['the reason for a No', gate, { reasonOpen: true, reason: 'too early' }],
  ['the comment beside a question', question, { comment: 'too early' }],
] as const;
for (const [name, view, words] of kept) test(`a card that comes back with ${name} open leaves the keyboard in the message`, async () => {
  const drafts: GateDraftStore = new Map([['k', new Map<string, unknown>(Object.entries(words))]]);
  let come = nothing;
  let message = '';
  function Page() {
    const [on, setOn] = useState(false);
    const [text, setText] = useState('');
    come = () => setOn(true);
    message = text;
    return (
      <FocusRoot><Box width={76} dir="column">
        <TextField label="Message" value={text} onChange={setText} autoFocus />
        {on ? <GateDrafts.Provider value={drafts}><GateDraftKey.Provider value="k"><GateCard gate={view} pending={false} unknown={false} typing onDecide={nothing} onAnswer={nothing} onDecline={() => undefined} onCheck={nothing} /></GateDraftKey.Provider></GateDrafts.Provider> : null}
      </Box></FocusRoot>
    );
  }
  const t = await drawTest(<Page />, { width: 80, height: 40 });
  try {
    await t.settle();
    await t.mockInput.typeText('he');
    await t.settle();
    act(() => come());
    expect(await t.settle()).toContain('too early');
    await t.mockInput.typeText('llo');
    await t.settle();
    expect(message).toBe('hello');
  } finally { t.renderer.destroy(); }
});
