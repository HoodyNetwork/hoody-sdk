// Vitest: the empty Board's welcome. The ready Boards, then one line of single programs: Terminal puts a new terminal of
// the current computer on the Board at once (the Board's own new-terminal Add link). No current computer in the Board's
// list: no Terminal. A current computer that is not running: Terminal asks which one in Add a tile. Add a tile is there
// in every case.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, renderPage, screen, userEvent, waitFor, within } from '@app/testing';
import { fixtureWorld } from '@core';
import { setTarget } from '@core/ctx';
import { cryptIdleForTests } from '@core/cryptStore';
import { resetBoardsForTests } from './data';
import { resetFixtureSessions, setListDown } from './fixtures';
import page from './page';
import strings from './strings.en.json';

const S = strings as Record<string, string>;
vi.mock('@kit', async (orig) => ({ ...(await orig<Record<string, unknown>>()), showToast: () => 'toast-1' }));

const byName = (name: string) => fixtureWorld.computers.find((c) => c.name === name)!;
// The fixture world starts on atlas; a test chooses after the page is drawn, as the top bar would.
const choose = (name: string | null) => act(() => {
  const c = name ? byName(name) : null;
  setTarget(c ? { project: { id: c.project_id }, container: { id: c.id } } : null);
});
const welcome = () => screen.findByRole('group', { name: S['empty.chip'] });
const quick = (slot: HTMLElement) => within(slot).queryByRole('button', { name: S['program.terminal'] });

beforeEach(() => {
  resetFixtureSessions();
  setListDown(false);
  resetBoardsForTests();
  vi.spyOn(HTMLElement.prototype, 'clientWidth', 'get').mockImplementation(() => 1280);
  vi.spyOn(HTMLElement.prototype, 'clientHeight', 'get').mockImplementation(() => 800);
});
afterEach(() => {
  setTarget(null);
  vi.restoreAllMocks();
});

describe('Board: the welcome\'s Open a terminal', () => {
  it('one sentence, Add a program, then Open a terminal; pressing it puts a new terminal on the current computer in the slot', async () => {
    await renderPage(page, { path: '/board' });
    await cryptIdleForTests();
    await choose('atlas');
    const slot = await welcome();
    expect(await within(slot).findByRole('heading', { name: S['start.title'] })).toBeInTheDocument();
    expect(within(slot).getByRole('button', { name: new RegExp(S['empty.add']!) })).toBeInTheDocument();
    const open = await waitFor(() => { const b = quick(slot); expect(b).not.toBeNull(); return b!; });
    expect(open).not.toHaveAttribute('aria-disabled');
    // The single programs come first, Add a tile (everything else) closes their line.
    const order = within(slot).getAllByRole('button').map((b) => b.textContent ?? '');
    expect(order.findIndex((x) => x === S['program.terminal'])).toBeLessThan(order.findIndex((x) => x.includes(S['empty.add']!)));
    await userEvent.setup().click(open);
    expect(await screen.findByTitle(/^terminal-\d+ on atlas$/)).toBeInTheDocument();
    // The tile took the slot: the welcome is gone.
    await waitFor(() => expect(screen.queryByRole('heading', { name: S['start.title'] })).toBeNull());
  });

  it('a current computer that is not running: Terminal opens nothing at once, it asks which one in Add a tile', async () => {
    await renderPage(page, { path: '/board' });
    await cryptIdleForTests();
    await choose('cedar');
    const slot = await welcome();
    const open = await waitFor(() => { const b = quick(slot); expect(b).not.toBeNull(); return b!; });
    expect(within(slot).getByRole('button', { name: new RegExp(S['empty.add']!) })).not.toHaveAttribute('aria-disabled');
    await userEvent.setup().click(open);
    expect(await screen.findByRole('dialog', { name: S['picker.title'] })).toBeInTheDocument();
    expect(screen.queryByTitle(/^terminal-\d+ on cedar$/)).toBeNull();
  });

  it('no current computer: no Open a terminal, Add a program alone', async () => {
    await renderPage(page, { path: '/board' });
    await cryptIdleForTests();
    await choose(null);
    const slot = await welcome();
    expect(within(slot).getByRole('button', { name: new RegExp(S['empty.add']!) })).toBeInTheDocument();
    expect(quick(slot)).toBeNull();
  });

  it('a Board with a tile and an empty slot beside it shows no welcome and no Open a terminal there', async () => {
    await renderPage(page, { path: '/board' });
    await cryptIdleForTests();
    await choose('atlas');
    const slot = await welcome();
    await waitFor(() => expect(quick(slot)).not.toBeNull());
    await userEvent.setup().click(quick(slot)!);
    expect(await screen.findByTitle(/^terminal-\d+ on atlas$/)).toBeInTheDocument();
    await userEvent.setup().click(screen.getByRole('button', { name: /Tile menu/ }));
    await userEvent.setup().click(await screen.findByRole('menuitem', { name: /^Split right/ }));
    const empty = await screen.findByRole('group', { name: S['empty.chip'] });
    expect(quick(empty)).toBeNull();
    expect(within(empty).queryByRole('heading', { name: S['start.title'] })).toBeNull();
  });
});
