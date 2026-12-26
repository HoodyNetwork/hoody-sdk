// MutationDef.heldAny() lists every sender's held sends of the lock base (the hook's
// held() without its sender filter), read only.
import { QueryClientProvider } from '@tanstack/react-query';
import { act, cleanup, renderHook } from '@testing-library/react';
import type { ReactNode } from 'react';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import * as C from './changes';
import { CHANGE_STORE_KEY } from './change-store';
import { bump, setRealm } from './ctx';
import { defineMutation, queryClient } from './query';
import { defineRoute } from './routes';
import { boot, onFetch, R1, R2 } from './test/env';

const wrap = ({ children }: { children: ReactNode }) => <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>;
type Stored = { id: string; pending: boolean; meta?: { by?: string; page?: string; identity?: unknown } };
const route = defineRoute({ method: 'POST', path: '/heldany1/x', scope: 'realm', body: ['x'] });
const m = defineMutation<{ x: number }>(route, { input: (v) => ({ body: v }), lock: 'heldany1.l', lockKey: (v) => ({ x: v.x }), page: 'own' });

describe('heldAny() lists every sender\'s held sends, frees nothing', () => {
  beforeEach(() => { boot({ realm: R1 }); queryClient.clear(); onFetch((c) => (c.method === 'POST' ? { status: 502, body: {} } : { status: 200, body: { data: [] } })); });
  afterEach(() => { cleanup(); });
  it('another sender, no sender and its own: three rows, oldest first, HeldRow shape; the hook\'s held() keeps only its own', async () => {
    expect((await m.forPage('other').run({ x: 1 })).outcome).toBe('pending');
    expect((await m.run({ x: 2 })).outcome).toBe('pending');
    // the {x:2} send becomes a hold recording no sender (an older build's record)
    const list = JSON.parse(localStorage.getItem(CHANGE_STORE_KEY) || '[]') as Stored[];
    for (const r of list) if (r.meta && JSON.stringify(r.meta.identity) === '{"x":2}') { delete r.meta.by; delete r.meta.page; }
    localStorage.setItem(CHANGE_STORE_KEY, JSON.stringify(list));
    C.reloadChangesForTests();
    expect((await m.run({ x: 3 })).outcome).toBe('pending');
    const rows = m.heldAny();
    expect(rows.map((r) => r.identity)).toEqual([{ x: 1 }, { x: 2 }, { x: 3 }]);
    expect(rows.every((r) => Object.isFrozen(r) && Object.keys(r).sort().join() === 'account,at,by,hold,identity,key,target')).toBe(true);
    // Whose each one is, for the sender that reads: another page's, nobody's (no sender recorded), its own. Never an id.
    expect(rows.map((r) => r.by)).toEqual(['other', 'nobody', 'self']);
    // Read by the other page's sender: its own first, nobody's still nobody's, this definition's is another's.
    expect(m.forPage('other').heldAny().map((r) => r.by)).toEqual(['self', 'nobody', 'other']);
    // The readers that list one kind say so: nobodysHeld only nobody's, a hook's held() only its own.
    expect(C.nobodysHeld('heldany1.l').map((r) => [r.identity, r.by])).toEqual([[{ x: 2 }, 'nobody']]);
    expect(rows.every((r) => r.account === C.changeOwner() && typeof r.hold === 'string' && r.hold.length > 0)).toBe(true);
    expect(C.heldChanges('heldany1.l').map((h) => h.by === undefined)).toEqual([false, true, false]);
    // read only: nothing freed
    expect(C.heldChanges('heldany1.l')).toHaveLength(3);
    // the hook's held() stays sender-scoped
    const { result } = renderHook(() => m.use(), { wrapper: wrap });
    expect(result.current.held().map((r) => [r.identity, r.by])).toEqual([[{ x: 3 }, 'self']]);
    expect(m.forPage('other').heldAny().map((r) => r.identity)).toEqual([{ x: 1 }, { x: 2 }, { x: 3 }]);
  });
  // A change with no named lock (its base is its route's): no nobodysHeld(lock) reaches it, heldAny() does.
  const bare = defineMutation<{ x: number }>(defineRoute({ method: 'POST', path: '/heldany1/bare', scope: 'realm', body: ['x'] }), { input: (v) => ({ body: v }), lockKey: (v) => ({ x: v.x }), page: 'own' });
  const stored = (): Array<Stored & Record<string, unknown>> => JSON.parse(localStorage.getItem(CHANGE_STORE_KEY) || '[]') as Array<Stored & Record<string, unknown>>;
  const spins = async (): Promise<void> => { for (let i = 0; i < 20; i++) await new Promise((r) => setTimeout(r, 0)); };
  for (const [name, strip] of [
    ['its record names no sender', (r: Stored & Record<string, unknown>) => { delete r.meta!.by; delete r.meta!.page; }],
    ['an older build\'s record with no metadata, converted on load', (r: Stored & Record<string, unknown>) => { delete r.meta; delete r.fmt; }],
  ] as const) {
    it(`a nobody's hold on a route base (${name}): listed 'nobody', freed by the warned dismissHeld only`, async () => {
      const { result } = renderHook(() => bare.use(), { wrapper: wrap });
      await act(async () => { expect((await result.current.run({ x: 7 })).outcome).toBe('pending'); await spins(); });
      const list = stored();
      expect(list).toHaveLength(1);
      strip(list[0]!);
      localStorage.setItem(CHANGE_STORE_KEY, JSON.stringify(list));
      C.reloadChangesForTests();
      await act(async () => { await spins(); });
      // Not this sender's any more: the hook's own list is empty, heldAny() names it nobody's.
      expect(result.current.held()).toEqual([]);
      const rows = bare.heldAny();
      expect(rows.map((r) => r.by)).toEqual(['nobody']);
      const row = rows[0]!;
      // No proof and no unwarned call frees it: settleHeld answers false and it stays held.
      let freed = true;
      await act(async () => { freed = await result.current.settleHeld(row); await spins(); });
      expect(freed).toBe(false);
      expect(bare.heldAny().map((r) => r.hold)).toEqual([row.hold]);
      // Read under another account: the warned Dismiss frees nothing either.
      await act(async () => { freed = await result.current.dismissHeld({ hold: row.hold, account: row.account + 'x' }); await spins(); });
      expect(freed).toBe(false);
      expect(bare.heldAny()).toHaveLength(1);
      // The person's warned Dismiss frees it.
      await act(async () => { freed = await result.current.dismissHeld(row); await spins(); });
      expect(freed).toBe(true);
      expect(bare.heldAny()).toEqual([]);
      expect(stored()).toEqual([]);
    });
  }
  // An older build's sender ('q:<route id>#<n>', its load order) is adopted only as the one definition of that route and
  // base, on the page that owns it. One core cannot attribute (no such definition, or several) is nobody's: never
  // 'other' (no page could show or end it) and never 'self' for a page that did not send it.
  const twinRoute = defineRoute({ method: 'POST', path: '/heldany1/twin', scope: 'realm', body: ['x'] });
  const twinA = defineMutation<{ x: number }>(twinRoute, { input: (v) => ({ body: v }), lockKey: (v) => ({ x: v.x }), page: 'own' });
  const twinB = defineMutation<{ x: number }>(twinRoute, { input: (v) => ({ body: v }), lockKey: (v) => ({ x: v.x }), page: 'own' });
  for (const [name, def, legacy] of [
    ['no definition of the route it names', bare, 'q:POST /heldany1/gone#3'],
    ['several definitions of its route and base', twinA, `q:${twinRoute.id}#1`],
  ] as const) {
    it(`an older sender core cannot attribute (${name}): 'nobody' for every reader, freed by the warned dismissHeld only`, async () => {
      const { result } = renderHook(() => def.use(), { wrapper: wrap });
      await act(async () => { expect((await result.current.run({ x: 9 })).outcome).toBe('pending'); await spins(); });
      const list = stored();
      expect(list).toHaveLength(1);
      list[0]!.meta!.by = legacy;
      localStorage.setItem(CHANGE_STORE_KEY, JSON.stringify(list));
      C.reloadChangesForTests();
      await act(async () => { await spins(); });
      expect(result.current.held()).toEqual([]);
      const rows = def.heldAny();
      expect(rows.map((r) => r.by)).toEqual(['nobody']);
      // Every other reader of the base reads the same: another page's view, and the route's other definition.
      expect(def.forPage('elsewhere').heldAny().map((r) => r.by)).toEqual(['nobody']);
      if (def === twinA) expect(twinB.heldAny().map((r) => r.by)).toEqual(['nobody']);
      const row = rows[0]!;
      let freed = true;
      await act(async () => { freed = await result.current.settleHeld(row); await spins(); });
      expect(freed).toBe(false);
      expect(def.heldAny().map((r) => r.hold)).toEqual([row.hold]);
      await act(async () => { freed = await result.current.dismissHeld(row); await spins(); });
      expect(freed).toBe(true);
      expect(def.heldAny()).toEqual([]);
      expect(stored()).toEqual([]);
    });
  }
  it('an older sender of the one definition of its route and base is that definition\'s on its page: self there, another page\'s elsewhere', async () => {
    expect((await bare.run({ x: 11 })).outcome).toBe('pending');
    await spins();
    const list = stored();
    list[0]!.meta!.by = `q:${bare.route.id}#0`;
    localStorage.setItem(CHANGE_STORE_KEY, JSON.stringify(list));
    C.reloadChangesForTests();
    await spins();
    expect(bare.heldAny().map((r) => r.by)).toEqual(['self']);
    expect(bare.forPage('elsewhere').heldAny().map((r) => r.by)).toEqual(['other']);
  });
  it('a realm the reads do not read lists nothing; the realm read again lists them', async () => {
    expect((await m.forPage('other').run({ x: 1 })).outcome).toBe('pending');
    expect(m.heldAny()).toHaveLength(1);
    act(() => { setRealm(R2); bump('switch'); });
    expect(m.heldAny()).toEqual([]);
    act(() => { setRealm(R1); bump('switch'); });
    expect(m.heldAny().map((r) => r.identity)).toEqual([{ x: 1 }]);
  });
});
