// query.stale-invalidate.test.tsx: after a done change, the view shows an answer to a request sent after the change,
// never a first load that was already out before it: for a defineMutation and for a coreSource change alike
// (invalidateQueries alone joins such a first load). An imperative fetch() of the same read, with no view, is not
// cancelled by it: it still resolves with its own answer.
import { QueryClientProvider } from '@tanstack/react-query';
import { act, render } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { defineMutation, defineQuery, queryClient } from './query';
import { defineRoute } from './routes';
import { coreSource, type SourceMutation } from './source';
import { boot, calls, onFetch, R1, settle, type Reply } from './test/env';

const read = defineRoute<{ data?: { v?: number } }>({ method: 'GET', path: '/auth/tokens', scope: 'base' });
const change = defineRoute<{ ok?: number }, { name: string }>({ method: 'POST', path: '/auth/tokens/rename', scope: 'base', body: ['name'] });
const list = defineQuery(read, { select: (r) => r?.data?.v ?? null });
const rename = defineMutation(change, { input: (name: string) => ({ body: { name } }), reads: [list] });

describe('a first load out before a done change', () => {
  it('is cancelled: the view shows the answer of a read sent after the change', async () => {
    boot({ realm: R1 });
    queryClient.clear();
    let releaseOld: ((r: Reply) => void) | null = null;
    let v = 1;
    onFetch((c) => {
      if (c.method === 'POST') { v = 2; return { status: 200, body: { ok: 1 } }; }
      if (!releaseOld) return new Promise<Reply>((resolve) => { releaseOld = resolve; });
      return { status: 200, body: { data: { v } } };
    });
    let shown: unknown = 'none';
    let hook: ReturnType<typeof rename.use> | null = null;
    function Probe() { shown = list.use(undefined).data; hook = rename.use(); return null; }
    render(<QueryClientProvider client={queryClient}><Probe /></QueryClientProvider>);
    await act(async () => { await settle(); });
    expect(releaseOld).not.toBeNull();
    let res!: { outcome: string };
    await act(async () => {
      const p = hook!.run('x');
      await settle();
      // The old read answers while the change's invalidation runs.
      releaseOld!({ status: 200, body: { data: { v: 1 } } });
      res = (await p) as { outcome: string };
      await settle();
    });
    expect(res.outcome).toBe('done');
    expect(calls.filter((c) => c.method === 'GET').length).toBe(2);
    expect(shown).toBe(2);
  });
});

describe('an imperative fetch out with no view, during a done change', () => {
  it('is not cancelled: it resolves with its answer', async () => {
    boot({ realm: R1 });
    queryClient.clear();
    let releaseOld: ((r: Reply) => void) | null = null;
    onFetch((c) => {
      if (c.method === 'POST') return { status: 200, body: { ok: 1 } };
      return new Promise<Reply>((resolve) => { releaseOld = resolve; });
    });
    const got = list.fetch(undefined).then((v) => ({ v }), (e: unknown) => ({ e }));
    await settle();
    expect(releaseOld).not.toBeNull();
    const r = await rename.run('x');
    expect(r.outcome).toBe('done');
    releaseOld!({ status: 200, body: { data: { v: 7 } } });
    expect(await got).toEqual({ v: 7 });
  });
  it('its pre-change answer is not fresh: a view mounting after it landed (with a staleTime) reads again', async () => {
    boot({ realm: R1 });
    queryClient.clear();
    const slow = defineQuery(read, { select: (r) => r?.data?.v ?? null, staleTime: 30_000 });
    let releaseOld: ((r: Reply) => void) | null = null;
    let v = 1;
    onFetch((c) => {
      if (c.method === 'POST') { v = 2; return { status: 200, body: { ok: 1 } }; }
      if (!releaseOld) return new Promise<Reply>((resolve) => { releaseOld = resolve; });
      return { status: 200, body: { data: { v } } };
    });
    const got = slow.fetch(undefined);
    await settle();
    expect((await rename.run('x')).outcome).toBe('done');
    releaseOld!({ status: 200, body: { data: { v: 1 } } });
    expect(await got).toBe(1);
    await settle();
    let shown: unknown = 'none';
    function View() { shown = slow.use(undefined).data; return null; }
    render(<QueryClientProvider client={queryClient}><View /></QueryClientProvider>);
    await act(async () => { await settle(); await settle(); });
    expect(shown).toBe(2);
  });
  it('a view mounting while it is out joins it, then reads again once it lands', async () => {
    boot({ realm: R1 });
    queryClient.clear();
    let releaseOld: ((r: Reply) => void) | null = null;
    let v = 1;
    onFetch((c) => {
      if (c.method === 'POST') { v = 2; return { status: 200, body: { ok: 1 } }; }
      if (!releaseOld) return new Promise<Reply>((resolve) => { releaseOld = resolve; });
      return { status: 200, body: { data: { v } } };
    });
    const got = list.fetch(undefined);
    await settle();
    expect((await rename.run('x')).outcome).toBe('done');
    let shown: unknown = 'none';
    function View() { shown = list.use(undefined).data; return null; }
    render(<QueryClientProvider client={queryClient}><View /></QueryClientProvider>);
    await act(async () => { await settle(); });
    await act(async () => {
      releaseOld!({ status: 200, body: { data: { v: 1 } } });
      expect(await got).toBe(1);
      await settle();
      await settle();
    });
    expect(shown).toBe(2);
  });
});

describe('a coreSource change done while its read\'s first load is out', () => {
  it('shows the answer of a read sent after the change', async () => {
    boot({ realm: R1 });
    queryClient.clear();
    const item = defineRoute<{ data?: { v?: number } }>({ method: 'GET', path: '/auth/tokens/src-item', scope: 'base' });
    const edit = defineRoute<unknown, { name: string }>({ method: 'POST', path: '/auth/tokens/src-edit', scope: 'base', body: ['name'] });
    const src = coreSource('stale-src', {
      reads: { item: { route: item, select: (r: { data?: { v?: number } }) => r?.data?.v ?? null } },
      changes: { edit: { route: edit, input: (name: string) => ({ body: { name } }), reads: ['item'] } },
    } as never);
    let releaseOld: ((r: Reply) => void) | null = null;
    let v = 1;
    onFetch((c) => {
      if (c.method === 'POST') { v = 2; return { status: 200, body: {} }; }
      if (!releaseOld) return new Promise<Reply>((resolve) => { releaseOld = resolve; });
      return { status: 200, body: { data: { v } } };
    });
    let shown: unknown = 'none';
    let m: SourceMutation<unknown, string> | null = null;
    function Probe() { shown = src.useQuery<unknown>('item').data; m = src.useMutation<unknown, string>('edit'); return null; }
    render(<QueryClientProvider client={queryClient}><Probe /></QueryClientProvider>);
    await act(async () => { await settle(); });
    expect(releaseOld).not.toBeNull();
    let res!: { outcome: string };
    await act(async () => {
      const p = m!.mutateAsync('x');
      await settle();
      releaseOld!({ status: 200, body: { data: { v: 1 } } });
      res = (await p) as { outcome: string };
      await settle();
    });
    expect(res.outcome).toBe('done');
    expect(calls.filter((c) => c.method === 'GET').length).toBe(2);
    expect(shown).toBe(2);
  });
});
