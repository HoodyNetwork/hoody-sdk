// Vitest: a late stop from an older reservations walk never un-stops the current one. Refresh while a slow poll cycle
// is out, the new walk's poll is refused (pollStops) and stops; then the old cycle is refused too, late. A Load more on
// the new walk afterwards arms no poll cycle: the current walk stays stopped.
// eslint-disable-next-line no-restricted-imports -- a test harness for the hook, not page code
import { QueryClientProvider } from '@tanstack/react-query';
import { act, render } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type * as Core from '@core';
import { queryClient } from '@core/query';
import { boot, settle } from '@core/test/env';
import { useReservations } from './data';

const STOP = new Error('stop');
const fx = vi.hoisted(() => ({
  polls: [] as { resolve: () => void; reject: (e: unknown) => void }[],
}));
vi.mock('@core', async (orig) => {
  const real = await orig<typeof Core>();
  const c = real.commerce;
  const walk = () => ({ rows: [{ id: 'r-1', state: 'pending', days: 30, created_at: new Date().toISOString(), offer_snapshot: {} }], total: 2, more: true, restart: false });
  return {
    ...real,
    commerce: {
      ...c,
      RES: { ...c.RES, intervalMs: 20 },
      walkReservations: (_ctx: unknown, w?: unknown) => Promise.resolve(w ?? walk()),
      resPendingCount: () => 1,
      pollStops: (e: unknown) => e === STOP,
      pollReservations: () =>
        new Promise<void>((resolve, reject) => {
          fx.polls.push({ resolve, reject });
        }),
    },
  };
});

const flush = async (): Promise<void> => {
  for (let i = 0; i < 30; i++) await settle();
};
const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));
/** Real time passes outside any other act: React flushes an act's updates (and so arms an effect's timer) only when that
 *  act ends, so a cycle armed by a change is waited for in an act of its own. */
const idle = (ms: number) =>
  act(async () => {
    await wait(ms);
    await flush();
  });
const hook: { r: ReturnType<typeof useReservations> | null } = { r: null };
function Probe() {
  hook.r = useReservations();
  return null;
}

beforeEach(() => {
  boot();
  queryClient.clear();
  fx.polls.length = 0;
});
afterEach(() => {
  hook.r = null;
});

describe('reservations poll: a late stop of an older walk', () => {
  it('Refresh during a slow cycle, both refused: a Load more afterwards still arms no cycle', async () => {
    render(
      <QueryClientProvider client={queryClient}>
        <Probe />
      </QueryClientProvider>,
    );
    await act(flush);
    // Walk 1's cycle is out (slow).
    await idle(80);
    expect(fx.polls).toHaveLength(1);
    // Refresh: walk 2 starts and its own cycle goes out.
    await act(async () => {
      await hook.r!.refetch();
      await flush();
    });
    await idle(80);
    expect(fx.polls).toHaveLength(2);
    // Walk 2's cycle is refused (a ban): walk 2 stops. Then walk 1's cycle is refused too, late.
    await act(async () => {
      fx.polls[1]!.reject(STOP);
      await flush();
      fx.polls[0]!.reject(STOP);
      await flush();
    });
    await idle(80);
    expect(fx.polls).toHaveLength(2);
    // A Load more on walk 2 lands: no new cycle, however long the view stays open.
    await act(async () => {
      hook.r!.more();
      await flush();
    });
    await idle(200);
    expect(hook.r!.loadingMore).toBe(false);
    expect(fx.polls).toHaveLength(2);
  });
});
