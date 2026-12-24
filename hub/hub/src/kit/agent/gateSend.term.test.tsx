// Terminal: an approval that arrives while the person writes is never answered by the message on its way (gateSend.ts). Many terminals
// do not tell a held key from a new press, so a second Enter counts only after the pause before a held key repeats.
import { afterEach, expect, test } from 'bun:test';
import { useRef, useState } from 'react';
import { Box, FocusRoot } from '../../term/prim';
import { drawTest, type TestTerm } from '../../term/prim/testing';
import { Composer } from './Composer';
import { GATE_SEND } from './gateSend';

let t: TestTerm | null = null;
const real = GATE_SEND.now;
afterEach(() => { t?.renderer.destroy(); t = null; GATE_SEND.now = real; });

let arrive: () => void = () => {};
let text = '';
function Host({ log, queued = false, file = false }: { log: string[]; queued?: boolean; file?: boolean }) {
  const [draft, setDraft] = useState('');
  const [gate, setGate] = useState<string | null>(null);
  const ref = useRef<HTMLTextAreaElement | null>(null);
  arrive = () => setGate('g1');
  text = draft;
  return (
    <Box dir="column" width={80} height={12} justify="end">
      <Composer draft={draft} setDraft={setDraft} inputRef={ref} placeholder="Message" max={8000} canSend={draft !== '' || file} onSend={() => log.push('sent')}
        gateId={gate} onGateHeld={(id) => log.push(`held ${id}`)} notes={queued ? [{ key: 'q', text: 'Waiting', sends: { label: 'Send it now', onPress: () => log.push('sent') } }] : []} attachments={file ? [{ id: 'a1', name: 'plan.md', kind: 'text', meta: '' }] : []} onRemoveAttachment={() => {}} flash={false} onTyping={() => {}} stop={null} slash={null} />
    </Box>
  );
}

test('the first Enter sends nothing and keeps the text, also held down; a later one sends', async () => {
  let now = 1000;
  GATE_SEND.now = () => now;
  const log: string[] = [];
  t = await drawTest(<FocusRoot><Host log={log} /></FocusRoot>, { width: 80, height: 12 });
  await t.settle();
  t.mockInput.pressTab();
  await t.settle();
  await t.mockInput.typeText('yes');
  await t.settle();
  const enter = async (after: number): Promise<void> => { now += after; t!.mockInput.pressEnter(); await t!.settle(); };
  arrive();
  await t.settle();
  await enter(0);
  expect(log).toEqual(['held g1']);
  expect(text).toBe('yes');
  // Held down: a pause, then one every 30 ms.
  await enter(500);
  for (let i = 0; i < 10; i++) await enter(30);
  expect(log).toEqual(['held g1']);
  await enter(GATE_SEND.heldKeyMs);
  expect(log).toEqual(['held g1', 'sent']);
});

test.each([
  ['a waiting message sent from its note, over an empty box', { queued: true }, 'Send it now'],
  ['a message that is only a file, sent with the Send button', { file: true }, 'Send ↵'],
] as const)('%s, without the keyboard: the first press is held back too', async (_what, props, button) => {
  let now = 1000;
  GATE_SEND.now = () => now;
  const log: string[] = [];
  t = await drawTest(<FocusRoot><Host log={log} {...props} /></FocusRoot>, { width: 80, height: 12 });
  await t.settle();
  arrive();
  await t.settle();
  const press = async (): Promise<void> => {
    const rows = t!.captureCharFrame().split('\n');
    const y = rows.findIndex((r) => r.includes(button));
    await t!.mockMouse.click(rows[y]!.indexOf(button) + 2, y);
    await t!.settle();
  };
  await press();
  expect(log).toEqual(['held g1']);
  now += GATE_SEND.heldKeyMs;
  await press();
  expect(log).toEqual(['held g1', 'sent']);
});
