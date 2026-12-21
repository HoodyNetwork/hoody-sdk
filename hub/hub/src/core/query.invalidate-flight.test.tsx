// query.ts invalidateAfterChange: a view whose query a read-back flight holds gets a read sent after the change, even
// when the flight's own (earlier) request answers last; and that request is never cancelled by the invalidation (the
// read-back keeps its own answer), with or without a view.
import { QueryObserver } from '@tanstack/query-core';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { flight, invalidateAfterChange, queryClient } from './query';
import { boot } from './test/env';

const deferred = <T,>() => {
  let resolve!: (v: T) => void;
  const p = new Promise<T>((r) => { resolve = r; });
  return { p, resolve };
};
const settle = () => new Promise((r) => setTimeout(r, 0));

beforeEach(() => { boot(); });
afterEach(() => { queryClient.clear(); });

describe('invalidation while a read-back flight is out', () => {
  it('a query no view holds: the flight keeps its answer, which is stale for a view that mounts later', async () => {
    const key = ['test-invalidate-flight', 'unheld'];
    const pre = deferred<string>();
    let calls = 0;
    let wrote = false;
    const queryFn = () => { calls += 1; return wrote ? Promise.resolve(`after-${calls}`) : pre.p; };
    const opts = { queryKey: key, queryFn, staleTime: 30_000, retry: false as const };
    const hash = queryClient.getQueryCache().build(queryClient, opts).queryHash;
    const back = flight(key, hash, () => queryClient.fetchQuery({ ...opts, staleTime: 0 }));
    await settle();
    expect(calls).toBe(1);
    wrote = true;
    const inv = invalidateAfterChange((q) => q.queryKey[0] === key[0] && q.queryKey[1] === key[1]);
    await settle();
    pre.resolve('before');
    expect(await back).toEqual({ v: 'before' });
    await inv;
    // The pre-change answer is not fresh: a view mounting now (staleTime 30 s) reads again.
    expect(queryClient.getQueryState(key)?.isInvalidated).toBe(true);
    const obs = new QueryObserver(queryClient, opts);
    const off = obs.subscribe(() => undefined);
    try {
      await settle();
      await settle();
      expect(calls).toBe(2);
      expect(queryClient.getQueryData(key)).toBe('after-2');
    } finally {
      off();
    }
  });

  it.each([
    ['a first load (no data yet)', false],
    ['a query that already holds data', true],
  ])('%s: the view ends on an answer read after the change', async (_, seeded) => {
    const key = ['test-invalidate-flight', String(seeded)];
    const pre = deferred<string>();
    let calls = 0;
    // Every request sent before the write (the first load's own, then the flight's) answers 'before', late.
    let wrote = false;
    const queryFn = () => { calls += 1; return wrote ? Promise.resolve(`after-${calls}`) : pre.p; };
    if (seeded) queryClient.setQueryData(key, 'cached');
    const obs = new QueryObserver(queryClient, { queryKey: key, queryFn, staleTime: Infinity, retry: false, refetchOnMount: false });
    const off = obs.subscribe(() => undefined);
    try {
      const hash = queryClient.getQueryCache().find({ queryKey: key, exact: true })!.queryHash;
      // The read-back's request goes out before the write lands (held back).
      const back = flight(key, hash, () => queryClient.refetchQueries({ queryKey: key, exact: true }, { cancelRefetch: true }));
      await settle();
      const sent = calls;
      expect(sent).toBeGreaterThan(0);
      // The write's done answer: invalidation runs while the flight is still out.
      wrote = true;
      const inv = invalidateAfterChange((q) => q.queryKey[0] === key[0] && q.queryKey[1] === key[1]);
      await settle();
      // The pre-write answer lands last.
      pre.resolve('before');
      await inv;
      // The read-back's own request was left to finish: the invalidation did not cancel it and send a
      // replacement in its place, so the read-back has the answer it asked for.
      expect(await back).toEqual({ v: 'before' });
      await settle();
      await settle();
      const q = queryClient.getQueryCache().find({ queryKey: key, exact: true })!;
      expect(q.state.fetchStatus).toBe('idle');
      // Exactly one read after the flight's: the view's, sent once the flight settled.
      expect(calls).toBe(sent + 1);
      expect(queryClient.getQueryData(key)).toBe(`after-${calls}`);
      expect(q.state.isInvalidated).toBe(false);
    } finally {
      off();
    }
  });
});

describe('invalidation of a load out with no view', () => {
  it('the query removed while that load is out: the cache listener it waited with goes too', async () => {
    const key = ['test-invalidate-flight', 'removed'];
    const pre = deferred<string>();
    const opts = { queryKey: key, queryFn: () => pre.p, retry: false as const };
    const cache = queryClient.getQueryCache();
    const size = (): number => (cache as unknown as { listeners: Set<unknown> }).listeners.size;
    void queryClient.fetchQuery(opts).catch(() => undefined);
    await settle();
    const before = size();
    const inv = invalidateAfterChange((q) => q.queryKey[0] === key[0] && q.queryKey[1] === key[1]);
    await settle();
    expect(size()).toBe(before + 1);
    cache.remove(cache.find({ queryKey: key, exact: true })!);
    await settle();
    expect(size(), 'the listener of a removed query stayed').toBe(before);
    pre.resolve('late');
    await inv;
  });
});
