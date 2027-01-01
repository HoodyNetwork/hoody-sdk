// drawn: when the next read is made, and what it changes, is decided in the hook: time and effects run only there
// Vitest on the live overview: a script whose schedule hoody-exec does not list is "not running" only when a second read, made a
// while later, still lacks it: hoody-exec takes a schedule after it has answered the save or the move. Through TanStack's real
// QueryClient; only the data source is replaced, by a query function per read.
import { queryClient } from '@core';
// eslint-disable-next-line no-restricted-imports -- a test harness for the hook, not page code
import { QueryClientProvider, focusManager, useQuery } from '@tanstack/react-query';
import { act, renderHook } from '@app/testing';
import { createElement, type ReactNode } from 'react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { snapshot } from '@core/ctx';
import { prefix } from '@core/query';
import { boot, R1 } from '@core/test/env';

const A = 'default/1/a.ts', B = 'default/1/b.ts';
const world = vi.hoisted(() => ({ taken: [] as string[], reads: 0, changed: '10:00' }));

vi.mock('@core', async (orig) => {
  const real = await orig<Record<string, unknown>>();
  const answer = (key: string): unknown => {
    if (key === 'containers') return { data: { computers: [{ id: 'cA', name: 'atlas', status: 'running', realm_ids: [] }] } };
    if (key === 'list') return { exec: 1, whole: true, rows: ['a', 'b'].map((n) => ({ path: `default/1/${n}.ts`, magicComments: { schedule: '* * * * *' }, metadata: { modified: n === 'a' ? world.changed : '09:00' } })) };
    if (key === 'timers') { world.reads++; return { schedules: world.taken.map((scriptRel) => ({ scriptRel })) }; }
    return {};
  };
  return {
    ...real,
    fixtureModeActive: () => false,
    useRealms: () => ({ selected: 'all' }),
    useCurrentComputer: () => ({ project: { id: 'p1' }, container: { id: 'cA', server_name: 'sv' } }),
    coreSource: () => ({
      heldBy: () => undefined,
      useMutation: () => ({}),
      useQueries: (_key: string, asks: readonly unknown[]) => asks.map(() => ({ isPending: true, isError: false, status: 'pending', dataUpdatedAt: 0, errorUpdatedAt: 0 })),
      useQuery: (key: string, params: unknown, o?: { enabled?: boolean; refetchInterval?: number | false }) => useQuery({
        refetchInterval: o?.refetchInterval,
        queryKey: [...prefix(snapshot()), 'src', 'scripts', key, JSON.stringify(params ?? null), key === 'containers' ? null : ['p1', 'cA'], null],
        enabled: o?.enabled ?? true,
        retry: false,
        queryFn: () => Promise.resolve(answer(key)),
      }),
    }),
  };
});

import { useOverview } from './data';

const wrap = ({ children }: { children: ReactNode }) => createElement(QueryClientProvider, { client: queryClient }, children);
const pass = (ms: number) => act(async () => { await vi.advanceTimersByTimeAsync(ms); });
const said = (h: { result: { current: ReturnType<typeof useOverview> } }) => (h.result.current.items ?? []).filter((i) => i.lastRun === 'notRunning').map((i) => i.path);

beforeEach(() => { boot({ realm: R1 }); queryClient.clear(); world.reads = 0; world.changed = '10:00'; vi.useFakeTimers(); });
afterEach(() => { vi.useRealTimers(); focusManager.setFocused(undefined); });

it('says nothing at first, reads once more, and then names only the script still missing', async () => {
  world.taken = [];
  const hook = renderHook(() => useOverview(), { wrapper: wrap });
  await pass(500);
  expect(hook.result.current.items).toHaveLength(2);
  expect(world.reads).toBe(1);
  expect(said(hook)).toEqual([]);
  // hoody-exec has loaded b meanwhile.
  world.taken = [B];
  await pass(9000);
  expect(world.reads).toBe(2);
  expect(said(hook)).toEqual([A]);
  // The person corrects a: the page reads again at once, before hoody-exec has loaded it.
  world.changed = '10:05';
  await act(async () => { void queryClient.invalidateQueries(); await vi.advanceTimersByTimeAsync(500); });
  expect(world.reads).toBe(3);
  expect(said(hook)).toEqual([]);
  world.taken = [A, B];
  await pass(9000);
  expect(world.reads).toBe(4);
  expect(said(hook)).toEqual([]);
});

it('asks on while it says so: a program that has just started takes a schedule minutes later', async () => {
  world.taken = [B];
  const hook = renderHook(() => useOverview(), { wrapper: wrap });
  await pass(500);
  await pass(9000);
  expect(said(hook)).toEqual([A]);
  const before = world.reads;
  await pass(61_000);
  expect(world.reads).toBe(before + 2);
  expect(said(hook)).toEqual([A]);
  // Nobody looks: the query waits by itself (in the terminal Hub too, whose focus comes from its own host).
  focusManager.setFocused(false);
  await pass(120_000);
  expect(world.reads).toBe(before + 2);
  focusManager.setFocused(true);
  world.taken = [A, B];
  await pass(31_000);
  expect(said(hook)).toEqual([]);
  const after = world.reads;
  await pass(120_000);
  expect(world.reads).toBe(after);
});

it('with every schedule taken there is no second read', async () => {
  world.taken = [A, B];
  const hook = renderHook(() => useOverview(), { wrapper: wrap });
  await pass(60_000);
  expect(said(hook)).toEqual([]);
  expect(world.reads).toBe(1);
});
