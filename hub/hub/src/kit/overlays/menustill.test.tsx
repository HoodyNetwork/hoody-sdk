// No entry of an open menu moves (Menu.still.ts): on 17 "New version ready" came in above the others, and a press aimed at Logs stopped the computer.
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useState } from 'react';
import { afterEach, expect, it, vi } from 'vitest';
import { ActionMenu, type MenuList } from './Menu';
import { DANGER_STANDS_MS } from './Menu.still';

const row = (id: string, onAction: () => void = () => undefined) => ({ id, label: id, onAction });
const menu = (items: MenuList, open = true) => <ActionMenu label="Acts" isOpen={open} onOpenChange={() => undefined} items={items} />;
const names = () => screen.getAllByRole('menuitem').map((e) => e.dataset.key);
const at = (name: string) => screen.getByRole('menuitem', { name });
const mouse = { pointerId: 1, pointerType: 'mouse', button: 0, buttons: 1 };
const press = (el: Element) => { fireEvent.pointerDown(el, mouse); fireEvent.mouseDown(el); fireEvent.pointerUp(el, mouse); fireEvent.mouseUp(el); fireEvent.click(el); };

afterEach(() => { cleanup(); vi.restoreAllMocks(); });

const BASE = [row('restart'), row('halt'), '-' as const, row('logs')];

it('an entry that comes late joins at the end; the next opening has it in its own place', () => {
  const { rerender } = render(menu(BASE));
  const before = ['restart', 'halt', 'logs'].map(at);
  rerender(menu([row('version'), '-', ...BASE]));
  expect(names()).toEqual(['restart', 'halt', 'logs', 'version']);
  expect(['restart', 'halt', 'logs'].map(at)).toEqual(before);
  rerender(menu([row('version'), '-', ...BASE], false));
  rerender(menu([row('version'), '-', ...BASE]));
  expect(names()).toEqual(['version', 'restart', 'halt', 'logs']);
});

it('two that come one after the other keep the order they came in', () => {
  const { rerender } = render(menu(BASE));
  rerender(menu([...BASE, row('b')]));
  rerender(menu([row('a'), ...BASE, row('b')]));
  expect(names()).toEqual(['restart', 'halt', 'logs', 'b', 'a']);
});

it('an entry that goes stays in its place, greyed, and does nothing', () => {
  const halt = vi.fn();
  const { rerender } = render(menu([row('restart'), row('halt', halt), row('logs')]));
  rerender(menu([row('restart'), row('logs')]));
  expect(names()).toEqual(['restart', 'halt', 'logs']);
  expect(at('halt')).toHaveAttribute('aria-disabled', 'true');
  press(at('halt'));
  expect(halt).not.toHaveBeenCalled();
});

it('a line that comes late is read out and takes no room, one that goes leaves its room', () => {
  const { rerender } = render(menu([row('halt'), { ...row('copy'), description: 'With its files' }, row('logs')]));
  rerender(menu([{ ...row('halt'), isDisabled: true, disabledReason: 'It is starting' }, row('copy'), row('logs')]));
  expect(at('halt')).toHaveAccessibleDescription('It is starting');
  expect(screen.getByText('It is starting').className).toMatch(/offscreen/);
  // The pointer reads it at the label.
  expect(screen.getByTitle('It is starting')).toHaveTextContent('halt');
  expect(screen.getByText('With its files').style.visibility).toBe('hidden');
  expect(at('copy')).not.toHaveAccessibleDescription();
});

it('a row whose line has gone is marked for its signs, a row of a list never: it draws no line under its name', () => {
  const off = { isDisabled: true, disabledReason: 'It is starting' };
  const items = (is: boolean): MenuList => [
    { ...row('halt'), ...(is ? off : {}) }, row('logs'),
    { ...row('copy'), list: [{ ...row('id'), value: 'atlas' }, { ...row('address'), value: 'https://atlas', ...(is ? { ...off, value: off.disabledReason } : {}) }] },
  ];
  const { rerender } = render(menu(items(true)));
  expect(at('halt')).not.toHaveAttribute('data-room-kept');
  rerender(menu(items(false)));
  expect(at('halt')).toHaveAttribute('data-room-kept');
  expect(at('logs')).not.toHaveAttribute('data-room-kept');
  cleanup();

  const list = render(menu(items(true)));
  press(at('copy'));
  const address = () => screen.getAllByRole('menuitem').find((e) => e.dataset.key?.endsWith('address'))!;
  expect(address()).toHaveTextContent('It is starting');
  list.rerender(menu(items(false)));
  expect(address()).toHaveTextContent('https://atlas');
  expect(address()).not.toHaveAttribute('data-room-kept');
});

it('a note above the rows that holds for none of them any more leaves only its room', () => {
  const off = (id: string) => ({ ...row(id), isDisabled: true, disabledReason: 'Stop it first' });
  const { rerender } = render(menu([off('copy'), off('move'), row('logs')]));
  expect(screen.getByText('Stop it first').closest('[data-note]')).not.toBeNull();
  rerender(menu([row('copy'), row('move'), row('logs')]));
  const room = screen.getByText('Stop it first').parentElement!;
  expect([room.style.visibility, room.hasAttribute('data-note')]).toEqual(['hidden', false]);
  expect(at('copy')).not.toHaveAccessibleDescription();
});

it('the real list takes the place of a "Loading" row whole, and a dangerous entry in it takes no press at first', () => {
  let now = 1000;
  vi.spyOn(performance, 'now').mockImplementation(() => now);
  const remove = vi.fn(), open = vi.fn();
  const { rerender } = render(menu([{ ...row('wait'), isDisabled: true, disabledReason: 'Loading' }]));
  rerender(menu([row('open', open), { ...row('delete', remove), tone: 'danger' }]));
  expect(names()).toEqual(['open', 'delete']);
  now += DANGER_STANDS_MS - 1;
  press(at('delete'));
  expect(remove).not.toHaveBeenCalled();
  press(at('open'));
  expect(open).toHaveBeenCalledTimes(1);
  now += 1;
  press(at('delete'));
  expect(remove).toHaveBeenCalledTimes(1);
});

it('a dangerous entry that was there from the start is chosen at once', () => {
  const remove = vi.fn();
  render(menu([row('open'), { ...row('delete', remove), tone: 'danger' }]));
  press(at('delete'));
  expect(remove).toHaveBeenCalledTimes(1);
});

it('what an entry of the menu asked for comes in its own order, also when it takes a while', () => {
  let give: () => void = () => undefined;
  function More() {
    const [all, setAll] = useState(false);
    return menu(all ? [row('new'), row('open')] : [row('open'), { ...row('more', () => { give = () => setAll(true); }), stays: true, relists: true }]);
  }
  render(<More />);
  press(at('more'));
  expect(names()).toEqual(['open', 'more']);
  act(() => give());
  expect(names()).toEqual(['new', 'open']);
});

it('an entry that only says something else once pressed lets nothing move afterwards', () => {
  const list = (copied: boolean, late: boolean) => menu([...(late ? [row('new')] : []), row('open'), { ...row('copy'), label: copied ? 'Copied' : 'copy', stays: true }]);
  const { rerender } = render(list(false, false));
  press(at('copy'));
  rerender(list(true, false));
  rerender(list(true, true));
  expect(names()).toEqual(['open', 'copy', 'new']);
});

it('a line that says something else stands in the room of the words before, and is read whole', () => {
  const list = (why: string) => menu([{ ...row('halt'), isDisabled: true, disabledReason: why }, row('logs')]);
  const { rerender } = render(list('Starting'));
  const longer = 'It is starting for the first time and cannot be stopped before that is done';
  rerender(list(longer));
  expect(screen.getByText('Starting').style.visibility).toBe('hidden');
  expect(at('halt')).toHaveAccessibleDescription(longer);
  expect(screen.getByTitle(longer)).toContainElement(screen.getByText('Starting'));
  rerender(list('Starting'));
  expect(screen.getByText('Starting').style.visibility).toBe('');
});

it('a tray keeps its height when an entry joins late', () => {
  vi.spyOn(window, 'matchMedia').mockImplementation((query) => ({ matches: query.includes('600'), media: query, onchange: null, addEventListener: () => undefined, removeEventListener: () => undefined, addListener: () => undefined, removeListener: () => undefined, dispatchEvent: () => false }));
  vi.spyOn(HTMLElement.prototype, 'offsetHeight', 'get').mockReturnValue(240);
  const { rerender } = render(menu(BASE));
  const tray = document.querySelector<HTMLElement>('[data-hub-tray]')!;
  expect(tray.style.maxHeight).toBe('');
  rerender(menu([row('version'), '-', ...BASE]));
  expect(tray.style.maxHeight).toBe('240px');
});

it('the keyboard stays on its entry', async () => {
  const { rerender } = render(menu(BASE));
  await userEvent.keyboard('{ArrowDown}{ArrowDown}');
  const on = document.activeElement;
  expect(on).toHaveAttribute('role', 'menuitem');
  rerender(menu([row('version'), '-', ...BASE]));
  expect(document.activeElement).toBe(on);
});
