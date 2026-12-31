// The tabs of the panel beside a talk: what gives way when there is no room, and the row under the keyboard and with news.
// drawn: which tabs keep their word is measured on the drawn row, and hover, press and focus need its real tabs
import { act, fireEvent, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { fitTabs } from './fit.pure';
import type { SideView } from './read.pure';
import { ViewTabs } from './ViewTabs';

const VIEWS: readonly SideView[] = ['changes', 'terminal', 'browser', 'files', 'desktop', 'preview', 'about'];
const WHOLE = [100, 110, 90, 80, 95, 95, 85], SIGNS = [44, 40, 40, 40, 40, 40, 40];

describe('what gives way', () => {
  it('nothing while every word has room', () => {
    expect(fitTabs(655, WHOLE, SIGNS)).toEqual({ words: true, shown: 7, open: 0 });
  });
  it('then the words of the tabs that are not open, and the open one is as wide as the longest word needs', () => {
    expect(fitTabs(654, WHOLE, SIGNS)).toEqual({ words: false, shown: 7, open: 110 });
    expect(fitTabs(354, WHOLE, SIGNS).shown).toBe(7);
  });
  it('then the last tabs, one after the other, never the last one left', () => {
    expect(fitTabs(353, WHOLE, SIGNS).shown).toBe(6);
    expect(fitTabs(274, WHOLE, SIGNS).shown).toBe(5);
    expect(fitTabs(10, WHOLE, SIGNS)).toEqual({ words: false, shown: 1, open: 10 });
  });
});

describe('the row', () => {
  afterEach(() => vi.restoreAllMocks());
  const draw = (view: SideView, room: number, fresh: readonly SideView[] = []) => {
    // The first line of the ruler holds the tabs with their words, the second without.
    vi.spyOn(HTMLElement.prototype, 'clientWidth', 'get').mockReturnValue(room);
    vi.spyOn(Element.prototype, 'getBoundingClientRect').mockImplementation(function box(this: Element) {
      const line = this.parentElement, at = line ? [...line.children].indexOf(this) : 0;
      return { width: (line?.parentElement?.children[0] === line ? WHOLE : SIGNS)[at] ?? 0 } as DOMRect;
    });
    const pick = vi.fn(), rests: string[] = [];
    render(<ViewTabs views={VIEWS} view={view} fresh={new Set(fresh)} label="Beside" word={(v) => `w-${v}`} freshName={(v) => `w-${v}, new`} onPick={pick} end={(rest) => { rests.push(rest.join()); return null; }} />);
    return { pick, rest: () => rests.at(-1), row: () => screen.getAllByRole('tab').map((x) => x.getAttribute('data-view')) };
  };

  it('each tab has a sign, and its name where its word is not drawn', () => {
    draw('changes', 400);
    for (const x of screen.getAllByRole('tab')) expect(x.querySelector('svg')).toBeTruthy();
    expect(screen.getByRole('tab', { name: 'w-files' }).textContent).toBe('');
    expect(screen.getByRole('tab', { name: 'w-changes' }).textContent).toBe('w-changes');
  });
  it('a tab opened from the menu takes the last place, and the menu has the others', () => {
    const x = draw('about', 274);
    expect(x.row()).toEqual(['changes', 'terminal', 'browser', 'files', 'about']);
    expect(x.rest()).toBe('desktop,preview');
  });
  it('pointing at a tab without its word says the word; a press opens it once', async () => {
    const { pick } = draw('changes', 400);
    const user = userEvent.setup();
    const files = screen.getByRole('tab', { name: 'w-files' });
    await user.hover(screen.getByRole('tablist')); // the pointer is known only once it has moved
    await user.hover(files);
    expect((await screen.findByRole('tooltip')).textContent).toBe('w-files');
    await user.click(files);
    expect(pick.mock.calls).toEqual([['files']]);
  });
  it('Enter and Space open the tab the keyboard stands on, also where the panel has gone to another by itself', async () => {
    const { pick } = draw('changes', 400);
    const user = userEvent.setup();
    act(() => screen.getByRole('tab', { name: 'w-files' }).focus());
    await user.keyboard('{Enter}');
    expect(pick.mock.calls).toEqual([['files']]);
    await user.keyboard(' ');
    expect(pick.mock.calls).toEqual([['files'], ['files']]);
  });
  it('news is in the name', () => {
    draw('changes', 400, ['terminal']);
    expect(screen.getByRole('tab', { name: 'w-terminal, new' })).toBeTruthy();
  });
  it('the arrow keys go through the row and round, Home and End to its ends; right to left the arrows turn round', () => {
    const { pick } = draw('changes', 700);
    const list = screen.getByRole('tablist');
    for (const key of ['ArrowRight', 'ArrowLeft', 'End', 'Home']) fireEvent.keyDown(list, { key });
    expect(pick.mock.calls.map((c) => c[0] as string)).toEqual(['terminal', 'about', 'about', 'changes']);
    pick.mockClear();
    list.style.direction = 'rtl';
    fireEvent.keyDown(list, { key: 'ArrowLeft' });
    expect(pick).toHaveBeenCalledWith('terminal');
  });
});
