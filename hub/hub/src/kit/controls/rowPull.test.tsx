// A row that runs over sideways is pulled with the mouse and moved by the wheel (rowPull.ts). There is no layout here, so a row's
// widths are said by hand; that every row of the Hub is found and slides is seen in a browser.
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { installRowPull } from './rowPull';
import { Tabs } from './Tabs';

let stop = () => {};
beforeEach(() => { stop = installRowPull(); });
afterEach(() => { stop(); cleanup(); });

/** The row as wide as said, with a scroll place that ends where the row does. */
function runsOver(row: HTMLElement, { room = 300, wide = 800 } = {}) {
  let at = 0;
  row.style.overflowX = 'auto';
  row.setPointerCapture = () => undefined;
  Object.defineProperties(row, {
    clientWidth: { value: room }, scrollWidth: { value: wide, configurable: true }, clientHeight: { value: 44 }, offsetHeight: { value: 44 }, scrollHeight: { value: 44 },
    scrollLeft: { get: () => at, set: (x: number) => { at = Math.max(0, Math.min(wide - room, x)); } },
  });
  return row;
}

const mouse = { pointerType: 'mouse', pointerId: 1, button: 0, buttons: 1, bubbles: true, cancelable: true };
/** A press by mouse as a browser sends it, let go `by` px further. */
function pull(el: Element, by: number, { up = 0 } = {}) {
  const send = (type: string, x: number, y = 0, more = {}) => el.dispatchEvent(new PointerEvent(type, { ...mouse, clientX: x, clientY: y, ...more }));
  send('pointerdown', 200);
  el.dispatchEvent(new MouseEvent('mousedown', { button: 0, bubbles: true, cancelable: true }));
  for (const part of [0.25, 0.5, 0.75, 1]) send('pointermove', 200 + by * part, up * part);
  send('pointerup', 200 + by, up, { buttons: 0 });
  el.dispatchEvent(new MouseEvent('click', { button: 0, detail: 1, bubbles: true, cancelable: true }));
}

function row(attributes: Record<string, string> = {}) {
  const pressed = vi.fn();
  render(<div data-testid="row"><button type="button" onClick={pressed} {...attributes}>One</button><button type="button">Two</button></div>);
  return { row: runsOver(screen.getByTestId('row')), one: screen.getByText('One'), pressed };
}

describe('a row that runs over', () => {
  it('slides with a pull, which presses nothing', () => {
    const t = row();
    pull(t.one, -80);
    expect(t.row.scrollLeft).toBe(80);
    expect(t.pressed).not.toHaveBeenCalled();
  });

  it.each([0, 3, 6, -6])('a mouse that moves %s px presses, and the row stays', (by) => {
    const t = row();
    pull(t.one, by);
    expect(t.row.scrollLeft).toBe(0);
    expect(t.pressed).toHaveBeenCalledTimes(1);
    expect(t.one).toHaveFocus();
  });

  it('the press after a pull counts again', async () => {
    const t = row();
    pull(t.one, -80);
    await new Promise((r) => setTimeout(r, 1));
    pull(t.one, 0);
    expect(t.pressed).toHaveBeenCalledTimes(1);
  });

  it('a pull up or down is none', () => {
    const t = row();
    pull(t.one, 10, { up: 40 });
    expect(t.row.scrollLeft).toBe(0);
  });

  it('what is moved by a pull of its own keeps it', () => {
    const t = row({ draggable: 'true' });
    pull(t.one, -80);
    expect(t.row.scrollLeft).toBe(0);
  });

  it('one that is held long to open something is told that the hold is over', () => {
    const t = row({ 'data-own-hold': '' });
    const [down, over] = [vi.fn(), vi.fn()];
    t.one.addEventListener('pointerdown', down);
    t.one.addEventListener('pointercancel', over);
    pull(t.one, -80);
    expect(down).toHaveBeenCalledTimes(1);
    expect(over).toHaveBeenCalledTimes(1);
    expect(t.row.scrollLeft).toBe(80);
  });

  it('what a long hold opens keeps the focus when the mouse is let go', () => {
    const t = row({ 'data-own-hold': '' });
    t.one.dispatchEvent(new PointerEvent('pointerdown', mouse));
    t.one.dispatchEvent(new MouseEvent('mousedown', { button: 0, bubbles: true, cancelable: true }));
    expect(t.one).toHaveFocus();
    const menu = screen.getByText('Two');
    menu.focus();
    t.one.dispatchEvent(new PointerEvent('pointerup', { ...mouse, buttons: 0 }));
    expect(menu).toHaveFocus();
  });

  it('does not snap while it is pulled, and does again after it', () => {
    const t = row();
    const seen: string[] = [];
    t.one.addEventListener('pointermove', () => seen.push(t.row.style.getPropertyValue('scroll-snap-type')));
    pull(t.one, -80);
    expect(seen.at(-1)).toBe('none');
    expect(t.row.style.getPropertyValue('scroll-snap-type')).toBe('');
  });

  it('a row that fits is left alone', () => {
    const t = row();
    Object.defineProperty(t.row, 'scrollWidth', { value: 300 });
    pull(t.one, -80);
    expect(t.row.scrollLeft).toBe(0);
    expect(t.pressed).toHaveBeenCalledTimes(1);
  });
});

describe('the wheel over a row', () => {
  const over = (el: Element) => el.dispatchEvent(new PointerEvent('pointerover', { ...mouse, buttons: 0 }));
  /** Whether the page may scroll with this turn. */
  const turn = (el: Element, deltaY: number) => fireEvent.wheel(el, { deltaY });

  it('moves it, and at its end the page scrolls again', () => {
    const t = row();
    over(t.one);
    expect(turn(t.one, 300)).toBe(false);
    expect(turn(t.one, 300)).toBe(false);
    expect(t.row.scrollLeft).toBe(500);
    expect(turn(t.one, 300)).toBe(true);
  });

  it('does not snap until the pointer has left the row', () => {
    const t = row();
    over(t.one);
    turn(t.one, 100);
    expect(t.row.style.getPropertyValue('scroll-snap-type')).toBe('none');
    over(document.body);
    expect(t.row.style.getPropertyValue('scroll-snap-type')).toBe('');
  });

  it('at its start a turn up is the page\'s', () => {
    const t = row();
    over(t.one);
    expect(turn(t.one, -100)).toBe(true);
  });

  it('a page that scrolls by under the pointer is not caught by the row', () => {
    const t = row();
    turn(document.body, 100);
    over(t.one);
    expect(turn(t.one, 100)).toBe(true);
    expect(t.row.scrollLeft).toBe(0);
  });
});

describe('the kit\'s tabs, which are chosen by the press itself', () => {
  function tabs() {
    const onChange = vi.fn();
    render(<Tabs label="Places" items={[{ id: 'a', label: 'First' }, { id: 'b', label: 'Second' }]} value="a" onChange={onChange} />);
    const tab = screen.getByRole('tab', { name: 'Second' });
    runsOver(screen.getByRole('tablist').parentElement!);
    return { onChange, tab };
  }

  it('a pull that begins on a tab does not choose it', () => {
    const t = tabs();
    pull(t.tab, -80);
    expect(t.onChange).not.toHaveBeenCalled();
  });

  it('a short press does, once', async () => {
    const t = tabs();
    await userEvent.click(t.tab);
    expect(t.onChange.mock.calls).toEqual([['b']]);
  });
});
