// Vitest over core's own calls and a recorded fetch: which realm the reads and the changes of the Feed name to the agent. It takes
// no "all": with All realms shown every call names Global, as for a new Bot; with one realm shown it names that one.
import { CoreQueryProvider, queryClient, type MutationDef } from '@core';
import { boot, calls, deferred, onFetch, R1, R2, settle } from '@core/test/env';
import { act, renderHook } from '@testing-library/react';
import { beforeEach, describe, expect, it } from 'vitest';
import { changes, useAccess, useAt, useChange, useContent, useFeeds, useFirstCard, useMade, useMap, useModelChoices } from './data';

const wrapper = CoreQueryProvider;
/** Each call that was sent: how, where, and the realm it names. */
const sent = () => calls.map((c) => {
  const u = new URL(c.url);
  return { method: c.method, path: u.pathname.replace(/^.*\/agent/, ''), realm: u.searchParams.get('realm') };
});
const ofFeeds = () => sent().filter((c) => c.path.startsWith('/feeds') && c.path !== '/feeds/settings');

const start = (realm: string): void => {
  boot({ realm });
  queryClient.clear();
  onFetch((c) => (c.url.includes('/version')
    ? { status: 200, body: { api_version: '1', supported: ['1'], available: ['1'], pinned_realm: null, capabilities: [{ name: 'feeds', supported: true, available: true }] } }
    : c.url.includes('/feeds/settings') ? { status: 200, body: { enabled: true } } : { status: 200, body: {} }));
};
const press = async <V,>(def: MutationDef<V, unknown>, value: V): Promise<void> => {
  const { result, unmount } = renderHook(() => useChange(def), { wrapper });
  await act(async () => { void result.current.run(value); await settle(); });
  unmount();
};

describe.each([['All realms', 'all', 'global'], ['one realm', R1, R1]] as const)('%s', (_, shown, named) => {
  beforeEach(() => { start(shown); });

  it('the page is of that realm', () => {
    const { result } = renderHook(() => useAt(), { wrapper });
    expect(result.current).toMatchObject({ realm: named, target: { container: { id: 'c1' } } });
  });

  it('every read names it; the switch is the whole agent’s and names none', async () => {
    renderHook(() => { useAccess(); useFeeds(); useMap('f1'); useMade('f1'); useContent('f1', 'm1'); useModelChoices(); useFirstCard('f1'); }, { wrapper });
    await act(() => settle());
    expect(new Set(ofFeeds().map((c) => c.path)).size).toBe(6);
    expect(new Set(ofFeeds().map((c) => c.realm))).toEqual(new Set([named]));
    expect(sent().filter((c) => c.path === '/feeds/settings').map((c) => c.realm)).toEqual([null]);
  });

  it('every change names it, a new Feed first', async () => {
    await press(changes.create, { name: 'Candle shop', goal: 'Sell more', before: [], edit: { name: 'Candle shop', goal: 'Sell more' } });
    expect(ofFeeds().find((c) => c.method === 'POST')).toEqual({ method: 'POST', path: '/feeds', realm: named });
    await press(changes.update, { feed: 'f1', edit: { name: 'Candles' } });
    await press(changes.setBot, { feed: 'f1', bot: 'scout', day: 5 });
    await press(changes.start, { feed: 'f1', problem: null });
    await press(changes.pause, 'f1');
    await press(changes.decide, { feed: 'f1', place: 'p1', value: 'Refills' });
    await press(changes.takeBack, { feed: 'f1', place: 'p2' });
    await press(changes.putIn, { feed: 'f1', made: 'm1' });
    await press(changes.takeOut, { feed: 'f1', made: 'm2' });
    await press(changes.again, { feed: 'f1', made: 'm3' });
    await press(changes.addWish, { feed: 'f1', text: 'Shorter' });
    await press(changes.removeWish, { feed: 'f1', wish: 'w1' });
    await press(changes.sendNow, 'f1');
    await press(changes.tellMaking, { feed: 'f1', point: 7, text: 'Larger', key: 'key-1', known: [] });
    // The words go out with the key of their press.
    expect(new Headers(calls.at(-1)?.headers).get('Idempotency-Key')).toBe('key-1');
    await press(changes.remove, 'f2');
    const writes = ofFeeds().filter((c) => c.method !== 'GET');
    expect(writes).toHaveLength(Object.keys(changes).length - 1);
    expect(new Set(ofFeeds().map((c) => c.realm))).toEqual(new Set([named]));
  });

  it('switching Feeds on names no realm, and the list read after it does', async () => {
    await press(changes.enable, true);
    expect(sent().filter((c) => c.path === '/feeds/settings').map((c) => c.realm)).not.toContain(named);
    for (const c of ofFeeds()) expect(c.realm).toBe(named);
  });
});

function useFeedPage() {
  const access = useAccess(true, 'page');
  return { access, list: useFeeds(access.state === 'on') };
}

it('asks for cards only after the switch allows the early list', async () => {
  start(R1);
  const gate = deferred();
  const feed = { id: 'f1', revision: 1, state: 'running', counts: { waiting: 1 }, settings: {} };
  onFetch(async (c) => {
    if (c.url.includes('/version')) return { status: 200, body: { capabilities: [{ name: 'feeds', supported: true, available: true }] } };
    if (c.url.includes('/settings')) {
      await gate.p;
      return { status: 200, body: { enabled: true } };
    }
    return { status: 200, body: c.url.includes('/cards') ? { feed, revision: 1, cards: [] } : { feeds: [feed] } };
  });
  const hook = renderHook(() => {
    const { access, list } = useFeedPage();
    const id = access.state === 'on' && list.data?.[0]?.id;
    return useFirstCard(id || '', !!id);
  }, { wrapper });
  await act(() => settle());
  expect(sent().map((x) => x.path).sort()).toEqual(['/feeds', '/feeds/settings', '/version']);
  await act(async () => { gate.res(); await settle(); });
  expect(sent().map((x) => x.path).slice(3)).toEqual(['/feeds/f1/cards']);
  expect(hook.result.current.data).toBeNull();
  hook.unmount();
});

it('drops the first realm’s late list after a new session opens', async () => {
  start(R1);
  const gate = deferred();
  onFetch(async () => { await gate.p; return { status: 404, body: {} }; });
  const old = renderHook(() => useAccess(true, 'page'), { wrapper });
  await act(() => settle());
  expect(ofFeeds().map((c) => c.realm)).toEqual([R1]);
  old.unmount();
  start(R2);
  onFetch((c) => ({ status: 200, body: c.url.includes('/version')
    ? { capabilities: [{ name: 'feeds', supported: true, available: true }] }
    : c.url.includes('/settings') ? { enabled: true } : { feeds: [] } }));
  const next = renderHook(useFeedPage, { wrapper });
  await act(async () => { gate.res(); await settle(); });
  expect(next.result.current.access.state).toBe('on');
  expect(next.result.current.list.data).toEqual([]);
  expect(ofFeeds().map((c) => c.realm)).toEqual([R2]);
  next.unmount();
});

it.each(['old', 'off', 'on'] as const)('starts the page reads together and gives precedence to %s', async (state) => {
  start(R1);
  let release!: () => void;
  const gate = new Promise<void>((resolve) => { release = resolve; });
  onFetch(async (c) => {
    if (c.url.includes('/version')) {
      await gate;
      return { status: 200, body: { supported: ['1'], capabilities: [{ name: 'feeds', supported: state !== 'old', available: true }] } };
    }
    return { status: 200, body: c.url.includes('/settings') ? { enabled: state === 'on' } : { feeds: [] } };
  });
  const { result, unmount } = renderHook(() => useFeedPage(), { wrapper });
  await act(() => settle());
  const first = sent().map((x) => x.path);
  expect(result.current.access.state).toBe('reading');
  await act(async () => { release(); await settle(); });
  expect(first.sort()).toEqual(['/feeds', '/feeds/settings', '/version']);
  expect(result.current.access.state).toBe(state);
  expect(sent()).toHaveLength(3);
  unmount();
});

it.each([404, 200])('checks unusable early answers (%s) once more on the same visit', async (status) => {
  start(R1);
  const gate = deferred();
  let ready = false;
  onFetch(async (c) => {
    if (c.url.includes('/version')) {
      await gate.p;
      return { status: 200, body: { capabilities: [{ name: 'feeds', supported: true, available: true }] } };
    }
    if (!ready) return { status, body: {} };
    return { status: 200, body: c.url.includes('/settings') ? { enabled: true } : { feeds: [] } };
  });
  const hook = renderHook(useFeedPage, { wrapper });
  await act(() => settle());
  expect(sent()).toHaveLength(3);
  expect(hook.result.current.access.state).toBe('reading');
  ready = true;
  await act(async () => { gate.res(); await settle(); });
  expect(hook.result.current.access.state).toBe('on');
  expect(hook.result.current.list.data).toEqual([]);
  expect(sent().slice(3).map((c) => c.path)).toEqual(['/feeds/settings', '/feeds']);
  hook.unmount();
});

it('retries refused early reads once after an older agent gains Feeds', async () => {
  start(R1);
  let ready = false;
  onFetch((c) => {
    if (c.url.includes('/version')) return { status: 200, body: { supported: ['1'], capabilities: ready ? [{ name: 'feeds', supported: true, available: true }] : [] } };
    if (!ready) return { status: 404, body: {} };
    return { status: 200, body: c.url.includes('/settings') ? { enabled: true } : { feeds: [] } };
  });
  const first = renderHook(useFeedPage, { wrapper });
  await act(() => settle());
  expect(first.result.current.access.state).toBe('old');
  first.unmount();
  const second = renderHook(useFeedPage, { wrapper });
  await act(() => settle());
  expect(ofFeeds()).toHaveLength(1);
  ready = true;
  await act(async () => {
    const access = second.result.current.access;
    if (access.state === 'old') access.retry();
    await settle();
  });
  expect(second.result.current.access.state).toBe('on');
  expect(second.result.current.list.data).toEqual([]);
  expect(ofFeeds()).toHaveLength(2);
  expect(sent().filter((c) => c.path === '/feeds/settings')).toHaveLength(2);
  second.unmount();
});

it('a shared reader waits for the version and skips an old agent', async () => {
  start(R1);
  onFetch(() => ({ status: 200, body: { supported: ['1'], capabilities: [] } }));
  const hook = renderHook(() => {
    const access = useAccess();
    useFeeds(access.state === 'on');
    return access;
  }, { wrapper });
  await act(() => settle());
  expect(hook.result.current.state).toBe('old');
  expect(sent().map((c) => c.path)).toEqual(['/version']);
  hook.unmount();
});
