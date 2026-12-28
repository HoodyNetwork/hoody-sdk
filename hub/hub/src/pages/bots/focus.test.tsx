// Vitest: a Bot in Focus mode, where the list is hidden. A question that comes in is asked in the conversation at once, the
// message box keeps the keyboard and its words, and a Bot that cannot be read still has the slim line and its way out.
/* eslint-disable no-restricted-globals -- the test reads the browser's storage to prove Focus mode is kept for this tab
   alone, and puts it back for a reload */
// eslint-disable-next-line no-restricted-imports -- a router harness for the reload, not page code
import { createMemoryHistory, RouterProvider } from '@tanstack/react-router';
import { act, fireEvent, render, renderPage, screen, userEvent, waitFor, within } from '@app/testing';
// eslint-disable-next-line no-restricted-imports -- the page mounted again on the tab's own storage, which renderPage empties
import { buildPageRouter } from '@app/pageRouter';
import { CoreQueryProvider } from '@core';
import { beforeAll, describe, expect, it } from 'vitest';
import page from './page';
import strings from './strings.en.json';

beforeAll(async () => {
  await import('./view');
}, 30000);

const CHIEF = 'c-atlas~a1b2c3d4e5f60718293a4b5c~chief';
const line = () => document.querySelector<HTMLElement>('[data-focus-line]');
const box = () => screen.getByRole('textbox', { name: strings['say.label'] });
type Views = Record<string, Record<string, unknown>>;

async function open(state = 'working') {
  const r = await renderPage(page, { state, path: `/bots?sel=${encodeURIComponent(CHIEF)}` });
  await screen.findByRole('heading', { level: 2, name: 'Chief' });
  // The keyboard arrives a moment after opening: in the box, or on what waits for an answer.
  await waitFor(() => expect(document.body).not.toHaveFocus());
  const read = r.queryClient.getQueryCache().findAll().find((x) => x.queryKey[2] === 'view' && CHIEF in ((x.state.data as Views | undefined) ?? {}))!;
  const turn = (o: Record<string, unknown>) => act(() => { r.queryClient.setQueryData(read.queryKey, (d: Views) => ({ ...d, [CHIEF]: { ...d[CHIEF], ...o } })); });
  return { ...r, turn, gate: (read.state.data as Views)[CHIEF]!.gate };
}
async function focusMode() {
  act(() => (document.activeElement as HTMLElement | null)?.blur());
  fireEvent.keyDown(document.body, { key: 'f' });
  await waitFor(() => expect(line()).not.toBeNull());
}

describe('Focus mode of a Bot', () => {
  it('asks a question that comes in while it is on, and leaves the message box its keyboard and its words', async () => {
    const { turn, gate } = await open('waitingApproveOnly');
    expect(gate).toBeTruthy();
    const asks = () => screen.queryAllByRole('button', { name: /^Allow once/ }).length;
    await waitFor(() => expect(asks()).toBeGreaterThan(0));
    const withIt = asks();
    turn({ gate: null });
    await waitFor(() => expect(asks()).toBe(withIt - 1));
    await focusMode();
    await userEvent.type(box(), 'and then');
    turn({ gate });
    await waitFor(() => expect(asks()).toBe(withIt));
    expect(line()).not.toBeNull();
    expect(box()).toHaveFocus();
    expect(box()).toHaveValue('and then');
  });

  it('is this tab\'s and ends when the page is left: a Bot opened later shows with its menus', async () => {
    const first = await open();
    await focusMode();
    // A reload brings it back; another tab never sees it.
    expect(sessionStorage.getItem('hub.v3.pane.bots.focus')).toBe('1');
    expect(localStorage.getItem('hub.v3.pane.bots.focus')).toBeNull();
    first.unmount();
    await waitFor(() => expect(sessionStorage.getItem('hub.v3.pane.bots.focus')).toBeNull());
    await open();
    expect(line()).toBeNull();
  });

  it('holds for the Bot it was switched on for: another one opened on the page shows with its menus, and so does the first one after it', async () => {
    const { router } = await open();
    await focusMode();
    await act(async () => { await router.navigate({ href: `/bots?sel=${encodeURIComponent(CHIEF.replace('chief', 'support'))}` }); });
    await screen.findByRole('heading', { level: 2, name: /Support/ });
    expect(line()).toBeNull();
    await act(async () => { await router.navigate({ href: `/bots?sel=${encodeURIComponent(CHIEF)}` }); });
    await screen.findByRole('heading', { level: 2, name: 'Chief' });
    expect(line()).toBeNull();
  });

  it('comes back after a reload', async () => {
    // renderPage starts a fresh world with empty storage; a reload mounts the page again on what the tab still holds.
    const first = await open();
    first.unmount();
    await act(async () => { await new Promise((r) => setTimeout(r, 20)); });
    sessionStorage.setItem('hub.v3.pane.bots.focus', '1');
    const router = buildPageRouter([page], { queryClient: first.queryClient, history: createMemoryHistory({ initialEntries: [`/bots?sel=${encodeURIComponent(CHIEF)}`] }) });
    await act(async () => { render(<CoreQueryProvider><RouterProvider router={router} /></CoreQueryProvider>); await router.load(); });
    await waitFor(() => expect(line()).not.toBeNull());
    expect(sessionStorage.getItem('hub.v3.pane.bots.focus')).toBe('1');
  });

  it('has the slim line alone at the top, also for a Bot the Feed opened; the way back returns with the menus', async () => {
    await renderPage(page, { state: 'working', path: `/bots?sel=${encodeURIComponent(CHIEF)}&from=feed&feed=card-7` });
    const back = () => screen.queryByRole('link', { name: strings['bot.backToFeed'] });
    await waitFor(() => expect(back()).not.toBeNull());
    await focusMode();
    expect(back()).toBeNull();
    act(() => (document.activeElement as HTMLElement | null)?.blur());
    fireEvent.keyDown(document.body, { key: 'Escape' });
    await waitFor(() => expect(line()).toBeNull());
    expect(back()).not.toBeNull();
  });

  it('names another Bot that waits, goes there and comes back, all in Focus mode', async () => {
    await open();
    await focusMode();
    await userEvent.click(within(line()!).getByRole('button', { name: 'Ledger needs you' }));
    await waitFor(() => expect(within(line()!).getByRole('heading', { name: 'Ledger' })).toBeInTheDocument());
    await userEvent.click(within(line()!).getByRole('button', { name: 'Back to Chief' }));
    await waitFor(() => expect(within(line()!).getByRole('heading', { name: 'Chief' })).toBeInTheDocument());
    expect(within(line()!).queryByRole('button', { name: /^Back to/ })).toBeNull();
  });
});
