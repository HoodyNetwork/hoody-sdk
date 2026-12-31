// The first Ctrl+K loads the search. What is typed until its field stands is in the field then: letters in their order,
// Backspace, a paste, a composed word. Escape in between closes it and drops the text; Enter in between waits for the list.
// Every opening, the later ones too, draws the frame with its field within the press, before the window with its rows.
// drawn: keys pressed before the search has loaded go through the real shell's focus, and end in the field it draws
import '@app/fixtures';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { createMemoryHistory, RouterProvider } from '@tanstack/react-router';
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { bump, setIdentity } from '@core/ctx';
import { definePage, type PageManifest } from '@kit/page';
import { buildRouter } from '../app/router';
import type * as Palette from './CommandPalette';
import { LOAD_TIMEOUT_MS } from './staleChunk';

// The search's file is held back until a test lets it come, anew for each test. Only this file is registered again: a reset
// of all modules would also drop what the test setup has prepared.
const gate = { come: () => {}, wait: Promise.resolve() };

const strings = { title: 'Page' } as const;
const PAGES: PageManifest[] = [
  // In the menu, so the search finds it: only such a page can be its first row.
  definePage({ id: 'other', path: '/other', title: 'title', nav: { group: 'main', order: 1, icon: 'home', label: 'title' }, layout: 'settings', load: async () => ({ default: () => <><h1>Other</h1><button type="button">Mine</button></> }), status: 'ready', sensitive: false, strings }),
  definePage({ id: 'second', path: '/second', title: 'title', layout: 'settings', load: async () => ({ default: () => <h1>Second</h1> }), status: 'ready', sensitive: false, strings: { title: 'Second' } }),
];

async function open(before = () => {}) {
  const router = buildRouter(PAGES, { queryClient: new QueryClient(), history: createMemoryHistory({ initialEntries: ['/other'] }) });
  await act(async () => {
    render(<QueryClientProvider client={new QueryClient()}><RouterProvider router={router} /></QueryClientProvider>);
    await router.load();
  });
  (await screen.findByRole('button', { name: 'Mine' })).focus();
  const user = userEvent.setup({ delay: null });
  before();
  await user.keyboard('{Control>}k{/Control}');
  expect(screen.queryByRole('dialog')).toBeNull();
  return { user, router };
}
const as = (id: string) => act(() => { setIdentity({ id, banned: false }); bump('account'); });
// With a clock that stands: the window is asked for one tick after the press, and only from then on does its loading take time.
const asked = () => act(async () => { await vi.advanceTimersByTimeAsync(20); });
const come = () => act(async () => { gate.come(); await gate.wait; });
// The window's own field, not the one that holds the typing.
const field = async () => within(await screen.findByRole('dialog')).findByRole<HTMLInputElement>('searchbox');

// jsdom does not run the field's autoFocus on a portal mount (CommandPalette.enter.test.tsx): put the caret there as the open does.
const caret = async (user: ReturnType<typeof userEvent.setup>) => { await user.click(await field()); expect(await field()).toHaveFocus(); };

beforeEach(() => {
  const wait = new Promise<void>((go) => { gate.come = go; });
  gate.wait = wait;
  vi.doMock('./CommandPalette', async (importOriginal) => {
    await wait;
    return importOriginal<typeof Palette>();
  });
});
afterEach(() => {
  cleanup();
  document.body.innerHTML = '';
  vi.useRealTimers();
});

describe('typed before the search has loaded', () => {
  it('letters stand in the field in their order, a Backspace has taken one back, and typing goes on behind them', async () => {
    const { user } = await open();
    await user.keyboard('stopp{Backspace} ag');
    expect(screen.queryByRole('dialog')).toBeNull();
    await come();
    await waitFor(async () => expect(await field()).toHaveValue('stop ag'));
    await caret(user);
    await user.keyboard('ents');
    expect(await field()).toHaveValue('stop agents');
  });

  it('a paste is kept', async () => {
    const { user } = await open();
    await user.paste('my-app');
    await come();
    await waitFor(async () => expect(await field()).toHaveValue('my-app'));
  });

  it('a word being composed is finished first', async () => {
    await open();
    const held = document.activeElement as HTMLInputElement;
    fireEvent.compositionStart(held);
    fireEvent.change(held, { target: { value: 'にほ' } });
    await come();
    expect(screen.queryByRole('dialog')).toBeNull();
    held.value = '日本';
    await act(async () => { fireEvent.compositionEnd(held); });
    await waitFor(async () => expect(await field()).toHaveValue('日本'));
  });

  it('Enter waits for the list and opens its first row', async () => {
    const { user, router } = await open();
    await act(async () => { await router.navigate({ to: '/second' } as never); });
    await user.keyboard('other{Enter}');
    expect(router.state.location.pathname).toBe('/second');
    await come();
    await waitFor(() => expect(router.state.location.pathname).toBe('/other'));
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
  });

  it('a letter after Enter takes it back: nothing opens', async () => {
    const { user, router } = await open();
    await user.keyboard('oth{Enter}er');
    await come();
    await waitFor(async () => expect(await field()).toHaveValue('other'));
    expect(router.state.location.pathname).toBe('/other');
    expect(screen.getByRole('dialog')).toBeInTheDocument();
  });

  it('Escape closes it: the focus is back, nothing comes later, and the next open starts empty', async () => {
    const { user } = await open();
    await user.keyboard('stop{Escape}');
    expect(screen.getByRole('button', { name: 'Mine' })).toHaveFocus();
    await come();
    expect(screen.queryByRole('dialog')).toBeNull();
    await user.keyboard('{Control>}k{/Control}');
    expect(await field()).toHaveValue('');
  });

  it('a screen reader hears one search field, by the name of the search', async () => {
    const { user } = await open();
    expect(screen.getAllByRole('searchbox')).toEqual([document.activeElement]);
    const name = document.activeElement!.getAttribute('aria-label');
    await come();
    await caret(user);
    expect(screen.getAllByRole('searchbox')).toHaveLength(1);
    expect(screen.getByRole('searchbox', { name: name! })).toHaveFocus();
  });

  it('a file that never arrives lets go of the keyboard and loses no text', async () => {
    const { user } = await open(() => { vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'], shouldAdvanceTime: true }); });
    await user.keyboard('stop');
    await asked();
    await act(async () => { await vi.advanceTimersByTimeAsync(LOAD_TIMEOUT_MS - 2000); });
    expect(document.querySelector('[data-hub-typed-ahead]')).toHaveFocus();
    await act(async () => { await vi.advanceTimersByTimeAsync(2000); });
    expect(document.querySelector('[data-hub-typed-ahead]')).toBeNull();
    expect(screen.getByRole('button', { name: 'Mine' })).toHaveFocus();
    // The next open starts with what was typed, and typing goes on behind it.
    await user.keyboard('{Control>}k{/Control}');
    await user.keyboard(' agents');
    await come();
    await waitFor(async () => expect(await field()).toHaveValue('stop agents'));
  });

  it('another account never sees it: neither text that waits after a failed load, nor text still being typed', async () => {
    const { user } = await open(() => { vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'], shouldAdvanceTime: true }); });
    await user.keyboard('stop web');
    await asked();
    await act(async () => { await vi.advanceTimersByTimeAsync(LOAD_TIMEOUT_MS); });
    expect(document.querySelector('[data-hub-typed-ahead]')).toBeNull();
    as('another-account-1');
    await user.keyboard('{Control>}k{/Control}');
    const held = () => document.querySelector<HTMLInputElement>('[data-hub-typed-ahead]');
    expect(held()).toHaveValue('');
    await user.keyboard('my-app');
    as('another-account-2');
    await waitFor(() => expect(held()).toBeNull());
    await user.keyboard('{Control>}k{/Control}');
    expect(held()).toHaveValue('');
    await come();
    expect(await field()).toHaveValue('');
  });

  it('the frame stands within the press, at every opening, and is gone when the window stands', async () => {
    const { user } = await open();
    const frame = () => document.querySelector('[data-hub-find-frame]');
    expect(frame()).toContainElement(document.activeElement as HTMLElement);
    await come();
    await field();
    await waitFor(() => expect(frame()).toBeNull());
    await user.keyboard('{Escape}');
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    // Its file is there now. Nothing is waited for between the key and the look: the frame does not wait for the rows.
    act(() => { fireEvent.keyDown(document.body, { key: 'k', ctrlKey: true }); });
    expect(frame()).toContainElement(document.activeElement as HTMLElement);
    expect(screen.queryByRole('dialog')).toBeNull();
    await user.keyboard('stop');
    await waitFor(async () => expect(await field()).toHaveValue('stop'));
    await waitFor(() => expect(frame()).toBeNull());
  });

  it('the same key again, or a press beside the frame, closes it, and no window comes after', async () => {
    const { user } = await open();
    await user.keyboard('{Control>}k{/Control}');
    expect(document.querySelector('[data-hub-find-frame]')).toBeNull();
    expect(screen.getByRole('button', { name: 'Mine' })).toHaveFocus();
    await user.keyboard('{Control>}k{/Control}');
    fireEvent.pointerDown(document.querySelector('[data-hub-find-frame]')!);
    expect(document.querySelector('[data-hub-find-frame]')).toBeNull();
    await come();
    await act(async () => { await new Promise((go) => setTimeout(go, 60)); });
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('a word composed while the window is drawn is finished before the window takes the caret', async () => {
    const { user } = await open();
    await come();
    await field();
    await user.keyboard('{Escape}');
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    act(() => { fireEvent.keyDown(document.body, { key: 'k', ctrlKey: true }); });
    const held = document.activeElement as HTMLInputElement;
    act(() => { fireEvent.compositionStart(held); });
    await act(async () => { await new Promise((go) => setTimeout(go, 80)); });
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(held).toHaveFocus();
    held.value = '日本';
    act(() => { fireEvent.compositionEnd(held); });
    await waitFor(async () => expect(await field()).toHaveValue('日本'));
  });

  it('closed later, the focus goes back to where it was', async () => {
    const { user } = await open();
    await come();
    await caret(user);
    await user.keyboard('{Escape}');
    await waitFor(() => expect(screen.getByRole('button', { name: 'Mine' })).toHaveFocus());
    expect(document.querySelector('[data-hub-typed-ahead]')).toBeNull();
  });
});
