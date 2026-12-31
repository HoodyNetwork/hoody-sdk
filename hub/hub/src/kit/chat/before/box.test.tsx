// The clock and Up in a chat's message box: what they bring back, what stays, and when Repeat may send.
import { fireEvent, render, screen } from '@testing-library/react';
import { useRef, useState } from 'react';
import { describe, expect, it, vi } from 'vitest';
import { CoreQueryProvider } from '@core';
import { Composer } from '../../agent/Composer';
import { ownMessages } from './own';
import { sentIn, useSentHere, type SentHere } from './useSentHere';

const SENT: SentHere[] = [
  { id: 'z', text: 'One\nTwo', at: 500 },
  { id: 'a', text: 'Show the free disk space', at: 1000 },
  { id: 'b', text: '/clear', at: 2000 },
  { id: 'c', text: 'Restart the web server', at: 3000, files: ['log.txt'] },
];

function Box({ start = '', free = true, send = vi.fn(), onSend = vi.fn() }: { start?: string; free?: boolean; send?: (raw: string) => void; onSend?: () => void }) {
  const [draft, setDraft] = useState(start);
  const input = useRef<HTMLTextAreaElement>(null);
  const before = useSentHere(() => SENT, { isEmpty: draft === '', isFree: free, send });
  return (
    <Composer
      draft={draft} setDraft={setDraft} inputRef={input} placeholder="Message" max={4000} canSend={draft !== ''} onSend={onSend}
      notes={[]} attachments={[]} onRemoveAttachment={() => undefined} flash={false} onTyping={() => undefined} before={before}
    />
  );
}
const show = (props: Parameters<typeof Box>[0] = {}) => {
  render(<CoreQueryProvider><Box {...props} /></CoreQueryProvider>);
  return screen.getByRole<HTMLTextAreaElement>('textbox');
};
const open = () => fireEvent.click(screen.getByRole('button', { name: 'Messages you sent' }));

describe('Up in the message box', () => {
  it('goes back through the messages, down again, and Escape clears', () => {
    const box = show();
    fireEvent.keyDown(box, { key: 'ArrowUp' });
    expect(box.value).toBe('Restart the web server');
    fireEvent.keyDown(box, { key: 'ArrowUp' });
    fireEvent.keyDown(box, { key: 'ArrowUp' });
    expect(box.value).toBe('Show the free disk space');
    fireEvent.keyDown(box, { key: 'ArrowDown' });
    expect(box.value).toBe('/clear');
    fireEvent.keyDown(box, { key: 'Escape' });
    expect(box.value).toBe('');
  });

  it('moves through the lines of a message first, and leaves a selection to the box', () => {
    const box = show();
    fireEvent.keyDown(box, { key: 'ArrowUp' });
    fireEvent.keyDown(box, { key: 'ArrowUp' });
    fireEvent.keyDown(box, { key: 'ArrowUp' });
    fireEvent.keyDown(box, { key: 'ArrowUp' });
    expect(box.value).toBe('One\nTwo');
    box.setSelectionRange(1, 1);
    fireEvent.keyDown(box, { key: 'ArrowDown' });
    box.setSelectionRange(0, 3);
    fireEvent.keyDown(box, { key: 'Escape' });
    expect(box.value).toBe('One\nTwo');
    box.setSelectionRange(7, 7);
    fireEvent.keyDown(box, { key: 'ArrowDown' });
    expect(box.value).toBe('Show the free disk space');
  });

  it('leaves words the person wrote alone', () => {
    const box = show({ start: 'half a thought' });
    fireEvent.keyDown(box, { key: 'ArrowUp' });
    expect(box.value).toBe('half a thought');
    fireEvent.change(box, { target: { value: '' } });
    fireEvent.keyDown(box, { key: 'ArrowUp' });
    fireEvent.change(box, { target: { value: 'Restart the web server now' } });
    fireEvent.keyDown(box, { key: 'Escape' });
    expect(box.value).toBe('Restart the web server now');
  });
});

describe('the clock of an open chat', () => {
  it('puts a message under the words that are there', () => {
    const box = show({ start: 'First this:' });
    open();
    fireEvent.click(screen.getByRole('button', { name: 'Put it into the box: Show the free disk space' }));
    expect(box.value).toBe('First this:\nShow the free disk space');
  });

  it('repeats a message as it was, and never a command', () => {
    const send = vi.fn();
    show({ send });
    open();
    expect(screen.queryByRole('button', { name: 'Repeat: /clear' })).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Repeat: Restart the web server' }));
    expect(send.mock.calls).toEqual([['Restart the web server']]);
  });

  it.each([{ start: 'mine' }, { free: false }])('offers no Repeat with %o', (props) => {
    show(props);
    open();
    expect(screen.queryAllByRole('button', { name: /^Repeat/u })).toHaveLength(0);
  });
});

it('the same words written later are the person\'s own: Escape leaves them', () => {
  const box = show();
  fireEvent.keyDown(box, { key: 'ArrowUp' });
  fireEvent.change(box, { target: { value: '' } });
  fireEvent.change(box, { target: { value: 'Restart the web server' } });
  fireEvent.keyDown(box, { key: 'Escape' });
  expect(box.value).toBe('Restart the web server');
});

it('a page\'s own request is nobody\'s words, and the page that went along is left out', () => {
  expect(ownMessages('Check the rules\n\n\u2060Instructions\u2060\nLook at every rule.')).toEqual([]);
  expect(ownMessages('Why is port 80 open?\n\n\u2060Context\u2060\nfirewall: 3 rules')).toEqual([{ text: 'Why is port 80 open?' }]);
});

it('a message of a Bot, and one with a hidden secret, are not among the sent ones', () => {
  const user = { k: 'user' as const, at: 1 };
  expect(sentIn({ blocks: [{ ...user, key: '1', text: 'mine' }, { ...user, key: '2', text: 'its', sender: 'bot' as const }, { ...user, key: '3', text: 'use [hidden]' }] }).map((m) => m.text)).toEqual(['mine']);
});

it('a message that was not sent, or is drawn cut, is not among the sent ones', () => {
  const user = { k: 'user' as const, at: 1 };
  expect(sentIn({ blocks: [
    { ...user, key: '1', text: 'went' },
    { ...user, key: '2', text: 'did not', note: { text: 'Not sent', bad: true } },
    { ...user, key: '3', text: 'x'.repeat(8000) },
  ] }).map((m) => m.text)).toEqual(['went']);
});
