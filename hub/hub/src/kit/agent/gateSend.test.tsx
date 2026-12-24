// Vitest: an approval that arrives while the person writes is never answered by the message on its way (gateSend.ts, the message box
// of every chat). The first send is held back and told, the text stays; a second, separate press sends. The terminal's twin:
// gateSend.term.test.tsx.
import { act, fireEvent, render, screen } from '@testing-library/react';
import { useRef, useState } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { Composer } from './Composer';
import strings from './Conversation.strings.en.json';
import { GATE_SEND } from './gateSend';

const S = strings as Record<string, string>;
const onSend = vi.fn();
const onHeld = vi.fn();
const real = GATE_SEND.now;
let now = 1000;
beforeEach(() => { onSend.mockReset(); onHeld.mockReset(); now = 1000; GATE_SEND.now = () => now; });
afterEach(() => { GATE_SEND.now = real; });

const FILE = [{ id: 'a1', name: 'plan.md', kind: 'text' as const, meta: '' }];
function Host({ gateId, start = '', file = false, now: sendNow, other }: { gateId: string | null; start?: string; file?: boolean; now?: () => void; other?: () => void }) {
  const [draft, setDraft] = useState(start);
  const inputRef = useRef<HTMLTextAreaElement | null>(null);
  return (
    <Composer draft={draft} setDraft={setDraft} inputRef={inputRef} placeholder="Ask" max={4000} canSend={draft.trim() !== '' || file} onSend={onSend}
      sendMenu={other ? [{ id: 'other', label: 'Another way', onAction: other }] : null} gateId={gateId} onGateHeld={onHeld} notes={sendNow ? [{ key: 'q', text: 'Waiting', sends: { label: 'Send it now', onPress: sendNow } }] : []} attachments={file ? FILE : []} onRemoveAttachment={() => {}} flash={false} onTyping={() => {}} />
  );
}
const box = () => screen.getByRole<HTMLTextAreaElement>('textbox', { name: S['agent.composer'] });
const enter = (repeat = false) => fireEvent.keyDown(box(), { key: 'Enter', repeat });
const pressSend = () => fireEvent.click(screen.getByRole('button', { name: new RegExp('^' + S['agent.send'] + '$') }));

describe('an approval that arrives between typing and sending', () => {
  it('holds the first Enter back, once told, and the text stays; a second, separate one sends', () => {
    const h = render(<Host gateId={null} start="deploy it" />);
    h.rerender(<Host gateId="g1" />);
    enter();
    expect(onSend).not.toHaveBeenCalled();
    expect(onHeld.mock.calls).toEqual([['g1']]);
    expect(box()).toHaveValue('deploy it');
    now += GATE_SEND.ms;
    enter();
    expect(onSend).toHaveBeenCalledTimes(1);
    expect(onHeld).toHaveBeenCalledTimes(1);
  });

  it('a double press or a held key is not a second one', () => {
    const h = render(<Host gateId={null} start="deploy it" />);
    h.rerender(<Host gateId="g1" />);
    enter();
    now += GATE_SEND.ms - 1;
    enter();
    for (let i = 0; i < 20; i++) { now += 500; enter(true); }
    expect(onSend).not.toHaveBeenCalled();
    now += GATE_SEND.ms;
    enter();
    expect(onSend).toHaveBeenCalledTimes(1);
  });

  it('counts in an empty box that has the keyboard, and for the Send button', () => {
    const h = render(<Host gateId={null} />);
    box().focus();
    h.rerender(<Host gateId="g1" />);
    fireEvent.change(box(), { target: { value: 'y' } });
    pressSend();
    expect(onSend).not.toHaveBeenCalled();
    now += GATE_SEND.ms;
    pressSend();
    expect(onSend).toHaveBeenCalledTimes(1);
  });

  it('counts for a message that is only a file, with the keyboard elsewhere', () => {
    const h = render(<Host gateId={null} file />);
    h.rerender(<Host gateId="g1" file />);
    pressSend();
    expect(onSend).not.toHaveBeenCalled();
    now += GATE_SEND.ms;
    pressSend();
    expect(onSend).toHaveBeenCalledTimes(1);
  });

  it.each(['more', ''])('counts for a waiting message sent from its note, also over an empty box (%j)', (start) => {
    const go = vi.fn();
    const h = render(<Host gateId={null} start={start} now={go} />);
    h.rerender(<Host gateId="g1" start={start} now={go} />);
    const press = () => fireEvent.click(screen.getByRole('button', { name: 'Send it now' }));
    press();
    expect(go).not.toHaveBeenCalled();
    now += GATE_SEND.ms;
    press();
    expect(go).toHaveBeenCalledTimes(1);
  });

  it('counts for the other ways to send, from the Send menu', async () => {
    const go = vi.fn();
    const h = render(<Host gateId={null} start="deploy it" other={go} />);
    h.rerender(<Host gateId="g1" other={go} />);
    const pick = async () => {
      await act(async () => { fireEvent.click(screen.getByRole('button', { name: S['agent.sendMenu'] })); });
      await act(async () => { fireEvent.click(screen.getByRole('menuitem', { name: /Another way/ })); });
    };
    await pick();
    expect(go).not.toHaveBeenCalled();
    expect(onHeld.mock.calls).toEqual([['g1']]);
    now += GATE_SEND.ms;
    await pick();
    expect(go).toHaveBeenCalledTimes(1);
  });

  it('a newer one starts again, also after the first was told', () => {
    const h = render(<Host gateId={null} start="deploy it" />);
    h.rerender(<Host gateId="g1" />);
    enter();
    h.rerender(<Host gateId="g2" />);
    now += GATE_SEND.ms;
    enter();
    expect(onSend).not.toHaveBeenCalled();
    expect(onHeld.mock.calls).toEqual([['g1'], ['g2']]);
  });

  it('one that is gone for a moment and comes back is the same: told once', () => {
    const h = render(<Host gateId={null} start="deploy it" />);
    h.rerender(<Host gateId="g1" />);
    enter();
    h.rerender(<Host gateId={null} />);
    h.rerender(<Host gateId="g1" />);
    now += GATE_SEND.ms;
    enter();
    expect(onSend).toHaveBeenCalledTimes(1);
    expect(onHeld).toHaveBeenCalledTimes(1);
  });

  it('one that was there before the person came to the box, or that went away again, holds nothing back', () => {
    const h = render(<Host gateId="g1" start="deploy it" />);
    enter();
    expect(onSend).toHaveBeenCalledTimes(1);
    h.rerender(<Host gateId="g2" />);
    h.rerender(<Host gateId={null} />);
    enter();
    expect(onSend).toHaveBeenCalledTimes(2);
    expect(onHeld).not.toHaveBeenCalled();
  });
});
