// Vitest: the edge of a message box. Dragged or moved by keys, the box keeps the height it was given, in every chat and after a reload; a
// double click gives it back to its words. jsdom lays nothing out, so the few sizes asked for are given here.
import { render, screen, userEvent } from '@app/testing';
import { fireEvent } from '@testing-library/react';
import { useRef, useState } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { MessageBox, type MessageBoxProps } from '../chat/MessageBox';
import { forgetBoxHeight } from './boxHeight';

const KEY = 'hub.v3.pane.chat.box';
const NONE = [] as const;
const STAY = () => undefined;
/** What the words need, how high the chat is, and what else stands in the box. */
const ROOM = 800, REST = 60;
let need = 36;
/** How high the messages are beside a box of one line. */
let log = 700;

function Chat({ name = 'Chief', ...more }: { name?: string } & Partial<MessageBoxProps>) {
  const [draft, setDraft] = useState('');
  const input = useRef<HTMLTextAreaElement>(null);
  return (
    <div>
      <div data-messages="" style={{ overflowY: 'auto' }}><div data-thread="" /></div>
      <MessageBox draft={draft} setDraft={setDraft} inputRef={input} placeholder="Say it" label={`Message to ${name}`} max={4000} canSend={draft !== ''} onSend={() => setDraft('')}
        notes={NONE} attachments={NONE} onRemoveAttachment={STAY} flash={false} onTyping={STAY} {...more} />
    </div>
  );
}
const box = (name = 'Chief') => screen.getByRole<HTMLTextAreaElement>('textbox', { name: `Message to ${name}` });
const edge = () => screen.getByRole('separator', { name: 'Height of the message box' });
function drag(by: number) {
  fireEvent.pointerDown(edge(), { button: 0, pointerId: 1, clientY: 500 });
  fireEvent.pointerMove(edge(), { pointerId: 1, clientY: 500 + by });
  fireEvent.pointerUp(edge(), { pointerId: 1, clientY: 500 + by });
}

beforeEach(() => {
  need = 36;
  log = 700;
  localStorage.clear();
  forgetBoxHeight();
  vi.spyOn(HTMLTextAreaElement.prototype, 'scrollHeight', 'get').mockImplementation(() => need);
  vi.spyOn(HTMLElement.prototype, 'offsetHeight', 'get').mockImplementation(function (this: HTMLElement) {
    const words = this instanceof HTMLTextAreaElement ? this : this.querySelector('textarea');
    return words ? (Number.parseFloat(words.style.height) || need) + (words === this ? 0 : REST) : 0;
  });
  // The messages take what the words leave of the room they share with them.
  vi.spyOn(HTMLElement.prototype, 'clientHeight', 'get').mockImplementation(function (this: HTMLElement) {
    if (!this.hasAttribute('data-messages')) return ROOM;
    return log + 36 - (Number.parseFloat(document.querySelector('textarea')?.style.height ?? '') || 36);
  });
  vi.stubGlobal('innerHeight', 1000);
  HTMLElement.prototype.setPointerCapture = STAY;
});
afterEach(() => { vi.restoreAllMocks(); vi.unstubAllGlobals(); });

describe('the edge of a message box', () => {
  it('untouched changes nothing: the box grows with its words', async () => {
    render(<Chat />);
    expect(box().style.height).toBe('36px');
    need = 84;
    await userEvent.type(box(), 'W');
    expect(box().style.height).toBe('84px');
    expect(localStorage.getItem(KEY)).toBeNull();
  });

  it('dragged up the box is higher by as much, and stays so while one writes and after it is sent', async () => {
    render(<Chat />);
    drag(-200);
    expect(box().style.height).toBe('236px');
    expect(localStorage.getItem(KEY)).toBe('236');
    need = 600;
    await userEvent.type(box(), 'Words');
    expect(box().style.height).toBe('236px');
    need = 36;
    await userEvent.type(box(), '{Enter}');
    expect(box().value).toBe('');
    expect(box().style.height).toBe('236px');
    // A move after the button is up drags nothing.
    fireEvent.pointerMove(edge(), { pointerId: 1, clientY: 100 });
    expect(box().style.height).toBe('236px');
  });

  it('never lower than one line, and the whole box never over 70 % of its chat', () => {
    render(<Chat />);
    drag(-5000);
    expect(box().style.height).toBe(`${ROOM * 0.7 - REST}px`);
    drag(5000);
    expect(box().style.height).toBe('36px');
  });

  it('leaves the last message in sight: where a card takes the room, the box gets what is over', () => {
    log = 300;
    render(<Chat />);
    drag(-5000);
    expect(box().style.height).toBe(`${36 + 300 - 180}px`);
  });

  it('a box that long words made higher than that does not get lower when it is pulled up', async () => {
    log = 260;
    need = 240;
    render(<Chat />);
    drag(-50);
    edge().focus();
    await userEvent.keyboard('{ArrowUp}{End}');
    expect(box().style.height).toBe('240px');
    expect(edge()).toHaveAttribute('aria-valuemax', '240');
    fireEvent.pointerDown(edge(), { button: 0, pointerId: 1, clientY: 500 });
    fireEvent.pointerMove(edge(), { pointerId: 1, clientY: 550 });
    expect(box().style.height).toBe(`${36 + 260 - 180}px`);
    // Down and up again, past where it began: as it was, and nothing is chosen.
    fireEvent.pointerMove(edge(), { pointerId: 1, clientY: 480 });
    fireEvent.pointerUp(edge(), { pointerId: 1, clientY: 480 });
    expect(box().style.height).toBe('240px');
    expect(box()).not.toHaveAttribute('data-own-height');
  });

  it('a double click gives it back to its words', () => {
    render(<Chat />);
    drag(-200);
    need = 60;
    fireEvent.doubleClick(edge());
    expect(box().style.height).toBe('60px');
    expect(box()).not.toHaveAttribute('data-own-height');
  });

  it('by keys: the arrows a line each, Home, End, and Enter for automatic', async () => {
    render(<Chat />);
    edge().focus();
    await userEvent.keyboard('{ArrowUp}{ArrowUp}{ArrowDown}');
    expect(box().style.height).toBe('60px');
    expect(edge()).toHaveAttribute('aria-valuenow', '60');
    await userEvent.keyboard('{End}');
    expect(edge()).toHaveAttribute('aria-valuenow', edge().getAttribute('aria-valuemax')!);
    await userEvent.keyboard('{Home}');
    expect(box().style.height).toBe('36px');
    await userEvent.keyboard('{End}{Enter}');
    expect(box().style.height).toBe('36px');
    expect(box()).not.toHaveAttribute('data-own-height');
  });

  it('is one height for every chat, remembered in this browser', () => {
    const { unmount } = render(<><Chat /><Chat name="Support" flush /><Chat name="Scout" middle /></>);
    drag(-100);
    expect(box().style.height).toBe('136px');
    // A box in a card, or in the middle of its column, has no edge and keeps to its words.
    expect(box('Support').style.height).toBe('36px');
    expect(box('Scout').style.height).toBe('36px');
    unmount();
    forgetBoxHeight();
    render(<Chat name="Another" />);
    expect(box('Another').style.height).toBe('136px');
  });

  it('where the box stands at the head of its page, its lower edge is the one that is dragged', () => {
    render(<Chat roomy />);
    drag(100);
    expect(box().style.height).toBe('136px');
  });

  it('is not there on a phone, and a height given on a wider window does not count there', () => {
    localStorage.setItem(KEY, '300');
    vi.stubGlobal('matchMedia', (q: string) => ({ matches: q.includes('width < 600px'), media: q, addEventListener: STAY, removeEventListener: STAY, addListener: STAY, removeListener: STAY }));
    render(<Chat />);
    expect(screen.queryByRole('separator')).toBeNull();
    expect(box().style.height).toBe('36px');
  });
});
