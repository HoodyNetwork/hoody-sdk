// Vitest: the links the Apps page and its menu send here. `/board?app=…&cid=…` gives that app a tile of its own at once, on the
// computer it names, never "Add a tile", and opens the app only after a press in this Hub; `/board?b=…&slot=…` brings a tile on screen;
// `/board?new=1` makes one more Board. All leave the address at once, so a reload repeats nothing.
import { useState } from 'react';
import { beforeEach, expect, it, vi } from 'vitest';
import { act, renderPage, screen, userEvent, waitFor, within } from '@app/testing';
import { answers, containersRoute, FIXTURE_REALM, fixtureWorld, reply } from '@core';
import { cryptIdleForTests, storedForTests, writeSealedForTests } from '@core/cryptStore';
import { BOARDS_KEY, resetBoardsForTests } from './data';
import { addTile, freshRealm, isRefusal, type RealmBoards } from './model/boards';
import { toStored } from './model/persist';
import { resetFixtureSessions, setListDown } from './fixtures';
import { links, pressCounts, pressedApp, takePressedApp } from './links';
import page from './page';
import strings from './strings.en.json';

interface OnlyApp { app: string; name: string; opens: boolean; onAll: () => void; onEnd: () => void }
const S= strings as Record<string, string>;
const seen = vi.hoisted(() => ({ asked: [] as string[], toasts: [] as string[], again: undefined as (() => void) | undefined }));
vi.mock('@kit', async (orig) => ({ ...(await orig<Record<string, unknown>>()), showToast: (c: { title: string; action?: { onAction: () => void } }) => { seen.toasts.push(c.title); seen.again = c.action?.onAction; return 'toast-1'; } }));
vi.mock('../apps/links', async (orig) => ({
  ...(await orig<object>()),
  loadLauncher: async () => ({
    AppLauncher: ({ target, cards, only, onPlaced }: { target: { container: { id: string } }; cards?: { asked?: { current?: string } }; only?: OnlyApp; onPlaced: (p: object, key: string, name?: string) => void }) => {
      useState(() => { if (only?.opens) seen.asked.push(`${target.container.id}:${only.app}`); });
      if (cards?.asked?.current) { seen.asked.push(`${target.container.id}:${cards.asked.current}`); cards.asked.current = undefined; }
      if (!only) return <p>launcher</p>;
      return (
        <div>
          <p>{only.opens ? 'opening' : 'offers'} {only.name || only.app}</p>
          <button type="button" onClick={() => onPlaced({ kind: 'display', session: 8005 }, 'k1', only.name)}>has a place</button>
          <button type="button" onClick={only.onAll}>all apps</button>
          <button type="button" onClick={only.onEnd}>ends</button>
        </div>
      );
    },
    BoardAppsLine: () => null,
  }),
}));

const atlas = fixtureWorld.computers.find((c) => c.name === 'atlas')!;
const stored = async () => (await storedForTests(BOARDS_KEY, FIXTURE_REALM)) as RealmBoards | null;
let n = 0;
const rand = () => ((n = (n * 9301 + 49297) % 233280) / 233280);
/** One Board with terminals 1, 2, … until `count`, or until it takes no more. */
function terminals(count: number): RealmBoards {
  const s = freshRealm(rand);
  let b = s.boards[0]!;
  for (let session = 1; session <= count; session++) {
    const r = addTile(b, { project: atlas.project_id, computer: atlas.id, program: 'terminal', session }, rand);
    if (isRefusal(r)) break;
    b = r.board;
  }
  return { ...s, boards: [b] };
}
async function show(s: RealmBoards) {
  const r = await renderPage(page, { path: '/board', state: 'sessions' });
  await act(async () => {
    await cryptIdleForTests();
    await writeSealedForTests(BOARDS_KEY, FIXTURE_REALM, toStored(s));
    // eslint-disable-next-line no-restricted-globals -- the storage event another tab's write raises names its area
    window.dispatchEvent(new StorageEvent('storage', { key: BOARDS_KEY, storageArea: localStorage }));
    await cryptIdleForTests();
  });
  return r;
}
beforeEach(() => {
  resetFixtureSessions(); setListDown(false); resetBoardsForTests();
  seen.asked.length = 0; seen.toasts.length = 0;
  vi.spyOn(HTMLElement.prototype, 'clientWidth', 'get').mockImplementation(() => 1280);
  vi.spyOn(HTMLElement.prototype, 'clientHeight', 'get').mockImplementation(() => 800);
});

/** Open on the Apps page: pressed in this Hub, with the app's name. */
const openHere = (r:Awaited<ReturnType<typeof show>>, app: string, name: string) => act(() => r.router.navigate({ href: pressedApp(links.app(atlas.id, app), name) } as never));
const now = async () => { await act(() => cryptIdleForTests()); return (await stored())!.boards[0]!; };

it('an app link pressed here gives the app its own tile at once, never Add a tile, and leaves the address', async () => {
  const r = await renderPage(page, { path: pressedApp(links.app(atlas.id, 'vscodium'), 'VSCodium') });
  await screen.findByText('opening VSCodium');
  expect(screen.getByRole('group', { name: 'VSCodium' })).toBeInTheDocument();
  expect(screen.queryByRole('dialog')).toBeNull();
  expect(seen.asked).toEqual([`${atlas.id}:vscodium`]);
  expect(r.router.state.location.href).toBe('/board');
});

it('its tile becomes the program once it has a place, in the slot it stood in', async () => {
  const r = await show(terminals(1));
  await openHere(r,'vscodium', 'VSCodium');
  await userEvent.click(await screen.findByRole('button', { name: 'has a place' }));
  await waitFor(() => expect(screen.queryByText('opening VSCodium')).toBeNull());
  const b = await now();
  expect(Object.values(b.tiles)).toHaveLength(2);
  expect(b.tiles[b.active]).toMatchObject({ computer: atlas.id, program: 'display', session: 8005, name: 'VSCodium' });
});

it('the same app pressed again right away stays the one tile and is asked for once', async () => {
  const r = await show(terminals(1));
  await openHere(r,'vscodium', 'VSCodium');
  await screen.findByText('opening VSCodium');
  await openHere(r,'vscodium', 'VSCodium');
  await waitFor(() => expect(r.router.state.location.href).toBe('/board'));
  expect(screen.getAllByText('opening VSCodium')).toHaveLength(1);
  expect(seen.asked).toEqual([`${atlas.id}:vscodium`]);
});

it('while it opens it is named everywhere, never Empty, and closes like a tile', async () => {
  const r = await show(terminals(1));
  await openHere(r, 'vscodium', 'VSCodium');
  await screen.findByText('opening VSCodium');
  expect(screen.queryByText(S['empty.chip']!)).toBeNull();
  await userEvent.click(within(screen.getByRole('group', { name: 'VSCodium' })).getByRole('button', { name: S['tile.close'] }));
  await waitFor(() => expect(screen.queryByText('opening VSCodium')).toBeNull());
  expect(seen.toasts).toEqual([S['tile.closedIdle']]);
  expect(Object.keys((await now()).tiles)).toHaveLength(1);
});

it('a second app, and a tile added meanwhile, never take the place of the one that opens', async () => {
  const r = await show(freshRealm(rand));
  await openHere(r,'vscodium', 'VSCodium');
  await screen.findByText('opening VSCodium');
  await openHere(r,'gimp', 'GIMP');
  await screen.findByText('opening GIMP');
  await act(() => r.router.navigate({ href: '/board?tile=%2Fcomputers&label=Computers' } as never));
  await waitFor(async () => expect(Object.values((await now()).tiles).filter(Boolean)).toHaveLength(1));
  expect(screen.getByText('opening VSCodium')).toBeInTheDocument();
  expect(screen.getByText('opening GIMP')).toBeInTheDocument();
  expect(seen.asked).toEqual([`${atlas.id}:vscodium`, `${atlas.id}:gimp`]);
});

it('from its tile the list of all apps opens only when it is asked for; a tile that ends is a free place again', async () => {
  const r = await show(terminals(1));
  await openHere(r,'vscodium', 'VSCodium');
  await userEvent.click(await screen.findByRole('button', { name: 'all apps' }));
  expect(await screen.findByRole('dialog')).toHaveTextContent('launcher');
  expect(screen.queryByText('opening VSCodium')).toBeNull();
  await userEvent.keyboard('{Escape}');
  await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
  await openHere(r,'gimp', 'GIMP');
  await userEvent.click(await screen.findByRole('button', { name: 'ends' }));
  await waitFor(() => expect(screen.queryByText('opening GIMP')).toBeNull());
  expect(screen.getByRole('group', { name: S['empty.chip'] })).toBeInTheDocument();
});

it('Back after a link never comes to the link again', async () => {
  const r = await show(freshRealm(rand));
  const before = r.router.history.length;
  await openHere(r,'vscodium', 'VSCodium');
  await screen.findByText('opening VSCodium');
  // One entry for the link, replaced by the Board.
  expect(r.router.history.length).toBe(before + 1);
  await act(async () => { r.router.history.back(); });
  await waitFor(() => expect(r.router.state.location.href).toBe('/board'));
  expect(seen.asked).toEqual([`${atlas.id}:vscodium`]);
});

it('a press counts once and for a short time', () => {
  const href = links.app(atlas.id, 'vscodium');
  const at = vi.spyOn(Date, 'now');
  at.mockReturnValue(1_000_000);
  pressedApp(href);
  const press = takePressedApp(atlas.id, 'vscodium');
  expect(pressCounts(press)).toBe(true);
  expect(takePressedApp(atlas.id, 'vscodium')).toBe(0);
  at.mockReturnValue(1_031_000);
  expect(pressCounts(press)).toBe(false);
  expect(pressCounts(0)).toBe(false);
  at.mockRestore();
});

it('a link that waits for the computers leaves the address, holds up no other window, and acts once that window is closed', async () => {
  let down = true;
  const list = reply(containersRoute, () => (down ? answers.refused(500, 'SERVER_ERROR') : answers.ok({ data: { computers: [atlas] } })));
  const r = await renderPage(page, { path: pressedApp(links.app(atlas.id, 'vscodium')), rules: [list] });
  await waitFor(() => expect(seen.toasts).toEqual([S['add.listFailed_one']]));
  expect(r.router.state.location.href).not.toContain('app=');
  const user = userEvent.setup();
  await user.click(screen.getAllByRole('button', { name: 'Add a tile' })[0]!);
  await screen.findByRole('dialog');
  down = false;
  act(() => seen.again?.());
  await act(async () => { await new Promise((x) => setTimeout(x, 300)); });
  expect(seen.asked).toEqual([]);
  await user.keyboard('{Escape}');
  await waitFor(() => expect(seen.asked).toEqual([`${atlas.id}:vscodium`]));
});

it('the same address without a press gives the app a tile that only offers Open', async () => {
  await renderPage(page, { path: links.app(atlas.id, 'vscodium') });
  await screen.findByText('offers vscodium');
  expect(screen.queryByRole('dialog')).toBeNull();
  expect(seen.asked).toEqual([]);
});

it('one opened app is asked for by its own key, also without a press: nothing is started by it', async () => {
  await renderPage(page, { path: links.app(atlas.id, 'run:e00001') });
  await screen.findByText('opening run:e00001');
  expect(seen.asked).toEqual([`${atlas.id}:run:e00001`]);
});

it('a computer that is not in the list opens nothing and says so', async () => {
  const r = await renderPage(page, { path: links.app('0123456789abcdef01234567', 'vscodium') });
  await waitFor(() => expect(seen.toasts).toEqual([S['add.notFound']]));
  expect(seen.asked).toEqual([]);
  expect(screen.queryByText(/launcher|opening|offers/)).toBeNull();
  expect(r.router.state.location.href).not.toContain('app=');
});

it('a computer on a later page of a long list is found', async () => {
  const late = { ...atlas, id: 'ab0000000000000000009f31', name: 'late' };
  const bulk = Array.from({ length: 100 }, (_, i) => ({ ...atlas, id: (i + 1).toString(16).padStart(24, 'e'), name: `bulk-${i + 1}` }));
  const paged = reply(containersRoute, (r) => answers.ok({ data: { computers: Number(r.query.page ?? 1) === 2 ? [late] : bulk, pagination: { totalPages: 2, total: 101 } } }), { when: (r) => r.query.include_expired !== 'true' });
  await renderPage(page, { path: pressedApp(links.app(late.id, 'vscodium')), rules: [paged] });
  await screen.findByText('opening vscodium', {}, { timeout: 12_000 });
  expect(seen.asked).toEqual([`${late.id}:vscodium`]);
  expect(seen.toasts).toEqual([]);
});

it('a list of computers that does not load is said, once', async () => {
  await renderPage(page, { path: pressedApp(links.app(atlas.id, 'vscodium')), state: 'failed' });
  await waitFor(() => expect(seen.toasts).toEqual([S['add.listFailed_one']]));
  expect(seen.asked).toEqual([]);
  // The press went with this link: a later visit finds none.
  expect(takePressedApp(atlas.id, 'vscodium')).toBe(0);
});

it('a full Board says so for each link', async () => {
  const r = await show(terminals(99));
  for (const times of [1, 2, 3]) {
    await act(() => r.router.navigate({ href: links.app(atlas.id, 'run:e00001') } as never));
    await waitFor(() => expect(seen.toasts).toHaveLength(times));
    await waitFor(() => expect(r.router.state.location.href).not.toContain('app='));
  }
  expect(seen.asked).toEqual([]);
});

it('a link to a tile brings it on screen on the Board shown already: a maximise moves to it', async () => {
  const s = terminals(2);
  const b = s.boards[0]!;
  const [one, two] = Object.keys(b.tiles) as [string, string];
  const r = await show({ ...s, boards: [{ ...b, active: one, max: one }] });
  await act(() => r.router.navigate({ href: links.boardTile(b.id, two) } as never));
  await waitFor(async () => {
    await act(() => cryptIdleForTests());
    expect((await stored())?.boards[0]).toMatchObject({ active: two, max: two });
  });
  expect(r.router.state.location.href).not.toContain('slot=');
});

it('New Board from the menu makes one Board', async () => {
  const r = await renderPage(page, { path: links.newBoard });
  await waitFor(async () => {
    await act(() => cryptIdleForTests());
    expect((await stored())?.boards).toHaveLength(2);
  });
  expect(r.router.state.location.href).not.toContain('new=');
});
