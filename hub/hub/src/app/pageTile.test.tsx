// A page of the Hub inside a tile of another page (app/pageTile.tsx): it moves in its tile, says nothing for the whole Hub, and
// its unsaved words are asked about before a step takes the page around it away.
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { createMemoryHistory, RouterProvider } from '@tanstack/react-router';
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { type ReactElement, useEffect, useState } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { useWindowTitleDetail, windowTitleState } from '@kit/windowTitle';
import { useFocusMode } from '@shell/focusMode';
import { Dialog, LeaveGuard, useDrawerParam, useGo, useInPageBox, useIsPhone, usePageShortcuts, usePageTiles, usePathname, useSearchParam } from '@kit';
import { pageTileLink } from '@kit/pageBox';
import { definePage, type PageManifest } from '@kit/page';
import { switchLosses } from '@core';
import { boot } from '@core/test/env';
import { buildPageRouter } from './pageRouter';
import { PageTilesProvider } from './pageTile';

const strings = { title: 'Page', nav: 'Page' } as const;
const manifest = (id: string, view: () => ReactElement, order = 10): PageManifest =>
  definePage({ id, path: `/${id}`, title: 'title', layout: 'settings', load: async () => ({ default: view }), status: 'ready', sensitive: false, strings, nav: { group: 'main', order, icon: 'apps', label: 'nav' } });

const keys = vi.fn();
const hostKeys = vi.fn();
const leftFocus = vi.fn();
let broken = true;
/** How many inner pages are awake (their effects run). */
let live = 0;
let show: (on: boolean) => void = () => undefined;
function Inner(): ReactElement {
  const go = useGo();
  const path = usePathname();
  const [filter, setFilter] = useSearchParam('filter');
  const [, setWin] = useSearchParam('win');
  const [drawer, openDrawer] = useDrawerParam('record');
  const [words, setWords] = useState('');
  const [own, setOwn] = useState(false);
  const [kept, setKept] = useState(false);
  const [focused, setFocused] = useState(false);
  const [asks, setAsks] = useState(false);
  const [gone, setGone] = useState(false);
  useFocusMode(focused, leftFocus);
  useWindowTitleDetail('What stands in the tile');
  useEffect(() => { live++; return () => { live--; }; }, []);
  usePageShortcuts([{ key: 'x', label: 'Inner key', run: keys }]);
  return (
    <div>
      <p data-testid="at">{`${path} ${filter ?? '-'} ${useIsPhone() ? 'phone' : 'wide'} ${useInPageBox() ? 'boxed' : 'whole'}${drawer ? ` drawer ${drawer}` : ''}`}</p>
      <button type="button" onClick={() => setFilter('failed')}>Filter</button>
      <button type="button" onClick={() => setWin('new')}>Window</button>
      <button type="button" onClick={() => openDrawer('a1')}>Drawer</button>
      <button type="button" onClick={() => go('/inner?open_realm=all')}>Realm</button>
      <button type="button" onClick={() => go('/inner/two')}>Deeper</button>
      <button type="button" onClick={() => go('/other/one')}>Elsewhere</button>
      <input aria-label="Words" value={words} onChange={(e) => setWords(e.target.value)} />
      <button type="button" onClick={() => setOwn(true)}>Own question</button>
      <h2 data-hub-title="" tabIndex={-1}>Inner page</h2>
      <button type="button" onClick={() => setFocused(true)}>Focus mode</button>
      {!gone && <button type="button" onClick={() => setAsks(true)}>Remove me</button>}
      <Dialog title="Remove it" isOpen={asks} onOpenChange={setAsks}><button type="button" onClick={() => { setGone(true); setAsks(false); }}>Gone</button></Dialog>
      <LeaveGuard active={words !== ''} />
      <LeaveGuard active={own} onBlock={(_go, stay) => stay()} />
      <button type="button" onClick={() => setKept(true)}>Kept words</button>
      <LeaveGuard active={kept} within="" />
    </div>
  );
}
const moved = vi.fn();
const held: { current: (() => boolean) | null } = { current: null };
const back: { current: (() => (() => void) | null) | null } = { current: null };
const left = vi.fn();
let paths: string[] = [];
function Host(): ReactElement {
  const tiles = usePageTiles();
  const View = tiles?.View;
  const [seen, setSeen] = useState(true);
  show = setSeen;
  usePageShortcuts([{ key: 'c', label: 'Host key', run: hostKeys }]);
  return (
    <div>
      <h1>Host</h1>
      {View && paths.map((p, i) => <section key={i} aria-label={`tile ${i}`}><View path={p} hidden={!seen} onMoved={(to) => moved(i, to)} {...(i === 0 ? { held, back, onLeft: left } : {})} /></section>)}
    </div>
  );
}
const pages = [manifest('host', Host, 1), manifest('inner', Inner, 2), manifest('other', () => <h1>Other page</h1>, 3), manifest('board', () => <h1>Board page</h1>, 4), manifest('broken', () => { if (broken) throw new Error('broken'); return <p>Whole again</p>; }, 5)];
let loads = 0;
pages.push({ ...manifest('late', Host, 6), load: () => (loads++ === 0 ? Promise.reject(new Error('no answer')) : Promise.resolve({ default: () => <p>Loaded late</p> })) });

async function open(...at: string[]) {
  paths = at;
  const queryClient = new QueryClient();
  const router = buildPageRouter(pages, { queryClient, history: createMemoryHistory({ initialEntries: ['/host'] }) });
  await act(async () => {
    render(
      <QueryClientProvider client={queryClient}>
        <PageTilesProvider pages={pages}><RouterProvider router={router} /></PageTilesProvider>
      </QueryClientProvider>,
    );
    await router.load();
  });
  await screen.findByRole('heading', { name: 'Host' });
  return router;
}
const tile = (i: number) => within(screen.getByRole('region', { name: `tile ${i}` }));
const says = (i: number) => tile(i).findByTestId('at');
const press = (i: number, name: string) => act(async () => { fireEvent.click(tile(i).getByRole('button', { name })); });

let width = 380;
beforeEach(() => {
  boot();
  width = 380;
  held.current = null;
  vi.spyOn(HTMLElement.prototype, 'clientWidth', 'get').mockImplementation(() => width);
});
afterEach(() => { cleanup(); vi.restoreAllMocks(); keys.mockClear(); hostKeys.mockClear(); moved.mockClear(); left.mockClear(); });

describe('a Hub page in a tile', () => {
  it('starts at its stored place and takes its form from the tile, not from the window', async () => {
    await open('/inner?filter=late');
    expect(await says(0)).toHaveTextContent('/inner late phone boxed');
  });

  it('a wide tile gives the wide form', async () => {
    width = 1200;
    await open('/inner');
    expect(await says(0)).toHaveTextContent('/inner - wide boxed');
  });

  it('a filter and a deeper place stay in the tile and are told; the address of the Hub stays', async () => {
    const router = await open('/inner');
    await says(0);
    await press(0, 'Filter');
    await waitFor(() => expect(moved).toHaveBeenLastCalledWith(0, '/inner?filter=failed'));
    await press(0, 'Deeper');
    await waitFor(() => expect(moved).toHaveBeenLastCalledWith(0, '/inner/two'));
    expect(await says(0)).toHaveTextContent('/inner/two');
    expect(router.state.location.pathname).toBe('/host');
  });

  it('the name of an open window is not part of the place', async () => {
    await open('/inner');
    await says(0);
    await press(0, 'Window');
    expect(moved).not.toHaveBeenCalled();
  });

  it('nor is a drawer the page names in its own way, also in the link that puts a page on the Board', async () => {
    await open('/inner?filter=failed');
    await says(0);
    moved.mockClear();
    fireEvent.click(tile(0).getByRole('button', { name: 'Drawer' }));
    await waitFor(() => expect(tile(0).getByTestId('at').textContent).toContain('drawer a1'));
    expect(moved).not.toHaveBeenCalled();
    expect(new URLSearchParams(pageTileLink('/inner?filter=failed&record=a1&new=1&open_realm=all', 'Inner').split('?')[1]).get('tile')).toBe('/inner?filter=failed');
    // The same word on a page that opens no drawer with it is a filter.
    expect(new URLSearchParams(pageTileLink('/other?record=a1', 'Other').split('?')[1]).get('tile')).toBe('/other?record=a1');
  });

  it('a link of the same page that asks for another realm is followed by the Hub, not by the tile', async () => {
    const router = await open('/inner');
    await says(0);
    fireEvent.click(tile(0).getByRole('button', { name: 'Realm' }));
    await waitFor(() => expect(router.state.location.pathname).toBe('/inner'));
    expect(router.state.location.search).toMatchObject({ open_realm: 'all' });
  });

  it('a link to another page opens it in the Hub', async () => {
    const router = await open('/inner');
    await says(0);
    await press(0, 'Elsewhere');
    expect(await screen.findByRole('heading', { name: 'Other page' })).toBeInTheDocument();
    expect(router.state.location.pathname).toBe('/other/one');
    expect(moved).not.toHaveBeenCalled();
  });

  it('two tiles of the same page move apart', async () => {
    await open('/inner', '/inner');
    await says(0);
    await says(1);
    await press(1, 'Filter');
    await waitFor(() => expect(moved).toHaveBeenCalledWith(1, '/inner?filter=failed'));
    expect(await says(0)).toHaveTextContent('/inner - ');
    expect(await says(1)).toHaveTextContent('/inner failed ');
  });

  it('its page keys and its title are not the Hub\'s', async () => {
    await open('/inner');
    await says(0);
    const title = document.title;
    fireEvent.keyDown(document.body, { key: 'x' });
    expect(keys).not.toHaveBeenCalled();
    await press(0, 'Deeper');
    expect(document.title).toBe(title);
  });

  it('a key pressed inside it is not a key of the page around it; outside it is', async () => {
    await open('/inner');
    await says(0);
    fireEvent.keyDown(tile(0).getByRole('button', { name: 'Filter' }), { key: 'c' });
    expect(hostKeys).not.toHaveBeenCalled();
    fireEvent.keyDown(document.body, { key: 'c' });
    expect(hostKeys).toHaveBeenCalledTimes(1);
  });

  it('unsaved words: the owner of the tile hears of them, and leaving the page around it asks first', async () => {
    const router = await open('/inner');
    await says(0);
    expect(held.current?.()).toBe(false);
    await act(async () => { fireEvent.change(tile(0).getByRole('textbox', { name: 'Words' }), { target: { value: 'half a line' } }); });
    expect(held.current?.()).toBe(true);
    await act(async () => { void router.navigate({ href: '/other' } as never); });
    fireEvent.click(await screen.findByRole('button', { name: 'Keep editing' }));
    await waitFor(() => expect(screen.queryByRole('button', { name: 'Keep editing' })).toBeNull());
    expect(router.state.location.pathname).toBe('/host');
    // Below the same path, another view may stand in place of the tiles.
    await act(async () => { void router.navigate({ href: '/host/one' } as never); });
    fireEvent.click(await screen.findByRole('button', { name: 'Keep editing' }));
    await waitFor(() => expect(screen.queryByRole('button', { name: 'Keep editing' })).toBeNull());
    expect(router.state.location.pathname).toBe('/host');
    expect(tile(0).getByRole('textbox', { name: 'Words' })).toHaveValue('half a line');
    await act(async () => { fireEvent.change(tile(0).getByRole('textbox', { name: 'Words' }), { target: { value: '' } }); });
    expect(held.current?.()).toBe(false);
  });

  it('out of sight the page rests, keeps its words, and still counts as unsaved', async () => {
    const router = await open('/inner');
    await says(0);
    expect(live).toBe(1);
    await act(async () => { fireEvent.change(tile(0).getByRole('textbox', { name: 'Words' }), { target: { value: 'half a line' } }); });
    await act(async () => { show(false); });
    expect(live).toBe(0);
    expect(held.current?.()).toBe(true);
    await act(async () => { show(true); });
    expect(live).toBe(1);
    expect(tile(0).getByRole('textbox', { name: 'Words' })).toHaveValue('half a line');
    expect(held.current?.()).toBe(true);
    expect(router.state.location.pathname).toBe('/host');
  });

  it('a page with its own question for unsaved work is asked about by the page around it as well', async () => {
    const router = await open('/inner');
    await says(0);
    await press(0, 'Own question');
    expect(held.current?.()).toBe(true);
    await press(0, 'Elsewhere');
    expect(await screen.findByRole('button', { name: 'Keep editing' })).toBeInTheDocument();
    expect(router.state.location.pathname).toBe('/host');
  });

  it('a page that breaks says so in its tile; the tile beside it and the page around both go on', async () => {
    const quiet = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    await open('/broken', '/inner');
    expect(await says(1)).toHaveTextContent('/inner - phone boxed');
    expect(await tile(0).findByText(/^This page didn.t load/)).toBeInTheDocument();
    await press(1, 'Filter');
    await waitFor(() => expect(moved).toHaveBeenLastCalledWith(1, '/inner?filter=failed'));
    expect(screen.getByRole('heading', { name: 'Host' })).toBeInTheDocument();
    // Try again draws this page anew, not the whole Hub: the page beside it stays as it is.
    broken = false;
    await act(async () => { fireEvent.click(tile(0).getByRole('button', { name: 'Try again' })); });
    expect(await tile(0).findByText('Whole again')).toBeInTheDocument();
    expect(await says(1)).toHaveTextContent('/inner failed phone boxed');
    broken = true;
    quiet.mockRestore();
  });

  it('a view that could not load is asked for again by Try again', async () => {
    const quiet = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    await open('/late');
    expect(await tile(0).findByText(/^This page didn.t load/)).toBeInTheDocument();
    await act(async () => { fireEvent.click(tile(0).getByRole('button', { name: 'Try again' })); });
    expect(await tile(0).findByText('Loaded late')).toBeInTheDocument();
    quiet.mockRestore();
  });

  it('words that outlive their page are not asked about', async () => {
    const router = await open('/inner');
    await says(0);
    await press(0, 'Kept words');
    expect(held.current?.()).toBe(false);
    await press(0, 'Elsewhere');
    await waitFor(() => expect(router.state.location.pathname).toBe('/other/one'));
    expect(screen.queryByRole('button', { name: 'Keep editing' })).toBeNull();
  });

  it('unsaved words are named once to a realm switch, awake and at rest', async () => {
    await open('/inner');
    await says(0);
    await act(async () => { fireEvent.change(tile(0).getByRole('textbox', { name: 'Words' }), { target: { value: 'half a line' } }); });
    expect(switchLosses()).toHaveLength(1);
    await act(async () => { show(false); });
    expect(held.current?.()).toBe(true);
    expect(switchLosses()).toHaveLength(1);
  });

  it('takes no Esc for its focus mode and names nothing for the whole Hub', async () => {
    await open('/inner');
    await says(0);
    await press(0, 'Focus mode');
    fireEvent.keyDown(document.body, { key: 'Escape' });
    expect(leftFocus).not.toHaveBeenCalled();
    expect(windowTitleState().detail).toBeNull();
  });

  it('a window whose opener is gone gives the focus back inside the tile', async () => {
    await open('/inner');
    await says(0);
    await act(async () => { tile(0).getByRole('button', { name: 'Remove me' }).focus(); });
    await press(0, 'Remove me');
    const ok = await screen.findByRole('button', { name: 'Gone' });
    await act(async () => { fireEvent.click(ok); });
    await waitFor(() => expect(tile(0).getByRole('heading', { name: 'Inner page' })).toHaveFocus(), { timeout: 3000 });
  });

  it('gives its step back while it has one, and tells which page a link opened in the Hub', async () => {
    await open('/inner');
    await says(0);
    expect(back.current?.()).toBeNull();
    await press(0, 'Deeper');
    expect(await says(0)).toHaveTextContent('/inner/two');
    await act(async () => { back.current?.()?.(); });
    await waitFor(async () => expect(await says(0)).toHaveTextContent('/inner - phone'));
    expect(back.current?.()).toBeNull();
    await press(0, 'Realm');
    expect(left).not.toHaveBeenCalled();
  });

  it('a Board and a page this Hub does not have draw nothing', async () => {
    await open('/board', '/nowhere');
    expect(screen.queryByRole('heading', { name: 'Board page' })).toBeNull();
    expect(document.querySelector('[data-page-tile]')).toBeNull();
  });
});
