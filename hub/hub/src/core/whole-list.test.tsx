// whole-list.test.tsx: a list answered in pages is read to its end in one read behind the caller's first page. It says "whole"
// only when every entry is in: a cap, a list that keeps moving and a failed page are all said, and can be read again.
import { QueryClientProvider } from '@tanstack/react-query';
import { act, renderHook, waitFor } from '@testing-library/react';
import type { ReactNode } from 'react';
import { beforeEach, describe, expect, it } from 'vitest';
import { bump, resetCore, setRealm } from './ctx';
import { queryClient } from './query';
import { probeRoute as route } from './realm';
import { answers, reply, startFixtureMode, type FixtureAnswer } from './transport';
import { defineWholeList, WHOLE_PAGES_MAX } from './whole-list';

interface Row { id: string }
const rowsOf = (raw: unknown): Row[] => {
  const rows = (raw as { data?: { projects?: Row[] } }).data?.projects;
  if (!Array.isArray(rows)) throw new Error('no rows');
  return rows;
};
const list = defineWholeList<Row>({ name: 'test', route, input: (page) => ({ query: { page, limit: 100 } }), rows: rowsOf });
const small = defineWholeList<Row>({ name: 'test.small', route, input: (page) => ({ query: { page, limit: 100 } }), rows: rowsOf, max: 2 });

const row = (i: number): Row => ({ id: `p${i}` });
const upTo = (n: number) => Array.from({ length: n }, (_, i) => row(i));
const wrap = ({ children }: { children: ReactNode }) => <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>;

/** Serves `all()` 100 a page; `answer` may take a page's answer over. Returns the pages asked for. */
function serve(all: () => readonly Row[], answer?: (page: number) => FixtureAnswer | Promise<FixtureAnswer | undefined> | undefined): number[] {
  const asked: number[] = [];
  resetCore();
  startFixtureMode([reply(route, async (req) => {
    const page = Number(req.query.page ?? 1);
    asked.push(page);
    const own = await answer?.(page);
    if (own) return own;
    const rows = all();
    return answers.ok({ data: { projects: rows.slice((page - 1) * 100, page * 100), pagination: { total: rows.length, page, limit: 100, totalPages: Math.ceil(rows.length / 100) } } });
  })], { realm: 'all' });
  queryClient.clear();
  return asked;
}
beforeEach(() => { bump('test-boot'); });

describe('a whole list', () => {
  it('250 entries behind the first page: the page shows at once, the others follow in one step, and nothing is missing', async () => {
    let answer = () => {};
    const held = new Promise<void>((res) => { answer = res; });
    const asked = serve(() => upTo(250), async (page) => { if (page === 3) await held; return undefined; });
    const first = upTo(100);
    const q = renderHook(() => list.use({ first }), { wrapper: wrap });
    expect(q.result.current.rows).toHaveLength(100);
    expect(q.result.current).toMatchObject({ state: 'reading', more: { state: 'loading' } });
    await waitFor(() => expect(asked).toEqual([1, 2, 3]));
    expect(q.result.current.rows).toHaveLength(100);
    answer();
    await waitFor(() => expect(q.result.current.state).toBe('whole'));
    expect(q.result.current.rows?.map((r) => r.id)).toEqual(upTo(250).map((r) => r.id));
    expect(q.result.current.more).toBeUndefined();
  });

  it('a first page that is not full is the whole list: nothing is read', async () => {
    const asked = serve(() => upTo(40));
    const first = upTo(40);
    const q = renderHook(() => list.use({ first }), { wrapper: wrap });
    expect(q.result.current).toMatchObject({ state: 'whole', more: undefined });
    expect(q.result.current.rows).toHaveLength(40);
    await act(async () => { await new Promise((r) => { setTimeout(r, 50); }); });
    expect(asked).toEqual([]);
  });

  it('waits for the first page of a caller that has one, and reads nothing while it is not enabled', async () => {
    const asked = serve(() => upTo(150));
    const q = renderHook((p: { first: Row[] | undefined; enabled: boolean }) => list.use(p), { wrapper: wrap, initialProps: { first: undefined as Row[] | undefined, enabled: true } });
    expect(q.result.current.rows).toBeUndefined();
    const first = upTo(100);
    q.rerender({ first, enabled: false });
    await act(async () => { await new Promise((r) => { setTimeout(r, 50); }); });
    expect(asked).toEqual([]);
    expect(q.result.current.rows).toHaveLength(100);
    expect(q.result.current.more).toBeUndefined();
    q.rerender({ first, enabled: true });
    await waitFor(() => expect(q.result.current.rows).toHaveLength(150));
  });

  it('without a first page of its own the caller gets every entry, and none before', async () => {
    serve(() => upTo(150));
    const q = renderHook(() => list.use(), { wrapper: wrap });
    expect(q.result.current.rows).toBeUndefined();
    await waitFor(() => expect(q.result.current.state).toBe('whole'));
    expect(q.result.current.rows).toHaveLength(150);
  });

  it('a list longer than the most pages: the part read, said to be a part, with no error', async () => {
    const asked = serve(() => upTo(350));
    const first = upTo(100);
    const q = renderHook(() => small.use({ first }), { wrapper: wrap });
    await waitFor(() => expect(q.result.current.state).toBe('part'));
    expect(q.result.current.rows).toHaveLength(200);
    expect(q.result.current.more).toEqual({ state: 'missing' });
    expect(asked).toEqual([1, 2]);
    expect(WHOLE_PAGES_MAX).toBe(20);
  });

  it('an entry removed while the pages are read pushes another one past the reader: the list is read once more', async () => {
    let gone = false;
    const asked = serve(() => (gone ? upTo(250).slice(1) : upTo(250)), (page) => { if (page === 2) gone = true; return undefined; });
    const q = renderHook(() => list.use(), { wrapper: wrap });
    await waitFor(() => expect(q.result.current.state).toBe('whole'));
    expect(asked).toEqual([1, 2, 3, 1, 2, 3]);
    expect(q.result.current.rows?.map((r) => r.id)).toEqual(upTo(250).slice(1).map((r) => r.id));
  });

  it('a list that moves on every read is never called whole', async () => {
    let n = 0;
    const asked = serve(() => upTo(250).slice(n), (page) => { if (page === 2) n += 1; return undefined; });
    const q = renderHook(() => list.use(), { wrapper: wrap });
    await waitFor(() => expect(q.result.current.state).toBe('part'));
    expect(asked).toEqual([1, 2, 3, 1, 2, 3]);
  });

  it.each([
    ['is refused', () => answers.refused(500, 'SERVER_ERROR')],
    ['is not a list', () => answers.ok({ data: {} })],
  ] as const)('a page that %s: the first page stays, the rest is missing with its error, and reading it again brings it', async (_what, bad) => {
    let broken = true;
    serve(() => upTo(150), (page) => (page === 2 && broken ? bad() : undefined));
    const first = upTo(100);
    const q = renderHook(() => list.use({ first }), { wrapper: wrap });
    await waitFor(() => expect(q.result.current.state).toBe('failed'));
    expect(q.result.current.rows).toHaveLength(100);
    expect(q.result.current.more?.state).toBe('missing');
    expect(q.result.current.more?.error).toBeTruthy();
    broken = false;
    act(() => q.result.current.more?.onRetry?.());
    await waitFor(() => expect(q.result.current.state).toBe('whole'));
    expect(q.result.current.rows).toHaveLength(150);
    expect(q.result.current.error).toBeNull();
  });

  it('a new first page (an entry was made): it stands first at once, and the whole list is read again', async () => {
    let all = upTo(150);
    const asked = serve(() => all);
    const q = renderHook((p: { first: Row[] }) => list.use(p), { wrapper: wrap, initialProps: { first: upTo(100) } });
    await waitFor(() => expect(q.result.current.rows).toHaveLength(150));
    all = [{ id: 'new' }, ...all];
    q.rerender({ first: all.slice(0, 100) });
    expect(q.result.current.rows?.[0]?.id).toBe('new');
    expect(q.result.current.rows).toHaveLength(151);
    expect(q.result.current.state).toBe('whole');
    await waitFor(() => expect(asked).toEqual([1, 2, 1, 2]));
    expect(q.result.current.rows).toHaveLength(151);
  });

  it('what the first answer says about being the whole list goes before its length', async () => {
    const asked = serve(() => upTo(150));
    const first = upTo(100);
    const q = renderHook((p: { firstIsAll: boolean }) => list.use({ first, ...p }), { wrapper: wrap, initialProps: { firstIsAll: true } });
    await act(async () => { await new Promise((r) => { setTimeout(r, 50); }); });
    expect(asked).toEqual([]);
    expect(q.result.current.state).toBe('whole');
    q.rerender({ firstIsAll: false });
    await waitFor(() => expect(q.result.current.rows).toHaveLength(150));
  });

  it('another opening starts from nothing: no entry of the earlier answer shows, and the list is read again', async () => {
    let all = upTo(150);
    serve(() => all);
    const first = upTo(100);
    const q = renderHook((p: { opening: number }) => list.use({ first, ...p }), { wrapper: wrap, initialProps: { opening: 1 } });
    await waitFor(() => expect(q.result.current.rows).toHaveLength(150));
    all = upTo(149);
    q.rerender({ opening: 2 });
    expect(q.result.current.rows).toHaveLength(100);
    expect(q.result.current.state).toBe('reading');
    await waitFor(() => expect(q.result.current.rows).toHaveLength(149));
  });

  it('another realm starts from nothing: no entry of the last one shows', async () => {
    serve(() => upTo(150));
    const q = renderHook(() => list.use(), { wrapper: wrap });
    await waitFor(() => expect(q.result.current.rows).toHaveLength(150));
    act(() => { setRealm('a'.repeat(24)); });
    expect(q.result.current.rows).toBeUndefined();
    await waitFor(() => expect(q.result.current.rows).toHaveLength(150));
  });
});
