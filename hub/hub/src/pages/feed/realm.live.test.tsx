// Vitest over core's own calls and a recorded fetch: which realm the reads and the changes of the Feed name to the agent. It takes
// no "all": with All realms shown every call names Global, as for a new Bot; with one realm shown it names that one.
import { CoreQueryProvider, queryClient, type MutationDef } from '@core';
import { boot, calls, onFetch, R1, settle } from '@core/test/env';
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
    await press(changes.start, 'f1');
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
