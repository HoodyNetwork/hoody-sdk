// Vitest: the light box of Home is the message box: the same marks as MessageBox with the same words, the same keys; and it does not
// load the Composer, which is why it is there.
import { createEvent, fireEvent, render, screen, userEvent } from '@app/testing';
import fs from 'node:fs';
import path from 'node:path';
import { useRef, useState } from 'react';
import { describe, expect, it, vi } from 'vitest';
import { MessageBox } from './MessageBox';
import { PlainBox, type PlainBoxProps } from './PlainBox';

const NONE = [] as const;
const STAY = () => undefined;
type Asked = Partial<PlainBoxProps> & { start?: string };

function Plain({ start = '', ...p }: Asked) {
  const [draft, setDraft] = useState(start);
  const input = useRef<HTMLTextAreaElement>(null);
  return <PlainBox draft={draft} setDraft={setDraft} inputRef={input} placeholder="Say it" label="Message to Chief" max={20} canSend={draft !== ''} onSend={STAY} sendLabel="Send to Chief" {...p} />;
}
/** In the light box's place, as AtBox puts it there: a chat's own box also has an edge to drag (agent/BoxEdge.tsx). */
function Whole({ start = '', ...p }: Asked) {
  const [draft, setDraft] = useState(start);
  const input = useRef<HTMLTextAreaElement>(null);
  return (
    <MessageBox
      goesOn draft={draft} setDraft={setDraft} inputRef={input} placeholder="Say it" label="Message to Chief" max={20} canSend={draft !== ''} onSend={STAY} sendLabel="Send to Chief"
      notes={NONE} attachments={NONE} onRemoveAttachment={STAY} flash={false} onTyping={STAY} {...p}
    />
  );
}
/** The marks without the ids React counts up. */
const marks = (el: HTMLElement) => el.innerHTML.replace(/(?:react-aria|_r_|:r)[\w:-]*/g, 'ID');

describe('the light box is the message box', () => {
  it.each<[string, Asked]>([
    ['empty', { lead: <button type="button">Chief</button> }],
    ['nobody in front', {}],
    ['written', { start: 'Hello', lead: <button type="button">Chief</button> }],
    ['written, and Send makes a Bot', { start: 'Hello', sendWord: 'Make a Bot' }],
    ['Send waits', { start: 'Hello', canSend: false, sendWhy: 'Reading', sendQuiet: true }],
    ['Send with its word waits', { start: 'Hello', canSend: false, sendWhy: 'Too long', sendWord: 'Make a Bot' }],
    ['near its end', { start: 'x'.repeat(18) }],
    ['too long', { start: 'x'.repeat(21), canSend: false }],
  ])('%s: the same marks', (_, p) => {
    const plain = render(<Plain {...p} />);
    const mine = marks(plain.container);
    plain.unmount();
    const whole = render(<Whole {...p} />);
    expect(mine).toBe(marks(whole.container));
    expect(mine).toContain('data-message-box');
  });

  it('Enter sends once and the words keep the keyboard; Shift+Enter is a new line; an Enter of a composition is not one', async () => {
    const send = vi.fn();
    const user = userEvent.setup();
    render(<Plain onSend={send} />);
    const box = screen.getByRole<HTMLTextAreaElement>('textbox', { name: 'Message to Chief' });
    await user.type(box, 'a{Shift>}{Enter}{/Shift}b');
    expect(box).toHaveValue('a\nb');
    expect(send).not.toHaveBeenCalled();
    fireEvent(box, createEvent.keyDown(box, { key: 'Enter', keyCode: 229 }));
    expect(send).not.toHaveBeenCalled();
    await user.keyboard('{Enter}');
    expect(send).toHaveBeenCalledTimes(1);
    expect(box).toHaveFocus();
    await user.click(screen.getByRole('button', { name: 'Send to Chief' }));
    expect(send).toHaveBeenCalledTimes(2);
    expect(box).toHaveFocus();
  });

  it('nothing goes while Send waits', async () => {
    const send = vi.fn();
    const user = userEvent.setup();
    render(<Plain start="Hello" canSend={false} sendWhy="Reading" onSend={send} />);
    await user.type(screen.getByRole('textbox'), '{Enter}');
    expect(send).not.toHaveBeenCalled();
  });

  it('brings none of the chat box: Home draws with it (scripts/page-weight.ts)', () => {
    const seen = new Set<string>();
    const walk = (file: string) => {
      if (seen.has(file)) return;
      seen.add(file);
      for (const m of fs.readFileSync(file, 'utf8').matchAll(/^(?:import|export)\s(?!type\b)[^;]*?from '(\.[^']+)'/gm)) {
        const at = path.resolve(path.dirname(file), m[1]!);
        const next = [`${at}.ts`, `${at}.tsx`].find((f) => fs.existsSync(f));
        if (next) walk(next);
      }
    };
    walk(path.resolve(__dirname, 'PlainBox.tsx'));
    const names = [...seen].map((f) => path.basename(f));
    expect(names).toContain('growBox.ts');
    for (const heavy of ['Composer.tsx', 'MessageBox.tsx', 'ModelControl.tsx', 'MentionMenu.tsx', 'SlashMenu.tsx', 'Show.tsx', 'DisplayShot.tsx']) expect(names).not.toContain(heavy);
  });
});
