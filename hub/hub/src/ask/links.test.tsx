// Ask's links to other pages and its computer menu: a served page is a router link (keeping the place), a hidden
// one draws nothing (no classic view); the menu rows read "name · server".
import { createMemoryHistory, createRootRoute, createRouter, RouterProvider } from '@tanstack/react-router';
import { act, fireEvent, render, screen } from '@testing-library/react';
import type { ReactElement } from 'react';
import { RouterProvider as Links } from 'react-aria-components';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type * as Core from '@core';
import type { PageManifest } from '@kit/page';
import { ShellDataProvider, type ShellData } from '../shell/context';
import { PagesProvider } from '../shell/pageLinks';
import { NoComputer, PickComputer } from './AskPanel';
import { openAskDock, useAskDock } from '@kit/ask';
import { ToPageButton, useToPage, type AskPage } from './links';

/** `noServer`: the account may act and has no server (its setup state says the Free plan is closed to it). */
const account = vi.hoisted(() => ({ noServer: false }));
vi.mock('@core', async (orig) => {
  const core = await orig<typeof Core>();
  return {
    ...core,
    useSetupState: () => ({ data: { kind: account.noServer ? 'unavailable' : 'empty' } }),
    useCan: (cap: Parameters<typeof core.useCan>[0]) => account.noServer || core.useCan(cap),
  };
});
afterEach(() => { account.noServer = false; });

const pg = (id: string) => ({ id, path: `/${id}`, title: id, strings: {}, status: 'ready' }) as unknown as PageManifest;
const shell = (o: Partial<ShellData> = {}): ShellData => ({ realms: [], realmId: 'r1', computers: [], ...o });

async function mount(el: ReactElement, pages: PageManifest[] | null, data: ShellData = shell(), from = '/home') {
  const inner = <ShellDataProvider value={data}>{el}</ShellDataProvider>;
  // A pressed link goes through the router, as app/pageRouter.tsx wires it.
  const Component = (): ReactElement => <Links navigate={(href) => { void router.navigate({ href } as never); }}>{pages ? <PagesProvider pages={pages}>{inner}</PagesProvider> : inner}</Links>;
  const router = createRouter({ routeTree: createRootRoute({ component: Component }), history: createMemoryHistory({ initialEntries: [from] }) });
  await act(async () => {
    render(<RouterProvider router={router} />);
    await router.load();
  });
  return router;
}

function To({ page, path }: { page: AskPage; path: string }) {
  const toPage = useToPage();
  return <div data-testid="to">{toPage(page, path, 'Go there')}</div>;
}

describe('Ask links to other pages', () => {
  it('a served page is a router link that keeps the place under it', async () => {
    await mount(<To page="computers" path="/computers?sel=alpha.ab12" />, [pg('computers')]);
    expect(screen.getByRole('link', { name: 'Go there' }).getAttribute('href')).toBe('/computers?sel=alpha.ab12');
  });
  it('a hidden page draws nothing (no link that lands on Not Found, no button to another Hub)', async () => {
    await mount(<To page="ai" path="/ai" />, [pg('home')]);
    expect(screen.queryByRole('link', { name: 'Go there' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Go there' })).toBeNull();
  });
  it('a path that only looks like it is under the page goes to the page itself (placeUnder)', async () => {
    await mount(<To page="computers" path="/computers/../keys" />, [pg('computers')]);
    expect(screen.getByRole('link', { name: 'Go there' }).getAttribute('href')).toBe('/computers');
  });
  it('a path outside the page goes to the page itself', async () => {
    await mount(<To page="guide" path="/elsewhere#x" />, [pg('guide')]);
    expect(screen.getByRole('link', { name: 'Go there' }).getAttribute('href')).toBe('/guide');
  });
});

describe('a page button inside the dock (ToPageButton)', () => {
  const Dock = () => <><p data-testid="dock">{useAskDock().isOpen ? 'open' : 'closed'}</p><ToPageButton page="ai" path="/ai/rules" label="Open Hooks" /></>;
  const dock = () => screen.getByTestId('dock').textContent;
  const press = async () => {
    act(() => { openAskDock(); });
    const router = await mount(<Dock />, [pg('ai')]);
    expect(dock()).toBe('open');
    await act(async () => { fireEvent.click(screen.getByRole('link', { name: 'Open Hooks' })); });
    return router;
  };
  const phone = () => {
    const plain = window.matchMedia;
    vi.stubGlobal('matchMedia', vi.fn((q: string) => ({ ...plain(q), addEventListener: () => {}, removeEventListener: () => {}, matches: q === '(width < 768px)' })));
  };
  /** A page with unsaved work under the dock: `answer(true)` keeps the person there, `answer(false)` lets them go. */
  const pressHeld = async () => {
    act(() => { openAskDock(); });
    const router = await mount(<Dock />, [pg('ai')]);
    let answer: (stay: boolean) => void = () => undefined;
    router.history.block({ blockerFn: () => new Promise<boolean>((res) => { answer = res; }) });
    await act(async () => { fireEvent.click(screen.getByRole('link', { name: 'Open Hooks' })); });
    return { router, answer: (stay: boolean) => act(async () => { answer(stay); }) };
  };
  afterEach(() => { vi.unstubAllGlobals(); });
  it('on a phone, where the dock covers the page, it closes with the page change: the page it opens shows', async () => {
    phone();
    const router = await press();
    expect(router.history.location.pathname).toBe('/ai/rules');
    expect(dock()).toBe('closed');
  });
  it('on a phone, over a page that asks before it is left: open until the answer, and still open when the person stays', async () => {
    phone();
    const { router, answer } = await pressHeld();
    expect(dock()).toBe('open');
    await answer(true);
    expect(router.history.location.pathname).toBe('/home');
    expect(dock()).toBe('open');
  });
  it('on a phone, over a page that asks before it is left: closed once the person goes on', async () => {
    phone();
    const { router, answer } = await pressHeld();
    await answer(false);
    await vi.waitFor(() => expect(router.history.location.pathname).toBe('/ai/rules'));
    expect(dock()).toBe('closed');
  });
  it('on a phone, when the page behind the dock is already the one it opens: it closes at once', async () => {
    phone();
    act(() => { openAskDock(); });
    await mount(<Dock />, [pg('ai')], shell(), '/ai/rules');
    await act(async () => { fireEvent.click(screen.getByRole('link', { name: 'Open Hooks' })); });
    expect(dock()).toBe('closed');
  });
  it('beside the page it stays open', async () => {
    await press();
    expect(dock()).toBe('open');
  });
  it.each([['on a phone the panel closes, so the list of servers shows', true, 'closed'], ['beside the page it stays open', false, 'open']])('no server, "Get a server" in the panel: %s', async (_, small, after) => {
    if (small) phone();
    account.noServer = true;
    act(() => { openAskDock(); });
    const router = await mount(<><Dock /><NoComputer realmName="Acme" /></>, [pg('billing'), pg('home')], shell({ realmId: 'all' }));
    const get = screen.getByRole('link', { name: 'Get a server' });
    // The page beside the panel has the accent.
    expect(document.querySelector('[data-variant="primary"]')).toBeNull();
    await act(async () => { fireEvent.click(get); });
    expect(router.history.location.pathname).toBe('/billing');
    expect(dock()).toBe(after);
  });
});

describe('Pick a computer menu', () => {
  it('rows read "name · server", never a raw placeholder', async () => {
    const data = shell({ computers: [{ id: 'c1', name: 'alpha', location: 'Singapore · sg-2' }, { id: 'c2', name: 'beta' }], setComputer: () => {} });
    await mount(<PickComputer />, [pg('computers')], data);
    await act(async () => { fireEvent.click(screen.getByRole('button', { name: /Pick a computer/ })); });
    const rows = screen.getAllByRole('menuitem').map((el) => el.textContent ?? '');
    expect(rows.some((r) => r.includes('alpha · Singapore · sg-2'))).toBe(true);
    expect(rows.some((r) => r.includes('beta'))).toBe(true);
    expect(rows.join(' ')).not.toMatch(/[{}]/);
  });
  it('with no computer list: the Computers link only where the page has somewhere to go', async () => {
    await mount(<PickComputer />, [pg('computers')], shell());
    expect(screen.getByRole('link', { name: 'Open Computers' }).getAttribute('href')).toBe('/computers');
  });
  it('with no computer list and the Computers page hidden: nothing to press (no link, no button)', async () => {
    await mount(<PickComputer />, [pg('home')], shell());
    expect(screen.queryByRole('link', { name: 'Open Computers' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Open Computers' })).toBeNull();
  });
  it('with a list but no way to choose (no setComputer): the Computers link, not the menu', async () => {
    await mount(<PickComputer />, [pg('computers')], shell({ computers: [{ id: 'c1', name: 'alpha' }] }));
    expect(screen.getByRole('link', { name: 'Open Computers' }).getAttribute('href')).toBe('/computers');
    expect(screen.queryByRole('button', { name: /Pick a computer/ })).toBeNull();
  });
});

describe('no computer yet: "none" only from a whole read that succeeded', () => {
  it('while the shell\'s list loads it shows loading, never "no computers"', async () => {
    await mount(<NoComputer realmName="Acme" />, [pg('computers')], shell({ computersRead: 'loading' }));
    expect(screen.queryByText(/Acme has no computers yet/)).toBeNull();
    expect(document.querySelector('[aria-busy="true"], [data-skeleton]')).toBeTruthy();
  });
  it('a failed read says the list did not load, with the shell\'s Try again', async () => {
    const retry = vi.fn();
    await mount(<NoComputer realmName="Acme" />, [pg('computers')], shell({ computersRead: 'unknown', retryComputers: retry }));
    expect(screen.queryByText(/Acme has no computers yet/)).toBeNull();
    await act(async () => { fireEvent.click(screen.getByRole('button', { name: /Try again/ })); });
    expect(retry).toHaveBeenCalledTimes(1);
  });
  it('All realms, while the list loads: loading, not yet a pick', async () => {
    await mount(<NoComputer realmName="Acme" />, [pg('computers')], shell({ realmId: 'all', computersRead: 'loading' }));
    expect(screen.queryByText('Pick a computer to ask its agent')).toBeNull();
    expect(document.querySelector('[aria-busy="true"], [data-skeleton]')).toBeTruthy();
  });
  it('All realms offers the pick, also when the list could not be read', async () => {
    await mount(<NoComputer realmName="Acme" />, [pg('computers')], shell({ realmId: 'all', computersRead: 'unknown' }));
    expect(screen.getByText('Pick a computer to ask its agent')).toBeTruthy();
    expect(screen.queryByText(/Couldn't load/)).toBeNull();
  });
  it('a whole read with no computers says none', async () => {
    await mount(<NoComputer realmName="Acme" />, [pg('computers')], shell());
    expect(screen.getByText(/Acme has no computers yet/)).toBeTruthy();
    expect(screen.getByRole('link', { name: 'Get a computer' }).getAttribute('href')).toBe('/computers');
  });
  it('a whole read with no computers and the Computers page hidden offers nothing to press', async () => {
    await mount(<NoComputer realmName="Acme" />, [pg('home')], shell());
    expect(screen.getByText(/Acme has no computers yet/)).toBeTruthy();
    expect(screen.queryByRole('link', { name: 'Get a computer' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Get a computer' })).toBeNull();
    expect(document.querySelector('.emptyActions'), 'no empty action row').toBeNull();
  });
});
