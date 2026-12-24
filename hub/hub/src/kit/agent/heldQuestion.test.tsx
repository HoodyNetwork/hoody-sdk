// One message box serves chat after chat (heldQuestion.ts), and two chats' questions can carry the same id. What was seen or told in one
// chat says nothing about the other: the second chat's question holds its own first send back.
import { fireEvent, render, screen } from '@testing-library/react';
import { useRef, useState } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { Composer } from './Composer';
import strings from './Conversation.strings.en.json';
import { GATE_SEND } from './gateSend';
import { useHeldQuestion } from './heldQuestion';

const S = strings as Record<string, string>;
const onSend = vi.fn<(chat: string) => void>();
const real = GATE_SEND.now;
let now = 1000;
beforeEach(() => { onSend.mockReset(); now = 1000; GATE_SEND.now = () => now; });
afterEach(() => { GATE_SEND.now = real; });

function Host({ chat, question }: { chat: string; question: string | null }) {
  const [draft, setDraft] = useState('use staging');
  const inputRef = useRef<HTMLTextAreaElement | null>(null);
  const held = useHeldQuestion(chat, question);
  return (
    <Composer draft={draft} setDraft={setDraft} inputRef={inputRef} placeholder="Ask" max={4000} canSend onSend={() => { held.sent(); onSend(chat); }}
      gateId={held.gateId} onGateHeld={held.onGateHeld} notes={held.note ? [held.note] : []} attachments={[]} onRemoveAttachment={() => {}} flash={false} onTyping={() => {}} />
  );
}
const box = () => screen.getByRole<HTMLTextAreaElement>('textbox', { name: S['agent.composer'] });
const enter = () => fireEvent.keyDown(box(), { key: 'Enter' });
const told = () => screen.queryByText(S['agent.heldQuestion']!) !== null;

describe('one message box, two chats whose questions carry the same id', () => {
  it('a question told and passed in the first chat still holds the first send back in the second, in the same box', () => {
    const h = render(<Host chat="a" question={null} />);
    const first = box();
    first.focus();
    h.rerender(<Host chat="a" question="g1~1" />);
    enter();
    expect(told()).toBe(true);
    now += GATE_SEND.ms;
    enter();
    expect(onSend.mock.calls).toEqual([['a']]);
    expect(told()).toBe(false);

    h.rerender(<Host chat="b" question="g1~1" />);
    now += 5000;
    enter();
    expect(onSend).toHaveBeenCalledTimes(1);
    expect(told()).toBe(true);
    now += GATE_SEND.ms;
    enter();
    expect(onSend.mock.calls).toEqual([['a'], ['b']]);
    // Not made anew: the keyboard is where it was.
    expect(box()).toBe(first);
    expect(document.activeElement).toBe(first);
  });

  it('the line said for the first chat is not shown in the second', () => {
    const h = render(<Host chat="a" question={null} />);
    h.rerender(<Host chat="a" question="g1~1" />);
    enter();
    expect(told()).toBe(true);
    h.rerender(<Host chat="b" question="g1~1" />);
    expect(told()).toBe(false);
  });
});
