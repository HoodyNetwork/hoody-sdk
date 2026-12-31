// The left menu's fold in the real AppShell. The menu holds the chats itself, so it stays open on the AI tab at every
// desktop width, and a toggle there is the person's own setting, saved as anywhere else. Home, the Board and
// Notifications stand alone: only the strip beside them, with no fold button, and the setting is not touched.
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { createMemoryHistory, RouterProvider } from '@tanstack/react-router';
import { act, cleanup, fireEvent, render, renderHook, screen } from '@testing-library/react';
import type { ReactElement } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { definePage, type PageManifest } from '@kit/page';
import '../app/fixtures'; // the shell reads the sample data
import { buildRouter } from '../app/router';
import { useShellPrefs } from './prefs';
import { onAiTab, railCollapsed } from './railMode';
import strings from './strings.en.json';

vi.mock('../ask', () => ({
  AskPanel: () => null,
  focusAsk: () => false,
  askHasFocus: () => false,
  useAskWaiting: () => false,
  useOpenGates: () => new Set<string>(),
  useAskActivityLabel: () => ({ activity: null, label: '' }),
}));

/** Whether a width query holds at `w`: (width < N), (width >= N), (min-width: N) or (max-width: N). */
function holds(q: string, w: number): boolean {
  const range = /\(width\s*(<|>=)\s*(\d+)px\)/.exec(q);
  if (range) return range[1] === '<' ? w < Number(range[2]) : w >= Number(range[2]);
  const limit = /\((min|max)-width:\s*(\d+)px\)/.exec(q);
  return !!limit && (limit[1] === 'min' ? w >= Number(limit[2]) : w <= Number(limit[2]));
}
function setViewport(w: number) {
  Object.defineProperty(window, 'innerWidth', { configurable: true, value: w });
  vi.stubGlobal('matchMedia', (q: string) => ({
    matches: holds(q, w),
    media: q,
    addEventListener: () => {},
    removeEventListener: () => {},
    addListener: () => {},
    removeListener: () => {},
    onchange: null,
    dispatchEvent: () => false,
  }));
}

const titled = (name: string) =>
  function Page(): ReactElement {
    return (
      <h1 data-hub-title tabIndex={-1}>
        {name}
      </h1>
    );
  };
const page = (id: string, name: string): PageManifest =>
  definePage({ id, path: `/${id}`, title: 'title', layout: 'settings', load: async () => ({ default: titled(name) }), status: 'ready', sensitive: false, strings: { title: name } });

/** An address of the AI tab that draws its page: the bare /ai only leads on to a chat. */
const AI = '/ai/new';

async function shell(at: string) {
  const router = buildRouter([page('home', 'Home'), page('ai', 'AI'), page('account', 'Account')], { queryClient: new QueryClient(), history: createMemoryHistory({ initialEntries: [at] }) });
  await act(async () => {
    render(
      <QueryClientProvider client={new QueryClient()}>
        <RouterProvider router={router} />
      </QueryClientProvider>,
    );
    await router.load();
  });
  return router;
}
async function go(router: Awaited<ReturnType<typeof shell>>, to: string, name: string) {
  await act(async () => {
    await router.navigate({ to });
  });
  await screen.findByRole('heading', { level: 1, name });
}
const expand = () => screen.queryByRole('button', { name: strings['nav.expand'] });
const collapse = () => screen.queryByRole('button', { name: strings['nav.collapse'] });
/** The menu's own toggle: named Expand while it is a rail, Collapse while it is open, and always exactly one of them. */
const isRail = () => {
  expect([expand(), collapse()].filter(Boolean)).toHaveLength(1);
  return !!expand();
};
/** The strip alone: the menu is there, with no list panel, no toggle and no edge to drag. */
const expectStripAlone = () => {
  const nav = screen.getByRole('navigation', { name: strings['nav.label'] });
  expect(nav.querySelector('[data-column="strip"]')).not.toBeNull();
  expect(nav.querySelector('[data-column="panel"]')).toBeNull();
  expect(expand()).toBeNull();
  expect(collapse()).toBeNull();
  expect(screen.queryByRole('separator', { name: strings['nav.resize'] })).toBeNull();
};
const toggle = () => fireEvent.click(screen.getByRole('button', { name: isRail() ? strings['nav.expand'] : strings['nav.collapse'] }));

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe('the menu\'s fold on the AI tab and beside Home', () => {
  it('railCollapsed: off the AI tab the own setting; on it a toggle, else a rail below 1560', () => {
    expect(onAiTab('/ai')).toBe(true);
    expect(onAiTab('/ai/c/x')).toBe(true);
    expect(onAiTab('/aim')).toBe(false);
    expect(onAiTab('/home')).toBe(false);
    for (const own of [true, false]) expect(railCollapsed({ own, onAi: false, xl: false, choice: !own })).toBe(own);
    expect(railCollapsed({ own: false, onAi: true, xl: false, choice: null })).toBe(true);
    expect(railCollapsed({ own: false, onAi: true, xl: true, choice: null })).toBe(false);
    expect(railCollapsed({ own: true, onAi: true, xl: true, choice: null })).toBe(true);
    expect(railCollapsed({ own: false, onAi: true, xl: false, choice: false })).toBe(false);
    expect(railCollapsed({ own: true, onAi: true, xl: true, choice: false })).toBe(false);
  });

  it('under 1560: entering AI keeps the menu open, Home draws the strip alone, leaving it gives the open menu back, and nothing is saved', async () => {
    setViewport(1350);
    const prefs = renderHook(() => useShellPrefs());
    act(() => prefs.result.current.setCollapsed(false));
    const router = await shell('/account');
    await screen.findByRole('heading', { level: 1, name: 'Account' });
    expect(isRail()).toBe(false);
    await go(router, AI, 'AI');
    expect(isRail()).toBe(false);
    await go(router, '/home', 'Home');
    expectStripAlone();
    expect(prefs.result.current.collapsed).toBe(false);
    await go(router, '/account', 'Account');
    expect(isRail()).toBe(false);
    expect(prefs.result.current.collapsed).toBe(false);
  });

  it('a toggle on the AI tab is the saved setting: it holds on the next page and back on the AI tab', async () => {
    setViewport(1350);
    const prefs = renderHook(() => useShellPrefs());
    act(() => prefs.result.current.setCollapsed(false));
    const router = await shell(AI);
    await screen.findByRole('heading', { level: 1, name: 'AI' });
    expect(isRail()).toBe(false);
    toggle();
    expect(isRail()).toBe(true);
    expect(prefs.result.current.collapsed).toBe(true);
    toggle();
    expect(isRail()).toBe(false);
    expect(prefs.result.current.collapsed).toBe(false);
    toggle();
    expect(isRail()).toBe(true);
    await go(router, '/account', 'Account');
    expect(isRail()).toBe(true);
    await go(router, AI, 'AI');
    expect(isRail()).toBe(true);
    expect(prefs.result.current.collapsed).toBe(true);
  });

  it('leaving and coming back in one tick (only the last AI address renders) keeps the toggle', async () => {
    setViewport(1350);
    const prefs = renderHook(() => useShellPrefs());
    act(() => prefs.result.current.setCollapsed(false));
    const router = await shell(AI);
    await screen.findByRole('heading', { level: 1, name: 'AI' });
    toggle();
    expect(isRail()).toBe(true);
    const before = router.history.length;
    await act(async () => {
      // Not awaited between them: the second navigation starts in the same tick, before React draws /home.
      void router.navigate({ to: '/home' } as never);
      await router.navigate({ to: AI } as never);
    });
    await screen.findByRole('heading', { level: 1, name: 'AI' });
    // Both entries reached the history, though React drew only the last.
    expect(router.history.length).toBe(before + 2);
    expect(isRail()).toBe(true);
    expect(prefs.result.current.collapsed).toBe(true);
  });

  it('at 1560 and wider the AI tab keeps the expanded sidebar', async () => {
    setViewport(1600);
    const prefs = renderHook(() => useShellPrefs());
    act(() => prefs.result.current.setCollapsed(false));
    await shell(AI);
    await screen.findByRole('heading', { level: 1, name: 'AI' });
    expect(isRail()).toBe(false);
  });

  it('a person who keeps the rail keeps it everywhere, and a toggle off the AI tab is saved as before', async () => {
    setViewport(1350);
    const prefs = renderHook(() => useShellPrefs());
    act(() => prefs.result.current.setCollapsed(true));
    const router = await shell('/account');
    await screen.findByRole('heading', { level: 1, name: 'Account' });
    expect(isRail()).toBe(true);
    await go(router, AI, 'AI');
    expect(isRail()).toBe(true);
    await go(router, '/account', 'Account');
    toggle();
    expect(prefs.result.current.collapsed).toBe(false);
    expect(isRail()).toBe(false);
  });
});
