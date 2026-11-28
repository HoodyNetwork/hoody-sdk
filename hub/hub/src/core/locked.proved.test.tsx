// locked.proved.test.tsx: a pending answer carries the read-back core starts right after it (LockedResult.proved), so a
// page can say what a proof it did not ask for means (a lost one-time secret): true when that read proved the change,
// false when it did not: a read of exactly that send, so a dismissal of its hold while
// the read is out leaves it false too (nothing pending is no proof).
import { QueryClientProvider, useQuery } from '@tanstack/react-query';
import { act, cleanup, render } from '@testing-library/react';
import type { ReactNode } from 'react';
import { afterEach, describe, expect, it } from 'vitest';
import { api } from './api';
import { capture, snapshot } from './ctx';
import { useLockedChange, type LockedChange, type LockedResult } from './locked';
import { prefix, queryClient } from './query';
import { defineRoute } from './routes';
import { boot, onFetch, settle } from './test/env';

const list = defineRoute<{ data: string[] }>({ method: 'GET', path: '/computers', scope: 'realm' });
const rename = defineRoute<unknown, { name: string }>({ method: 'PATCH', path: '/computers/:id', scope: 'realm', body: ['name'] });
const wrap = ({ children }: { children: ReactNode }) => <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>;
async function flush(): Promise<void> { for (let i = 0; i < 20; i++) await settle(); }
const KEY = (): readonly unknown[] => [...prefix(snapshot()), 'test', 'list'];
const isList = (k: readonly unknown[]): boolean => k[4] === 'test' && k[5] === 'list';
const send = (v: { name: string }) => api(rename, { params: { id: 'c1' }, body: { name: v.name }, ctx: capture() });

function harness(): () => LockedChange<{ name: string }, unknown> {
  let last!: LockedChange<{ name: string }, unknown>;
  function Probe() {
    useQuery({ queryKey: KEY(), queryFn: () => api(list, { ctx: capture() }), retry: false });
    last = useLockedChange(send, [isList], 'test.proved', {
      lockKey: (v) => ({ name: v.name }),
      // 'applied' when the read lists the name; 'not_applied' when it lists the marker `!name` (the read proves it was not made).
      proves: (id, answers) => {
        const rows = (answers[0] || []).flatMap((d) => (d as { data?: string[] })?.data || []);
        const name = (id as { name: string }).name;
        return rows.includes(name) ? 'applied' : rows.includes('!' + name) ? 'not_applied' : undefined;
      },
    });
    return null;
  }
  render(<Probe />, { wrapper: wrap });
  return () => last;
}

afterEach(cleanup);

describe('LockedResult.proved', () => {
  it('a lost answer whose change the next read shows: proved resolves true and the lock is free', async () => {
    boot();
    queryClient.clear();
    let applied = false;
    onFetch((c) => {
      if (c.method === 'PATCH') { applied = true; return { status: 502, body: {} }; }
      return { status: 200, body: { data: applied ? ['a'] : [] } };
    });
    const cur = harness();
    await act(flush);
    let r!: LockedResult<unknown>;
    await act(async () => { r = await cur().run({ name: 'a' }); });
    expect(r.outcome).toBe('pending');
    expect(r.proved).toBeInstanceOf(Promise);
    let p: boolean | undefined;
    await act(async () => { p = await r.proved; await flush(); });
    expect(p).toBe(true);
    expect(cur().state).toBe('free');
    // `last` never carries the promise.
    expect(cur().last && 'proved' in cur().last!).toBe(false);
  });

  it('one the read does not show: proved resolves false and the lock stays held', async () => {
    boot();
    queryClient.clear();
    onFetch((c) => (c.method === 'PATCH' ? { status: 502, body: {} } : { status: 200, body: { data: [] } }));
    const cur = harness();
    await act(flush);
    let r!: LockedResult<unknown>;
    await act(async () => { r = await cur().run({ name: 'a' }); });
    let p: boolean | undefined;
    await act(async () => { p = await r.proved; await flush(); });
    expect(p).toBe(false);
    expect(cur().state).toBe('pending');
  });

  it('a read that proves the send was NOT made: the lock is released, and proved resolves false', async () => {
    boot();
    queryClient.clear();
    onFetch((c) => (c.method === 'PATCH' ? { status: 502, body: {} } : { status: 200, body: { data: ['!a'] } }));
    const cur = harness();
    await act(flush);
    let r!: LockedResult<unknown>;
    await act(async () => { r = await cur().run({ name: 'a' }); });
    expect(r.outcome).toBe('pending');
    let p: boolean | undefined;
    await act(async () => { p = await r.proved; await flush(); });
    // Nothing is pending any more, which is no proof that the change was made.
    expect(cur().state).toBe('free');
    expect(p).toBe(false);
  });

  it('a done answer carries none', async () => {
    boot();
    queryClient.clear();
    onFetch(() => ({ status: 200, body: { data: [] } }));
    const cur = harness();
    await act(flush);
    let r!: LockedResult<unknown>;
    await act(async () => { r = await cur().run({ name: 'a' }); });
    expect(r.outcome).toBe('done');
    expect(r.proved).toBeUndefined();
  });

  it('a hold dismissed while its read-back is out: proved resolves false', async () => {
    boot();
    queryClient.clear();
    let gate: ((r: { status: number; body: unknown }) => void) | null = null;
    let reads = 0;
    onFetch((c) => {
      if (c.method === 'PATCH') return { status: 502, body: {} };
      reads += 1;
      // The first read is the harness's own; the read-back's read is held open until the hold was dismissed.
      if (reads === 1) return { status: 200, body: { data: [] } };
      return new Promise((resolve) => { gate = resolve; });
    });
    const cur = harness();
    await act(flush);
    let r!: LockedResult<unknown>;
    await act(async () => { r = await cur().run({ name: 'a' }); await flush(); });
    expect(r.outcome).toBe('pending');
    await act(async () => { expect(await cur().dismiss()).toBe(true); await flush(); });
    let p: boolean | undefined;
    await act(async () => { gate?.({ status: 200, body: { data: [] } }); p = await r.proved; await flush(); });
    expect(p).toBe(false);
  });
});
