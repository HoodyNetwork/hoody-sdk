// The width of a chat: dragged at both edges, by keyboard, by the button; remembered once for all chats; always a maximum.
import { act, fireEvent, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ChatEdges, ChatWidthButton } from './ChatWidth';
import { CHAT_FULL, forgetChatWidth } from './chatWidth';

const KEY = 'hub.v3.pane.chat.column';
let room = 1600;
// As in a browser each is told with a list: the open tooltip of the button (react-aria) reads its length.
const observers = new Set<(entries: readonly unknown[]) => void>();
class FakeRO {
  constructor(private readonly on: (entries: readonly unknown[]) => void) { observers.add(on); }
  observe() { /* `resize` below tells */ }
  unobserve() { observers.delete(this.on); }
  disconnect() { observers.delete(this.on); }
}
const resize = (px: number) => act(() => { room = px; observers.forEach((f) => f([{}])); });
const root = () => document.documentElement.style;
const Chat = () => <div data-chat-room=""><ChatWidthButton /><ChatEdges /></div>;
const handle = () => screen.getByRole('separator', { name: 'Width of the chat' });
const button = () => screen.queryByRole('button', { name: 'Full width' });
const both = () => [...document.querySelectorAll<HTMLElement>('[role=separator]')];

function drag(el: HTMLElement, by: number) {
  fireEvent.pointerDown(el, { button: 0, pointerId: 1, clientX: 500 });
  fireEvent.pointerMove(el, { pointerId: 1, clientX: 500 + by });
  fireEvent.pointerUp(el, { pointerId: 1, clientX: 500 + by });
}

beforeEach(() => {
  room = 1600;
  localStorage.clear();
  forgetChatWidth();
  vi.stubGlobal('ResizeObserver', FakeRO);
  vi.spyOn(HTMLElement.prototype, 'clientWidth', 'get').mockImplementation(() => room);
  HTMLElement.prototype.setPointerCapture = () => undefined;
  HTMLElement.prototype.hasPointerCapture = () => false;
});
afterEach(() => {
  observers.clear();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

describe('the edges', () => {
  it('nothing chosen writes nothing: the look keeps its own width', () => {
    render(<Chat />);
    expect(root().getPropertyValue('--conversation-width')).toBe('');
    expect(localStorage.getItem(KEY)).toBeNull();
    expect(handle()).toHaveAttribute('aria-valuenow', '760');
    expect(handle()).toHaveAttribute('aria-valuemin', '480');
    expect(handle()).toHaveAttribute('aria-valuemax', '1600');
  });

  it('the column grows on both sides, so the edge stays under the pointer, and either edge does it', () => {
    render(<Chat />);
    const [start, end] = both() as [HTMLElement, HTMLElement];
    drag(end, 100);
    expect(root().getPropertyValue('--conversation-width')).toBe('960px');
    drag(start, -50);
    expect(root().getPropertyValue('--conversation-width')).toBe('1060px');
    expect(localStorage.getItem(KEY)).toBe('1060');
    // A move after the button is up drags nothing.
    fireEvent.pointerMove(end, { pointerId: 1, clientX: 900 });
    expect(localStorage.getItem(KEY)).toBe('1060');
  });

  it('never under 480 and never over the room', () => {
    render(<Chat />);
    drag(handle(), -900);
    expect(localStorage.getItem(KEY)).toBe('480');
    drag(handle(), 5000);
    expect(localStorage.getItem(KEY)).toBe('1600');
  });

  it('a double click goes back to normal', () => {
    render(<Chat />);
    drag(handle(), 100);
    fireEvent.doubleClick(handle());
    expect(root().getPropertyValue('--conversation-width')).toBe('');
    expect(handle()).toHaveAttribute('aria-valuenow', '760');
  });

  it('by keyboard: arrows, Home, End, Enter; one stop for the two edges', async () => {
    const user = userEvent.setup();
    render(<Chat />);
    await user.tab();
    await user.tab();
    expect(handle()).toHaveFocus();
    await user.keyboard('{ArrowRight}');
    expect(handle()).toHaveAttribute('aria-valuenow', '776');
    await user.keyboard('{ArrowLeft}{ArrowLeft}');
    expect(handle()).toHaveAttribute('aria-valuenow', '744');
    await user.keyboard('{Home}');
    expect(handle()).toHaveAttribute('aria-valuenow', '480');
    await user.keyboard('{End}');
    expect(handle()).toHaveAttribute('aria-valuenow', '1600');
    await user.keyboard('{Enter}');
    expect(handle()).toHaveAttribute('aria-valuenow', '760');
    expect(both().filter((x) => x.tabIndex === 0)).toHaveLength(1);
  });

  it('no text is selected by a drag', () => {
    render(<Chat />);
    expect(fireEvent.mouseDown(handle())).toBe(false);
  });
});

describe('remembered', () => {
  it('for all chats at once, and by the next page', () => {
    const { unmount } = render(<><Chat /><Chat /></>);
    drag(both()[1] as HTMLElement, 100);
    expect(both().map((x) => x.getAttribute('aria-valuenow'))).toEqual(['960', '960', '960', '960']);
    unmount();
    forgetChatWidth();
    render(<Chat />);
    expect(handle()).toHaveAttribute('aria-valuenow', '960');
    expect(root().getPropertyValue('--conversation-width')).toBe('960px');
  });

  it.each(['', 'wide', '-5', '12', 'NaN', '1e99', '{"w":900}'])('a broken value (%s) is the normal width', (v) => {
    localStorage.setItem(KEY, v);
    render(<Chat />);
    expect(handle()).toHaveAttribute('aria-valuenow', '760');
    expect(root().getPropertyValue('--conversation-width')).toBe('');
  });

  it('a store that refuses changes nothing for this visit', () => {
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => { throw new Error('refused'); });
    render(<Chat />);
    drag(handle(), 100);
    expect(handle()).toHaveAttribute('aria-valuenow', '960');
  });
});

describe('a maximum', () => {
  it('less room makes it narrower and forgets nothing: the width comes back with the room', () => {
    localStorage.setItem(KEY, '1200');
    render(<Chat />);
    expect(handle()).toHaveAttribute('aria-valuenow', '1200');
    resize(900);
    expect(handle()).toHaveAttribute('aria-valuenow', '900');
    expect(localStorage.getItem(KEY)).toBe('1200');
    resize(1600);
    expect(handle()).toHaveAttribute('aria-valuenow', '1200');
  });

  it('a phone has neither edges nor button', () => {
    room = 358;
    render(<Chat />);
    expect(both()).toHaveLength(0);
    expect(button()).toBeNull();
  });
});

describe('the button', () => {
  it('takes the whole width and gives the normal one back, and says which it is', async () => {
    const user = userEvent.setup();
    render(<Chat />);
    expect(button()).toHaveAttribute('aria-pressed', 'false');
    await user.click(button() as HTMLElement);
    expect(localStorage.getItem(KEY)).toBe(String(CHAT_FULL));
    expect(button()).toHaveAttribute('aria-pressed', 'true');
    expect(handle()).toHaveAttribute('aria-valuenow', '1600');
    resize(2300);
    expect(handle()).toHaveAttribute('aria-valuenow', '2300');
    await user.click(button() as HTMLElement);
    expect(root().getPropertyValue('--conversation-width')).toBe('');
    expect(button()).toHaveAttribute('aria-pressed', 'false');
  });

  it('is not there while there is nothing to win', () => {
    room = 770;
    render(<Chat />);
    expect(button()).toBeNull();
    resize(1100);
    expect(button()).not.toBeNull();
  });
});
