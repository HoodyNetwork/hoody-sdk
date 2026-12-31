// The ways the bar and the left menu offer around realms and computers: a page's Pick a computer opens a switcher at every width, a
// computer list that failed says so and can be read again, a restart shows where it was pressed or not, and New realm and its
// limit stand only where the person can make realms.
import { createMemoryHistory, createRootRoute, createRouter, RouterProvider } from '@tanstack/react-router';
import { act, cleanup, fireEvent, renderHook, screen, waitFor, within } from '@testing-library/react';
import { useReducer } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import '@app/fixtures';
import type * as Core from '@core';
import type * as Realms from '@core/realms';
import { parseRealmCap, realmCapView, type RealmCapView } from '@core/realmLimit';
import type { PageManifest } from '@kit/page';
import { LatestChatKey } from '../areaHere';
import { ComputerRequired } from '../ComputerRequired';
import { ShellDataProvider, type ShellData } from '../context';
import { render } from '../menu.testkit';
import { PagesProvider } from '../pageLinks';
import { useShortcuts } from '../shortcuts';
import { Sidebar } from '../Sidebar';
import { Bar } from './Bar';

const now = vi.hoisted(() => ({ account: true, cap: { k: 'none' } as unknown, restart: {} as Record<string, unknown>, heard: new Set<() => void>() }));
const IDLE = vi.hoisted(() => ({ at: 'idle' }));
vi.mock('@core', async (load) => ({
  ...(await load<typeof Core>()),
  useCan: (c: string) => c !== 'account' || now.account,
  useSetupState: () => ({ data: { kind: 'empty' } }),
  restartView: (id: string) => now.restart[id] ?? IDLE,
  subscribeRestart: (l: () => void) => { now.heard.add(l); return () => void now.heard.delete(l); },
}));
vi.mock('@core/realms', async (load) => ({ ...(await load<typeof Realms>()), useRealmCap: () => now.cap as RealmCapView }));

let width = 1440;
vi.stubGlobal('matchMedia', (q: string) => {
  const m = /\(width\s*(<|>=)\s*(\d+)px\)/.exec(q);
  return {
    get matches() { return m ? (m[1] === '<' ? width < Number(m[2]) : width >= Number(m[2])) : false; },
    media: q, addEventListener: () => {}, removeEventListener: () => {}, addListener: () => {}, removeListener: () => {}, onchange: null, dispatchEvent: () => false,
  };
});

const page = (id: string, path = `/${id}`, group = 'main') => ({ id, path, title: id, strings: { [id]: id }, load: async () => ({ default: () => null }), status: 'ready', nav: { group, order: 0, icon: 'apps', label: id } }) as unknown as PageManifest;
const PAGES = [page('home'), page('computers'), page('billing'), page('bots'), page('account', '/account', 'account'), { ...page('realms', '/realms/new'), nav: undefined } as unknown as PageManifest];
const setRealm = vi.fn(), setComputer = vi.fn(), retry = vi.fn();
const base = {
  realms: [{ id: 'r1', name: 'Lab' }, { id: 'r2', name: 'Studio' }], realmId: 'r1',
  computers: [{ id: 'c1', name: 'box-one', running: true }, { id: 'c2', name: 'box-two', running: true }],
  account: { name: 'Ada' }, setRealm, setComputer, retryComputers: retry, signOut: () => {},
} as unknown as ShellData;

let data: ShellData;
let redraw: () => void = () => {};
async function show(more: Partial<ShellData> = {}, { at = '/home', menu = false } = {}) {
  data = { ...base, ...more };
  const Page = () => {
    const [, again] = useReducer((n: number) => n + 1, 0);
    redraw = again;
    return (
    <PagesProvider pages={PAGES}>
      <ShellDataProvider value={data}>
        <Bar onOpenPalette={() => {}} onOpenShortcuts={() => {}} />
        {menu && <Sidebar pages={PAGES} collapsed={false} onToggleCollapsed={() => {}} onNavigate={() => {}} />}
        <main><ComputerRequired state="none" header={{ title: 'Programs' }} /></main>
      </ShellDataProvider>
    </PagesProvider>
    );
  };
  const router = createRouter({ routeTree: createRootRoute({ component: Page }), history: createMemoryHistory({ initialEntries: [at] }) });
  await act(async () => { render(<RouterProvider router={router} />); await router.load(); });
}
const part = (name: 'computer' | 'realm') => document.querySelector<HTMLElement>(`[data-hub-switch="${name}"]`) as HTMLElement;
const press = async (el: Element | null | undefined) => { await act(async () => { fireEvent.click(el as Element); }); };
const pickHere = () => within(document.querySelector('main') as HTMLElement).queryByRole('button', { name: 'Pick a computer' });
const capOf = (used: number, max: number) => realmCapView(parseRealmCap({ cap: { used, max, reached: used >= max, upgrade: true } }));

beforeEach(() => { localStorage.clear(); Object.assign(now, { account: true, cap: { k: 'none' }, restart: {} }); width = 1440; });
afterEach(() => { cleanup(); now.heard.clear(); for (const f of [setRealm, setComputer, retry]) f.mockClear(); });

describe('a page that needs a computer', () => {
  it.each([1440, 375])('offers Pick a computer, which opens the switcher (%i)', async (w) => {
    width = w;
    await show();
    await press(pickHere());
    await waitFor(() => expect(screen.getByRole('dialog')).toHaveTextContent('box-two'));
  });
});

describe('a computer list that did not load', () => {
  it('never says there are none, and Try again reads it again', async () => {
    await show({ computers: [], computersRead: 'unknown' });
    expect(part('computer')).not.toHaveTextContent('No computers yet');
    await press(part('computer'));
    const box = screen.getByRole('dialog');
    expect(box).toHaveTextContent("The list didn't load.");
    expect(box).not.toHaveTextContent('No computers yet');
    await press(within(box).getByRole('button', { name: 'Try again' }));
    expect(retry).toHaveBeenCalledTimes(1);
  });

  it('keeps Try again, busy, while the read it started goes on', async () => {
    await show({ computers: [], computersRead: 'unknown' });
    await press(part('computer'));
    await press(within(screen.getByRole('dialog')).getByRole('button', { name: 'Try again' }));
    data = { ...data, computersRead: 'loading' };
    act(() => redraw());
    await waitFor(() => expect(within(screen.getByRole('dialog')).getByRole('button', { name: /Try again/ })).toHaveAttribute('aria-disabled', 'true'));
  });

  it('has the keys in the list once it arrives, and a later load nobody asked for has no Try again', async () => {
    await show({ computers: [], computersRead: 'unknown' });
    await press(part('computer'));
    const again = within(screen.getByRole('dialog')).getByRole('button', { name: 'Try again' });
    act(() => again.focus());
    await press(again);
    data = { ...data, computersRead: 'loading' };
    act(() => redraw());
    const { computersRead: _, ...read } = data;
    data = { ...read, computers: base.computers };
    act(() => redraw());
    await waitFor(() => expect(screen.getByRole('dialog').contains(document.activeElement)).toBe(true));
    data = { ...data, computers: [], computersRead: 'loading' };
    act(() => redraw());
    expect(within(screen.getByRole('dialog')).queryByRole('button', { name: /Try again/ })).toBeNull();
  });

  it('has no Try again where nothing can read it, and a known empty list still says so', async () => {
    await show({ computers: [], computersRead: 'unknown', retryComputers: undefined });
    await press(part('computer'));
    expect(within(screen.getByRole('dialog')).queryByRole('button', { name: 'Try again' })).toBeNull();
    cleanup();
    await show({ computers: [] });
    expect(part('computer')).toHaveTextContent('No computers yet');
  });
});

it('a restart or start pressed in this Hub shows in the bar and in the list before the list is read again', async () => {
  await show({ computerId: 'c1' });
  expect(part('computer')).toHaveTextContent('Running');
  // The tip stands alone, so it names the computer.
  expect(part('computer').closest('[title]')).toHaveAttribute('title', 'Computer is running');
  now.restart = { c1: { at: 'working', op: 'restart' }, c2: { at: 'working', op: 'start' } };
  act(() => now.heard.forEach((l) => l()));
  expect(part('computer')).toHaveTextContent('Restarting');
  expect(part('computer').closest('[title]')).toHaveAttribute('title', 'Computer is restarting');
  await press(part('computer'));
  expect(within(screen.getByRole('dialog')).getByRole('option', { name: /box-two/ })).toHaveTextContent('Starting');
  now.restart = {};
  act(() => now.heard.forEach((l) => l()));
  expect(part('computer')).toHaveTextContent('Running');
});

describe('New realm', () => {
  const made = () => document.querySelector('[data-column="panel"] a[href$="/realms/new"]');
  it('stands in the left menu for a person who can make one', async () => {
    await show({}, { at: '/realms/new', menu: true });
    await waitFor(() => expect(made()).not.toBeNull());
  });
  it.each([['without the right', false, { k: 'none' }], ['at the limit', true, capOf(5, 5)]])('is left out %s', async (_, account, cap) => {
    Object.assign(now, { account, cap });
    await show({}, { at: '/realms/new', menu: true });
    await waitFor(() => expect(document.querySelector('[data-column="panel"]')).toHaveTextContent('Studio'));
    expect(made()).toBeNull();
  });

  const foot = async () => { await press(part('realm')); return screen.getByRole('dialog'); };
  it('the bar names the limit only to a person who can make realms', async () => {
    now.cap = capOf(5, 5);
    await show();
    expect(await foot()).toHaveTextContent('Realm limit reached.');
    cleanup();
    now.account = false;
    await show();
    expect(await foot()).not.toHaveTextContent('Realm limit reached.');
  });
  it('Upgrade stands there before the limit is reached too', async () => {
    now.cap = capOf(3, 5);
    await show();
    const box = await foot();
    expect(within(box).getByRole('link', { name: 'Upgrade' })).toHaveAttribute('href', expect.stringContaining('/billing'));
    expect(box).toHaveTextContent('3 of 5 realms in use');
  });
});

it.each([[true, 'AI & Bots, at your latest chat'], [false, 'Bots']])('the shortcut list says where g b leads (latest chat: %s)', (chat, words) => {
  const { result } = renderHook(() => useShortcuts(), { wrapper: ({ children }) => <LatestChatKey value={chat}><PagesProvider pages={PAGES}>{children}</PagesProvider></LatestChatKey> });
  expect(result.current.flatMap((g) => g.rows).find((x) => x.keys.join(' ') === 'g b')?.label).toBe(words);
});
