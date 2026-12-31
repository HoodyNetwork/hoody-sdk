// The keys of a computer in the tiles, the form that opens first: t opens its terminal and d its desktop, as on a row of the List. One
// that does not run opens nothing, and a key with Ctrl, or one that is no action's, is left to the rest of the Hub.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, fireEvent, renderPage, waitFor } from '@app/testing';
import { computers } from './fixtures';
import { links } from './links';
import { handleOf, selOf } from './logic';
import page from './page';

const opened = vi.fn(() => null);
const heard = vi.fn();
const onWindow = (e: KeyboardEvent) => heard(e.key);

beforeEach(() => {
  opened.mockClear();
  heard.mockClear();
  vi.spyOn(window, 'open').mockImplementation(opened);
  window.addEventListener('keydown', onWindow);
});
afterEach(() => {
  window.removeEventListener('keydown', onWindow);
  vi.restoreAllMocks();
});

async function tile(light: 'on' | 'off') {
  const r = await renderPage(page, { path: '/computers' });
  const link = await waitFor(() => {
    const x = document.querySelector<HTMLElement>(`[data-row-id][data-light="${light}"] > a`);
    if (!x) throw new Error('no tile yet');
    return x;
  }, { timeout: 15000 });
  act(() => link.focus());
  expect(document.activeElement).toBe(link);
  const sel = link.closest('[data-row-id]')!.getAttribute('data-row-id')!;
  return { link, sel, at: () => r.router.state.location.href };
}

describe('computers: the keys of a tile', () => {
  it('t opens the terminal of the computer with the focus', async () => {
    const { link, sel, at } = await tile('on');
    const before = at(), c = computers.find((x) => selOf(x) === sel)!;
    fireEvent.keyDown(link, { key: 't' });
    await waitFor(() => expect(at() !== before || opened.mock.calls.length > 0).toBe(true));
    const to = at() + JSON.stringify(opened.mock.calls);
    expect(to).toMatch(/terminal/);
    expect([handleOf(c), c.id].some((x) => to.includes(x)), to).toBe(true);
    expect(heard).not.toHaveBeenCalled();
  }, 40000);

  it('d opens its desktop', async () => {
    const { link, sel, at } = await tile('on');
    fireEvent.keyDown(link, { key: 'd' });
    await waitFor(() => expect(at()).toBe(links.desktop(sel)));
  }, 40000);

  it('Ctrl with the letter, and any other key, opens nothing and goes on to the Hub', async () => {
    const { link, at } = await tile('on');
    const before = at();
    fireEvent.keyDown(link, { key: 't', ctrlKey: true });
    fireEvent.keyDown(link, { key: 'j' });
    expect(heard.mock.calls).toEqual([['t'], ['j']]);
    expect([at(), opened.mock.calls.length]).toEqual([before, 0]);
  }, 40000);

  it('a computer that is off opens nothing', async () => {
    const { link, at } = await tile('off');
    const before = at();
    fireEvent.keyDown(link, { key: 't' });
    fireEvent.keyDown(link, { key: 'd' });
    expect([at(), opened.mock.calls.length]).toEqual([before, 0]);
  }, 40000);
});
