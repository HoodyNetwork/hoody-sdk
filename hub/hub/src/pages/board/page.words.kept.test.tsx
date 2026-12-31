// Vitest, the whole Board page: what a person typed or set is never lost, nor carried to another program, without a word.
//  - The first message of a new conversation tile is there again after a look at another Board; what was written after Send goes on in the
//    chat's own box.
//  - A form filled in inside Add a program (SSH, a browser with options) is asked about before Escape or a press beside it closes it; an
//    untouched one closes at once.
//  - Options set for one program in the program view never go on to the next one, in its frame or in what Add stores.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, configure, fireEvent, renderPage, screen, userEvent, waitFor, within } from '@app/testing';
import { computerHandle, FIXTURE_REALM, fixtureWorld } from '@core';
import { cryptIdleForTests, storedForTests, writeSealedForTests } from '@core/cryptStore';
import { provideActiveConversations, type StartPhase, type StartState, type Starter } from '@kit';
import kitWords from '@kit/overlays/strings.en.json';
import { BOARDS_KEY, resetBoardsForTests } from './data';
import { resetFixtureSessions } from './fixtures';
import { newConvTileUrl } from './links';
import { addTile, createBoard, freshRealm, isRefusal, onActive, type Board, type RealmBoards, type Refusal, type Tile } from './model/boards';
import { toStored } from './model/persist';
import page from './page';
import { findTile, onComputer, queryTile, tileNames } from './parts/browse.testkit';
import strings from './strings.en.json';

configure({ asyncUtilTimeout: 15_000 });
vi.setConfig({ testTimeout: 60_000 });

const S = strings as Record<string, string>;
const atlas = fixtureWorld.computers.find((c) => c.name === 'atlas')!;
const pause = (ms: number) => act(() => new Promise((r) => setTimeout(r, ms)));
let n = 0;
const rand = () => ((n = (n * 9301 + 49297) % 233280) / 233280);
function must<T extends object>(x: T | Refusal): Exclude<T, Refusal> {
  if (isRefusal(x)) throw new Error('refused ' + x.refused);
  return x as Exclude<T, Refusal>;
}

let phase: { starter: Starter; set: (p: StartPhase) => void };
/** One place's starter, its phase set by the test. */
function fakeStarter() {
  let st: StartState = { door: { ok: true }, phase: { k: 'none' } };
  const subs = new Set<() => void>();
  const put = (p: StartPhase) => { st = { ...st, phase: p }; subs.forEach((f) => f()); };
  const starter: Starter = {
    state: () => st,
    subscribe: (f) => { subs.add(f); return () => { subs.delete(f); }; },
    start: () => { put({ k: 'starting' }); return true; },
    check: () => undefined,
    settle: (seen) => { if (seen !== st.phase) return false; put({ k: 'none' }); return true; },
    release: () => undefined,
  };
  return { starter, set: (p: StartPhase) => act(() => put(p)) };
}

beforeEach(() => {
  resetFixtureSessions();
  resetBoardsForTests();
  phase = fakeStarter();
  provideActiveConversations({ open: () => null, starter: () => phase.starter });
  vi.spyOn(HTMLElement.prototype, 'clientWidth', 'get').mockImplementation(() => 1280);
  vi.spyOn(HTMLElement.prototype, 'clientHeight', 'get').mockImplementation(() => 800);
});
afterEach(() => { provideActiveConversations(null); vi.restoreAllMocks(); });

describe('the first message of a new conversation tile', () => {
  const box = () => screen.findByPlaceholderText(S['newConv.placeholder']!.replace('{{computer}}', 'atlas')) as Promise<HTMLTextAreaElement>;
  async function open() {
    const chat: Tile = { url: newConvTileUrl(window.location.origin, { computer: computerHandle(atlas), realm: 'global' }), name: 'New conversation' };
    const one = must(onActive(freshRealm(rand), (b): Board | Refusal => { const r = addTile(b, chat, rand); return isRefusal(r) ? r : r.board; }));
    const both = { ...must(createBoard(one, rand, 'Second')), active: one.active } as RealmBoards;
    await renderPage(page);
    await screen.findByRole('group', { name: 'Board tiles' });
    await act(async () => {
      await cryptIdleForTests();
      await writeSealedForTests(BOARDS_KEY, FIXTURE_REALM, toStored(both));
      // eslint-disable-next-line no-restricted-globals -- the storage event another tab's write raises names its area
      window.dispatchEvent(new StorageEvent('storage', { key: BOARDS_KEY, storageArea: localStorage }));
      await cryptIdleForTests();
    });
  }

  it('is there again after a look at another Board', async () => {
    const user = userEvent.setup();
    await open();
    fireEvent.change(await box(), { target: { value: 'a long first message' } });
    await user.click(screen.getByRole('tab', { name: /Second/ }));
    await waitFor(() => expect(screen.queryByPlaceholderText(/Message the agent/)).toBeNull());
    await user.click(screen.getByRole('tab', { name: /Main/ }));
    expect((await box()).value).toBe('a long first message');
  });
});

describe('a form filled in inside Add a program', () => {
  /** The question stands in the window's own foot, in place of its buttons. */
  const asked = () => screen.queryAllByRole('alert').find((x) => x.textContent?.includes(kitWords.discardAsk)) ?? null;
  const host = () => screen.queryByRole<HTMLInputElement>('textbox', { name: S['ssh.host']! });
  async function ssh(typed: string) {
    const user = userEvent.setup();
    await renderPage(page, { path: '/board?connect=ssh' });
    await waitFor(() => expect(host()).not.toBeNull());
    if (typed) await user.type(host()!, typed);
    await pause(100);
    return user;
  }

  it('Escape asks first: Keep editing leaves the form as it was, Discard closes it', async () => {
    const user = await ssh('build.example.org');
    await user.keyboard('{Escape}');
    await waitFor(() => expect(asked()).not.toBeNull());
    await user.click(within(asked()!).getByRole('button', { name: kitWords.keepEditing }));
    await waitFor(() => expect(asked()).toBeNull());
    expect(host()!.value).toBe('build.example.org');
    await user.click(host()!);
    await user.keyboard('{Escape}');
    await waitFor(() => expect(asked()).not.toBeNull());
    await user.click(within(asked()!).getByRole('button', { name: kitWords.discard }));
    await waitFor(() => expect(host()).toBeNull());
    expect(asked()).toBeNull();
  });

  it('a press beside it asks as well', async () => {
    const user = await ssh('build.example.org');
    await user.click(document.body);
    await waitFor(() => expect(asked()).not.toBeNull());
    expect(host()!.value).toBe('build.example.org');
  });

  it('a form nobody touched closes without a question', async () => {
    const user = await ssh('');
    await user.keyboard('{Escape}');
    await waitFor(() => expect(host()).toBeNull());
    expect(asked()).toBeNull();
  });

  it('New browser with options asks once an option is set, and not before', async () => {
    const user = userEvent.setup();
    const field = () => screen.queryByRole<HTMLInputElement>('textbox', { name: S['browser.f.sessionName']! });
    const open = async () => {
      await user.click((await screen.findAllByRole('button', { name: S['empty.add']! }))[0]!);
      await onComputer(user, 'atlas');
      await user.click(await findTile(/^Browser(?! farm)/)); // not the start card "Browser farm" on the Board behind
      await waitFor(() => { if (!queryTile(/New browser with options/)) throw new Error('no New browser with options in: ' + tileNames().join(' | ')); }, { timeout: 4000 });
      await user.click(queryTile(/New browser with options/)!);
      await waitFor(() => expect(field()).not.toBeNull());
    };
    await renderPage(page, { path: '/board' });
    await open();
    await user.keyboard('{Escape}');
    await waitFor(() => expect(field()).toBeNull());
    expect(asked()).toBeNull();
    await open();
    await user.type(field()!, 'my research');
    await user.keyboard('{Escape}');
    await waitFor(() => expect(asked()).not.toBeNull());
    expect(field()!.value).toBe('my research');
  });
});

describe('the program view, one address after another', () => {
  it('terminal-2 opens and is added without the options set for terminal-1', async () => {
    const user = userEvent.setup();
    const at = `/board/open/${computerHandle(atlas)}`;
    const r = await renderPage(page, { path: `${at}/terminal-1` });
    await screen.findByTitle('terminal-1 on atlas');
    await user.click(screen.getByRole('button', { name: S['tile.menu'] ?? 'Tile menu' }));
    await user.click(await screen.findByRole('menuitem', { name: /^Options/ }));
    const dialog = await screen.findByRole('dialog', { name: /Options for terminal-1/ });
    await user.click(within(dialog).getByRole('tab', { name: /^Text/ }));
    const size = within(dialog).getByRole('textbox', { name: 'Font size' });
    await user.clear(size);
    await user.type(size, '31');
    await user.tab();
    await user.click(within(dialog).getByRole('button', { name: 'Save' }));
    await waitFor(() => expect(screen.getByTitle('terminal-1 on atlas').getAttribute('src')).toContain('fontSize=31'));

    await act(() => r.router.navigate({ href: `${at}/terminal-2` } as never));
    expect((await screen.findByTitle('terminal-2 on atlas')).getAttribute('src')).not.toContain('fontSize=31');
    await user.click(screen.getByRole('button', { name: /Add to Main/ }));
    await waitFor(async () => {
      const tiles = Object.values(((await storedForTests(BOARDS_KEY, FIXTURE_REALM)) as RealmBoards | null)?.boards[0]?.tiles ?? {}) as Array<{ session?: number; params?: unknown } | null>;
      const two = tiles.find((x) => x?.session === 2);
      expect(two).toBeTruthy();
      expect(two!.params).toBeUndefined();
    });
  });
});
