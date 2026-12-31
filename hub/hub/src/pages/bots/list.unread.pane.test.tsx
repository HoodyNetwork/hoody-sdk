// Vitest: a Bot opened by its link while its computer cannot be reached through the list of computers: the list could not be read, the
// computer has no address, or it is not in the list. The Bot's own read never starts then. On a phone the Bot's page is the only
// pane, so it has to say itself what is known, with a way on. Before, it waited without end. "Not here" is said only once the whole list
// was read at once; a list read in parts, cut at its limit or still being read proves nothing. The terminal's twin:
// list.unread.pane.term.test.tsx.
import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import type * as CoreMod from '@core';
import { act, renderPage, screen, userEvent, waitFor, within } from '@app/testing';
import type * as Fixtures from '@app/fixtures';
import K from '@kit/strings.en.json';
import kitStates from '@kit/states/strings.en.json';
import type { Computer } from './data';
import page from './page';
import stop from './parts/BotStop.strings.en.json';
import away from './parts/ComputerAway.strings.en.json';
import S from './strings.en.json';

const ID = 'a1'.repeat(12);
const keyOn = (computer: string) => `${computer}~a1b2c3d4e5f60718293a4b5c~chief`;
const W = vi.hoisted(() => ({ how: 'read' as 'read' | 'noList' | 'noAddress' | 'stoppedNoAddress' | 'startingNoAddress' | 'listWaits' | 'rereads' | 'readAgain' | 'readAgainFails', refetched: [] as string[], all: null as object | null, next: null as object | null, retried: 0, seen: new Set<() => void>() }));

vi.mock('@core', async (orig) => {
  const real = await orig<typeof CoreMod>();
  const { useSyncExternalStore } = await import('react');
  const watch = (fn: () => void) => { W.seen.add(fn); return () => { W.seen.delete(fn); }; };
  return { ...real, useComputersAll: ((o) => { const q = real.useComputersAll(o); const all = useSyncExternalStore(watch, () => W.all); return all && o?.enabled ? all : q; }) as typeof real.useComputersAll };
});
vi.mock('@app/fixtures', async (orig) => {
  const fx = await orig<typeof Fixtures>();
  const waits = { data: undefined, isPending: true, isError: false, error: null };
  const fails = { data: undefined, isPending: false, isError: true, error: { status: 503 } };
  return {
    ...fx,
    fixtureSource: (pageId: string) => {
      const real = fx.fixtureSource(pageId);
      return {
        ...real,
        useQuery: <T,>(key: string) => {
          const q = real.useQuery<T>(key);
          if (pageId !== 'bots') return q;
          const as = (over: object) => ({ ...q, ...over, refetch: () => { W.refetched.push(key); return Promise.resolve(q); } }) as unknown as typeof q;
          // As live: a Bot's read waits for its computer's address, which the computers read brings.
          if (key === 'view') return as(waits);
          const list = key === 'computers' || key === 'bots';
          if (W.how === 'listWaits' && list) return as(waits);
          if (W.how === 'noList' && list) return as(fails);
          if (W.how === 'rereads' && key === 'computers' && q.data !== undefined) return as({ isFetching: true });
          if (W.how === 'readAgain' && key === 'computers') return as({});
          if (W.how === 'readAgainFails' && key === 'computers' && q.data !== undefined) return as({ isError: true, error: { status: 503 } });
          // A missing address is a failed read only for a running computer (data.ts useComputers).
          const lacks = { noAddress: { listState: 'failed', readError: { kind: 'not_sent', code: 'NO_AGENT_URL' } }, stoppedNoAddress: { state: 'stopped' }, startingNoAddress: { state: 'starting' } }[W.how as string];
          if (lacks && key === 'bots') return as({ data: [] });
          if (lacks && key === 'computers' && q.data !== undefined)
            return as({ data: (q.data as unknown as Computer[]).map((c) => (c.id === 'c-atlas' ? { ...c, server: '', ...lacks } : c)) });
          return q;
        },
      };
    },
  };
});

beforeAll(async () => { await import('./view'); }, 180_000);
beforeEach(() => { W.how = 'read'; W.refetched = []; W.all = null; W.next = null; W.retried = 0; });

const open = async (computer = 'c-atlas') => {
  await renderPage(page, { state: 'idle', path: `/bots?sel=${encodeURIComponent(keyOn(computer))}` });
  return within(await screen.findByRole('region', { name: K['listDetail.detail'] }));
};
const press = async (pane: Awaited<ReturnType<typeof open>>, name: string) => { await userEvent.setup().click(pane.getByRole('button', { name })); };
const SAID = [S['bot.loadError'], S['bot.gone'], away.gone, away.unsure, away.later];
const said = (pane: Awaited<ReturnType<typeof open>>) => SAID.filter((words) => pane.queryByText(words) !== null);

describe('a Bot opened while its computer cannot be read', () => {
  it.each([['no list of computers', 'noList'], ['no address for its computer', 'noAddress']] as const)('%s: its page says so and tries again', async (_, how) => {
    W.how = how;
    const pane = await open();
    expect(await pane.findByText(S['bot.loadError'])).toBeInTheDocument();
    expect(said(pane)).toEqual([S['bot.loadError']]);
    W.refetched = [];
    await press(pane, kitStates['state.retry']);
    expect(W.refetched).toContain('computers');
  });

  it('no address for its stopped computer: its page says at once that the computer is stopped, and starts it', async () => {
    W.how = 'stoppedNoAddress';
    const pane = await open();
    expect(await pane.findByText(stop['off.title'].replace('{{computer}}', 'atlas'))).toBeInTheDocument();
    expect(pane.getByText(stop['off.none'])).toBeInTheDocument();
    expect(said(pane), 'no failure beside it').toEqual([]);
    expect(pane.getByRole('button', { name: stop['off.start'].replace('{{computer}}', 'atlas') })).toBeEnabled();
  });

  it('control: the computer is read and the Bot is not yet: it waits, no error', async () => {
    expect(said(await open())).toEqual([]);
  });

  it('its computer is starting and has no address yet: it waits, the page reads the list again by itself', async () => {
    W.how = 'startingNoAddress';
    expect(said(await open())).toEqual([]);
  });
});

describe('a Bot whose computer is not in the list', () => {
  /** The whole list as it stands from now on. */
  const now = (all: object) => { W.all = all; for (const fn of W.seen) fn(); };
  /** Reading it again: what stands meanwhile (`next`), or at once the same answer again. */
  const retry = () => { W.retried += 1; if (W.next) now(W.next); };
  /** What the walk over the whole list gives (core useComputersAll). */
  const list = (over: object, ids: readonly string[] = []) => ({
    rows: ids.map((id, i) => ({ id, name: `box-${i + 1}`, project_id: 'b'.repeat(24), status: 'running' })), listed: new Set(ids), doubtful: [], error: undefined,
    complete: false, unproven: false, more: false, capped: false, failed: false, loading: false, refreshing: false, paused: false,
    retry, ...over,
  });
  const others = Array.from({ length: 100 }, (_, i) => i.toString(16).padStart(24, '0'));

  it('the whole list was read at once: it is not here, and the list is one press away', async () => {
    W.all = list({ complete: true }, others.slice(0, 3));
    const pane = await open(ID);
    expect(await pane.findByText(away.gone)).toBeInTheDocument();
    expect(pane.getByText(away.goneBody)).toBeInTheDocument();
    expect(said(pane)).toEqual([away.gone]);
    await press(pane, S['bot.backToList']);
    await waitFor(() => expect(screen.queryByText(away.gone)).toBeNull());
    expect(screen.queryByRole('region', { name: K['listDetail.detail'] })).toBeNull();
  });

  // The list at hand may be up to 30 s old, older than the computer: nothing is said by it before it was read again.
  it('it is read again by itself, once, before "not here" is said', async () => {
    W.all = list({ complete: true }, others.slice(0, 3));
    W.next = list({ complete: true, refreshing: true }, others.slice(0, 3));
    const pane = await open(ID);
    expect(W.retried).toBe(1);
    expect(said(pane)).toEqual([]);
    act(() => { now(list({ complete: true }, others.slice(0, 3))); });
    expect(await pane.findByText(away.gone)).toBeInTheDocument();
    expect(W.retried).toBe(1);
  });

  it('read again, it is there: the page\'s own list is read again too, and "not here" is never said', async () => {
    W.how = 'readAgain';
    W.all = list({ complete: true }, others.slice(0, 3));
    W.next = list({ complete: true }, [ID]);
    const pane = await open(ID);
    expect(said(pane)).toEqual([away.unsure]);
    expect([W.retried, W.refetched]).toEqual([1, ['computers']]);
  });

  it('read again, and that failed or is held back offline: neither "not here" nor waiting without end', async () => {
    W.all = list({ complete: true }, others.slice(0, 3));
    W.next = list({ failed: true, error: { status: 503 } }, others.slice(0, 3));
    const failed = await open(ID);
    expect(said(failed)).toEqual([S['bot.loadError']]);
    act(() => { now(list({ complete: true, refreshing: true, paused: true, listed: new Set() }, others.slice(0, 3))); });
    expect(said(failed)).toEqual([away.unsure]);
    expect(W.retried).toBe(1);
  });

  // Its computer was deleted a moment ago: this page's own list knows it already, the whole list is the older one.
  it('deleted just now, and still in the whole list: that one is read again too, then it is "not here"', async () => {
    W.how = 'readAgain';
    W.all = list({ complete: true }, [ID]);
    W.next = list({ complete: true }, others.slice(0, 3));
    const pane = await open(ID);
    expect(said(pane)).toEqual([away.gone]);
    expect([W.retried, W.refetched]).toEqual([1, ['computers']]);
  });

  it('this page reads its own list again (another computer starts): the words stay', async () => {
    W.how = 'rereads';
    W.all = list({ complete: true }, others.slice(0, 3));
    expect(await (await open(ID)).findByText(away.gone)).toBeInTheDocument();
  });

  it.each([
    ['this page\'s own list is still being read', 'listWaits', null],
    ['the whole list has not answered', 'read', { rows: null, more: true, loading: true }],
    ['later pages are still being read', 'read', { more: true }],
    ['it is being read again', 'read', { complete: true, refreshing: true }],
  ] as const)('%s: it waits and says nothing', async (_, how, over) => {
    W.how = how;
    W.all = over && list(over);
    expect(said(await open(ID))).toEqual([]);
  });

  it.each([
    ['read in several pages', { unproven: true }],
    ['cut at its limit', { capped: true }],
    ['held back while offline', { rows: null, more: true, loading: true, paused: true }],
    ['remembered from before, its new read held back while offline', { complete: true, refreshing: true, paused: true, listed: new Set() }],
  ])('a list %s: not found, never "not here", and Try again reads it again', async (_, over) => {
    W.all = list(over, 'rows' in over ? [] : others);
    const pane = await open(ID);
    expect(await pane.findByText(away.unsure)).toBeInTheDocument();
    expect(said(pane)).toEqual([away.unsure]);
    await press(pane, S['action.tryAgain']);
    expect(W.retried).toBe(1);
  });

  it('it is new: in the whole list, not yet in this page\'s own older one: it waits while that one is read, then offers to read again', async () => {
    W.how = 'rereads';
    W.all = list({ complete: true }, [ID]);
    const { unmount } = await renderPage(page, { state: 'idle', path: `/bots?sel=${encodeURIComponent(keyOn(ID))}` });
    expect(said(within(await screen.findByRole('region', { name: K['listDetail.detail'] })))).toEqual([]);
    unmount();
    W.how = 'readAgain';
    W.refetched = [];
    const pane = await open(ID);
    expect(await pane.findByText(away.unsure)).toBeInTheDocument();
    expect(said(pane)).toEqual([away.unsure]);
    // Only after the page read its own list again by itself, once.
    expect(W.refetched).toEqual(['computers']);
  });

  it('it is new, and the page\'s own list could not be read again: that is said, not that the list was too long', async () => {
    W.how = 'readAgainFails';
    W.all = list({ complete: true }, [ID]);
    const pane = await open(ID);
    expect(await pane.findByText(S['bot.loadError'])).toBeInTheDocument();
    expect(said(pane)).toEqual([S['bot.loadError']]);
  });

  it('All realms is shown: "not here" does not send the person to another realm', async () => {
    W.all = list({ complete: true }, others.slice(0, 3));
    await renderPage(page, { state: 'idle', realm: 'all', path: `/bots?sel=${encodeURIComponent(keyOn(ID))}` });
    const pane = within(await screen.findByRole('region', { name: K['listDetail.detail'] }));
    expect(await pane.findByText(away.goneEverywhereBody)).toBeInTheDocument();
    expect(pane.queryByText(away.goneBody)).toBeNull();
    expect(said(pane)).toEqual([away.gone]);
  });

  it('a page of the list failed: it could not be read, with a way to try again', async () => {
    W.all = list({ failed: true, error: { status: 503 } }, others);
    const pane = await open(ID);
    expect(await pane.findByText(S['bot.loadError'])).toBeInTheDocument();
    await press(pane, kitStates['state.retry']);
    expect(W.retried).toBe(1);
  });

  it('it is there, past the 100 this page lists: that is said, with the way to the computer', async () => {
    W.all = list({ unproven: true }, [...others, ID]);
    const pane = await open(ID);
    expect(await pane.findByText(away.later)).toBeInTheDocument();
    expect(pane.getByText(away.laterBody.replace('{{max}}', '100').replace('{{name}}', 'box-101'))).toBeInTheDocument();
    expect(said(pane)).toEqual([away.later]);
    expect(pane.getByRole('button', { name: S['row.openComputer'] })).toBeInTheDocument();
  });
});
