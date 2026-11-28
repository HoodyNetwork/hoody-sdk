// Vitest: the Notes reads. Only the newest read of a computer is shown (an older refresh answering late never undoes
// a newer list); Refresh reads the computer list first, so a computer started since is read; a note link to a computer
// past the list's first page finds it on a later page, and is missing only once a complete read of the list proves it
// (a failed, capped or several-page walk leaves it unknown, with Try again).
import { act, renderHook, waitFor } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import type { Api } from './api';
import type { Computer, Loaded } from './types';

const all = vi.hoisted(() => ({ rows: null as unknown[] | null, more: false, loading: false, complete: false, unproven: false, capped: false, failed: false, error: null as unknown, retries: 0, enabled: [] as boolean[] }));
const walkRetry = vi.hoisted(() => () => { all.retries++; });
vi.mock('@core', async (orig) => ({
  ...(await orig<Record<string, unknown>>()),
  useComputersAll: (o?: { enabled?: boolean }) => {
    all.enabled.push(o?.enabled ?? true);
    const on = !!o?.enabled;
    return { rows: on ? all.rows : null, more: on && all.more, loading: on && all.loading, complete: on && all.complete, unproven: on && all.unproven, capped: on && all.capped, failed: on && all.failed, error: on ? all.error : null, retry: walkRetry };
  },
}));
const { useLinkedComputer, useNotes } = await import('./data');

const ME = { userId: 'f0f0f0f0f0f0f0f0f0f0f0f0', notebookId: 'b2b2b2b2b2b2b2b2b2b2b2b2', role: 'owner' };
const listOf = (title: string): Loaded => ({ state: 'ok', me: ME, recent: { items: [{ id: 'n1n1n1n1n1n1n1n1n1n1n1n1', title, section: '', at: 1, hasBody: false }], partial: false, create: null } });
const pc = (id: string, state: Computer['state'] = 'running'): Computer => ({ id, projectId: 'p1', name: id, state });

function deferredApi() {
  const out: Array<{ id: string; answer: (l: Loaded) => void }> = [];
  const api: Api = {
    load: (c) => new Promise((r) => { out.push({ id: c.id, answer: r }); }),
    send: async () => ({ ok: false, err: {} }),
    node: async () => ({ ok: false, err: {} }),
    download: async () => 'failed',
  };
  return { api, out };
}
const titleOf = (l: Loaded | undefined) => (l?.state === 'ok' ? l.recent.items[0]?.title : l?.state);

describe('useNotes: only the newest read of a computer is shown', () => {
  it('an older read that answers after a newer one is dropped', async () => {
    const { api, out } = deferredApi();
    const shown = [pc('c1')];
    const { result } = renderHook(() => useNotes(shown, api));
    await waitFor(() => expect(out).toHaveLength(1));
    await act(async () => { out[0]!.answer(listOf('first')); });
    act(() => { result.current.reload(shown[0]!); });
    act(() => { result.current.reload(shown[0]!); });
    expect(out).toHaveLength(3);
    // The newer read (after a delete) answers first; the older refresh answers late with the old list.
    await act(async () => { out[2]!.answer(listOf('after delete')); });
    await act(async () => { out[1]!.answer(listOf('before delete')); });
    expect(titleOf(result.current.loads.c1)).toBe('after delete');
  });
});

describe('useNotes: Refresh reads the computer list first', () => {
  it('a computer the cached list says is stopped, started since: Refresh reads its Notes', async () => {
    const { api, out } = deferredApi();
    let shown = [pc('c1'), pc('c2', 'stopped')];
    const { result, rerender } = renderHook(() => useNotes(shown, api));
    await waitFor(() => expect(out.map((o) => o.id)).toEqual(['c1']));
    const next = [pc('c1'), pc('c2')];
    await act(async () => { await result.current.refresh(Promise.resolve(next)); });
    shown = next;
    rerender();
    await waitFor(() => expect(out.map((o) => o.id).sort()).toEqual(['c1', 'c1', 'c2']));
  });

  it('the same computers: every running one is read again at once', async () => {
    const { api, out } = deferredApi();
    const shown = [pc('c1'), pc('c2')];
    const { result } = renderHook(() => useNotes(shown, api));
    await waitFor(() => expect(out).toHaveLength(2));
    await act(async () => { await result.current.refresh(Promise.resolve([pc('c1'), pc('c2')])); });
    expect(out.map((o) => o.id).sort()).toEqual(['c1', 'c1', 'c2', 'c2']);
  });
});

describe('useNotes: a computer the list now places elsewhere', () => {
  it('still running, another server: read again there; one that did not move is not read again', async () => {
    const { api, out } = deferredApi();
    const seen: string[] = [];
    const spy: Api = { ...api, load: (c) => { seen.push(c.id + '@' + (c.serverName ?? '')); return api.load(c); } };
    let shown: Computer[] = [pc('c1'), { ...pc('far'), serverName: 'n12' }];
    const { result, rerender } = renderHook(() => useNotes(shown, spy));
    await waitFor(() => expect(out).toHaveLength(2));
    await act(async () => { for (const o of out) o.answer(listOf(o.id)); });
    await waitFor(() => expect(titleOf(result.current.loads.far)).toBe('far'));
    shown = [pc('c1'), { ...pc('far'), serverName: 'n13' }];
    rerender();
    await waitFor(() => expect(seen).toEqual(['c1@', 'far@n12', 'far@n13']));
    // The list shown stays while it is read again.
    expect(titleOf(result.current.loads.far)).toBe('far');
  });
});

describe('useLinkedComputer: a linked computer past the first page', () => {
  const page1 = Array.from({ length: 100 }, (_, i) => pc(`c${i}`));
  it('found on a later page', () => {
    all.rows = [...page1.map((c) => ({ id: c.id, project_id: 'p1', name: c.id, status: 'running' })), { id: 'far', project_id: 'p1', name: 'far', status: 'running' }];
    const { result } = renderHook(() => useLinkedComputer('far', page1));
    expect(result.current.computer?.id).toBe('far');
    expect(result.current.pending).toBe(false);
  });

  const reset = (o: Partial<typeof all> = {}) => Object.assign(all, { rows: page1.map((c) => ({ id: c.id })), more: false, loading: false, complete: false, unproven: false, capped: false, failed: false, error: null, retries: 0, enabled: [] }, o);

  it('pending while later pages are read; never read when the first page holds it', () => {
    reset({ more: true });
    const far = renderHook(() => useLinkedComputer('far', page1));
    expect(far.result.current).toMatchObject({ computer: undefined, pending: true, failed: false });
    reset();
    const near = renderHook(() => useLinkedComputer('c5', page1));
    expect(near.result.current.computer?.id).toBe('c5');
    expect(all.enabled.every((e) => !e)).toBe(true);
  });

  it('the pages\' own pagination decides, never the first page\'s row count: a short first page is searched too', () => {
    reset({ rows: [{ id: 'c1' }], complete: true });
    const short = renderHook(() => useLinkedComputer('far', page1.slice(0, 10)));
    expect(all.enabled).toContain(true);
    // One complete read of the list without it: missing (neither pending nor failed).
    expect(short.result.current).toMatchObject({ computer: undefined, pending: false, failed: false });
  });

  it('a later page that failed: unknown with its error and Try again, never missing', () => {
    const err = { kind: 'server', status: 503 };
    reset({ failed: true, error: err });
    const r = renderHook(() => useLinkedComputer('far', page1));
    expect(r.result.current).toMatchObject({ computer: undefined, pending: false, failed: true, error: err });
    r.result.current.retry();
    expect(all.retries).toBe(1);
  });

  it('found before, then a page failed: the kept row comes with the error and Try again, never as this read\'s', () => {
    const err = { kind: 'server', status: 503 };
    const rows = [...page1.map((c) => ({ id: c.id })), { id: 'far', project_id: 'p1', name: 'far', status: 'stopped' }];
    reset({ rows, unproven: true });
    const r = renderHook(() => useLinkedComputer('far', page1));
    expect(r.result.current).toMatchObject({ computer: { id: 'far', state: 'stopped' }, pending: false, failed: false, error: undefined });
    // The refresh of its page failed: core keeps the row shown before.
    reset({ rows, failed: true, error: err });
    r.rerender();
    expect(r.result.current).toMatchObject({ computer: { id: 'far', state: 'stopped' }, pending: false, failed: true, error: err });
    r.result.current.retry();
    expect(all.retries).toBe(1);
  });

  it('a failed page while more are said to come is failed, not pending', () => {
    reset({ failed: true, more: true, error: { kind: 'server' } });
    const r = renderHook(() => useLinkedComputer('far', page1));
    expect(r.result.current).toMatchObject({ pending: false, failed: true });
  });

  it('a capped walk, or one read over several pages, leaves the computer unknown', () => {
    reset({ capped: true });
    expect(renderHook(() => useLinkedComputer('far', page1)).result.current).toMatchObject({ computer: undefined, pending: false, failed: true });
    reset({ unproven: true });
    const several = renderHook(() => useLinkedComputer('far', page1)).result.current;
    expect(several).toMatchObject({ computer: undefined, pending: false, failed: true });
    expect(several.error).toBeTruthy();
  });
});
