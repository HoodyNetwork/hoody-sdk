// An address of a computer, on its way through the Board: Put on Board, the stored tile, the same Board after a reload, its new tab, and
// the same port full size all show the same page, with path, query and fragment. Switch board_pair on, but for the last case.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, renderPage, screen, waitFor } from '@app/testing';
import { FIXTURE_REALM, fixtureWorld } from '@core';
import { cryptIdleForTests, storedForTests, writeSealedForTests } from '@core/cryptStore';
import { BOARDS_KEY, resetBoardsForTests } from './data';
import { resetFixtureSessions, setListDown } from './fixtures';
import { linkBoardAddPath, portViewPath } from './links';
import { pageParts } from './links.pure';
import type { RealmBoards } from './model/boards';
import { toStored } from './model/persist';
import page from './page';

const toasts: Array<{ title: string }> = [];
vi.mock('@kit', async (orig) => ({ ...(await orig<Record<string, unknown>>()), showToast: (c: { title: string }) => { toasts.push(c); return 'toast-1'; } }));

const atlas = fixtureWorld.computers.find((c) => c.name === 'atlas')!;
const WHOLE = '/orders/12?tab=lines#row-3';
const chat = { id: atlas.id, project: atlas.project_id, server: atlas.server_name };
const mark = (at: string) => ({ computer: atlas.id, project: atlas.project_id, family: 'port' as const, name: 'http', n: '3000', path: '/orders/12', href: `https://${atlas.project_id}-${atlas.id}-http-3000.${atlas.server_name}.containers.example.com${at}` });
const tiles = async () => {
  const st = (await storedForTests(BOARDS_KEY, FIXTURE_REALM)) as RealmBoards | null;
  return st ? st.boards.flatMap((b) => Object.values(b.tiles).filter(Boolean)) : [];
};
const pageIn = (address: string | null): string => { const u = new URL(address ?? ''); return u.pathname + u.search + u.hash; };
const frame = () => screen.findByTitle(/on atlas/, undefined, { timeout: 8000 });

beforeEach(() => {
  vi.stubGlobal('__HUB_BOARD_PAIR__', true);
  resetFixtureSessions();
  setListDown(false);
  resetBoardsForTests();
  toasts.length = 0;
  vi.spyOn(HTMLElement.prototype, 'clientWidth', 'get').mockImplementation(() => 1280);
  vi.spyOn(HTMLElement.prototype, 'clientHeight', 'get').mockImplementation(() => 800);
});
afterEach(() => { cleanup(); vi.unstubAllGlobals(); vi.restoreAllMocks(); });

describe('a web address of a computer on the Board', () => {
  it('put there from a chat: the window, the stored tile, and the window after a reload have the whole page', async () => {
    const r = await renderPage(page, { path: linkBoardAddPath(chat, mark(WHOLE)) });
    await waitFor(() => expect(r.router.state.location.search).toEqual({}));
    expect(pageIn((await frame()).getAttribute('src'))).toContain(WHOLE);
    await waitFor(async () => expect(await tiles()).toEqual([expect.objectContaining({ port: 3000, path: '/orders/12', page: WHOLE })]));
    expect(toasts).toEqual([]);
    // The page anew, from what is stored: a test's page starts with an empty store, so it is put there as another tab would.
    const kept = (await storedForTests(BOARDS_KEY, FIXTURE_REALM)) as RealmBoards;
    cleanup();
    await renderPage(page, { path: '/board' });
    await act(async () => {
      await cryptIdleForTests();
      await writeSealedForTests(BOARDS_KEY, FIXTURE_REALM, toStored(kept));
      // eslint-disable-next-line no-restricted-globals -- the storage event another tab's write raises names its area
      window.dispatchEvent(new StorageEvent('storage', { key: BOARDS_KEY, storageArea: localStorage }));
      await cryptIdleForTests();
    });
    expect(pageIn((await frame()).getAttribute('src'))).toContain(WHOLE);
  });

  it('full size: the page its address names', async () => {
    await renderPage(page, { path: portViewPath({ handle: `atlas.${atlas.id.slice(-4)}`, protocol: 'http', port: 3000, ...pageParts(WHOLE) }) });
    expect(pageIn((await frame()).getAttribute('src'))).toContain(WHOLE);
    const out = screen.getAllByRole('link').map((a) => a.getAttribute('href') ?? '').filter((h) => h.includes('-http-3000.'));
    for (const h of out) expect(pageIn(h)).toContain(WHOLE);
  });

  it('full size says "Already on" of the same page alone: another query of the same path is another page', async () => {
    const full = (at: string) => portViewPath({ handle: `atlas.${atlas.id.slice(-4)}`, protocol: 'http', port: 3000, ...pageParts(at) });
    const r = await renderPage(page, { path: linkBoardAddPath(chat, mark(WHOLE)) });
    await waitFor(async () => expect(await tiles()).toHaveLength(1));
    await act(async () => { await r.router.navigate({ href: full(WHOLE) } as never); });
    expect(await screen.findByText(/^Already on /)).toBeInTheDocument();
    await act(async () => { await r.router.navigate({ href: full('/orders/12?tab=history') } as never); });
    await waitFor(async () => expect(pageIn((await frame()).getAttribute('src'))).toContain('tab=history'));
    expect(screen.queryByText(/^Already on /)).toBeNull();
  });

  it('switch off: full size compares the plain path, as today', async () => {
    vi.stubGlobal('__HUB_BOARD_PAIR__', false);
    const full = `/board/open/atlas.${atlas.id.slice(-4)}/port-3000?page=${encodeURIComponent(WHOLE)}`;
    // The Board has the port at "/", which is what the port's view shows, whatever its address says of a page.
    const r = await renderPage(page, { path: `/board?add=port-3000&cid=${atlas.id}` });
    await waitFor(async () => expect(await tiles()).toHaveLength(1));
    await act(async () => { await r.router.navigate({ href: full } as never); });
    expect(await screen.findByText(/^Already on /)).toBeInTheDocument();
  });

  it('switch off: full size and on the Board it opens as it always did', async () => {
    vi.stubGlobal('__HUB_BOARD_PAIR__', false);
    const r = await renderPage(page, { path: linkBoardAddPath(chat, mark(WHOLE)) + '&page=' + encodeURIComponent(WHOLE) });
    await waitFor(() => expect(r.router.state.location.search).toEqual({}));
    expect((await frame()).getAttribute('src')).not.toContain('tab=lines');
    await waitFor(async () => expect(await tiles()).toHaveLength(1));
    expect(JSON.stringify(await tiles())).not.toContain('page');
    cleanup();
    await renderPage(page, { path: `/board/open/atlas.${atlas.id.slice(-4)}/port-3000?page=${encodeURIComponent(WHOLE)}` });
    expect((await frame()).getAttribute('src')).not.toContain('orders');
  });
});
