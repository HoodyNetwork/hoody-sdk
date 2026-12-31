// Vitest: a key in a message box changes nothing in the page but the box's own text. Counted, never timed: a changed child node there makes
// the browser ask every :has() rule above the box again, in a long chat thousands of elements for one key.
import { render, screen, userEvent } from '@app/testing';
import { act } from '@testing-library/react';
import { useRef, useState } from 'react';
import { afterEach, describe, expect, it } from 'vitest';
import { MessageBox } from '../chat/MessageBox';
import { PlainBox } from '../chat/PlainBox';

const NONE = [] as const;
const STAY = () => undefined;
let say: (words: string) => void = STAY;

function useDraft(start: string) {
  const [draft, setDraft] = useState(start);
  const input = useRef<HTMLTextAreaElement>(null);
  say = setDraft;
  return { draft, setDraft, inputRef: input, placeholder: 'Say it', label: 'Message to Chief', max: 4000, canSend: draft !== '', onSend: () => setDraft(''), sendLabel: 'Send to Chief' };
}
const Whole = ({ start = '' }: { start?: string }) => <MessageBox {...useDraft(start)} notes={NONE} attachments={NONE} onRemoveAttachment={STAY} flash={false} onTyping={STAY} />;
const Light = ({ start = '' }: { start?: string }) => <PlainBox {...useDraft(start)} />;

let watch: MutationObserver | null = null;
/** From now on: the changes of what stands in the box as its child nodes. (Most are handed over while a key is awaited, so they are kept.) */
const inBox = (box: HTMLElement) => {
  const seen: MutationRecord[] = [];
  watch = new MutationObserver((some) => { seen.push(...some); });
  watch.observe(box, { childList: true, characterData: true, subtree: true });
  return () => { seen.push(...watch!.takeRecords()); return seen.length; };
};
/** The browser's own default, past what the box answers for it. */
const writeDefault = (box: HTMLTextAreaElement, words: string) => Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'defaultValue')!.set!.call(box, words);
afterEach(() => { watch?.disconnect(); watch = null; });

describe.each([['the message box', Whole], ['the light box', Light]])('%s', (_, Box) => {
  it('takes keys without a change of its child nodes', async () => {
    render(<Box />);
    const box = screen.getByRole<HTMLTextAreaElement>('textbox', { name: 'Message to Chief' });
    const changes = inBox(box);
    await userEvent.type(box, 'We go');
    expect(box.value).toBe('We go');
    expect(changes()).toBe(0);
    writeDefault(box, 'We go');
    expect(changes(), 'such a write is seen here').toBeGreaterThan(0);
  });

  it('holds what it is given: a kept draft, words put in, line breaks, and nothing once it is sent', async () => {
    render(<Box start="A kept draft" />);
    const box = screen.getByRole<HTMLTextAreaElement>('textbox', { name: 'Message to Chief' });
    expect(box.value).toBe('A kept draft');
    act(() => say('Two\nlines'));
    expect(box.value).toBe('Two\nlines');
    await userEvent.click(screen.getByRole('button', { name: 'Send to Chief' }));
    expect(box.value).toBe('');
    expect(box.placeholder).toBe('Say it');
    await userEvent.type(box, 'Next');
    expect(box.value).toBe('Next');
  });
});
