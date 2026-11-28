// An explicitRealm change in flight (filed under the realm it names, here Global, while the top bar shows R1) runs in
// every hook of its definition on the current computer: a sibling mounted during the send, and the sender remounted,
// report running until the send settles, also while the press still awaits admission (another tab holds
// the store lock): busy reads the change's own scope, not only the shown realm's, from the press on.
import { QueryClientProvider } from '@tanstack/react-query';
import { act, cleanup, render } from '@testing-library/react';
import type { ReactNode } from 'react';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { defineMutation, defineQuery, queryClient, type MutationHook, type QueryDef } from './query';
import { defineRoute } from './routes';
import { coreSource, type SourceMutation } from './source';
import { boot, onFetch, R1, settle, type Reply } from './test/env';

type Vars = { realm: string; id: string };
const wrap = ({ children }: { children: ReactNode }) => <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>;
async function flush(): Promise<void> { for (let i = 0; i < 20; i++) await settle(); }
const G: Vars = { realm: 'global', id: 'm1' };
let release: ((r: Reply) => void) | null = null;
beforeEach(() => {
  boot({ realm: R1 });
  queryClient.clear();
  release = null;
  onFetch((c) => (c.method === 'GET' ? { status: 200, body: { on: false } } : new Promise<Reply>((resolve) => { release = resolve; })));
});
afterEach(() => { cleanup(); });
const on = (): undefined => undefined;

let n = 0;
describe('defineMutation explicitRealm: running while its send is out', () => {
  function hookDef() {
    const id = ++n;
    const status = defineRoute<{ on: boolean }>({ method: 'GET', path: `/ownbusy/${id}/status`, scope: 'agent', realm: 'realm' });
    const flip = defineRoute<unknown, { on: boolean }>({ method: 'POST', path: `/ownbusy/${id}/flip`, scope: 'agent', realm: 'realm', body: ['on'], idem: true });
    const read = defineQuery<{ on: boolean }, { on: boolean }, { realm: string }>(status, { input: (p) => ({ realm: p.realm }) });
    const m = defineMutation<Vars>(flip, { input: (v: Vars) => ({ realm: v.realm, body: { on: true } }), lockKey: (v: Vars) => ({ realm: v.realm, id: v.id }), reads: [read], proves: on, lock: `ownbusy.q${id}`, explicitRealm: true } as never);
    return { read, m: m as ReturnType<typeof defineMutation<Vars>> };
  }
  function mountHook(read: QueryDef<{ realm: string }, { on: boolean }>, m: ReturnType<typeof hookDef>['m']): () => MutationHook<Vars, unknown> {
    let last!: MutationHook<Vars, unknown>;
    function Probe() { read.use({ realm: 'global' }); last = m.use(); return null; }
    render(<Probe />, { wrapper: wrap });
    return () => last;
  }
  it('a sibling hook mounted during the send reports running until it settles', async () => {
    const { read, m } = hookDef();
    const first = mountHook(read, m);
    let p!: Promise<unknown>;
    await act(async () => { await flush(); p = first().run(G); await flush(); });
    expect(release).not.toBeNull();
    const second = mountHook(read, m);
    await act(async () => { await flush(); });
    expect(second().running).toBe(true);
    await act(async () => { release!({ status: 200, body: {} }); await p; await flush(); });
    expect(second().running).toBe(false);
  });
  it('while its admission is awaited, a sibling mounted while another tab holds the store lock reports running from the press to settlement', async () => {
    const { read, m } = hookDef();
    const first = mountHook(read, m);
    let open!: () => void;
    const gate = new Promise<void>((r) => { open = r; });
    void navigator.locks.request('hub_changes', () => gate); // another tab holds the store lock
    let p!: Promise<unknown>;
    await act(async () => { await flush(); p = first().run(G); await flush(); });
    expect(release).toBeNull(); // nothing sent yet: admission is waiting
    const second = mountHook(read, m);
    await act(async () => { await flush(); });
    expect(second().running).toBe(true);
    await act(async () => { open(); await flush(); });
    expect(release).not.toBeNull();
    expect(second().running).toBe(true);
    await act(async () => { release!({ status: 200, body: {} }); await p; await flush(); });
    expect(second().running).toBe(false);
  });
});

describe('coreSource explicitRealm: running while its send is out', () => {
  function sourceDef() {
    const id = ++n;
    const item = defineRoute<{ on: boolean }>({ method: 'GET', path: `/ownbusy/${id}/item`, scope: 'agent', realm: 'realm' });
    const edit = defineRoute<unknown>({ method: 'PATCH', path: `/ownbusy/${id}/item`, scope: 'agent', realm: 'realm', body: ['on'], idem: true });
    return coreSource(`ownbusy-src-${id}`, {
      reads: { item: { route: item, input: (p: { realm: string }) => ({ realm: p.realm }) } },
      changes: { edit: { route: edit, lock: `ownbusy.s${id}`, input: (v: Vars) => ({ realm: v.realm, body: { on: true } }), lockKey: (v: Vars) => ({ realm: v.realm, id: v.id }), reads: ['item'], proves: on, explicitRealm: true } },
    } as never);
  }
  function mountSource(src: ReturnType<typeof sourceDef>): () => SourceMutation<unknown, Vars> {
    let last!: SourceMutation<unknown, Vars>;
    function Probe() { src.useQuery('item', { realm: 'global' }); last = src.useMutation<unknown, Vars>('edit'); return null; }
    render(<Probe />, { wrapper: wrap });
    return () => last;
  }
  it('a sibling hook mounted during the send reports running until it settles', async () => {
    const src = sourceDef();
    const first = mountSource(src);
    let p!: Promise<unknown>;
    await act(async () => { await flush(); p = first().mutateAsync(G); await flush(); });
    expect(release).not.toBeNull();
    const second = mountSource(src);
    await act(async () => { await flush(); });
    expect(second().isPending).toBe(true);
    await act(async () => { release!({ status: 200, body: {} }); await p; await flush(); });
    expect(second().isPending).toBe(false);
  });
});
