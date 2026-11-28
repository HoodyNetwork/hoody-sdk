// locked.sending.test.tsx: useLockedChange sending() lists this lock's sends that are out now in the current scope, each
// by its recorded identity, so a page that shows parts of one change id apart (by identity) can tell whose send runs
// (`state` says running for any of them). Reads only; empty once the send answered.
import { QueryClientProvider } from '@tanstack/react-query';
import { act, cleanup, render } from '@testing-library/react';
import type { ReactNode } from 'react';
import { afterEach, describe, expect, it } from 'vitest';
import { api } from './api';
import * as C from './changes';
import { capture } from './ctx';
import { useLockedChange, type LockedChange } from './locked';
import { queryClient } from './query';
import { defineRoute } from './routes';
import { boot, onFetch, R1, R2, settle } from './test/env';

const rename = defineRoute<unknown, { name: string }>({ method: 'PATCH', path: '/computers/:id', scope: 'realm', body: ['name'] });
const wrap = ({ children }: { children: ReactNode }) => <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>;
async function flush(): Promise<void> { for (let i = 0; i < 20; i++) await settle(); }
type V = { id: string; name: string };
const send = (v: V) => api(rename, { params: { id: v.id }, body: { name: v.name }, ctx: capture() });

function harness(id: string, realm = false): () => LockedChange<V, unknown> {
  let last!: LockedChange<V, unknown>;
  function Probe() {
    last = useLockedChange(send, [], id, { ...(realm ? { realm: true } : {}), lockKey: (v) => ({ id: v.id }), identity: (v) => ({ kind: 'rename', id: v.id }) });
    return null;
  }
  render(<Probe />, { wrapper: wrap });
  return () => last;
}

afterEach(cleanup);

describe('useLockedChange sending()', () => {
  it('lists a send that is out by its recorded identity, for every mount of the id, and nothing once it answered', async () => {
    boot();
    queryClient.clear();
    let answer: ((r: { status: number; body: unknown }) => void) | null = null;
    onFetch((c) => (c.method === 'PATCH' ? new Promise((resolve) => { answer = resolve; }) : { status: 200, body: { data: [] } }));
    const a = harness('test.sending'), b = harness('test.sending'), other = harness('test.sending.other');
    await act(flush);
    expect(a().sending()).toEqual([]);
    let done: Promise<unknown> | undefined;
    await act(async () => { done = a().run({ id: 'c1', name: 'x' }); await flush(); });
    expect(a().state).toBe('running');
    expect(a().sending()).toEqual([{ identity: { kind: 'rename', id: 'c1' } }]);
    expect(b().sending()).toEqual([{ identity: { kind: 'rename', id: 'c1' } }]);
    expect(Object.isFrozen(a().sending()[0]!.identity)).toBe(true);
    // Another change id is another lock.
    expect(other().sending()).toEqual([]);
    await act(async () => { answer?.({ status: 200, body: {} }); await done; await flush(); });
    expect(a().sending()).toEqual([]);
    expect(a().state).toBe('free');
  });

  it('a realm lock lists only the sends out in the realm shown, never the same id\'s send out in another realm', async () => {
    boot({ realm: R1 });
    queryClient.clear();
    onFetch((c) => (c.method === 'PATCH' ? new Promise(() => undefined) : { status: 200, body: { data: [] } }));
    const a = harness('test.sending.realm', true);
    await act(flush);
    // The same change id with a send out in the other realm (as another tab showing that realm files it): the same
    // base, the other realm's scope.
    const base = 'l:test.sending.realm';
    void C.guarded(`${base}@${R2}`, 'd2', () => new Promise<{ outcome: 'done' }>(() => undefined), { base, target: null, realm: R2, identity: { kind: 'rename', id: 'c2' } });
    await act(flush);
    expect(C.busyOf(base).map((r) => r.identity)).toEqual([{ kind: 'rename', id: 'c2' }]);
    expect(a().sending(), 'a send out in another realm was listed').toEqual([]);
    await act(async () => { void a().run({ id: 'c1', name: 'x' }); await flush(); });
    expect(C.busyOf(base)).toHaveLength(2);
    expect(a().sending()).toEqual([{ identity: { kind: 'rename', id: 'c1' } }]);
  });
});
