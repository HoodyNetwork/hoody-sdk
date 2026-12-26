// A purchase can complete while the computers page's first read of its servers or subscriptions is still on its way.
// That read has no answer to replace, so "read again" only joins it, and its answer may be from before the purchase:
// the plan just bought would not be offered until the next refresh. placementChanged waits such a read out and reads
// once more. A read that already has an answer is replaced at once, as before.
import { afterEach, describe, expect, it } from 'vitest';
// eslint-disable-next-line no-restricted-imports -- a test harness that keeps a read on screen, not page code
import { QueryObserver } from '@tanstack/react-query';
import { queryClient } from '@core';
import { placementChanged } from './data';

// The key shape of a page source's read (core/source.ts sourceReads): ['hub', ..., 'src', page, key, ...].
const src = (page: string, key: string) => ['hub', 'acct', 'realm', 0, 'src', page, key];
const tick = () => new Promise((r) => setTimeout(r, 0));
const until = async (ok: () => boolean) => { for (let i = 0; i < 200 && !ok(); i += 1) await tick(); };

/** A read whose answers are given by hand, in order: each call waits for its own answer. */
function handRead() {
  const waiting: Array<(v: string) => void> = [];
  let calls = 0;
  const fn = () => new Promise<string>((resolve) => { calls += 1; waiting.push(resolve); });
  return { fn, calls: () => calls, answer: (v: string) => waiting.shift()?.(v) };
}

let stop: Array<() => void> = [];
afterEach(() => { for (const s of stop) s(); stop = []; queryClient.clear(); });

function shown(queryKey: readonly unknown[], fn: () => Promise<string>): QueryObserver<string> {
  const o = new QueryObserver<string>(queryClient, { queryKey, queryFn: fn, retry: false, staleTime: 60_000 });
  stop.push(o.subscribe(() => undefined));
  return o;
}

describe('placementChanged while a first read is on its way', () => {
  it('the subscriptions read is sent again after its first answer, so the answer shown is from after the purchase', async () => {
    const read = handRead();
    const o = shown(src('computers', 'subscriptions'), read.fn);
    await until(() => read.calls() === 1);
    placementChanged();
    await tick();
    read.answer('before the purchase');
    await until(() => read.calls() === 2);
    expect(read.calls()).toBe(2);
    read.answer('after the purchase');
    await until(() => o.getCurrentResult().data === 'after the purchase');
    expect(o.getCurrentResult().data).toBe('after the purchase');
  });

  it('a first read that is no longer on screen when it answers is marked to be read again', async () => {
    const read = handRead();
    const key = src('computers', 'servers');
    const o = shown(key, read.fn);
    await until(() => read.calls() === 1);
    placementChanged();
    for (const s of stop) s();
    stop = [];
    void o;
    read.answer('before the purchase');
    await until(() => queryClient.getQueryState(key)?.data === 'before the purchase');
    for (let i = 0; i < 5; i += 1) await tick();
    // Its answer is kept, and marked as one to read again when the read is next shown.
    expect(queryClient.getQueryState(key)?.data).toBe('before the purchase');
    expect(queryClient.getQueryState(key)?.isInvalidated).toBe(true);
    expect(read.calls()).toBe(1);
  });

  it('a read that already has an answer is replaced at once, one new read only', async () => {
    const read = handRead();
    const o = shown(src('computers', 'subscriptions'), read.fn);
    await until(() => read.calls() === 1);
    read.answer('first');
    await until(() => o.getCurrentResult().data === 'first');
    placementChanged();
    await until(() => read.calls() === 2);
    read.answer('second');
    await until(() => o.getCurrentResult().data === 'second');
    for (let i = 0; i < 5; i += 1) await tick();
    expect(read.calls()).toBe(2);
  });

  it('a slow first read never holds another back: each is read again when its own answer comes', async () => {
    const subs = handRead();
    const setup = handRead();
    shown(src('computers', 'subscriptions'), subs.fn);
    shown(['hub', 'acct', 'realm', 0, 'setup-state'], setup.fn);
    await until(() => subs.calls() === 1 && setup.calls() === 1);
    placementChanged();
    await tick();
    subs.answer('before the purchase');
    await until(() => subs.calls() === 2);
    expect(subs.calls()).toBe(2);
    expect(setup.calls()).toBe(1);
  });

  it('two changes during one first read share one new read', async () => {
    const read = handRead();
    const o = shown(src('computers', 'subscriptions'), read.fn);
    await until(() => read.calls() === 1);
    placementChanged();
    placementChanged();
    await tick();
    read.answer('before the purchase');
    await until(() => read.calls() === 2);
    for (let i = 0; i < 5; i += 1) await tick();
    read.answer('after the purchase');
    await until(() => o.getCurrentResult().data === 'after the purchase');
    for (let i = 0; i < 5; i += 1) await tick();
    expect(read.calls()).toBe(2);
    expect(o.getCurrentResult().data).toBe('after the purchase');
  });

  it('a paid server\'s own first read is not sent twice: its first answer is kept', async () => {
    const read = handRead();
    const o = shown(src('computers', 'serverFacts'), read.fn);
    await until(() => read.calls() === 1);
    placementChanged();
    read.answer('only');
    await until(() => o.getCurrentResult().data === 'only');
    for (let i = 0; i < 5; i += 1) await tick();
    expect(read.calls()).toBe(1);
  });

  it('another page\'s first read is left alone', async () => {
    const read = handRead();
    const o = shown(src('billing', 'servers'), read.fn);
    await until(() => read.calls() === 1);
    placementChanged();
    read.answer('only');
    await until(() => o.getCurrentResult().data === 'only');
    for (let i = 0; i < 5; i += 1) await tick();
    expect(read.calls()).toBe(1);
  });
});

describe('the setup state a page read before the purchase', () => {
  const key = ['hub', 'acct', 'realm', 0, 'setup-state'];

  it('no longer on screen: forgotten, so the page opened next never says "Get a server" from it', () => {
    queryClient.setQueryData(key, 'before the purchase');
    queryClient.setQueryData(src('computers', 'subscriptions'), 'before the purchase');
    placementChanged();
    expect(queryClient.getQueryData(key)).toBeUndefined();
    // Any other read keeps its answer and is read again when it is next shown.
    expect(queryClient.getQueryState(src('computers', 'subscriptions'))).toMatchObject({ data: 'before the purchase', isInvalidated: true });
  });

  it('on screen: its answer stays until the new one is in', async () => {
    const read = handRead();
    const o = shown(key, read.fn);
    await until(() => read.calls() === 1);
    read.answer('before the purchase');
    await until(() => o.getCurrentResult().data === 'before the purchase');
    placementChanged();
    await until(() => read.calls() === 2);
    expect(o.getCurrentResult().data).toBe('before the purchase');
    read.answer('after the purchase');
    await until(() => o.getCurrentResult().data === 'after the purchase');
    expect(o.getCurrentResult().data).toBe('after the purchase');
  });
});
