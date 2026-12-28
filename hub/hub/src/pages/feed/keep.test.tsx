// What of a Feed lies in the browser's encrypted storage (keep.ts): only answers nobody has confirmed yet, so that a reload
// sends them again and nothing counts twice. Over the real registry (shared.js) and the real encrypted store.
/* eslint-disable no-restricted-globals -- the test reads what the browser stores; the page reaches it only through core */
import { act, renderHook } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { setIdentity } from '@core/ctx';
import { cryptIdleForTests, cryptReady, resetCryptForTests, storedForTests, vaultForTests } from '@core/cryptStore';
import { accountPref, resetPrefs } from '@core/prefs';
import { clearAuthTokens } from '@core/session';
import { boot, UID } from '@core/test/env';
import type { Saved } from './deck';
import { docOf, forget, forgetAll, keepBegun, mayGo, noteShown, read, useBegun, useKept, waiting, wasShown, write } from './keep';
import { pressFirst, rig, type Rig } from './testRig';

const KEY = 'hub_feed_v1';
const HERE = 'a1b2c3d4e5f60718293a4b5c';
const THERE = 'b1b2c3d4e5f60718293a4b5c';
const at = (feed: string, computer = HERE) => ({ key: JSON.stringify([computer, feed]), computer });

/** A deck whose two answers nobody confirmed. */
async function open(): Promise<Rig> {
  const r = rig();
  r.line.state = 'answer_lost';
  pressFirst(r);
  pressFirst(r);
  await r.clock.pass(100);
  r.deck.stop();
  expect(r.saved.last!.outbox).toHaveLength(2);
  expect(r.saved.last!.stock.length).toBeGreaterThan(0);
  return r;
}
const onDisk = async (computer = HERE): Promise<Record<string, Saved>> => ((await storedForTests(KEY, computer)) ?? {}) as Record<string, Saved>;

beforeEach(async () => {
  boot();
  resetPrefs();
  forgetAll();
  setIdentity({ id: UID, banned: false });
  await cryptReady();
  await cryptIdleForTests();
});
afterEach(async () => {
  vi.useRealTimers();
  forgetAll();
  await cryptIdleForTests();
});

describe('answers nobody confirmed', () => {
  it('lie there sealed, with their cards and the card on the screen, and without the cards in stock', async () => {
    const r = await open();
    const saved = r.saved.last!;
    write(at('shop'), saved);
    await cryptIdleForTests();
    const [entry] = Object.values(await onDisk());
    expect(entry).toMatchObject({ v: 1, revision: 0, stock: [], shown: { id: saved.shown!.id } });
    expect(entry!.outbox.map((o) => o.key)).toEqual(['key-1', 'key-2']);
    expect(localStorage.getItem(KEY)).not.toContain(saved.outbox[0]!.card.title);
    expect(localStorage.getItem(KEY)).not.toContain('key-1');
  });

  it('are sent again after a reload with the keys they had, count once, and then nothing lies there any more', async () => {
    const r = await open();
    write(at('shop'), r.saved.last!);
    await cryptIdleForTests();
    forgetAll(); // the reload: the tab's memory is gone
    r.line.state = 'ok';
    r.sent.length = 0;
    const after = r.again(read(at('shop')));
    await r.clock.pass(100);
    expect(r.sent.map((x) => x.key)).toEqual(['key-1', 'key-2']);
    expect(r.engine.map(r.feed)).toHaveProperty('places');
    expect(after.state().outbox).toEqual([]);
    write(at('shop'), r.saved.last!);
    await cryptIdleForTests();
    expect(await onDisk()).toEqual({});
  });
});

describe('finished sheets that were shown though nobody had looked them over', () => {
  it('are known by their names after a reload, for their own Feed only, the newest 40, and go with the Feed', async () => {
    noteShown(at('shop'), ['first']);
    noteShown(at('shop'), Array.from({ length: 40 }, (_, i) => `sheet ${i}`));
    await cryptIdleForTests();
    forgetAll(); // the reload: the tab's memory is gone
    expect(['first', 'sheet 0', 'sheet 39'].map((name) => wasShown(at('shop'), name))).toEqual([false, true, true]);
    expect(wasShown(at('other'), 'sheet 0')).toBe(false);
    // They are no answers: nothing waits because of them.
    expect(read(at('shop'))).toBeNull();
    forget(at('shop'));
    await cryptIdleForTests();
    expect([wasShown(at('shop'), 'sheet 0'), await onDisk()]).toEqual([false, {}]);
  });
});

describe('two tabs of one Feed', () => {
  /** What another tab wrote: this tab has never had its answers in its hands. */
  const byAnother = async (saved: Saved): Promise<Saved> => {
    const theirs = { ...saved, outbox: saved.outbox.map((o) => ({ ...o, key: `other-${o.key}` })) };
    write(at('shop'), theirs);
    await cryptIdleForTests();
    forgetAll(); // now this is a tab that knows nothing of it
    return theirs;
  };
  const keys = async (): Promise<string[]> => Object.values(await onDisk())[0]?.outbox.map((o) => o.key) ?? [];

  it('the one without waiting answers leaves the answers of the other', async () => {
    const saved = (await open()).saved.last!;
    const theirs = await byAnother(saved);
    write(at('shop'), { ...saved, shown: null, outbox: [] });
    await cryptIdleForTests();
    expect(await keys()).toEqual(['other-key-1', 'other-key-2']);
    expect(Object.values(await onDisk())[0]!.shown?.id).toBe(theirs.shown!.id);
  });

  it('each adds its own and takes only its own away', async () => {
    const saved = (await open()).saved.last!;
    await byAnother(saved);
    write(at('shop'), saved);
    await cryptIdleForTests();
    expect(await keys()).toEqual(['other-key-1', 'other-key-2', 'key-1', 'key-2']);
    write(at('shop'), { ...saved, outbox: saved.outbox.slice(1) });
    await cryptIdleForTests();
    expect(await keys()).toEqual(['other-key-1', 'other-key-2', 'key-2']);
    write(at('shop'), { ...saved, outbox: [] });
    await cryptIdleForTests();
    expect(await keys()).toEqual(['other-key-1', 'other-key-2']);
  });

  it('a tab that read them after a reload takes them away once they are confirmed', async () => {
    await byAnother((await open()).saved.last!);
    const mine = read(at('shop'))!;
    expect(mine.outbox).toHaveLength(2);
    write(at('shop'), { ...mine, outbox: [] });
    await cryptIdleForTests();
    expect(await onDisk()).toEqual({});
  });

  it('one taken back in the other tab is neither sent nor put back by the tab that had read it', async () => {
    const r = await open();
    const theirs = await byAnother(r.saved.last!);
    const mine = read(at('shop'))!;
    expect(mine.outbox.map((o) => mayGo(at('shop'), o))).toEqual([true, true]);
    // The other tab takes its second answer back.
    const all = accountPref(KEY, docOf, { scope: 'account+computer', keepAtSignOut: false });
    all.set({ [at('shop').key]: { ...all.get(HERE)[at('shop').key]!, outbox: theirs.outbox.slice(0, 1) } }, HERE);
    await cryptIdleForTests();
    expect(mine.outbox.map((o) => mayGo(at('shop'), o))).toEqual([true, false]);
    write(at('shop'), mine); // any change of this tab's deck
    await cryptIdleForTests();
    expect(await keys()).toEqual(['other-key-1']);
    // What this tab pressed itself goes out and is stored as ever.
    const own = { ...theirs.outbox[1]!, key: 'key-9' };
    expect(mayGo(at('shop'), own)).toBe(true);
    write(at('shop'), { ...mine, outbox: [...mine.outbox, own] });
    await cryptIdleForTests();
    expect(await keys()).toEqual(['other-key-1', 'key-9']);
  });
});

it('a deck without open answers is not stored at all', async () => {
  const r = rig();
  await r.clock.pass(100);
  const saved = { v: 1 as const, revision: 4, shown: r.current(), stock: [], outbox: [] };
  write(at('shop'), saved);
  await cryptIdleForTests();
  expect(localStorage.getItem(KEY)).toBeNull();
  expect(read(at('shop'))).toEqual(saved); // in the tab's memory it is
});

it('the answers of a new Feed lie there sealed, beside the decks, and nothing of them is left after a sign-out', async () => {
  const begun = { key: 'here', computer: HERE, bot: 'scout' };
  const answers = [{ text: 'A launch nobody knows of', own: true, choice: null }];
  write(at('shop'), (await open()).saved.last!);
  keepBegun(begun, answers);
  await cryptIdleForTests();
  expect(Object.keys(await onDisk())).toHaveLength(2);
  expect(waiting(HERE)).toEqual([at('shop').key]);
  expect(localStorage.getItem(KEY)).not.toContain('nobody knows');
  const { result } = renderHook(() => useBegun(begun));
  expect(result.current).toEqual([{ bot: 'scout', said: answers }]);
  act(() => { clearAuthTokens(); forgetAll(); });
  await act(cryptIdleForTests);
  expect(localStorage.getItem(KEY)).toBeNull();
  expect(result.current).toEqual([]);
});

it('while the storage does not open they stay in this tab, and are written with the next answer', async () => {
  const begun = { key: 'here', computer: HERE, bot: 'scout' };
  const one = { text: 'my-cli', own: true, choice: null };
  resetCryptForTests(vaultForTests());
  setIdentity(null);
  setIdentity({ id: UID, banned: false });
  const { result } = renderHook(() => useBegun(begun));
  act(() => keepBegun(begun, [one]));
  expect(result.current).toEqual([{ bot: 'scout', said: [one] }]);
  await act(async () => { await cryptReady(); await cryptIdleForTests(); });
  expect(result.current).toEqual([{ bot: 'scout', said: [one] }]);
  act(() => keepBegun(begun, [one, one]));
  await act(cryptIdleForTests);
  forgetAll();
  expect(result.current).toEqual([{ bot: 'scout', said: [one, one] }]);
});

it('an unchanged deck is not written again', async () => {
  const saved = (await open()).saved.last!;
  write(at('shop'), saved);
  await cryptIdleForTests();
  const set = vi.spyOn(Storage.prototype, 'setItem');
  for (let i = 0; i < 5; i++) write(at('shop'), structuredClone(saved));
  await cryptIdleForTests();
  expect(set.mock.calls.filter(([key]) => key === KEY)).toEqual([]);
  set.mockRestore();
});

it('each Feed and each computer has its own, and a deleted Feed takes only its own along', async () => {
  const saved = (await open()).saved.last!;
  write(at('shop'), saved);
  await cryptIdleForTests();
  write(at('trip'), saved);
  write(at('shop', THERE), saved);
  await cryptIdleForTests();
  forget(at('shop'));
  await cryptIdleForTests();
  forgetAll();
  expect(read(at('shop'))).toBeNull();
  expect(read(at('trip'))?.outbox).toHaveLength(2);
  expect(read(at('shop', THERE))?.outbox).toHaveLength(2);
});

it('what is not whole is left out, and the whole beside it stays', async () => {
  const saved = JSON.parse(JSON.stringify((await open()).saved.last!)) as Saved;
  expect(Object.keys(docOf({ good: saved, noKey: { ...saved, outbox: [{ ...saved.outbox[0], key: '' }] }, old: { ...saved, v: 2 }, empty: { ...saved, outbox: [] } }))).toEqual(['good']);
  for (const raw of [null, 'x', 3, []]) expect(docOf(raw)).toEqual({});
});

describe('while the storage is still opening', () => {
  /** The page begins anew: the account's storage opens again. */
  const opening = () => {
    resetCryptForTests(vaultForTests());
    setIdentity(null);
    setIdentity({ id: UID, banned: false });
  };

  it('nothing is written over what lies there', async () => {
    const saved = (await open()).saved.last!;
    write(at('shop'), saved);
    await cryptIdleForTests();
    opening();
    expect(accountPref(KEY, docOf, { scope: 'account+computer', keepAtSignOut: false }).status(HERE)).toBe('loading');
    write(at('trip'), saved);
    await cryptReady();
    await cryptIdleForTests();
    forgetAll();
    expect(read(at('shop'))?.outbox).toHaveLength(2);
  });

  it('a deck waits for it, and starts by itself once it is open', async () => {
    opening();
    const hook = renderHook(() => useKept(HERE));
    expect(hook.result.current).toBe(false);
    await act(async () => { await cryptReady(); await cryptIdleForTests(); });
    expect(hook.result.current).toBe(true);
  });

  it('a deck that began without them does not remove what lies there', async () => {
    const saved = (await open()).saved.last!;
    write(at('shop'), saved);
    await cryptIdleForTests();
    forgetAll();
    opening();
    write(at('shop'), { ...saved, outbox: [] }); // the first change of a deck that did not wait any longer
    await cryptReady();
    write(at('shop'), { ...saved, outbox: [] });
    await cryptIdleForTests();
    expect(waiting(HERE)).toEqual([at('shop').key]);
    forgetAll();
    expect(read(at('shop'))?.outbox).toHaveLength(2);
  });

  it('and starts without it when it does not open in time', () => {
    vi.useFakeTimers();
    opening();
    const hook = renderHook(() => useKept(HERE));
    act(() => { vi.advanceTimersByTime(2900); });
    expect(hook.result.current).toBe(false);
    act(() => { vi.advanceTimersByTime(200); });
    expect(hook.result.current).toBe(true);
  });
});
