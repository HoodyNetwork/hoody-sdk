// Vitest: a file dropped anywhere on a conversation reaches the box on the screen, and the layer says so before the drop.
import { act, createEvent, fireEvent, render, screen } from '@testing-library/react';
import { useRef, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { ChatDrop, type ChatDropProps } from './ChatDrop';
import strings from './ChatDrop.strings.en.json';

const picture = new File(['x'], 'a.png', { type: 'image/png' });
const notes = new File(['x'], 'notes.md', { type: 'text/markdown' });
const carry = (...files: File[]) => ({ dataTransfer: { types: ['Files'], files, items: files.map((f) => ({ kind: 'file', type: f.type })), dropEffect: '' } });

function Box({ name = 'box', ...p }: Partial<Omit<ChatDropProps, 'box'>> & { name?: string }) {
  const box = useRef<HTMLDivElement>(null);
  return <div ref={box} data-testid={name}><ChatDrop box={box} hasUsualLimits {...p} /></div>;
}
const Chat = ({ children, name = 'log' }: { children: ReactNode; name?: string }) => (
  <div data-file-zone=""><div data-testid={name}>messages</div>{children}</div>
);
const layer = () => document.querySelector('[data-chat-drop]');
/** Fires it and answers whether the browser was kept from opening the file. */
function fire(kind: 'dragOver' | 'drop', el: Element, init: object) {
  const e = createEvent[kind](el, init);
  fireEvent(el, e);
  return { isKept: e.defaultPrevented, effect: (e as unknown as { dataTransfer: { dropEffect: string } }).dataTransfer.dropEffect };
}

afterEach(() => { vi.useRealTimers(); });

describe('ChatDrop', () => {
  it('over the messages the layer says what a drop does, how many and what fits; the drop reaches the box', () => {
    const onFiles = vi.fn();
    render(<Chat><Box onFiles={onFiles} /></Chat>);
    expect(layer()).toBeNull();
    expect(fire('dragOver', screen.getByTestId('log'), carry(picture, picture))).toEqual({ isKept: true, effect: 'copy' });
    expect(layer()).toHaveTextContent(`${strings.add}2 images${strings.fits}`);
    fire('dragOver', screen.getByTestId('log'), carry(picture, notes));
    expect(layer()).toHaveTextContent('2 files');
    expect(fire('drop', screen.getByTestId('log'), carry(picture, notes)).isKept).toBe(true);
    expect(onFiles).toHaveBeenCalledExactlyOnceWith([picture, notes]);
    expect(layer()).toBeNull();
  });

  it('a box that cannot take files now says why, and its host still hears of the drop', () => {
    const onFiles = vi.fn();
    render(<Chat><Box onFiles={onFiles} why="This Bot takes no files." hasUsualLimits={false} /></Chat>);
    fire('dragOver', screen.getByTestId('log'), carry(picture));
    expect(layer()?.textContent).toBe('This Bot takes no files.');
    fire('drop', screen.getByTestId('log'), carry(picture));
    expect(onFiles).toHaveBeenCalledOnce();
  });

  it('a box without files says so, takes none, and the browser does not open the file', () => {
    render(<Chat><Box /></Chat>);
    expect(fire('dragOver', screen.getByTestId('log'), carry(picture))).toEqual({ isKept: true, effect: 'none' });
    expect(layer()?.textContent).toBe(strings.none);
    expect(fire('drop', screen.getByTestId('log'), carry(picture)).isKept).toBe(true);
  });

  it('beside every conversation: no layer, nothing taken, and the browser does not open the file', () => {
    const onFiles = vi.fn();
    render(<><p>menu</p><Chat><Box onFiles={onFiles} /></Chat></>);
    expect(fire('dragOver', screen.getByText('menu'), carry(picture))).toEqual({ isKept: true, effect: 'none' });
    expect(layer()).toBeNull();
    expect(fire('drop', screen.getByText('menu'), carry(picture)).isKept).toBe(true);
    expect(onFiles).not.toHaveBeenCalled();
  });

  it('text and links are left to the browser', () => {
    render(<Chat><Box onFiles={vi.fn()} /></Chat>);
    expect(fire('dragOver', screen.getByTestId('log'), { dataTransfer: { types: ['text/plain'], files: [], items: [] } }).isKept).toBe(false);
    expect(layer()).toBeNull();
  });

  it('what takes files itself inside the conversation keeps them, a drawn dialog too', () => {
    const onFiles = vi.fn(), own = vi.fn();
    render(
      <Chat>
        <div data-testid="own" onDragOver={(e) => { e.preventDefault(); }} onDrop={(e) => { e.preventDefault(); own(); }} />
        {createPortal(<div role="dialog" aria-label="On top">on top</div>, document.body)}
        <Box onFiles={onFiles} />
      </Chat>,
    );
    fire('dragOver', screen.getByTestId('log'), carry(picture));
    expect(layer()).not.toBeNull();
    fire('dragOver', screen.getByTestId('own'), carry(picture));
    expect(layer()).toBeNull();
    fire('drop', screen.getByTestId('own'), carry(picture));
    fire('drop', screen.getByText('on top'), carry(picture));
    expect(own).toHaveBeenCalledOnce();
    expect(onFiles).not.toHaveBeenCalled();
  });

  it('the details beside a conversation are no part of it', () => {
    const onFiles = vi.fn();
    render(<Chat><aside data-details-panel="">details</aside><Box onFiles={onFiles} /></Chat>);
    fire('drop', screen.getByText('details'), carry(picture));
    expect(onFiles).not.toHaveBeenCalled();
  });

  it('several conversations: each takes what is dropped on it; one put away takes none', () => {
    const a = vi.fn(), b = vi.fn(), c = vi.fn();
    render(<><Chat name="a"><Box onFiles={a} /></Chat><Chat name="b"><Box onFiles={b} /></Chat><Chat name="c"><div inert><Box onFiles={c} /></div></Chat></>);
    for (const x of ['b', 'c']) fire('drop', screen.getByTestId(x), carry(picture));
    expect([a, b, c].map((f) => f.mock.calls.length)).toEqual([0, 1, 0]);
  });

  it('two boxes in one conversation: a box under the pointer takes it, else the one at the foot', () => {
    const card = vi.fn(), foot = vi.fn();
    render(<Chat><Box name="card" onFiles={card} /><Box name="foot" onFiles={foot} /></Chat>);
    fire('drop', screen.getByTestId('log'), carry(picture));
    fire('drop', screen.getByTestId('card'), carry(picture));
    expect([card, foot].map((f) => f.mock.calls.length)).toEqual([1, 1]);
  });

  it('another conversation in the same place: the drop goes to the one on the screen', () => {
    const first = vi.fn(), second = vi.fn();
    const r = render(<Chat><Box onFiles={first} /></Chat>);
    fire('dragOver', screen.getByTestId('log'), carry(picture));
    r.rerender(<Chat><Box onFiles={second} /></Chat>);
    fire('drop', screen.getByTestId('log'), carry(picture));
    expect(first).not.toHaveBeenCalled();
    expect(second).toHaveBeenCalledOnce();
  });

  it('crossing inner parts keeps the layer; leaving the window takes it away, and so does a drag that goes silent', () => {
    vi.useFakeTimers();
    render(<Chat><Box onFiles={vi.fn()} /></Chat>);
    const log = screen.getByTestId('log');
    fire('dragOver', log, carry(picture));
    fireEvent.dragLeave(log, { ...carry(picture), relatedTarget: null });
    fire('dragOver', log, carry(picture));
    act(() => { vi.advanceTimersByTime(200); });
    expect(layer()).not.toBeNull();
    fireEvent.dragLeave(log, { ...carry(picture), relatedTarget: null });
    act(() => { vi.advanceTimersByTime(200); });
    expect(layer()).toBeNull();
    fire('dragOver', log, carry(picture));
    act(() => { vi.advanceTimersByTime(2000); });
    expect(layer()).toBeNull();
  });
});
