// Vitest on a live page: the finished tasks of the Work tab, through core's real queries over a recorded fetch. The agent lists the closed
// tasks oldest first, so the newest are on the last page: the count is one cheap read, the newest pages are read first, More reads the
// next older page, a task on two pages is listed once, and another Bot starts again.
import { CoreQueryProvider, queryClient } from '@core';
import { boot, calls, onFetch, settle } from '@core/test/env';
import { act, renderHook } from '@testing-library/react';
import { beforeEach, describe, expect, it } from 'vitest';
import { FINISHED_PAGE, registerTargets, useDelegates, useFinishedDelegates } from './data';

const KEY = 'c1~global~chief';
const OTHER = 'c1~global~scout';
const flush = async () => {
  for (let i = 0; i < 20; i++) await settle();
};

/** `total` closed tasks "t1".."t<total>", oldest first, served by page like the agent. */
function serve(total: number) {
  onFetch((c) => {
    const u = new URL(c.url);
    if (!/\/bots\/[^/]+\/delegates$/.test(u.pathname)) return { status: 200, body: { data: {} } };
    const page = Number(u.searchParams.get('page') ?? '1');
    const limit = Number(u.searchParams.get('limit') ?? '50');
    const all = Array.from({ length: total }, (_, i) => `t${i + 1}`);
    const slice = all.slice((page - 1) * limit, page * limit);
    return { status: 200, body: { items: slice.map((id) => ({ session_id: id, title: id, state: 'closed' })), meta: { total: all.length, page, limit } } };
  });
}
const reads = () => calls.filter((c) => /\/delegates\?/.test(c.url)).map((c) => new URL(c.url).search.replace('&realm=global', ''));

beforeEach(() => {
  boot();
  queryClient.clear();
  registerTargets([{ id: 'c1', project_id: 'p1', server_name: 'sv1' }]);
});

describe('the finished tasks over the agent\'s pages', () => {
  it('the count is one one-row read, and nothing else is read until the list is opened', async () => {
    serve(25);
    const { result } = renderHook(() => useFinishedDelegates(KEY, false), { wrapper: CoreQueryProvider });
    await act(flush);
    expect(result.current.count).toBe(25);
    expect(result.current.rows).toEqual([]);
    expect(reads()).toEqual(['?state=closed&page=1&limit=1']);
  });

  it('opening reads the newest pages first and lists the newest task first', async () => {
    serve(25);
    const { result } = renderHook(() => useFinishedDelegates(KEY, true), { wrapper: CoreQueryProvider });
    await act(flush);
    expect(reads()).toContain(`?state=closed&page=3&limit=${FINISHED_PAGE}`);
    expect(reads()).toContain(`?state=closed&page=2&limit=${FINISHED_PAGE}`);
    expect(reads()).not.toContain(`?state=closed&page=1&limit=${FINISHED_PAGE}`);
    expect(result.current.rows.map((d) => d.sessionId)).toEqual(['t25', 't24', 't23', 't22', 't21', 't20', 't19', 't18', 't17', 't16', 't15', 't14', 't13', 't12', 't11']);
    expect(result.current.canMore).toBe(true);
  });

  it('More reaches the oldest task, past the first hundred, and then there is no more', async () => {
    serve(105);
    const { result } = renderHook(() => useFinishedDelegates(KEY, true), { wrapper: CoreQueryProvider });
    await act(flush);
    expect(result.current.rows[0]?.sessionId).toBe('t105');
    // Ask for the next older page whenever one is offered, letting each read land first.
    for (let i = 0; i < 80 && (result.current.canMore || result.current.loading || i === 0); i++) {
      await act(async () => {
        if (result.current.canMore) result.current.more();
        await settle();
        await settle();
      });
    }
    expect(result.current.canMore).toBe(false);
    expect(result.current.rows).toHaveLength(105);
    expect(result.current.rows[104]?.sessionId).toBe('t1');
    expect(new Set(result.current.rows.map((d) => d.sessionId)).size).toBe(105);
  }, 60_000);

  it('a count that is not a number is no answer: no count and an error, never zero', async () => {
    onFetch(() => ({ status: 200, body: { items: [], meta: {} } }));
    const { result } = renderHook(() => useFinishedDelegates(KEY, true), { wrapper: CoreQueryProvider });
    await act(flush);
    expect(result.current.count).toBeUndefined();
    expect(result.current.error).toBe(true);
  });

  it('a Bot with none counts zero and reads no page', async () => {
    serve(0);
    const { result } = renderHook(() => useFinishedDelegates(KEY, true), { wrapper: CoreQueryProvider });
    await act(flush);
    expect(result.current.count).toBe(0);
    expect(result.current.rows).toEqual([]);
    expect(reads().filter((s) => s.includes(`limit=${FINISHED_PAGE}`))).toEqual([]);
  });

  it('another Bot starts again: its own count and its own newest pages', async () => {
    serve(25);
    const { result, rerender } = renderHook(({ k }) => useFinishedDelegates(k, true), { wrapper: CoreQueryProvider, initialProps: { k: KEY } });
    await act(flush);
    for (let i = 0; i < 6; i++) {
      await act(async () => {
        if (result.current.canMore) result.current.more();
        await flush();
      });
    }
    expect(result.current.rows).toHaveLength(25);
    serve(40);
    rerender({ k: OTHER });
    await act(flush);
    expect(result.current.count).toBe(40);
    expect(result.current.rows.map((d) => d.sessionId).slice(0, 2)).toEqual(['t40', 't39']);
    // Its own first two pages, not the older pages asked for on the other Bot.
    expect(result.current.rows).toHaveLength(2 * FINISHED_PAGE);
  });
});

/** Closed pages as the agent answers them, each changed by `page` (the page asked for, its limit): what a test makes wrong. */
function servePages(count: number, page: (p: number, limit: number) => { items: unknown[]; meta: Record<string, unknown> }) {
  onFetch((c) => {
    const u = new URL(c.url);
    if (!/\/bots\/[^/]+\/delegates$/.test(u.pathname)) return { status: 200, body: { data: {} } };
    const p = Number(u.searchParams.get('page') ?? '1');
    const limit = Number(u.searchParams.get('limit') ?? '50');
    if (limit === 1) return { status: 200, body: { items: [], meta: { total: count, page: 1, limit: 1 } } };
    return { status: 200, body: page(p, limit) };
  });
}
const closedRow = (id: string) => ({ session_id: id, title: id, state: 'closed' });

describe('a finished page is evidence only when whole and its own', () => {
  it('more rows than its total says: no answer (an error), never complete', async () => {
    servePages(1, (page, limit) => ({ items: [closedRow('a'), closedRow('b')], meta: { total: 1, page, limit } }));
    const { result } = renderHook(() => useFinishedDelegates(KEY, true), { wrapper: CoreQueryProvider });
    await act(flush);
    expect(result.current.error).toBe(true);
    expect(result.current.complete).toBe(false);
  });

  it('a row that is not a task (no session): no answer, never complete', async () => {
    servePages(1, (page, limit) => ({ items: [null], meta: { total: 1, page, limit } }));
    const { result } = renderHook(() => useFinishedDelegates(KEY, true), { wrapper: CoreQueryProvider });
    await act(flush);
    expect(result.current.error).toBe(true);
    expect(result.current.complete).toBe(false);
  });

  it('another page than the one asked for: no answer', async () => {
    servePages(5, (_page, limit) => ({ items: [closedRow('a'), closedRow('b'), closedRow('c'), closedRow('d'), closedRow('e')], meta: { total: 5, page: 7, limit } }));
    const { result } = renderHook(() => useFinishedDelegates(KEY, true), { wrapper: CoreQueryProvider });
    await act(flush);
    expect(result.current.error).toBe(true);
  });

  it('pages whose total moved past the count (a new finish between the reads) are not complete, though the rows match the count', async () => {
    // The count said 20; the pages, read after a new finish, say 21: page 2 is whole for 21 (rows 11 to 20), page 1 holds 1 to 10.
    servePages(20, (page, limit) => ({ items: Array.from({ length: limit }, (_, i) => closedRow(`t${(page - 1) * limit + i + 1}`)), meta: { total: 21, page, limit } }));
    const { result } = renderHook(() => useFinishedDelegates(KEY, true), { wrapper: CoreQueryProvider });
    await act(flush);
    expect(result.current.count).toBe(20);
    expect(result.current.rows).toHaveLength(20);
    expect(result.current.error).toBe(false);
    expect(result.current.complete).toBe(false);
  });

  it('whole pages agreeing with the count are complete', async () => {
    serve(12);
    const { result } = renderHook(() => useFinishedDelegates(KEY, true), { wrapper: CoreQueryProvider });
    await act(flush);
    expect(result.current.rows).toHaveLength(12);
    expect(result.current.complete).toBe(true);
  });
});

describe('a Bot made again under the same address', () => {
  it('reads its own tasks: the open and finished answers cached for the Bot before it are never its', async () => {
    let open = ['old-task'];
    let closed = ['old-done'];
    onFetch((c) => {
      const u = new URL(c.url);
      if (!/\/bots\/[^/]+\/delegates$/.test(u.pathname)) return { status: 200, body: { data: {} } };
      if (u.searchParams.get('state') === 'open') return { status: 200, body: { items: open.map((id) => ({ session_id: id, title: id, state: 'open' })), meta: { total: open.length } } };
      const page = Number(u.searchParams.get('page') ?? '1');
      const limit = Number(u.searchParams.get('limit') ?? '50');
      return { status: 200, body: { items: closed.slice((page - 1) * limit, page * limit).map(closedRow), meta: { total: closed.length, page, limit } } };
    });
    const { result, rerender } = renderHook(({ uid }) => ({ open: useDelegates(KEY, uid), finished: useFinishedDelegates(KEY, true, uid) }), { wrapper: CoreQueryProvider, initialProps: { uid: 'u1' } });
    await act(flush);
    expect(result.current.open.delegates.map((d) => d.sessionId)).toEqual(['old-task']);
    expect(result.current.finished.rows.map((d) => d.sessionId)).toEqual(['old-done']);
    // The address now names another Bot (a new identity): before its own reads answer, nothing of the old one is shown.
    open = ['new-task'];
    closed = [];
    rerender({ uid: 'u2' });
    expect(result.current.open.delegates).toEqual([]);
    expect(result.current.finished.rows).toEqual([]);
    expect(result.current.finished.count).toBeUndefined();
    await act(flush);
    expect(result.current.open.delegates.map((d) => d.sessionId)).toEqual(['new-task']);
    expect(result.current.finished.count).toBe(0);
  });
});
