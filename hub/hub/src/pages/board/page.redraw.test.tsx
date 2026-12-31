/* eslint-disable no-restricted-globals -- the tests store a Board as another browser tab would; the page reaches
   storage only through core */
// Vitest: which tiles are drawn again, and when. A tile that is moved over the Board draws it only where the place under the
// pointer changes; a divider that is moved draws nothing until it is let go; pressing a tile draws that one and the one
// that was active. What a tile does stays the newest.
// drawn: it counts how often a tile is drawn, which nothing but a drawn Board can tell
import { Activity, useState } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, renderPage, screen, userEvent, waitFor } from '@app/testing';
import { FIXTURE_REALM } from '@core';
import { cryptIdleForTests, writeSealedForTests } from '@core/cryptStore';
import { BOARDS_KEY, resetBoardsForTests } from './data';
import { addTile, freshRealm, isRefusal, onActive, type RealmBoards, type Refusal, type Tile } from './model/boards';
import { toStored } from './model/persist';
import page from './page';
import { resetFixtureSessions, setListDown } from './fixtures';
import { putDivider, putPlace } from './parts/livePlaces';

const drawn = vi.hoisted(() => ({ ids: [] as string[] }));
vi.mock('./parts/Tile', async (original) => {
  const real = await original<typeof import('./parts/Tile')>();
  const { createElement } = await import('react');
  return { ...real, Tile: (p: Parameters<typeof real.Tile>[0]) => { drawn.ids.push(p.domId); return createElement(real.Tile, p); } };
});

let n = 0;
const rand = () => ((n = (n * 9301 + 49297) % 233280) / 233280);
function must<T extends object>(x: T | Refusal): Exclude<T, Refusal> {
  if (isRefusal(x)) throw new Error('refused ' + x.refused);
  return x as Exclude<T, Refusal>;
}
const web = (path: string): Tile => ({ url: 'https://docs.fixture.invalid/' + path });
const open = (...list: Tile[]) => open2(page, ...list);
async function open2(shown: typeof page, ...list: Tile[]) {
  let s: RealmBoards = freshRealm(rand);
  for (const t of list) s = must(onActive(s, (b) => { const r = addTile(b, t, rand); return isRefusal(r) ? r : r.board; }));
  await renderPage(shown);
  await screen.findByRole('group', { name: 'Board tiles' });
  await act(async () => {
    await cryptIdleForTests();
    await writeSealedForTests(BOARDS_KEY, FIXTURE_REALM, toStored(s));
    window.dispatchEvent(new StorageEvent('storage', { key: BOARDS_KEY, storageArea: localStorage }));
    await cryptIdleForTests();
  });
  await waitFor(() => expect(tiles()).toHaveLength(list.length));
}
const area = () => screen.getByRole('group', { name: 'Board tiles' });
const tiles = () => [...area().querySelectorAll<HTMLElement>('[role="group"][id]')];
const shield = () => area().querySelector(':scope > [class*="shield"]');
const headOf = (tile: HTMLElement) => tile.querySelector<HTMLElement>('[class*="head"]') as HTMLElement;
const fire = (to: EventTarget, type: string, x: number, y: number) => act(() => {
  const ev = new MouseEvent(type, { bubbles: true, button: 0, clientX: x, clientY: y });
  Object.defineProperty(ev, 'pointerType', { value: 'mouse' });
  Object.defineProperty(ev, 'pointerId', { value: 1 });
  to.dispatchEvent(ev);
});
const since = (f: () => void) => { drawn.ids.length = 0; f(); return [...drawn.ids]; };

beforeEach(() => {
  resetFixtureSessions();
  setListDown(false);
  resetBoardsForTests();
  vi.spyOn(HTMLElement.prototype, 'clientWidth', 'get').mockImplementation(() => 1280);
  vi.spyOn(HTMLElement.prototype, 'clientHeight', 'get').mockImplementation(() => 800);
});
afterEach(() => { vi.restoreAllMocks(); });

describe('Board: what is drawn again', () => {
  it('a tile carried over the Board: no step draws a tile, and the place still shows', async () => {
    await open(web('a'), web('b'), web('c'));
    const [first] = tiles() as [HTMLElement];
    fire(headOf(first), 'pointerdown', 40, 10);
    fire(window, 'pointermove', 60, 300);
    const steps = since(() => { for (let x = 60; x < 1200; x += 20) fire(window, 'pointermove', x, 300); });
    expect(steps).toEqual([]);
    const place = () => area().querySelector(':scope > [class*="ghost"]');
    expect(place()).toBeTruthy();
    fire(window, 'pointerup', 1200, 300);
    await waitFor(() => expect(place()).toBeNull());
  });

  it('a divider that moves draws no tile, moves both sides, and lands once on release', async () => {
    await open(web('a'), web('b'));
    const [a, b] = tiles() as [HTMLElement, HTMLElement];
    const before = [a.style.width, b.style.left];
    const sep = screen.getByRole('separator');
    fire(sep, 'pointerdown', 640, 400);
    const label = () => [...area().children].find((x) => /^\d+(\/\d+|%)$/.test(x.textContent ?? '')) as HTMLElement;
    const stood = parseFloat(label().style.left);
    const steps = since(() => { for (let x = 640; x <= 760; x += 10) fire(sep, 'pointermove', x, 400); });
    expect(steps).toEqual([]);
    // The words beside the divider go with it, and it tells its new place.
    expect(parseFloat(label().style.left)).toBeGreaterThan(stood + 100);
    expect(Number(sep.getAttribute('aria-valuenow'))).toBeGreaterThan(55);
    expect(parseFloat(a.style.width)).toBeGreaterThan(parseFloat(before[0]!) + 100);
    expect(parseFloat(b.style.left)).toBeGreaterThan(parseFloat(before[1]!) + 100);
    const live = [a.style.width, b.style.left];
    fire(sep, 'pointerup', 760, 400);
    await waitFor(() => expect(Number(sep.getAttribute('aria-valuenow'))).toBeGreaterThan(55));
    expect([a.style.width, b.style.left]).toEqual(live);
  });

  it('a divider brought back to where it was leaves every tile as it stood', async () => {
    await open(web('a'), web('b'));
    const [a, b] = tiles() as [HTMLElement, HTMLElement];
    const before = [a.getAttribute('style'), b.getAttribute('style')];
    const sep = screen.getByRole('separator');
    fire(sep, 'pointerdown', 640, 400);
    fire(sep, 'pointermove', 900, 400);
    fire(sep, 'pointermove', 640, 400);
    fire(sep, 'pointerup', 640, 400);
    expect([a.getAttribute('style'), b.getAttribute('style')]).toEqual(before);
  });

  it('a tile that becomes narrow under the divider is drawn for it, once', async () => {
    await open(web('a'), web('b'));
    const [, b] = tiles() as [HTMLElement, HTMLElement];
    const sep = screen.getByRole('separator');
    fire(sep, 'pointerdown', 640, 400);
    const steps = since(() => { for (let x = 640; x <= 960; x += 10) fire(sep, 'pointermove', x, 400); });
    expect(steps).toEqual([b.id]);
    fire(sep, 'pointerup', 960, 400);
  });

  it('the Board changes under a held divider: the tiles stand where the Board says once it is let go', async () => {
    await open(web('a'), web('b'));
    const [a, b] = tiles() as [HTMLElement, HTMLElement];
    const even = [a.style.width, b.style.left];
    const sep = screen.getByRole('separator');
    fire(sep, 'pointerdown', 640, 400);
    fire(sep, 'pointermove', 900, 400);
    fire(sep, 'pointerup', 900, 400);
    await waitFor(() => expect(a.style.width).not.toBe(even[0]));
    fire(sep, 'pointerdown', 900, 400);
    fire(sep, 'pointermove', 640, 400);
    act(() => { area().focus(); area().dispatchEvent(new KeyboardEvent('keydown', { key: '=', bubbles: true, cancelable: true })); });
    fire(sep, 'pointerup', 640, 400);
    await act(async () => { await cryptIdleForTests(); });
    expect([a.style.width, b.style.left]).toEqual(even);
  });

  it('the Board gets another size under a held divider: the tiles keep the dragged place in it', async () => {
    await open(web('a'), web('b'));
    const [a, b] = tiles() as [HTMLElement, HTMLElement];
    const sep = screen.getByRole('separator');
    fire(sep, 'pointerdown', 640, 400);
    fire(sep, 'pointermove', 760, 400);
    const share = () => parseFloat(a.style.width) / (parseFloat(a.style.width) + parseFloat(b.style.width));
    const held = share();
    vi.spyOn(HTMLElement.prototype, 'clientWidth', 'get').mockImplementation(() => 1600);
    act(() => { window.dispatchEvent(new Event('resize')); });
    expect(share()).toBeCloseTo(held, 2);
    fire(sep, 'pointerup', 760, 400);
    expect(share()).toBeCloseTo(held, 2);
  });

  it('a tile maximized under a held divider fills the Board, and restored, the tiles stand where the Board says', async () => {
    await open(web('a'), web('b'));
    const [a, b] = tiles() as [HTMLElement, HTMLElement];
    const box = (x: HTMLElement) => [x.style.left, x.style.top, x.style.width, x.style.height];
    const user = userEvent.setup();
    const key = async (k: string) => { area().focus(); await user.keyboard(k); };
    const even = [box(a), box(b)];
    const wide = () => tiles().find((x) => parseFloat(x.style.width) > 1200);
    fire(screen.getByRole('separator'), 'pointerdown', 640, 400);
    fire(screen.getByRole('separator'), 'pointermove', 900, 400);
    expect(shield()).toBeTruthy();
    await key('z');
    await waitFor(() => expect(wide()).toBeTruthy());
    // The divider went with it: nothing lies over the tile any more, though its release was never heard.
    expect(shield()).toBeNull();
    fire(window, 'pointerup', 900, 400);
    await key('z');
    await waitFor(() => expect(wide()).toBeUndefined());
    expect([box(a), box(b)]).toEqual(even);
  });

  it('a Board hidden under a held divider and shown again stands where the Board says', async () => {
    let show: (on: boolean) => void = () => undefined;
    const Page = (await page.load()).default;
    function Kept() {
      const [on, setOn] = useState(true);
      show = setOn;
      return <Activity mode={on ? 'visible' : 'hidden'}><Page /></Activity>;
    }
    await open2({ ...page, load: async () => ({ default: Kept }) }, web('a'), web('b'));
    const [a, b] = tiles() as [HTMLElement, HTMLElement];
    const even = [a.style.width, b.style.left];
    fire(screen.getByRole('separator'), 'pointerdown', 640, 400);
    fire(screen.getByRole('separator'), 'pointermove', 900, 400);
    expect(a.style.width).not.toBe(even[0]);
    act(() => show(false));
    act(() => show(true));
    await act(async () => { await cryptIdleForTests(); });
    expect(shield()).toBeNull();
    expect([a.style.width, b.style.left]).toEqual(even);
  });

  it('pressing another tile draws that one and the one before it, no third', async () => {
    await open(web('a'), web('b'), web('c'), web('d'));
    const [a, b] = tiles() as [HTMLElement, HTMLElement];
    fire(headOf(a), 'pointerdown', 40, 10); fire(window, 'pointerup', 40, 10);
    await act(async () => { await cryptIdleForTests(); });
    const ids = new Set(since(() => { fire(headOf(b), 'pointerdown', 700, 10); fire(window, 'pointerup', 700, 10); }));
    expect([...ids].sort()).toEqual([a.id, b.id].sort());
  });
});

describe('livePlaces', () => {
  it('writes the box, and what a divider tells; without an element or a box nothing', () => {
    const el = document.createElement('div');
    el.innerHTML = '<div role="separator" aria-valuenow="50"></div>';
    putDivider(el, { left: 20, top: 0, width: 10, height: 12 }, 62);
    expect([el.style.left, el.style.width, el.style.height]).toEqual(['20px', '10px', '12px']);
    expect(el.firstElementChild?.getAttribute('aria-valuenow')).toBe('62');
    expect(el.firstElementChild?.getAttribute('aria-valuetext')).toBe('62 %');
    putPlace(el, undefined);
    putPlace(null, { left: 1, top: 1, width: 1, height: 1 });
    expect(el.style.left).toBe('20px');
  });
});
