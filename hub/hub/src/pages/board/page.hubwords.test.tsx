/* eslint-disable no-restricted-globals -- the tests store a Board as another browser tab would; the page reaches
   storage only through core */
// Vitest: a page of the Hub in a tile that holds typed words. Whatever takes the tile away, or draws it anew somewhere else,
// asks first; Undo leaves the page where it went meanwhile.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, fireEvent, renderPage, screen, userEvent, waitFor, within } from '@app/testing';
import { FIXTURE_REALM } from '@core';
import { cryptIdleForTests, writeSealedForTests } from '@core/cryptStore';
import type { PageInTileProps } from '@kit/pageBox';
import { pageShortcutSnapshot } from '@shell/pageShortcuts.pure';
import { useEffect, useState } from 'react';
import { BOARDS_KEY, resetBoardsForTests } from './data';
import { BoardView } from './parts/BoardView';
import { hubPageTile } from './hubPage.pure';
import { addTile, freshRealm, isRefusal, onActive, type RealmBoards, type Refusal, type Tile } from './model/boards';
import { toStored } from './model/persist';
import page from './page';
import { resetFixtureSessions, setListDown } from './fixtures';
import { hubOrigin } from './links';

let words = false;
let step: (path: string) => void = () => undefined;
/** Stands for the app's page tile: says where it is, holds words while `words`. */
let left: (path: string) => void = () => undefined;
function View({ path, onMoved, held, onLeft, hidden }: PageInTileProps) {
  useEffect(() => { if (held) held.current = () => words; return () => { if (held) held.current = null; }; }, [held]);
  step = onMoved;
  left = (to) => onLeft?.(to);
  return <p data-testid="page" data-rests={hidden ? 'yes' : 'no'}>{path}</p>;
}
/** The Board as Home shows it: with something in front of it, or not. */
let cover: (on: boolean) => void = () => undefined;
function InFront() {
  const [behind, setBehind] = useState(false);
  cover = setBehind;
  return <BoardView behind={behind} />;
}
vi.mock('@kit', async (original) => {
  const real = await original<typeof import('@kit')>();
  const tiles = { pages: [{ id: 'logs', title: 'Logs', path: '/logs', sign: 'list' as const }, { id: 'billing', title: 'Plans & Billing', path: '/billing', sign: 'list' as const }], View };
  return { ...real, usePageTiles: () => tiles };
});

let n = 0;
const rand = () => ((n = (n * 9301 + 49297) % 233280) / 233280);
function must<T extends object>(x: T | Refusal): Exclude<T, Refusal> {
  if (isRefusal(x)) throw new Error('refused ' + x.refused);
  return x as Exclude<T, Refusal>;
}
async function open() {
  const list: Tile[] = [hubPageTile(hubOrigin(), '/logs', 'Logs')!, { url: 'https://docs.fixture.invalid/a' }];
  let s: RealmBoards = freshRealm(rand);
  for (const t of list) s = must(onActive(s, (b) => { const r = addTile(b, t, rand); return isRefusal(r) ? r : r.board; }));
  await renderPage({ ...page, load: async () => ({ default: InFront }) });
  await screen.findByRole('group', { name: 'Board tiles' });
  await act(async () => {
    await cryptIdleForTests();
    await writeSealedForTests(BOARDS_KEY, FIXTURE_REALM, toStored(s));
    window.dispatchEvent(new StorageEvent('storage', { key: BOARDS_KEY, storageArea: localStorage }));
    await cryptIdleForTests();
  });
  await screen.findByTestId('page');
}
const key = async (k: string) => { screen.getByRole('group', { name: 'Board tiles' }).focus(); await userEvent.setup().keyboard(k); };
const order = () => [...screen.getByRole('group', { name: 'Board tiles' }).querySelectorAll('[role="group"][id]')].map((x) => (x.querySelector('[data-testid="page"]') ? 'page' : 'web')).join(' ');
const question = () => screen.queryByRole('alertdialog') ?? screen.queryByRole('dialog');

beforeEach(() => {
  words = false;
  resetFixtureSessions();
  setListDown(false);
  resetBoardsForTests();
  vi.spyOn(HTMLElement.prototype, 'clientWidth', 'get').mockImplementation(() => 1280);
  vi.spyOn(HTMLElement.prototype, 'clientHeight', 'get').mockImplementation(() => 800);
});
afterEach(() => { vi.restoreAllMocks(); });

describe('Board: a Hub page in a tile that holds typed words', () => {
  it('a swap asks first: kept, nothing moves; discarded, they change places', async () => {
    await open();
    expect(order()).toBe('page web');
    words = true;
    await key('{Shift>}{ArrowLeft}{/Shift}');
    await waitFor(() => expect(question()).not.toBeNull());
    expect(order()).toBe('page web');
    fireEvent.click(within(question()!).getByRole('button', { name: 'Keep editing' }));
    await waitFor(() => expect(question()).toBeNull());
    expect(order()).toBe('page web');
    await key('{Shift>}{ArrowLeft}{/Shift}');
    await waitFor(() => expect(question()).not.toBeNull());
    fireEvent.click(within(question()!).getByRole('button', { name: /Discard/ }));
    await waitFor(() => expect(order()).toBe('web page'));
  });

  it('the page a link opened in the Hub can stand in the tile instead, and Back brings the first one again', async () => {
    await open();
    const user = userEvent.setup();
    const menu = async () => {
      const tile = screen.getByTestId('page').closest<HTMLElement>('[role="group"][id]')!;
      await user.click(within(tile).getByRole('button', { name: 'Tile menu' }));
      return screen.findByRole('menu');
    };
    const rows = async () => { const m = await menu(); const r = within(m).getAllByRole('menuitem').map((x) => x.textContent); await user.keyboard('{Escape}'); return r.join('|'); };
    expect(await rows()).not.toMatch(/in this tile/);
    await act(async () => { left('/billing?tab=orders'); });
    await user.click(within(await menu()).getByRole('menuitem', { name: 'Open Plans & Billing in this tile' }));
    await waitFor(() => expect(screen.getByTestId('page').textContent).toBe('/billing?tab=orders'));
    expect(screen.getByRole('group', { name: /^Plans & Billing/ })).toBeInTheDocument();
    // Typed words are asked about before the step back.
    words = true;
    await user.click(within(await menu()).getByRole('menuitem', { name: 'Back in this tile' }));
    await waitFor(() => expect(question()).not.toBeNull());
    expect(screen.getByTestId('page').textContent).toBe('/billing?tab=orders');
    fireEvent.click(within(question()!).getByRole('button', { name: /Discard/ }));
    words = false;
    await waitFor(() => expect(screen.getByTestId('page').textContent).toBe('/logs'));
    expect(screen.getByRole('group', { name: /^Logs/ })).toBeInTheDocument();
    expect(await rows()).not.toMatch(/in this tile/);
  });

  it('Undo leaves a page opened in the tile there, under its own name', async () => {
    await open();
    const user = userEvent.setup();
    await key('{Shift>}{ArrowLeft}{/Shift}');
    await waitFor(() => expect(order()).toBe('web page'));
    await act(async () => { left('/billing'); });
    const tile = screen.getByTestId('page').closest<HTMLElement>('[role="group"][id]')!;
    await user.click(within(tile).getByRole('button', { name: 'Tile menu' }));
    await user.click(await screen.findByRole('menuitem', { name: 'Open Plans & Billing in this tile' }));
    await waitFor(() => expect(screen.getByTestId('page').textContent).toBe('/billing'));
    await key('u');
    await waitFor(() => expect(order()).toBe('page web'));
    expect(screen.getByTestId('page').textContent).toBe('/billing');
    expect(screen.getByRole('group', { name: /^Plans & Billing/ })).toBeInTheDocument();
  });

  it('behind something in front of the Board its page rests, and goes on when the Board is seen again', async () => {
    await open();
    await waitFor(() => expect(screen.getByTestId('page')).toHaveAttribute('data-rests', 'no'));
    await act(async () => { cover(true); });
    await waitFor(() => expect(screen.getByTestId('page')).toHaveAttribute('data-rests', 'yes'));
    await act(async () => { cover(false); });
    await waitFor(() => expect(screen.getByTestId('page')).toHaveAttribute('data-rests', 'no'));
  });

  it('without words a swap asks nothing', async () => {
    await open();
    await key('{Shift>}{ArrowLeft}{/Shift}');
    await waitFor(() => expect(order()).toBe('web page'));
    expect(question()).toBeNull();
  });

  it('Undo of a swap leaves the page where it went meanwhile', async () => {
    await open();
    await key('{Shift>}{ArrowLeft}{/Shift}');
    await waitFor(() => expect(order()).toBe('web page'));
    await act(async () => { step('/logs?result=failed'); });
    await waitFor(() => expect(screen.getByTestId('page').textContent).toBe('/logs?result=failed'));
    await key('u');
    await waitFor(() => expect(order()).toBe('page web'));
    expect(screen.getByTestId('page').textContent).toBe('/logs?result=failed');
  });

  it('Undo asks before it draws the page anew', async () => {
    await open();
    await key('{Shift>}{ArrowLeft}{/Shift}');
    await waitFor(() => expect(order()).toBe('web page'));
    words = true;
    await key('u');
    await waitFor(() => expect(question()).not.toBeNull());
    expect(order()).toBe('web page');
  });

  it('a Board behind something else has no key', async () => {
    const { BoardView } = await import('./parts/BoardView');
    await renderPage({ ...page, load: async () => ({ default: () => <BoardView plainKeys={false} behind /> }) });
    await screen.findByRole('group', { name: 'Board tiles' });
    const own = () => pageShortcutSnapshot().length;
    expect(own()).toBe(0);
  });

  it('a new Board opens only after the question', async () => {
    await open();
    words = true;
    fireEvent.click(screen.getByRole('button', { name: 'Add a tile or a Board' }));
    fireEvent.click(await screen.findByRole('menuitem', { name: /^New Board/ }));
    await waitFor(() => expect(question()).not.toBeNull());
    expect(order()).toBe('page web');
  });
});
