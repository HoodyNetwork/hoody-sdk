// Vitest: auto-renew holds lock their own rows only, through the real core (no mocked hook). Two rows' changes lose
// their answers; a fresh read that shows A's sent value proves A alone: A is no longer held (its switch and menu can be
// used), B stays held.
// eslint-disable-next-line no-restricted-imports -- a test harness for the hook, not page code
import { QueryClientProvider } from '@tanstack/react-query';
import { act, render } from '@testing-library/react';
import type { ReactNode } from 'react';
import { describe, expect, it } from 'vitest';
import { queryClient } from '@core/query';
import { boot, onFetch, settle } from '@core/test/env';
import { heldRowsOf, useAutoRenew, useSubs } from './data';

const wrap = ({ children }: { children: ReactNode }) => <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>;
const flush = async (): Promise<void> => {
  for (let i = 0; i < 20; i++) await settle();
};
const A = '6500000000000000000000a1';
const B = '6500000000000000000000b2';
const sub = (id: string, auto_renew: boolean) => ({ id, state: 'active', plan_id: 'v1', plan: { title: 'Plus' }, server_name: 'srv', paid_through: '2026-12-01T00:00:00Z', created_at: '2026-01-01T00:00:00Z', auto_renew });

describe('auto-renew: a row is locked by its own holds', () => {
  it('heldRowsOf: the rows named; a hold naming none, or pending with none listed, locks every row', () => {
    expect([...heldRowsOf([{ identity: { id: A }, hold: 'h1' }], true).ids]).toEqual([A]);
    expect(heldRowsOf([{ identity: { id: A }, hold: 'h1' }], true).all).toBe(false);
    expect(heldRowsOf([{ identity: {}, hold: 'h1' }], true).all).toBe(true);
    expect(heldRowsOf([], true).all).toBe(true);
    expect(heldRowsOf([], false).all).toBe(false);
    expect(heldRowsOf([{ identity: { id: A }, hold: '' }], false).ids.size).toBe(0);
  });

  it('two real holds, a read proving A only: A is free, B stays held', async () => {
    boot();
    queryClient.clear();
    const world = { a: false, b: false };
    onFetch((c) => {
      if (c.method !== 'GET') return { status: 502, body: {} };
      if (c.url.includes('/subserver-subscriptions')) return { status: 200, body: { data: [sub(A, world.a), sub(B, world.b)], total: 2 } };
      return { status: 404, body: {} };
    });
    let renew!: ReturnType<typeof useAutoRenew>;
    function Probe() {
      renew = useAutoRenew();
      useSubs();
      return null;
    }
    render(<Probe />, { wrapper: wrap });
    await act(flush);
    await act(async () => {
      expect((await renew.run({ id: A, auto_renew: true })).outcome).toBe('pending');
      await flush();
    });
    await act(async () => {
      expect((await renew.run({ id: B, auto_renew: true })).outcome).toBe('pending');
      await flush();
    });
    expect(renew.rowHeld(A)).toBe(true);
    expect(renew.rowHeld(B)).toBe(true);
    // A's PUT landed; B's did not (yet).
    world.a = true;
    let ok = false;
    await act(async () => {
      ok = await renew.readBackRow(A);
      await flush();
    });
    expect(ok).toBe(true);
    expect(renew.rowHeld(A)).toBe(false);
    expect(renew.rowHeld(B)).toBe(true);
    expect(renew.pending).toBe(true);
  });
});
