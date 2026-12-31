// drawn: only two mounted observers exercise the cache on mount and the active refresh after invalidation.
import { CoreQueryProvider, coreSource, queryClient, type SourceTable } from '@core';
import { boot, calls, deferred, onFetch, settle } from '@core/test/env';
import { act, renderHook } from '@testing-library/react';
import { expect, it } from 'vitest';
import { mailTable } from './pages/mail/data';
import { storageTable } from './pages/files/storage/data';
import { computersTable } from './pages/computers/data';

const computer = { id: 'c1', project: 'p1', server: 'sv1' };

const cases: [string, SourceTable, unknown][] = [
  ['backends', storageTable, computer],
  ['mounts', storageTable, computer],
  ['held', storageTable, computer],
  ['servers', computersTable, undefined],
  ['subscriptions', computersTable, { offset: 0 }],
];

it.each(cases)('shares %s until a change invalidates it', async (key, table, params) => {
  boot();
  queryClient.clear();
  const gate = deferred();
  let reads = 0;
  onFetch(async (c) => {
    if (c.method === 'GET' && ++reads === 1) await gate.p;
    return { status: 200, body: {} };
  });
  const read = table.reads![key]!;
  // The same successful fixture change invalidates each display key in isolation.
  const source = coreSource('display', {
    reads: { [key]: { ...read, select: () => reads } },
    changes: { edit: { ...mailTable.changes!.accountSet!, reads: [key] } },
  });
  const mount = () => renderHook(() => source.useQuery<number, typeof params>(key, params), { wrapper: CoreQueryProvider });
  const first = mount();
  await act(() => settle());
  expect(first.result.current.isPending).toBe(true);
  expect(calls).toHaveLength(1);
  await act(async () => { gate.res(); await settle(); });
  expect(first.result.current.data).toBe(1);
  const second = mount();
  await act(() => settle());
  expect(second.result.current.data).toBe(1);
  expect(calls).toHaveLength(1);
  const change = renderHook(() => source.useMutation<unknown, { catchAll: boolean }>('edit'), { wrapper: CoreQueryProvider });
  await act(async () => {
    expect((await change.result.current.mutateAsync({ catchAll: true })).outcome).toBe('done');
    await settle();
  });
  expect(calls.map((c) => c.method)).toEqual(['GET', 'PATCH', 'GET']);
  expect(first.result.current.data).toBe(2);
  expect(second.result.current.data).toBe(2);
  expect(read.staleTime).toBe(5_000);
  change.unmount();
  second.unmount();
  first.unmount();
  const cached = queryClient.getQueryCache().getAll().find((q) => q.queryKey.includes(key));
  cached?.setState({ dataUpdatedAt: Date.now() - 5_001 });
  const later = mount();
  await act(() => settle());
  expect(later.result.current.data).toBe(3);
  expect(reads).toBe(3);
  later.unmount();
});
