// drawn: the realm of a call comes out of core's hooks, which run only inside a drawn part
// The calls that came with the finished card, over core's own calls and a recorded fetch: a file of a result, what was found on a
// sheet, and "Send again".
// Each names the realm as every other call of the Feed does (realm.live.test.tsx), and goes to the address of the field sheet.
import { CoreQueryProvider, queryClient } from '@core';
import { boot, calls, onFetch, R1, settle } from '@core/test/env';
import { act, renderHook } from '@testing-library/react';
import { beforeEach, describe, expect, test, vi } from 'vitest';
import { changes, dropDecks, useAt, useChange, useDeck, useFile } from './data';
import { pageOf } from './parse';

const wrapper = CoreQueryProvider;
const sent = () => calls.map((c) => {
  const u = new URL(c.url);
  return { method: c.method, path: u.pathname.replace(/^.*\/agent/, ''), realm: u.searchParams.get('realm') };
}).filter((c) => c.path.startsWith('/feeds/f1/'));

describe.each([['All realms', 'all', 'global'], ['one realm', R1, R1]] as const)('%s', (_, shown, named) => {
  beforeEach(() => {
    boot({ realm: shown });
    queryClient.clear();
    onFetch(() => ({ status: 200, body: { path: 'shop/index.html', kind: 'page', encoding: 'utf-8', content: '<h1>Refills</h1>', same: true } }));
  });
  test('a file of a result, by its card, its answer and its place in the list', async () => {
    const { result } = renderHook(() => useFile({ feed: 'f1', card: 'c51', point: 7, n: 0, sum: '9f2c' }), { wrapper });
    await act(() => settle());
    expect(sent()).toEqual([{ method: 'GET', path: '/feeds/f1/cards/c51/files/7/0', realm: named }]);
    expect(result.current.data).toMatchObject({ kind: 'page', content: '<h1>Refills</h1>', same: true });
  });
  test('what was found on a finished sheet', async () => {
    dropDecks();
    const feed = { id: 'f1', name: 'Shop', goal: 'g', folder: '', bots: ['b'], state: 'running', created_at: '2026-01-01T00:00:00Z', revision: 1, counts: { waiting: 1, new: 0, open: 0, decided: 0 }, today: { usd: 0, price_known: true, limit_usd: null }, settings: {}, working: [], problem: null };
    const file = { path: 'slip.html', change: 'new', kind: 'page', bytes: 9, sum: '9f2c', measure: true, measured: '' };
    const card = { id: 'c51', feed: 'f1', bot: 'b', from: 'bot', kind: 'outcome', state: 'waiting', title: 'Your slip', can: ['good'], outcomes: [{ point: 7, state: 'done', title: 'Your slip', files: [file] }] };
    onFetch((c) => (/\/cards(\?|$)|\/measured/.test(c.url) ? { status: 200, body: { revision: 1, feed, cards: [card], withdrawn: [], for_you: [] } } : { status: 200, body: {} }));
    const listed = pageOf({ revision: 1, feed, cards: [], withdrawn: [], for_you: [] }).feed;
    const { result, unmount } = renderHook(() => {
      const at = useAt();
      if (at === 'none') throw new Error('no computer');
      return useDeck(at, listed);
    }, { wrapper });
    await act(() => settle());
    await vi.waitFor(() => expect(result.current.state.toMeasure).toHaveLength(1));
    act(() => result.current.deck.measured(result.current.state.toMeasure[0]!.name, []));
    await act(() => settle());
    expect(sent().filter((c) => c.method === 'POST')).toEqual([{ method: 'POST', path: '/feeds/f1/cards/c51/files/7/0/measured', realm: named }]);
    expect(calls.find((c) => c.method === 'POST')!.body).toEqual({ sum: '9f2c', faults: [] });
    unmount();
    dropDecks();
  });
  test('"Send again"', async () => {
    const { result } = renderHook(() => useChange(changes.sendNow), { wrapper });
    await act(async () => { void result.current.run('f1'); await settle(); });
    expect(sent().filter((c) => c.method === 'POST')).toEqual([{ method: 'POST', path: '/feeds/f1/send-now', realm: named }]);
  });
});
