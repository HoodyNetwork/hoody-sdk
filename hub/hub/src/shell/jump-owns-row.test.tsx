// Vitest: the letter after `g` belongs to the jump, also on a focused table row whose own actions have that letter.
// `g p` on a schedule goes to Programs and never turns the schedule off; `g t` goes to Scripts and opens no computer's
// terminal and no script's test. The letter alone runs the row's action: after the jump took its letter, and once the
// jump's time is over.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { queryClient } from '@core';
import type { PageManifest } from '@kit/page';
import { act, cleanup, fireEvent, render, renderPage, waitFor } from '@app/testing';
import schedules from '../pages/schedules/page';
import computers from '../pages/computers/page';
import scripts from '../pages/scripts/page';
import { useGlobalKeys } from './keys';
import { JUMP_MS } from './keys.pure';

const noop = () => {};
const go = vi.fn();
const opened = vi.fn(() => null);
const TARGETS = [{ id: 'programs', path: '/programs' }, { id: 'scripts', path: '/scripts' }] as unknown as PageManifest[];

/** The shell's own keys beside the page: they listen on the window, after the row. */
function ShellKeys() {
  useGlobalKeys(TARGETS, { palette: noop, shortcuts: noop, toggleSidebar: noop, toggleAsk: noop, go });
  return null;
}

beforeEach(() => {
  go.mockClear();
  opened.mockClear();
  vi.spyOn(window, 'open').mockImplementation(opened);
});
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

const CASES = [
  // Schedules opens on what comes next; its table is the view that lists every schedule.
  { name: 'Schedules, g p', page: schedules, path: '/schedules?view=all', letter: 'p', to: '/programs' },
  { name: 'Computers, g t', page: computers, path: '/computers', letter: 't', to: '/scripts' },
  { name: 'Scripts, g t', page: scripts, path: '/scripts', letter: 't', to: '/scripts' },
] as const;

describe.each(CASES)('$name', ({ page, path, letter, to }) => {
  async function open() {
    const r = await renderPage(page, { path });
    render(<ShellKeys />);
    const row = await waitFor(() => {
      // Computers opens as tiles: there the name's link has the focus, and only one that runs has a terminal.
      const x = document.querySelector<HTMLElement>(page === computers ? '[data-row-id][data-light="on"] > a' : '[data-row-id]');
      if (!x) throw new Error('no row yet');
      return x;
    }, { timeout: 30_000 });
    // What a page still reads after its first row may add a line of its own.
    await waitFor(() => expect(queryClient.isFetching()).toBe(0), { timeout: 30_000 });
    act(() => row.focus());
    expect(document.activeElement).toBe(row);
    const press = (key: string) => fireEvent.keyDown(document.activeElement ?? document.body, { key });
    /** What the row's action would move: the page's text (not on Computers, whose tiles read on by themselves), its address, a window it opens. */
    const shown = () => JSON.stringify([page === computers ? '' : document.body.textContent, r.router.state.location.href, opened.mock.calls.length]);
    return { press, shown };
  }

  it('goes to the page and leaves the row alone; the letter alone is the row\'s again', async () => {
    const { press, shown } = await open();
    const before = shown();
    press('g');
    press(letter);
    expect(go.mock.calls).toEqual([[to]]);
    await act(() => new Promise((done) => { setTimeout(done, 150); }));
    expect(shown()).toBe(before);
    // The jump took its letter: the next one is the row's.
    press(letter);
    await waitFor(() => expect(shown()).not.toBe(before));
    expect(go).toHaveBeenCalledTimes(1);
  });

  it('once the jump\'s time is over, the letter is the row\'s', async () => {
    const { press, shown } = await open();
    const before = shown();
    press('g');
    const late = Date.now() + JUMP_MS + 1;
    vi.spyOn(Date, 'now').mockImplementation(() => late);
    press(letter);
    await waitFor(() => expect(shown()).not.toBe(before));
    expect(go).not.toHaveBeenCalled();
  });
});
