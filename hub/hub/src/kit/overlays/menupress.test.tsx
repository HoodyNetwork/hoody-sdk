// A press on a row of an open menu is never lost: what the page reads meanwhile can bring a new first group, or move the rows.
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { useState } from 'react';
import { afterEach, expect, it, vi } from 'vitest';
import { ActionMenu, type MenuEntry } from './Menu';

const row = (id: string, onAction: () => void = () => undefined) => ({ id, label: id, onAction });
const menu = (items: MenuEntry[]) => <ActionMenu label="Acts" isOpen onOpenChange={() => undefined} items={items} />;
const at = (name: string, role = 'menuitem') => screen.getByRole(role, { name });
const gone = (name: string) => expect(screen.queryByRole('menuitem', { name })).toBeNull();
const mouse = (button = 0) => ({ pointerId: 1, pointerType: 'mouse', button, buttons: button === 2 ? 2 : 1 });
const wait = (ms: number) => act(async () => { await new Promise((r) => setTimeout(r, ms)); });
const LATE: MenuEntry[] = [row('Stop'), '-', row('Copy')];

afterEach(() => { cleanup(); fireEvent.pointerUp(document.body, { pointerId: 1 }); });

it('a group that comes in above draws no row below it anew', () => {
  const { rerender } = render(menu([row('Open'), '-', row('Rename'), row('Copy')]));
  const before = ['Open', 'Rename', 'Copy'].map((n) => at(n));
  rerender(menu([row('Restart'), '-', row('Open'), '-', row('Rename'), row('Copy')]));
  expect(at('Restart')).toBeInTheDocument();
  expect(['Open', 'Rename', 'Copy'].map((n) => at(n))).toEqual(before);
  expect(at('Rename')).toBe(before[1]);
});

it('nor does an on/off entry above plain ones, or among the dangerous ones', () => {
  const del = { ...row('Delete'), tone: 'danger' as const }, pin = { ...row('Pin'), checked: true };
  const { rerender } = render(menu([row('Rename'), del]));
  const before = [at('Rename'), at('Delete')];
  rerender(menu([pin, row('Rename'), { ...row('Wipe'), checked: false, tone: 'danger' }, del]));
  expect(at('Pin', 'menuitemcheckbox')).toBeInTheDocument();
  expect(at('Rename')).toBe(before[0]);
  expect(at('Delete')).toBe(before[1]);
});

it('while a row is held the list stands still, and the row that was pressed is the one that acts', async () => {
  const rename = vi.fn();
  const { rerender } = render(menu([row('Open'), row('Rename', rename)]));
  const held = at('Rename');
  fireEvent.pointerDown(held, mouse());
  // Its whole group is another one now, and the pressed row is not in it.
  rerender(menu(LATE));
  expect(at('Rename')).toBe(held);
  gone('Stop');
  fireEvent.pointerUp(held, mouse());
  fireEvent.click(held);
  expect(rename).toHaveBeenCalledTimes(1);
  // Then it shows what there is.
  await wait(20);
  expect(at('Stop')).toBeInTheDocument();
  gone('Rename');
});

it('what a row changes in its own menu shows in the same step', () => {
  function More() {
    const [all, setAll] = useState(false);
    return menu(all ? [row('Open'), row('Rename')] : [row('Open'), { ...row('More', () => setAll(true)), stays: true, relists: true }]);
  }
  render(<More />);
  const more = at('More');
  fireEvent.pointerDown(more, mouse());
  fireEvent.pointerUp(more, mouse());
  fireEvent.click(more);
  expect(at('Rename')).toBeInTheDocument();
  gone('More');
});

it.each([
  ['a release without a click', () => fireEvent.pointerUp(document.body, mouse()), 330],
  ['a touch that becomes a scroll', () => fireEvent.pointerCancel(document.body, mouse()), 20],
  ['the window losing the focus', () => fireEvent.blur(window), 20],
  ['a release outside, told by the next move', () => fireEvent.pointerMove(document.body, { ...mouse(), buttons: 0 }), 20],
] as const)('the list goes on after %s', async (_, end, ms) => {
  const { rerender } = render(menu([row('Open'), row('Rename')]));
  fireEvent.pointerDown(at('Rename'), mouse());
  rerender(menu(LATE));
  gone('Stop');
  end();
  await wait(ms);
  expect(at('Stop')).toBeInTheDocument();
});

it('another button than the first, or the menu beside its rows, holds nothing', () => {
  const { rerender } = render(menu([row('Open'), row('Rename')]));
  fireEvent.pointerDown(at('Rename'), mouse(2));
  fireEvent.pointerDown(screen.getByRole('menu'), mouse());
  rerender(menu(LATE));
  expect(at('Stop')).toBeInTheDocument();
});

it('a menu opened by a press that is still down stands still until it ends', async () => {
  fireEvent.pointerDown(document.body, mouse());
  const { rerender } = render(menu([row('Open'), row('Rename')]));
  rerender(menu(LATE));
  expect(at('Rename')).toBeInTheDocument();
  fireEvent.pointerUp(document.body, mouse());
  fireEvent.click(document.body);
  await wait(20);
  expect(at('Stop')).toBeInTheDocument();
});
