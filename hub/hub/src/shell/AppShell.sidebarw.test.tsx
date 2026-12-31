// The collapse control is one small button in the left menu's head (no whole row of its
// own), and the menu's edge is a resize handle (kit PaneSeparator) whose width this device remembers. Dragged or keyed under
// the snap point it draws the rail; out of the rail it draws the sidebar again, never narrower than its minimum.
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { createMemoryHistory, RouterProvider } from '@tanstack/react-router';
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { ReactElement } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { definePage, type PageManifest } from '@kit/page';
import '../app/fixtures'; // the shell reads the sample data
import { buildRouter } from '../app/router';
import strings from './strings.en.json';

vi.mock('../ask', () => ({
  AskPanel: () => null,
  focusAsk: () => false,
  askHasFocus: () => false,
  useAskWaiting: () => false,
  useOpenGates: () => new Set<string>(),
  useAskActivityLabel: () => ({ activity: null, label: '' }),
}));

// The menu with areas remembers a width of its own: 366 to 516, 386 by default (the strip's 96 with it).
// What is remembered is 16 less (areas.ts STRIP_GREW): the measure from before the strip grew, so the panel beside it keeps its width.
const KEY = 'hub.v3.pane.sidebar-areas.w';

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

/** The shell on Account, whose menu has a list to fold and to size; beside the first page only the strip stands in a window under 1440 px. */
async function shell(width: number, at: 'account' | 'home' = 'account') {
  setViewport(width);
  const router = buildRouter([page('home', 'Home'), page('account', 'Account')], { queryClient: new QueryClient(), history: createMemoryHistory({ initialEntries: [`/${at}`] }) });
  await act(async () => {
    render(
      <QueryClientProvider client={new QueryClient()}>
        <RouterProvider router={router} />
      </QueryClientProvider>,
    );
    await router.load();
  });
  await screen.findByRole('heading', { level: 1, name: at === 'home' ? 'Home' : 'Account' });
  return router;
}

const edge = () => screen.getByRole('separator', { name: strings['nav.resize'] });
/** Neither a button that folds the menu nor its edge to drag. */
const expectNoFold = () => {
  expect(screen.queryByRole('separator', { name: strings['nav.resize'] })).toBeNull();
  expect(screen.queryByRole('button', { name: strings['nav.collapse'] })).toBeNull();
  expect(screen.queryByRole('button', { name: strings['nav.expand'] })).toBeNull();
};
const isRail = () => !!screen.queryByRole('button', { name: strings['nav.expand'] });
/** The width the shell's grid draws the expanded sidebar at (its --sidebar-w, set on the shell element):
 *  the shell element by its mark, wherever a shell document puts the side region, not by the nav's parent. */
const drawn = () => (edge().closest('[data-hub-shell]') as HTMLElement).style.getPropertyValue('--sidebar-w');
const key = (k: string) => fireEvent.keyDown(edge(), { key: k });
/** A drag through every point of `path` (the first is where it starts), as a pointer sends its moves. */
const drag = (...path: number[]) => {
  fireEvent.pointerDown(edge(), { pointerId: 1, clientX: path[0] });
  for (const x of path.slice(1)) fireEvent.pointerMove(edge(), { pointerId: 1, clientX: x });
  fireEvent.pointerUp(edge(), { pointerId: 1, clientX: path[path.length - 1] });
};

beforeEach(() => {
  window.localStorage.clear();
  // jsdom has no pointer capture; the separator only needs the calls to exist.
  for (const m of ['setPointerCapture', 'releasePointerCapture'] as const)
    if (!(m in HTMLElement.prototype)) Object.defineProperty(HTMLElement.prototype, m, { configurable: true, value: () => {} });
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  window.localStorage.clear();
});

describe('sidebar edge', () => {
  it('one collapse control, no foot row for it; it collapses and expands. Beside the first page there is none while only the strip stands there', async () => {
    const router = await shell(1280, 'home');
    expectNoFold();
    await act(async () => {
      await router.navigate({ to: '/account' } as never);
    });
    await screen.findByRole('heading', { level: 1, name: 'Account' });
    expect(screen.getAllByRole('button', { name: strings['nav.collapse'] })).toHaveLength(1);
    expect(screen.getByRole('button', { name: strings['nav.collapse'] }).closest('[class*="foot"]')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: strings['nav.collapse'] }));
    expect(isRail()).toBe(true);
    fireEvent.click(screen.getByRole('button', { name: strings['nav.expand'] }));
    expect(isRail()).toBe(false);
  });

  it('the collapse control works by keyboard too: Enter and Space on the button, and the [ shortcut, which does nothing beside the first page where only the strip stands', async () => {
    const router = await shell(1280);
    const user = userEvent.setup();
    screen.getByRole('button', { name: strings['nav.collapse'] }).focus();
    await user.keyboard('{Enter}');
    expect(isRail()).toBe(true);
    // the same button, now Expand, keeps the focus
    expect(document.activeElement).toBe(screen.getByRole('button', { name: strings['nav.expand'] }));
    await user.keyboard(' ');
    expect(isRail()).toBe(false);
    (document.activeElement as HTMLElement | null)?.blur(); // '[[' is user-event's escape for the [ key
    await user.keyboard('[[');
    expect(isRail()).toBe(true);
    await user.keyboard('[[');
    expect(isRail()).toBe(false);
    // Beside the first page there is nothing to fold in this window: the key does nothing, and the menu is still open on the next page.
    await act(async () => {
      await router.navigate({ to: '/home' } as never);
    });
    await screen.findByRole('heading', { level: 1, name: 'Home' });
    expectNoFold();
    await user.keyboard('[[');
    expectNoFold();
    await act(async () => {
      await router.navigate({ to: '/account' } as never);
    });
    await screen.findByRole('heading', { level: 1, name: 'Account' });
    expect(screen.getByRole('button', { name: strings['nav.collapse'] })).toBeInTheDocument();
    expect(isRail()).toBe(false);
  });

  it('from 1440 px on the first page has the list beside it, with the same control and edge', async () => {
    await shell(1440, 'home');
    expect(screen.getAllByRole('button', { name: strings['nav.collapse'] })).toHaveLength(1);
    expect(edge()).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: strings['nav.collapse'] }));
    expect(isRail()).toBe(true);
    fireEvent.click(screen.getByRole('button', { name: strings['nav.expand'] }));
    expect(isRail()).toBe(false);
  });

  it('a remembered width wider than the window allows is drawn narrower, so the page keeps 480 px; kept for a wider window', async () => {
    window.localStorage.setItem(KEY, '360');
    await shell(800);
    // Under 1001 px the menu starts as its rail, so expand it
    if (isRail()) fireEvent.click(screen.getByRole('button', { name: strings['nav.expand'] }));
    expect(drawn()).toBe('320px');
    expect(edge()).toHaveAttribute('aria-valuenow', '320');
    expect(window.localStorage.getItem(KEY)).toBe('360');
    cleanup();
    await shell(1440);
    expect(drawn()).toBe('376px');
  });

  it('never under the minimum for a narrow window: 768 draws 288 (the page 480), not less than 200', async () => {
    window.localStorage.setItem(KEY, '360');
    await shell(768);
    if (isRail()) fireEvent.click(screen.getByRole('button', { name: strings['nav.expand'] }));
    expect(drawn()).toBe('288px');
  });

  it('the edge is a separator at the drawn width; keys move it 16 px and the width is remembered', async () => {
    await shell(1440);
    expect(edge()).toHaveAttribute('aria-valuenow', '386');
    expect(drawn()).toBe('386px');
    key('ArrowRight');
    expect(edge()).toHaveAttribute('aria-valuenow', '402');
    expect(drawn()).toBe('402px');
    expect(window.localStorage.getItem(KEY)).toBe('386');
    key('End');
    expect(drawn()).toBe('516px');
    key('Enter');
    expect(drawn()).toBe('386px');
  });

  it('a remembered width is drawn on the next load, 16 px more for the strip; one outside 350-500 reads as the default 386', async () => {
    window.localStorage.setItem(KEY, '400');
    await shell(1440);
    expect(drawn()).toBe('416px');
    cleanup();
    window.localStorage.setItem(KEY, '520');
    await shell(1440);
    expect(drawn()).toBe('386px');
  });

  it('a key step crosses the gap at once: under 366 is the rail, out of the rail the remembered width; RTL mirrored', async () => {
    window.localStorage.setItem(KEY, '350');
    await shell(1440);
    key('ArrowLeft');
    expect(isRail()).toBe(true);
    expect(window.localStorage.getItem(KEY)).toBe('350');
    key('ArrowRight');
    expect(isRail()).toBe(false);
    expect(drawn()).toBe('366px');
    // repeated steps go back and forth, never stuck at either side of the gap
    for (let i = 0; i < 3; i++) {
      key('ArrowLeft');
      expect(isRail()).toBe(true);
      key('ArrowRight');
      expect(isRail()).toBe(false);
    }
    document.documentElement.dir = 'rtl';
    try {
      key('ArrowRight');
      expect(isRail(), 'RTL: the sidebar is on the right of its edge, so → narrows it').toBe(true);
      key('ArrowLeft');
      expect(isRail()).toBe(false);
      expect(drawn()).toBe('366px');
    } finally {
      document.documentElement.dir = '';
    }
  });

  it('dragged under the snap point it is the rail, the remembered width kept; dragged out it is the sidebar again', async () => {
    window.localStorage.setItem(KEY, '400');
    await shell(1440);
    drag(416, 100);
    expect(isRail()).toBe(true);
    expect(edge()).toHaveAttribute('aria-valuenow', '96');
    expect(window.localStorage.getItem(KEY)).toBe('400');
    // a short pull out of the rail stays the rail
    drag(96, 110);
    expect(isRail()).toBe(true);
    // past the snap point: the sidebar, at its minimum when drawn narrower
    drag(96, 150);
    expect(isRail()).toBe(false);
    expect(drawn()).toBe('366px');
  });

  it('a drag into the rail through the widths on the way keeps the width it started from', async () => {
    window.localStorage.setItem(KEY, '400');
    await shell(1440);
    drag(416, 380, 360, 340, 300, 200, 150, 120, 90);
    expect(isRail()).toBe(true);
    expect(window.localStorage.getItem(KEY)).toBe('400');
    fireEvent.click(screen.getByRole('button', { name: strings['nav.expand'] }));
    expect(drawn()).toBe('416px');
  });

  it('one drag back and forth across the snap point ends where the pointer ends', async () => {
    await shell(1440);
    drag(386, 100, 360, 90, 420);
    expect(isRail()).toBe(false);
    expect(drawn()).toBe('420px');
    drag(420, 100, 380, 90);
    expect(isRail()).toBe(true);
    expect(window.localStorage.getItem(KEY)).toBe('404');
  });

  it('Home draws the rail; Enter from the rail draws the default width', async () => {
    await shell(1440);
    key('Home');
    expect(isRail()).toBe(true);
    key('Enter');
    expect(isRail()).toBe(false);
    expect(drawn()).toBe('386px');
  });

  it('the phone drawer has neither the edge button nor the handle', async () => {
    await shell(390);
    expect(screen.queryByRole('separator', { name: strings['nav.resize'] })).toBeNull();
    expect(screen.queryByRole('button', { name: strings['nav.collapse'] })).toBeNull();
    expect(screen.queryByRole('button', { name: strings['nav.expand'] })).toBeNull();
  });
});
