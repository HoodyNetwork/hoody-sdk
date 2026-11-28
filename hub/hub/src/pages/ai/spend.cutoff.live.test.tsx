// Live mode: Spending's refresh takes a new cutoff. A seven-day view left open for two days and then refreshed asks
// from now minus seven days, never from the cutoff it was opened with, and the awaited refresh
// settles with that read.
// eslint-disable-next-line no-restricted-imports -- a test harness for the page's hooks, not page code
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, renderHook } from '@testing-library/react';
import type { ReactNode } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type * as CoreModule from '@core';

const io = vi.hoisted(() => ({ since: [] as Array<unknown> }));

vi.mock('@core', async (importOriginal) => {
  const actual = await importOriginal<typeof CoreModule>();
  const { useQuery } = await import('@tanstack/react-query');
  return {
    ...actual,
    useCurrentComputer: () => ({ container: { id: 'c1' } }),
    coreSource: (name: string) => ({
      useQuery: (key: string, input?: unknown, opts?: object) =>
        useQuery({
          queryKey: [name, key, input ?? null],
          queryFn: () => {
            if (key === 'spend') io.since.push(input ?? null);
            // The answer names the cutoff it was asked with, so a refresh's own result is told from the old one.
            return Promise.resolve({ since: input ?? null });
          },
          retry: false,
          ...opts,
        }),
      useMutation: () => ({}),
    }),
  };
});
vi.mock('./coreApi', () => ({ coreApi: () => ({}) }));

await import('@core');
vi.stubGlobal('__HUB_FIXTURES__', false);
const { useSpend } = await import('./data');
const { since } = await import('./logic');
vi.unstubAllGlobals();

function wrapper() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return ({ children }: { children: ReactNode }) => <QueryClientProvider client={client}>{children}</QueryClientProvider>;
}
const flush = () => act(async () => { await new Promise((r) => setTimeout(r, 20)); });

afterEach(() => vi.useRealTimers());

describe('Spending refresh (live)', () => {
  it('a refresh after two days asks from the current seven-day cutoff', async () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    const t0 = Date.UTC(2026, 10, 1, 12);
    vi.setSystemTime(t0);
    io.since = [];
    const r = renderHook(() => useSpend('d7'), { wrapper: wrapper() });
    await flush();
    expect(io.since).toEqual([since('d7', t0)]);
    const t1 = t0 + 2 * 86_400_000;
    vi.setSystemTime(t1);
    // Asked inside act, awaited after it: the read under the new cutoff renders as the act ends.
    let asked!: Promise<unknown>;
    act(() => { asked = r.result.current.refetch(); });
    await flush();
    const got = await asked;
    expect(io.since.at(-1)).toBe(since('d7', t1));
    expect(io.since.at(-1)).toBe(Math.floor(t1 / 1000) - 7 * 86_400);
    // The awaited refresh settles with the read under the new cutoff, never the earlier answer.
    expect((got as { data?: unknown }).data).toEqual({ since: since('d7', t1) });
    expect(r.result.current.data).toEqual({ since: since('d7', t1) });
  });

  it('back to a period refreshed earlier in this mount: its cutoff is taken anew, never the refresh\'s (d7 refreshed, d30, d7)', async () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    const t0 = Date.UTC(2026, 10, 1, 12);
    vi.setSystemTime(t0);
    io.since = [];
    const r = renderHook(({ p }) => useSpend(p), { wrapper: wrapper(), initialProps: { p: 'd7' } });
    await flush();
    const t1 = t0 + 86_400_000;
    vi.setSystemTime(t1);
    let asked!: Promise<unknown>;
    act(() => { asked = r.result.current.refetch(); });
    await flush();
    await asked;
    expect(io.since.at(-1)).toBe(since('d7', t1));
    r.rerender({ p: 'd30' });
    await flush();
    expect(io.since.at(-1)).toBe(since('d30', t1));
    const t2 = t1 + 2 * 86_400_000;
    vi.setSystemTime(t2);
    r.rerender({ p: 'd7' });
    await flush();
    expect(io.since.at(-1), 'the seven days before now, not before the refresh two days ago').toBe(since('d7', t2));
    expect(r.result.current.data).toEqual({ since: since('d7', t2) });
  });

  it('a refresh still waiting when another period is chosen settles (with the read shown), never kept forever', async () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    const t0 = Date.UTC(2026, 10, 1, 12);
    vi.setSystemTime(t0);
    io.since = [];
    const r = renderHook(({ p }) => useSpend(p), { wrapper: wrapper(), initialProps: { p: 'd7' } });
    await flush();
    vi.setSystemTime(t0 + 86_400_000);
    let settled = false;
    // The period changes in the same act, before the refresh's read under its new cutoff can answer.
    act(() => { void r.result.current.refetch().then(() => { settled = true; }); r.rerender({ p: 'd30' }); });
    await flush();
    expect(settled).toBe(true);
  });

  it('a refresh within the same second rereads the same cutoff; all time has none', async () => {
    io.since = [];
    const r = renderHook(() => useSpend('all'), { wrapper: wrapper() });
    await flush();
    await act(async () => { await r.result.current.refetch(); });
    await flush();
    expect(io.since).toEqual([null, null]);
  });
});
