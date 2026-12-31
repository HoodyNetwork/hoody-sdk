// The hold of a list that changes by itself: from a press to its click it stays the picture that was pressed, and no way of ending a
// press leaves it so for ever.
// drawn: the hold lies between a press, a new drawing and its click, which only a drawn list has
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { createPortal } from 'react-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { Steady, useAsPressed, useHold } from './hold';

function List({ names }: { names: readonly string[] }) {
  const { still, pressed, on } = useHold();
  const picture = <ul>{names.map((n) => <li key={n}>{n}</li>)}</ul>;
  return <><div {...on} data-testid="list" data-still={still}>{useAsPressed(picture, pressed)}{createPortal(<p>dialog</p>, document.body)}</div></>;
}
const rows = () => screen.getAllByRole('listitem').map((x) => x.textContent);
const still = () => screen.getByTestId('list').dataset.still === 'true';
const pointer = (type: string, at: EventTarget, o: Record<string, unknown> = {}) =>
  act(() => { at.dispatchEvent(Object.assign(new Event(type, { bubbles: true }), { pointerId: 1, pointerType: 'mouse', button: 0, buttons: 1, ...o })); });
const wait = (ms: number) => act(() => { vi.advanceTimersByTime(ms); });

let show: (names: readonly string[]) => void;
beforeEach(() => {
  vi.useFakeTimers();
  const { rerender } = render(<List names={['a', 'b']} />);
  show = (names) => rerender(<List names={names} />);
});
afterEach(() => { cleanup(); vi.useRealTimers(); });

it('nothing changes between the press and its click; the click shows what is new', () => {
  pointer('pointerdown', screen.getByText('a'));
  show(['b', 'a']);
  pointer('pointerup', document.body);
  expect(rows()).toEqual(['a', 'b']);
  fireEvent.click(screen.getByText('a'));
  expect(rows()).toEqual(['b', 'a']);
});

it.each([
  ['released outside, no click', () => pointer('pointerup', document.body)],
  ['a drag or a scroll takes it over', () => pointer('pointercancel', document.body)],
  ['the window is left', () => act(() => { window.dispatchEvent(new Event('blur')); })],
  ['the mouse comes back with its button up', () => pointer('pointermove', document.body, { buttons: 0 })],
])('a press without a click ends: %s', (_what, end) => {
  pointer('pointerdown', screen.getByText('a'));
  show(['b', 'a']);
  expect(rows()).toEqual(['a', 'b']);
  end();
  wait(150);
  expect(rows()).toEqual(['b', 'a']);
});

it('the second button opens the browser\'s menu and holds no picture', () => {
  pointer('pointerdown', screen.getByText('a'), { button: 2 });
  show(['b', 'a']);
  expect(rows()).toEqual(['b', 'a']);
});

it('the middle button opens a link too: the list waits for it', () => {
  pointer('pointerdown', screen.getByText('a'), { button: 1 });
  show(['b', 'a']);
  expect(rows()).toEqual(['a', 'b']);
  pointer('pointerup', document.body, { button: 1 });
  wait(150);
  expect(rows()).toEqual(['b', 'a']);
});

it('a key ends the hold at once, but not one that is held for the click', () => {
  pointer('pointerdown', screen.getByText('a'));
  fireEvent.keyDown(screen.getByText('a'), { key: 'Control' });
  show(['b', 'a']);
  expect(rows()).toEqual(['a', 'b']);
  fireEvent.keyDown(screen.getByText('a'), { key: 'b' });
  expect(rows()).toEqual(['b', 'a']);
});

it('a text field shows what is typed, however short after the press on it', () => {
  cleanup();
  const Field = ({ value }: { value: string }) => <Steady><input aria-label="Search" value={value} onChange={() => {}} /></Steady>;
  const { rerender } = render(<Field value="alice" />);
  pointer('pointerdown', screen.getByRole('textbox'));
  rerender(<Field value="b" />);
  expect(screen.getByRole('textbox')).toHaveValue('b');
});

it('another finger that is lifted does not end the press', () => {
  pointer('pointerdown', screen.getByText('a'), { pointerType: 'touch' });
  show(['b', 'a']);
  pointer('pointerup', document.body, { pointerId: 2, pointerType: 'touch' });
  wait(1000);
  expect(rows()).toEqual(['a', 'b']);
});

it('a pointer in a dialog that a row opened is not on the list', () => {
  pointer('pointermove', screen.getByText('dialog'));
  expect(still()).toBe(false);
  pointer('pointermove', screen.getByText('a'));
  expect(still()).toBe(true);
});

it('the list stands still as long as the menu of a row is open, also when the mouse has left it', () => {
  cleanup();
  function WithMenu({ open }: { open: boolean }) {
    const { still: held, on } = useHold();
    return <div {...on} data-testid="list" data-still={held}><button type="button" aria-haspopup="menu" aria-expanded={open}>dots</button></div>;
  }
  const { rerender } = render(<WithMenu open={false} />);
  pointer('pointerdown', screen.getByText('dots'));
  rerender(<WithMenu open />);
  fireEvent.pointerOut(screen.getByText('dots'), { pointerType: 'mouse', relatedTarget: document.body });
  wait(6000);
  expect(still()).toBe(true);
  rerender(<WithMenu open={false} />);
  wait(300);
  expect(still()).toBe(false);
});

describe('the list is drawn anew between press and click', () => {
  const opened: string[] = [];
  function Links({ names }: { names: readonly string[] }) {
    const { on } = useHold();
    return <div {...on}>{names.map((n) => <a key={n} data-row="" href={'#' + n} onClick={(e) => { e.preventDefault(); opened.push(n); }}>{n}</a>)}</div>;
  }
  const at = { clientX: 20, clientY: 20 };
  const press = (name: string) => pointer('pointerdown', screen.getByText(name), { pointerType: 'touch', ...at });
  beforeEach(() => { opened.length = 0; cleanup(); });

  it('what was pressed opens, not the row that stands there now', () => {
    const { rerender } = render(<Links key="1" names={['x', 'y']} />);
    press('x');
    rerender(<Links key="2" names={['y', 'x']} />);
    fireEvent.click(screen.getByText('y'), at);
    expect(opened).toEqual(['x']);
    fireEvent.click(screen.getByText('y'), at);
    expect(opened).toEqual(['x', 'y']);
  });

  it('when it is gone nothing opens', () => {
    const { rerender } = render(<Links key="1" names={['x', 'y']} />);
    press('x');
    rerender(<Links key="2" names={['y']} />);
    fireEvent.click(screen.getByText('y'), at);
    expect(opened).toEqual([]);
  });

  it('the click that is passed on keeps the key that opens a new tab', () => {
    const { rerender } = render(<Links key="1" names={['x', 'y']} />);
    const held: boolean[] = [];
    const see = (e: Event) => { held.push((e as globalThis.MouseEvent).ctrlKey); };
    press('x');
    rerender(<Links key="2" names={['y', 'x']} />);
    screen.getByText('x').addEventListener('click', see);
    fireEvent.click(screen.getByText('y'), { ...at, ctrlKey: true });
    expect([opened, held]).toEqual([['x'], [true]]);
  });

  it('a press that was given up is not remembered, and a click in a dialog is its own', () => {
    const outside: string[] = [];
    function WithDialog() {
      const { on } = useHold();
      return <div {...on}><a href="#x">x</a>{createPortal(<button type="button" onClick={() => outside.push('yes')}>Yes</button>, document.body)}</div>;
    }
    render(<WithDialog />);
    press('x');
    fireEvent.click(screen.getByText('Yes'), at);
    expect(outside).toEqual(['yes']);
    cleanup();
    render(<Links names={['x', 'y']} />);
    press('x');
    pointer('pointercancel', document.body, { pointerType: 'touch' });
    fireEvent.click(screen.getByText('y'), at);
    expect(opened).toEqual(['y']);
  });

  it('a click somewhere else is its own', () => {
    render(<Links names={['x', 'y']} />);
    press('x');
    fireEvent.click(screen.getByText('y'), { clientX: 20, clientY: 80 });
    expect(opened).toEqual(['y']);
  });
});

it('Steady: what stands in it stays from the press to the click', () => {
  cleanup();
  const Names = ({ names }: { names: readonly string[] }) => <Steady><ul>{names.map((n) => <li key={n}>{n}</li>)}</ul></Steady>;
  const { rerender } = render(<Names names={['a', 'b']} />);
  pointer('pointerdown', screen.getByText('a'));
  rerender(<Names names={['b', 'a']} />);
  expect(rows()).toEqual(['a', 'b']);
  fireEvent.click(screen.getByText('a'));
  expect(rows()).toEqual(['b', 'a']);
});

it('a place inside the hold that opens the rows itself never sees the click that landed on another row', () => {
  cleanup();
  const picked: string[] = [];
  function Rows({ names }: { names: readonly string[] }) {
    const { on } = useHold();
    const pick = (e: { target: EventTarget; preventDefault: () => void }) => { e.preventDefault(); picked.push((e.target as Element).textContent); };
    // eslint-disable-next-line jsx-a11y/click-events-have-key-events, jsx-a11y/no-static-element-interactions -- the links inside take the keyboard
    return <div {...on}><div onClickCapture={pick}>{names.map((n) => <a key={n} href={'#' + n}>{n}</a>)}</div></div>;
  }
  const at = { clientX: 20, clientY: 20 };
  const { rerender } = render(<Rows key="1" names={['x', 'y']} />);
  pointer('pointerdown', screen.getByText('x'), { pointerType: 'touch', ...at });
  rerender(<Rows key="2" names={['y', 'x']} />);
  fireEvent.click(screen.getByText('y'), at);
  expect(picked).toEqual(['x']);
});
