// SettingsPage: a `hidden` section is left out of the page and its rail. A ?section= deep link lands again each time
// the page grows above its target (sections that finish loading later push it down, or a notice mounts above them), until
// the reader moves the page (wheel, touch, pointer, a key inside the page; a scrollbar drag starts with a pointer press)
// or a few seconds pass; then never again. A scroll event alone never stops it: it cannot tell the reader's move from
// the browser's as the page grows.
// jsdom has no layout: ResizeObserver is a stub whose callback the test calls, and #hub-main's scrollTo is a spy (the
// landing is the instant call).
import { createMemoryHistory, createRootRoute, createRouter, RouterProvider } from '@tanstack/react-router';
import { act, fireEvent, render, screen } from '@testing-library/react';
import { StrictMode, useState } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { SettingsPage, type SettingsSection } from './Layouts';

const sections: SettingsSection[] = [
  { id: 'profile', title: 'Profile', content: <p>profile body</p> },
  { id: 'owner', title: 'Owner only', hidden: true, content: <p>owner body</p> },
  { id: 'password', title: 'Password', content: <p>password body</p> },
  { id: 'agent', title: 'Agent sign-in', content: <p>agent body</p> },
];

let scrollTo: ReturnType<typeof vi.fn>;
const observers: { cb: (entries: unknown[]) => void; live: boolean }[] = [];

beforeEach(() => {
  scrollTo = vi.fn();
  vi.spyOn(HTMLElement.prototype, 'scrollTo').mockImplementation(scrollTo as unknown as HTMLElement['scrollTo']);
  observers.length = 0;
  vi.stubGlobal('ResizeObserver', class {
    private o: { cb: (entries: unknown[]) => void; live: boolean };
    constructor(cb: (entries: unknown[]) => void) { this.o = { cb, live: false }; observers.push(this.o); }
    observe() { this.o.live = true; }
    unobserve() { /* not used */ }
    disconnect() { this.o.live = false; }
  });
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

let showAll: (on: boolean) => void = () => undefined;
/** The page as a loading one first (only the first section drawn, as a page shows its loading form), the whole set
 *  once showAll(true) is called. */
function Later() {
  const [all, setAll] = useState(false);
  showAll = setAll;
  return <SettingsPage header={{ title: 'Account' }} sections={all ? sections : sections.slice(0, 1)} />;
}

async function open(start: string, o: { strict?: boolean; later?: boolean } = {}) {
  const page = o.later ? <Later /> : <SettingsPage header={{ title: 'Account' }} sections={sections} />;
  const router = createRouter({
    routeTree: createRootRoute({ component: () => <div id="hub-main">{page}</div> }),
    history: createMemoryHistory({ initialEntries: [start] }),
  });
  const view = await act(async () => {
    const v = render(o.strict ? <StrictMode><RouterProvider router={router} /></StrictMode> : <RouterProvider router={router} />);
    await router.load();
    return v;
  });
  return view;
}

const landings = () => scrollTo.mock.calls.filter((c) => (c[0] as { behavior?: string }).behavior === 'auto').length;
/** The page grew: every observer still watching is told, as the browser would (no entries: only the call counts). */
const grow = () => act(() => { for (const o of observers) if (o.live) o.cb([]); });

describe('SettingsSection hidden', () => {
  it('is left out of the page and of the rail', async () => {
    await open('/');
    expect(screen.getByText('profile body')).toBeInTheDocument();
    expect(screen.queryByText('owner body')).toBeNull();
    expect(screen.queryByRole('button', { name: 'Owner only' })).toBeNull();
    expect(screen.getByRole('button', { name: 'Password' })).toBeInTheDocument();
  });

  it('a deep link to a hidden section lands nowhere', async () => {
    await open('/?section=owner');
    expect(landings()).toBe(0);
  });
});

describe('SettingsPage deep link lands again while the page grows above it', () => {
  it('each growth lands again', async () => {
    await open('/?section=password');
    expect(landings()).toBe(1);
    grow();
    grow();
    expect(landings()).toBe(3);
  });

  it.each([
    ['wheel', () => fireEvent.wheel(window)],
    ['touch', () => fireEvent.touchStart(window)],
    ['pointer', () => fireEvent.pointerDown(window)],
    ['a key inside the page', () => fireEvent.keyDown(screen.getByText('agent body'), { key: 'PageDown' })],
  ])('stops for good once the reader moves the page (%s)', async (_name, move) => {
    await open('/?section=password');
    move();
    grow();
    expect(landings()).toBe(1);
  });

  it('a scroll away from where it landed with no wheel, touch, pointer or key (a notice mounted above moved the page) keeps watching', async () => {
    await open('/?section=password');
    const root = document.getElementById('hub-main')!;
    // The sections kept their height: only something above them moved the page.
    root.scrollTop = 480;
    fireEvent.scroll(root);
    grow();
    expect(landings()).toBe(2);
  });

  it('a scrollbar drag stops it: it starts with a pointer press on the scroller', async () => {
    await open('/?section=password');
    const root = document.getElementById('hub-main')!;
    fireEvent.pointerDown(root);
    root.scrollTop = 480;
    fireEvent.scroll(root);
    grow();
    expect(landings()).toBe(1);
  });

  it('watches the page around the sections too, so a notice mounting above them lands again', async () => {
    const watched: Element[] = [];
    vi.stubGlobal('ResizeObserver', class {
      private o: { cb: (entries: unknown[]) => void; live: boolean };
      constructor(cb: (entries: unknown[]) => void) { this.o = { cb, live: false }; observers.push(this.o); }
      observe(el: Element) { this.o.live = true; watched.push(el); }
      unobserve() { /* not used */ }
      disconnect() { this.o.live = false; }
    });
    await open('/?section=password');
    // The sections' box and the page box it sits in (where a notice or the view strip mounts above it).
    const host = watched.find((el) => el.querySelector('[data-section="password"]') !== null && watched.includes(el.parentElement!));
    expect(host).toBeDefined();
  });

  it('a scroll the page\'s own growth makes (the browser moves the page as a section above grows) keeps watching', async () => {
    await open('/?section=password');
    const root = document.getElementById('hub-main')!;
    // The body grew taller before the browser moved the page: that move is the layout's, not the reader's.
    const height = vi.spyOn(HTMLElement.prototype, 'offsetHeight', 'get').mockReturnValue(900);
    root.scrollTop = 480;
    fireEvent.scroll(root);
    grow();
    expect(landings()).toBe(2);
    height.mockRestore();
  });

  it('a scroll that stays where it landed (the browser keeping the target in place) keeps watching', async () => {
    await open('/?section=password');
    fireEvent.scroll(document.getElementById('hub-main')!);
    grow();
    expect(landings()).toBe(2);
  });

  it('a section drawn later (the page showed its loading form first) is landed on when it appears, and watched', async () => {
    await open('/?section=password', { later: true });
    expect(landings()).toBe(0);
    act(() => showAll(true));
    expect(landings()).toBe(1);
    grow();
    expect(landings()).toBe(2);
  });

  it('a development double run (StrictMode) still watches the growth', async () => {
    await open('/?section=password', { strict: true });
    const before = landings();
    expect(before).toBeGreaterThan(0);
    expect(observers.some((o) => o.live)).toBe(true);
    grow();
    expect(landings()).toBe(before + 1);
  });

  it('stops after a few seconds without a move', async () => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
    await open('/?section=password');
    act(() => void vi.advanceTimersByTime(4000));
    grow();
    expect(landings()).toBe(1);
  });

  it('lets go of its watcher and listeners when the page goes away', async () => {
    const off = vi.spyOn(window, 'removeEventListener');
    const view = await open('/?section=password');
    view.unmount();
    expect(observers.every((o) => !o.live)).toBe(true);
    for (const type of ['wheel', 'touchstart', 'pointerdown']) expect(off.mock.calls.some((c) => c[0] === type)).toBe(true);
  });
});
