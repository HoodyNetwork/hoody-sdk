// Vitest on the live Test send: a request that may have gone through is held for the script that sent it.
// Another script on the same computer and folder never shows (or inherits) it, and the warned Dismiss frees that one hold
// in core itself, so nothing brings it back (an in-memory generation did, after a reload).
import { act, renderHook } from '@testing-library/react';
import { beforeEach, describe, expect, it } from 'vitest';
import { heldChanges } from '@core';
import { setTarget } from '@core/ctx';
import { boot, calls, onFetch, R1, settle, TARGET } from '@core/test/env';
import { RUN_LOCK, runHeldFor, useRunTest } from './data';

const A = { path: 'default/1/alpha-run.ts', route: '/alpha-run' };
const B = { path: 'default/1/beta-run.ts', route: '/beta-run' };
const flush = async () => { for (let i = 0; i < 20; i++) await settle(); };

beforeEach(() => {
  boot({ realm: R1 });
  setTarget(TARGET);
});

describe('a held test request belongs to its script', () => {
  it('B does not show A\'s hold; A\'s Dismiss frees it in core', async () => {
    onFetch((c) => (/alpha-run/.test(c.url) ? { network: true, status: 0 } : { status: 200, body: { data: {} } }));
    const a = renderHook(() => useRunTest('c1', 1, A));
    let out: { outcome: string } | undefined;
    await act(async () => { out = (await a.result.current.mutateAsync({ compId: 'c1', exec: 1, path: A.path, method: 'GET', route: '/alpha-run', body: '' })) as never; await flush(); });
    expect(out?.outcome).toBe('pending');
    expect(a.result.current.held).toMatchObject({ compId: 'c1', method: 'GET', route: '/alpha-run' });

    const b = renderHook(() => useRunTest('c1', 1, B));
    expect(b.result.current.held).toBeNull();

    const shown = a.result.current.held!;
    let freed = false;
    await act(async () => { freed = await a.result.current.dismiss(shown); await flush(); });
    expect(freed).toBe(true);
    expect(heldChanges(RUN_LOCK)).toHaveLength(0);
    a.rerender();
    expect(a.result.current.held).toBeNull();
    // A hold already freed (or replaced) frees nothing more.
    let again = true;
    await act(async () => { again = await a.result.current.dismiss(shown); });
    expect(again).toBe(false);
    expect(calls.filter((c) => /alpha-run/.test(c.url))).toHaveLength(1);
  });
});

describe('another script\'s hold of the request the form shows', () => {
  it('B\'s form asks for the request A holds: B shows that hold (core refuses B\'s send by the same key) and its Dismiss frees it', async () => {
    onFetch((c) => (/shared-run/.test(c.url) ? { network: true, status: 0 } : { status: 200, body: { data: {} } }));
    const a = renderHook(() => useRunTest('c1', 1, A));
    await act(async () => { await a.result.current.mutateAsync({ compId: 'c1', exec: 1, path: A.path, method: 'GET', route: '/shared-run', body: '' }); await flush(); });
    expect(heldChanges(RUN_LOCK)).toHaveLength(1);

    // Without that request in its form, B shows nothing of A's.
    expect(renderHook(() => useRunTest('c1', 1, B)).result.current.held).toBeNull();
    const b = renderHook(() => useRunTest('c1', 1, B, { method: 'GET', route: '/shared-run' }));
    expect(b.result.current.held).toMatchObject({ compId: 'c1', method: 'GET', route: '/shared-run' });
    // The same send from B is refused while it is held: nothing goes out.
    let refused: { outcome: string; code?: string } | undefined;
    await act(async () => { refused = (await b.result.current.mutateAsync({ compId: 'c1', exec: 1, path: B.path, method: 'GET', route: '/shared-run', body: '' })) as never; await flush(); });
    expect(refused?.outcome).not.toBe('done');
    expect(calls.filter((c) => /shared-run/.test(c.url))).toHaveLength(1);

    let freed = false;
    await act(async () => { freed = await b.result.current.dismiss(b.result.current.held!); await flush(); });
    expect(freed).toBe(true);
    expect(heldChanges(RUN_LOCK)).toHaveLength(0);
  });
});

describe('runHeldFor', () => {
  const row = (identity: unknown, hold = 'h1') => ({ identity, hold });
  it('matches the sending script; a hold recorded with no script matches by the script\'s own address', () => {
    expect(runHeldFor([row({ compId: 'c1', method: 'GET', route: '/alpha-run', path: A.path })], 'c1', 1, B)).toBeNull();
    expect(runHeldFor([row({ compId: 'c1', method: 'GET', route: '/alpha-run', path: A.path })], 'c1', 1, A)).toMatchObject({ route: '/alpha-run', hold: 'h1' });
    expect(runHeldFor([row({ compId: 'c1', method: 'GET', route: '/alpha-run', gen: 0 })], 'c1', 1, B)).toBeNull();
    expect(runHeldFor([row({ compId: 'c1', method: 'GET', route: '/alpha-run', gen: 0 })], 'c1', 1, A)).toMatchObject({ route: '/alpha-run' });
    expect(runHeldFor([row({ compId: 'c1', exec: 2, method: 'GET', route: '/alpha-run', path: A.path })], 'c1', 1, A)).toBeNull();
    expect(runHeldFor([row({ compId: 'c2', method: 'GET', route: '/alpha-run', path: A.path })], 'c1', 1, A)).toBeNull();
  });
  it('a hold of the asked request from another script shows; the script\'s own hold comes first', () => {
    const other = row({ compId: 'c1', method: 'POST', route: '/orders', path: A.path }, 'hA');
    const own = row({ compId: 'c1', method: 'GET', route: '/beta-run', path: B.path }, 'hB');
    expect(runHeldFor([other], 'c1', 1, B, { method: 'POST', route: '/orders?x=1' })).toMatchObject({ hold: 'hA', route: '/orders' });
    expect(runHeldFor([other], 'c1', 1, B, { method: 'GET', route: '/orders' })).toBeNull();
    expect(runHeldFor([other, own], 'c1', 1, B, { method: 'POST', route: '/orders' })).toMatchObject({ hold: 'hB' });
  });
});
