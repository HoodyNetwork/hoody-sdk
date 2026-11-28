// Vitest: a mint whose answer was lost and that core's own read-back (right after the lost answer, no Check again
// pressed) proved made says so through the change (`proved`), so the key drawer warns that its one-time secret is lost.
// Core's lock is stood in for: its run answers pending with the read-back it started.
import { CoreQueryProvider, queryClient } from '@core';
import type * as Core from '@core';
import { boot, onFetch, settle } from '@core/test/env';
import { act, renderHook } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { registerTargets, useMintKey } from './data';

const lock = vi.hoisted(() => ({
  state: 'free' as 'free' | 'pending',
  proof: null as null | { resolve: (v: boolean) => void; promise: Promise<boolean> },
  // The holds core lists for the change (held()), and its read-back, are stood in for; `reads` records what each
  // read-back was asked for (the hold it was bound to).
  held: null as null | Array<{ identity: unknown; hold: string }>,
  read: null as null | ((only: unknown) => Promise<boolean>),
  reads: [] as unknown[],
}));

vi.mock('@core', async (orig) => {
  const core = await orig<typeof Core>();
  const useLockedChange: typeof core.useLockedChange = (...a) => {
    const real = core.useLockedChange(...a);
    return {
      ...real,
      state: lock.state,
      held: () => lock.held ?? real.held(),
      readBack: (only?: { hold: string }) => {
        if (!lock.read) return real.readBack(only);
        lock.reads.push(only);
        return lock.read(only);
      },
      run: async () => {
        lock.state = 'pending';
        let resolve!: (v: boolean) => void;
        const promise = new Promise<boolean>((r) => { resolve = r; });
        lock.proof = { resolve, promise };
        return { outcome: 'pending', proved: promise };
      },
    } as typeof real;
  };
  return { ...core, useLockedChange };
});

const R1 = 'aaaaaaaaaaaaaaaaaaaaaaa1';
const flush = async () => { for (let i = 0; i < 10; i++) await settle(); };

beforeEach(() => {
  boot({ realm: R1 });
  queryClient.clear();
  registerTargets([{ id: 'c1', project_id: 'p1', server_name: 'sv1' }]);
  onFetch(() => ({ status: 200, body: { data: {} } }));
  lock.state = 'free';
  lock.proof = null;
  lock.held = null;
  lock.read = null;
  lock.reads = [];
});

describe('a lost mint answer proved by core\'s own read-back', () => {
  it('reads as proved: the drawer can warn the secret is lost', async () => {
    const h = renderHook(() => useMintKey('L1'), { wrapper: CoreQueryProvider });
    await act(flush);
    await act(async () => { await h.result.current.run({ name: 'ci', allowlist: [], expiresAt: null, notes: '', knownKeyIds: [] } as never); });
    expect(h.result.current.outcome).toBe('pending');
    expect(h.result.current.proved).toBe(false);
    lock.state = 'free';
    await act(async () => { lock.proof!.resolve(true); await flush(); });
    expect(h.result.current.outcome).toBe('idle');
    expect(h.result.current.proved).toBe(true);
    // The next opening's reset clears it.
    act(() => { h.result.current.reset(); });
    expect(h.result.current.proved).toBe(false);
  });

  it('a read-back that proved nothing leaves it unproved and pending', async () => {
    const h = renderHook(() => useMintKey('L1'), { wrapper: CoreQueryProvider });
    await act(flush);
    await act(async () => { await h.result.current.run({ name: 'ci', allowlist: [], expiresAt: null, notes: '', knownKeyIds: [] } as never); });
    await act(async () => { lock.proof!.resolve(false); await flush(); });
    expect(h.result.current.outcome).toBe('pending');
    expect(h.result.current.proved).toBe(false);
  });
});

// Check again reads back the exact mint it shows (its hold token), and "proved" (the lost
// secret notice) follows only an applied verdict for that token: also when this mount never saw the send (a reload shows
// the hold from storage), and never from a lock that is merely free (dismissed or replaced while the read was out).
describe('Check again on a held mint is bound to that mint', () => {
  const vars = { name: 'ci', allowlist: [], expiresAt: null, notes: '', knownKeyIds: [] } as never;
  const h1 = { identity: { linkId: 'L1' }, hold: 'h1' };

  it('a persisted mint after a remount: the read is asked for that hold, and its proof says the secret is lost', async () => {
    lock.state = 'pending';
    lock.held = [h1];
    lock.read = async (only) => {
      // Core proved exactly that send and freed it.
      if ((only as { hold?: string } | undefined)?.hold !== 'h1') return false;
      lock.held = [];
      lock.state = 'free';
      return true;
    };
    // A fresh mount: this hook never ran the send, its own state is idle.
    const h = renderHook(() => useMintKey('L1'), { wrapper: CoreQueryProvider });
    await act(flush);
    expect(h.result.current.outcome).toBe('pending');
    expect(h.result.current.proved).toBe(false);
    let ok: boolean | undefined;
    await act(async () => { ok = await h.result.current.readBack(); await flush(); });
    expect(lock.reads).toEqual([{ hold: 'h1' }]);
    expect(ok).toBe(true);
    expect(h.result.current.outcome).toBe('idle');
    expect(h.result.current.proved).toBe(true);
  });

  it('a mint dismissed elsewhere while the read was out: free again, but nothing was proved (no lost-secret notice)', async () => {
    const h = renderHook(() => useMintKey('L1'), { wrapper: CoreQueryProvider });
    await act(flush);
    await act(async () => { await h.result.current.run(vars); });
    lock.held = [h1];
    lock.read = async (only) => {
      // Another tab's warned Stop tracking freed it during the read: a hold-bound read proves nothing; a bare one would
      // answer "nothing pending".
      lock.held = [];
      lock.state = 'free';
      return (only as { hold?: string } | undefined)?.hold === undefined;
    };
    h.rerender();
    expect(h.result.current.outcome).toBe('pending');
    let ok: boolean | undefined;
    await act(async () => { ok = await h.result.current.readBack(); await flush(); });
    expect(lock.reads).toEqual([{ hold: 'h1' }]);
    expect(ok).toBe(true);
    expect(h.result.current.outcome).toBe('idle');
    expect(h.result.current.proved).toBe(false);
  });

  it('a mint replaced by a newer send while the read was out: still held, nothing proved', async () => {
    lock.state = 'pending';
    lock.held = [h1];
    lock.read = async () => {
      lock.held = [{ identity: { linkId: 'L1' }, hold: 'h2' }];
      return false;
    };
    const h = renderHook(() => useMintKey('L1'), { wrapper: CoreQueryProvider });
    await act(flush);
    let ok: boolean | undefined;
    await act(async () => { ok = await h.result.current.readBack(); await flush(); });
    expect(lock.reads).toEqual([{ hold: 'h1' }]);
    expect(ok).toBe(false);
    expect(h.result.current.outcome).toBe('pending');
    expect(h.result.current.proved).toBe(false);
  });
});
