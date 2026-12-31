// Vitest: useListBusy's cache listener (AllReads onListCacheChange) never wakes inside the cache event of an entry being
// built or of an observer's options: the cache sends those while a component that reads a query renders, and waking then
// updates the list inside another component's render (React: "Cannot update a component while rendering a different
// component"; core's useComputersAll had the same and filters the same way). An answer or a removed entry wakes at once;
// the other events are told once, after the caller has finished, never dropped.
import { containersRoute, queryClient } from '@core';
import { afterEach, describe, expect, it } from 'vitest';
import { onListCacheChange } from './AllReads';

const KEY = ['all-reads-cache-events', containersRoute.id];
let off: (() => void) | null = null;
afterEach(() => { off?.(); off = null; queryClient.removeQueries({ queryKey: KEY }); });
const tick = () => new Promise<void>((r) => queueMicrotask(r));

describe('AllReads: the query-cache listener of the computer list', () => {
  it('an entry the cache builds and an observer\'s options wake it after the caller, once; never inside the event', async () => {
    let n = 0;
    off = onListCacheChange(() => { n++; });
    // What a render does: useQuery/useQueries build the entry and set the observer's options.
    const cache = queryClient.getQueryCache();
    const q = cache.build(queryClient, { queryKey: KEY });
    cache.notify({ type: 'observerOptionsUpdated', query: q, observer: {} } as never);
    expect(n, 'woken inside the render that built the entry').toBe(0);
    await tick();
    expect(n).toBe(1);
  });
  it('an answer and a removed entry wake it at once', () => {
    let n = 0;
    queryClient.setQueryData(KEY, 1);
    off = onListCacheChange(() => { n++; });
    queryClient.setQueryData(KEY, 2);
    expect(n).toBe(1);
    queryClient.removeQueries({ queryKey: KEY });
    expect(n).toBe(2);
  });
  it('a read of something else never wakes it', async () => {
    const other = ['all-reads-cache-events', 'other'];
    let n = 0;
    off = onListCacheChange(() => { n++; });
    queryClient.getQueryCache().build(queryClient, { queryKey: other });
    queryClient.setQueryData(other, 1);
    queryClient.removeQueries({ queryKey: other });
    await tick();
    expect(n).toBe(0);
    queryClient.setQueryData(KEY, 1);
    expect(n).toBeGreaterThan(0);
  });
  it('unsubscribed: a queued wake is not delivered', async () => {
    let n = 0;
    off = onListCacheChange(() => { n++; });
    queryClient.getQueryCache().build(queryClient, { queryKey: KEY });
    off();
    off = null;
    await tick();
    expect(n).toBe(0);
  });
});
