// The phone More drawer in the real AppShell is modal while open: focus moves into it (on the current page's row), the
// skip link, top bar, switch line, page and bottom bar behind its scrim are inert, and Escape or a tap on the scrim
// closes it and gives focus back to the More tab. At a desktop width nothing is made inert.
import '@app/fixtures';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { createMemoryHistory, RouterProvider } from '@tanstack/react-router';
import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import type { ReactElement } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { definePage, type PageManifest } from '@kit/page';
import { buildRouter } from '../app/router';
import { DRAWER_LATER_MS, DRAWER_OUT_MS, DRAWER_REST_MS } from './regions';
import strings from './strings.en.json';

vi.mock('../ask', () => ({
  AskPanel: () => null,
  focusAsk: () => false,
  askHasFocus: () => false,
  useAskWaiting: () => false,
  useOpenGates: () => new Set<string>(),
  useAskActivityLabel: () => ({ activity: null, label: '' }),
}));

function setViewport(w: number) {
  Object.defineProperty(window, 'innerWidth', { configurable: true, value: w });
  vi.stubGlobal('matchMedia', (q: string) => {
    const m = /\(width\s*(<|>=)\s*(\d+)px\)/.exec(q);
    return {
      matches: m ? (m[1] === '<' ? w < Number(m[2]) : w >= Number(m[2])) : false,
      media: q,
      addEventListener: () => {},
      removeEventListener: () => {},
      addListener: () => {},
      removeListener: () => {},
      onchange: null,
      dispatchEvent: () => false,
    };
  });
}

const titled = (name: string) =>
  function Page(): ReactElement {
    return (
      <h1 data-hub-title tabIndex={-1}>
        {name}
      </h1>
    );
  };
const page = (id: string, name: string, order: number): PageManifest =>
  definePage({
    id,
    path: `/${id}`,
    title: 'title',
    layout: 'settings',
    load: async () => ({ default: titled(name) }),
    status: 'ready',
    sensitive: false,
    nav: { group: 'main', order, icon: 'hoody-ai', label: 'nav' },
    strings: { title: name, nav: name },
  });

async function shell(at: string) {
  const router = buildRouter([page('board', 'Board', 1), page('other', 'Other', 2)], {
    queryClient: new QueryClient(),
    history: createMemoryHistory({ initialEntries: [at] }),
  });
  await act(async () => {
    render(
      <QueryClientProvider client={new QueryClient()}>
        <RouterProvider router={router} />
      </QueryClientProvider>,
    );
    await router.load();
  });
  await screen.findByRole('heading', { level: 1, name: 'Board' });
  return router;
}

const main = () => document.getElementById('hub-main') as HTMLElement;
// The shell by its mark: the area's own frame stands between it and main.
const shellRoot = () => main().closest('[data-hub-shell]') as HTMLElement;
const drawer = () => screen.getByRole('navigation', { name: strings['nav.label'] });
const bottomBar = () => document.querySelector(`nav[aria-label="${strings['bottom.label']}"]`) as HTMLElement;
const behind = () => [
  document.querySelector('a[href="#hub-main"]') as HTMLElement,
  shellRoot().querySelector('header') as HTMLElement,
  document.querySelector('[data-hub-switch-line]') as HTMLElement,
  main(),
  bottomBar(),
];
const scrim = () => [...shellRoot().children].find((el) => el.classList.contains('scrim')) as HTMLElement;

async function openMore() {
  // The bottom bar's: the desktop top bar has a More of its own.
  const more = within(bottomBar()).getByRole('button', { name: strings['bottom.more'] });
  more.focus();
  fireEvent.click(more);
  expect(more).toHaveAttribute('aria-expanded', 'true');
  return more;
}

afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe('phone More drawer', () => {
  it('opening moves focus onto the current page row in the drawer and makes everything behind it inert', async () => {
    setViewport(375);
    await shell('/board');
    await openMore();
    expect(drawer().contains(document.activeElement)).toBe(true);
    expect(document.activeElement).toHaveAttribute('aria-current', 'page');
    for (const el of behind()) expect(el).toHaveAttribute('inert');
    expect(drawer()).not.toHaveAttribute('inert');
  });

  it('Escape closes it, lifts the inert and gives focus back to More', async () => {
    setViewport(375);
    await shell('/board');
    const more = await openMore();
    // Focus is in the drawer first, so giving it back to More is the close's doing.
    expect(drawer().contains(document.activeElement)).toBe(true);
    fireEvent.keyDown(window, { key: 'Escape' });
    expect(more).toHaveAttribute('aria-expanded', 'false');
    for (const el of behind()) expect(el).not.toHaveAttribute('inert');
    expect(document.activeElement).toBe(more);
  });

  it('a tap on the scrim closes it and gives focus back to More', async () => {
    setViewport(375);
    await shell('/board');
    const more = await openMore();
    // Focus is in the drawer first, so giving it back to More is the close's doing.
    expect(drawer().contains(document.activeElement)).toBe(true);
    fireEvent.click(scrim());
    expect(more).toHaveAttribute('aria-expanded', 'false');
    for (const el of behind()) expect(el).not.toHaveAttribute('inert');
    expect(document.activeElement).toBe(more);
  });

  it('is not drawn while closed until the page has had its start, then stands ready behind the closed state', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    setViewport(375);
    await shell('/board');
    const closed = () => screen.queryByRole('navigation', { name: strings['nav.label'], hidden: true });
    expect(closed()).toBeNull();
    await act(async () => { await vi.advanceTimersByTimeAsync(DRAWER_LATER_MS + 6000); });
    expect(closed()).not.toBeNull();
    expect(within(bottomBar()).getByRole('button', { name: strings['bottom.more'] })).toHaveAttribute('aria-expanded', 'false');
  });

  it('opened and closed before that, it stays drawn', async () => {
    setViewport(375);
    await shell('/board');
    await openMore();
    fireEvent.keyDown(window, { key: 'Escape' });
    expect(screen.queryByRole('navigation', { name: strings['nav.label'], hidden: true })).not.toBeNull();
  });

  it('follows a change of page only once the new page has had its start, is awake again after it, and stands on the page of now', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    setViewport(375);
    const router = await shell('/board');
    await openMore();
    const menu = drawer();
    const rests = () => menu.style.display === 'none';
    const wait = (ms: number) => act(async () => { await vi.advanceTimersByTimeAsync(ms); });
    const go = async (to: string, name: string) => {
      await act(async () => { await router.navigate({ to: to as never }); });
      await screen.findByRole('heading', { level: 1, name });
    };
    fireEvent.keyDown(window, { key: 'Escape' });
    // Just closed, it follows at once: it may still be on its way out, or a window of one of its rows is open.
    await go('/other', 'Other');
    expect(rests()).toBe(false);
    const own = document.createElement('div');
    own.setAttribute('role', 'dialog');
    document.body.append(own);
    await wait(DRAWER_REST_MS * 2);
    await go('/board', 'Board');
    expect(rests()).toBe(false);
    own.remove();
    // Once it is out of sight, and no window of it is open, the next change of page finds it at rest.
    await wait(DRAWER_OUT_MS + 50);

    await go('/other', 'Other');
    expect(rests()).toBe(true);
    await wait(DRAWER_REST_MS + 6000);
    expect(rests()).toBe(false);
    expect(menu.querySelector('[aria-current="page"]')).toHaveAttribute('href', '#/other');

    // Opened while it rests: the same menu, on the page of now.
    await go('/board', 'Board');
    expect(rests()).toBe(true);
    await openMore();
    expect(drawer()).toBe(menu);
    expect(rests()).toBe(false);
    expect(document.activeElement).toHaveAttribute('aria-current', 'page');
    expect(menu.contains(document.activeElement)).toBe(true);
  });

  it('at a desktop width the More state makes nothing inert and moves no focus', async () => {
    setViewport(1280);
    await shell('/board');
    const more = await openMore();
    for (const el of behind()) expect(el).not.toHaveAttribute('inert');
    expect(document.activeElement).toBe(more);
  });
});
