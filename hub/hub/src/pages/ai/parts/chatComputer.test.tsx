// The open chat's computer comes from the chat's own handle, never the top bar's: the top bar's computer when the handles
// match, else exactly one computer of the shown realm's list (its project, id, name, routing server and status); a computer
// the list does not hold yet is reading or unread (unknown, with retry), and missing only when the whole list came in one
// read without it. Two computers with the same handle name none.
import { agent, answers, bootFixtureCore, containersRoute, fixtureWorld, queryClient, reply, type Target } from '@core';
// eslint-disable-next-line no-restricted-imports -- a test harness for the hook, not page code
import { onlineManager, QueryClientProvider } from '@tanstack/react-query';
import { act, renderHook, waitFor } from '@testing-library/react';
import { setRealm } from '@core/ctx';
// eslint-disable-next-line no-restricted-imports -- the shell's own restart of the page on a realm switch, not page code
import { ContextOutlet } from '@shell/switch';
import { useEffect, type ReactNode } from 'react';
import { beforeEach, describe, expect, it } from 'vitest';
import { chatChanged } from './chatChanged';
import { forgetOpenChat, useChatComputer, useChatSessionRow } from './chatComputer';
import type { AiChats } from './Pane.pure';

const W = fixtureWorld;
const atlas = W.computer('atlas'), borealis = W.computer('borealis'), cedar = W.computer('cedar');
const handle = (c: { id: string; name: string }) => `${c.name}.${c.id.slice(-4)}`;
const wrap = ({ children }: { children: ReactNode }) => <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>;
const TOP: Target = { project: { id: atlas.project_id }, container: { id: atlas.id, server_name: atlas.server_name } };
/** The top bar's chat context, as the AI layout gives it (only `at`, `computerName` and `handle` are read). */
const top = { at: { target: TOP, realm: 'all' }, computerName: 'atlas', handle: handle(atlas) } as unknown as AiChats;
const list = (rows: unknown[]) => reply(containersRoute, () => answers.ok({ data: { computers: rows } }));

function hook(h: string, c: AiChats | null, rules = [list([...W.computers])], seen?: string[]) {
  bootFixtureCore({ realm: 'all', rules });
  queryClient.clear();
  return renderHook(() => { const r = useChatComputer(h, c); seen?.push(r.k); return r; }, { wrapper: wrap });
}

// The open chat's computer is remembered beyond a mount: no case starts with the one before's.
beforeEach(() => { forgetOpenChat(); });

describe('useChatComputer: the chat\'s own computer by its handle', () => {
  it('the top bar\'s own computer: found here, as the top bar names it', async () => {
    const r = hook(handle(atlas), top);
    await waitFor(() => expect(r.result.current).toMatchObject({ k: 'found', here: true, name: 'atlas', target: TOP, status: 'running' }));
  });

  it('another computer of the list: found (not here), with its own project, id, routing server and status; the top bar is not used', async () => {
    const r = hook(handle(borealis), top);
    await waitFor(() => expect(r.result.current.k).toBe('found'));
    expect(r.result.current).toMatchObject({
      k: 'found', here: false, name: 'borealis', handle: handle(borealis), status: 'running',
      target: { project: { id: borealis.project_id }, container: { id: borealis.id, server_name: borealis.server_name } },
      at: { project: borealis.project_id, id: borealis.id, name: 'borealis', server: borealis.server_name },
    });
  });

  it('a stopped computer is found with its status (the page says it is stopped)', async () => {
    const r = hook(handle(cedar), top);
    await waitFor(() => expect(r.result.current).toMatchObject({ k: 'found', here: false, status: 'stopped' }));
  });

  it('no top bar at all still finds the chat\'s computer', async () => {
    const r = hook(handle(borealis), null);
    await waitFor(() => expect(r.result.current).toMatchObject({ k: 'found', here: false, name: 'borealis' }));
  });

  it('a handle the whole one-read list does not hold: missing', async () => {
    const r = hook('orion.0b2c', top);
    await waitFor(() => expect(r.result.current.k).toBe('missing'));
  });

  it('two computers with the same handle: missing (nothing opens on a guess)', async () => {
    const twin = { ...borealis, project_id: atlas.project_id };
    const r = hook(handle(borealis), top, [list([atlas, borealis, twin].map((c, i) => (i === 2 ? { ...c, id: `${'f'.repeat(20)}${borealis.id.slice(-4)}` } : c)))]);
    await waitFor(() => expect(r.result.current.k).toBe('missing'));
  });

  it('the top bar\'s computer and another listed one share the chat\'s handle: missing (ambiguous); the top bar is not taken on a guess', async () => {
    const twin = { ...atlas, id: `${'e'.repeat(20)}${atlas.id.slice(-4)}` };
    const r = hook(handle(atlas), top, [list([atlas, twin, borealis])]);
    await waitFor(() => expect(r.result.current).toMatchObject({ k: 'missing', ambiguous: true }));
  });

  it('a twin the list holds without a project (it cannot be routed to) still makes the handle ambiguous', async () => {
    const twin = { ...borealis, id: `${'d'.repeat(20)}${borealis.id.slice(-4)}`, project_id: '' };
    const r = hook(handle(borealis), top, [list([atlas, borealis, twin])]);
    await waitFor(() => expect(r.result.current).toMatchObject({ k: 'missing', ambiguous: true }));
  });

  it('another computer while a later page of the list is still out: reading (that page could hold a second one); found once the walk is in', async () => {
    const pages = (later: number) => reply(containersRoute, (q) => (String(q.query.page) === '2'
      ? answers.ok({ data: { computers: [], pagination: { totalPages: 2 } } }, later)
      : answers.ok({ data: { computers: [...W.computers], pagination: { totalPages: 2 } } })));
    const slow = hook(handle(borealis), top, [pages(600_000)]);
    await new Promise((res) => setTimeout(res, 150));
    expect(slow.result.current.k).toBe('reading');
    slow.unmount();
    const r = hook(handle(borealis), top, [pages(0)]);
    await waitFor(() => expect(r.result.current).toMatchObject({ k: 'found', here: false, name: 'borealis' }));
  });

  it('the top bar\'s computer while a later page of the list is out: reading, never found first; a twin on that page: ambiguous', async () => {
    const twin = { ...atlas, id: `${'b'.repeat(20)}${atlas.id.slice(-4)}` };
    const pages = reply(containersRoute, (q) => (String(q.query.page) === '2'
      ? answers.ok({ data: { computers: [twin], pagination: { totalPages: 2 } } }, 200)
      : answers.ok({ data: { computers: [...W.computers], pagination: { totalPages: 2 } } })));
    const seen: string[] = [];
    const r = hook(handle(atlas), top, [pages], seen);
    await waitFor(() => expect(r.result.current).toMatchObject({ k: 'missing', ambiguous: true }));
    expect(seen).not.toContain('found');
    expect(seen).toContain('reading');
  });

  it('the top bar\'s computer when the whole list does not hold it: missing (the top bar is not taken on its word)', async () => {
    const seen: string[] = [];
    const r = hook(handle(atlas), top, [list([borealis, cedar])], seen);
    await waitFor(() => expect(r.result.current).toMatchObject({ k: 'missing', ambiguous: false }));
    expect(seen).not.toContain('found');
  });

  it('a failed walk: the rows it shows are no proof; unread with retry, never found', async () => {
    const pages = reply(containersRoute, (q) => (String(q.query.page) === '2'
      ? answers.refused(500, 'internal')
      : answers.ok({ data: { computers: [...W.computers], pagination: { totalPages: 2 } } })));
    const seen: string[] = [];
    const r = hook(handle(borealis), top, [pages], seen);
    await waitFor(() => expect(r.result.current).toMatchObject({ k: 'unread', failed: true }));
    expect(seen).not.toContain('found');
  });

  // The top bar's own computer is known without the list: a walk that ended and cannot say whether it is there takes it.
  it.each([
    ['page 1 of the list fails', () => answers.refused(500, 'internal')],
    ['a later page of the list fails', (page: string) => (page === '2' ? answers.refused(500, 'internal') : answers.ok({ data: { computers: [borealis], pagination: { totalPages: 2 } } }))],
    ['the realm has more computers than the walk reads', () => answers.ok({ data: { computers: [borealis], pagination: { totalPages: 99 } } })],
    ['a list of several pages does not show it', (page: string) => answers.ok({ data: { computers: page === '2' ? [] : [borealis], pagination: { totalPages: 2 } } })],
  ])('the top bar\'s own computer when %s: found here once the walk ended', async (_n, answer) => {
    const seen: string[] = [];
    const r = hook(handle(atlas), top, [reply(containersRoute, (q) => answer(String(q.query.page)))], seen);
    await waitFor(() => expect(r.result.current).toMatchObject({ k: 'found', here: true, name: 'atlas', target: TOP }));
    expect(seen[0]).toBe('reading');
  });

  it('...and not before: while a later page is still out it is reading, whatever that page then answers', async () => {
    const seen: string[] = [];
    const r = hook(handle(atlas), top, [reply(containersRoute, (q) => (String(q.query.page) === '2'
      ? answers.pending5xx(500, 300)
      : answers.ok({ data: { computers: [atlas, borealis], pagination: { totalPages: 2 } } })))], seen);
    await waitFor(() => expect(queryClient.getQueryCache().findAll().filter((q) => q.state.data !== undefined)).toHaveLength(1));
    await new Promise((res) => setTimeout(res, 100));
    expect([...new Set(seen)]).toEqual(['reading']);
    await waitFor(() => expect(r.result.current).toMatchObject({ k: 'found', here: true }));
  });

  it('...but not when a row that was read shows a second computer with its handle: ambiguous', async () => {
    const twin = { ...atlas, id: `${'9'.repeat(20)}${atlas.id.slice(-4)}` };
    const seen: string[] = [];
    const r = hook(handle(atlas), top, [reply(containersRoute, (q) => (String(q.query.page) === '2'
      ? answers.refused(500, 'internal')
      : answers.ok({ data: { computers: [atlas, twin], pagination: { totalPages: 2 } } })))], seen);
    await waitFor(() => expect(r.result.current).toMatchObject({ k: 'missing', ambiguous: true }));
    expect(seen).not.toContain('found');
  });

  it('a capped walk (the list goes on past the last page read): unread, never found', async () => {
    const pages = reply(containersRoute, () => answers.ok({ data: { computers: [...W.computers], pagination: { totalPages: 99 } } }));
    const seen: string[] = [];
    const r = hook(handle(borealis), top, [pages], seen);
    await waitFor(() => expect(r.result.current).toMatchObject({ k: 'unread', failed: false }));
    expect(seen).not.toContain('found');
  });

  // The list is read again while the chat is open, and has grown a page: its second page is out (slow).
  function grown(page2: () => unknown[]) {
    const s = { grown: false, asked2: 0 };
    const rule = reply(containersRoute, (q) => {
      if (!s.grown) return answers.ok({ data: { computers: [...W.computers] } });
      if (String(q.query.page) !== '2') return answers.ok({ data: { computers: [...W.computers], pagination: { totalPages: 2 } } });
      s.asked2++;
      return answers.ok({ data: { computers: page2(), pagination: { totalPages: 2 } } }, s.asked2 === 1 ? 300 : 0);
    });
    return { s, rule };
  }
  it('a computer found stays found while the list reads a later page again (it grew): an open chat never drops to reading', async () => {
    const { s, rule } = grown(() => []);
    const r = hook(handle(borealis), top, [rule]);
    await waitFor(() => expect(r.result.current).toMatchObject({ k: 'found', name: 'borealis' }));
    const first = r.result.current;
    s.grown = true;
    if (first.k === 'found') act(() => first.retry());
    await waitFor(() => expect(s.asked2).toBe(1));
    expect(r.result.current).toBe(first);
    await new Promise((res) => setTimeout(res, 400));
    expect(r.result.current).toBe(first);
  });
  it('...unless that page holds a second computer with the handle: then it is ambiguous (nothing stays open on a guess)', async () => {
    const twin = { ...borealis, id: `${'c'.repeat(20)}${borealis.id.slice(-4)}` };
    const { s, rule } = grown(() => [twin]);
    const r = hook(handle(borealis), top, [rule]);
    await waitFor(() => expect(r.result.current).toMatchObject({ k: 'found', name: 'borealis' }));
    const first = r.result.current;
    s.grown = true;
    if (first.k === 'found') act(() => first.retry());
    await waitFor(() => expect(r.result.current).toMatchObject({ k: 'missing', ambiguous: true }));
  });

  // A chat opened while the list's cached answer is old (stale) and being read again: that answer is no proof. The refresh
  // shows a second computer with the chat's handle (made since): nothing is ever taken from the old answer meanwhile.
  for (const [who, twinOf, h] of [
    ['the top bar\'s computer', atlas, handle(atlas)],
    ['another computer', borealis, handle(borealis)],
  ] as const) {
    it(`${who}, a cached list being read again: reading until the refresh answers, never found from the old answer; the refresh shows a twin: ambiguous`, async () => {
      const twin = { ...twinOf, id: `${'a'.repeat(20)}${twinOf.id.slice(-4)}` };
      const s = { twin: false, asked: 0 };
      bootFixtureCore({ realm: 'all', rules: [reply(containersRoute, () => {
        s.asked++;
        return s.twin ? answers.ok({ data: { computers: [...W.computers, twin] } }, 300) : answers.ok({ data: { computers: [...W.computers] } });
      })] });
      queryClient.clear();
      // An earlier visit read the list (it held one computer with the handle); the answer has gone stale since.
      const before = renderHook(() => useChatComputer(h, top), { wrapper: wrap });
      await waitFor(() => expect(before.result.current.k).toBe('found'));
      before.unmount();
      await act(async () => { await queryClient.invalidateQueries({ refetchType: 'none' }); });
      s.twin = true;
      const asked = s.asked;
      const seen: string[] = [];
      const r = renderHook(() => { const v = useChatComputer(h, top); seen.push(v.k); return v; }, { wrapper: wrap });
      await waitFor(() => expect(s.asked).toBeGreaterThan(asked));
      expect(r.result.current.k).toBe('reading');
      await waitFor(() => expect(r.result.current).toMatchObject({ k: 'missing', ambiguous: true }));
      expect(seen).not.toContain('found');
    });
  }
  /** A list read once (it held one computer with each handle), its answer gone stale; the next answers come from `next`. */
  async function readOnce(next: (page: string) => ReturnType<typeof answers.ok>) {
    const s = { next: false, asked: 0 };
    bootFixtureCore({ realm: 'all', rules: [reply(containersRoute, (q) => {
      s.asked++;
      return s.next ? next(String(q.query.page)) : answers.ok({ data: { computers: [...W.computers] } });
    })] });
    queryClient.clear();
    return s;
  }
  for (const [who, twinOf] of [['the top bar\'s computer', atlas], ['another computer', borealis]] as const) {
    const h = handle(twinOf);
    const twin = { ...twinOf, id: `${'8'.repeat(20)}${twinOf.id.slice(-4)}` };

    it(`${who}: another chat with the same handle, opened while the list is read again, waits for it (the first chat's computer is not its proof)`, async () => {
      const s = await readOnce(() => answers.ok({ data: { computers: [...W.computers, twin] } }, 300));
      const seen: string[] = [];
      const r = renderHook((p: { chat: string }) => { const v = useChatComputer(h, top, p.chat); seen.push(`${p.chat}:${v.k}`); return v; }, { wrapper: wrap, initialProps: { chat: 'a' } });
      await waitFor(() => expect(r.result.current.k).toBe('found'));
      s.next = true;
      const asked = s.asked;
      act(() => { void queryClient.invalidateQueries(); });
      await waitFor(() => expect(s.asked).toBeGreaterThan(asked));
      expect(r.result.current.k, 'the open chat stays').toBe('found');
      r.rerender({ chat: 'b' });
      expect(r.result.current.k).toBe('reading');
      await waitFor(() => expect(r.result.current).toMatchObject({ k: 'missing', ambiguous: true }));
      expect(seen).not.toContain('b:found');
    });

    it(`${who}, offline with an old answer: not found on it, offline at once; back online the list shows a twin: ambiguous`, async () => {
      const s = await readOnce(() => answers.ok({ data: { computers: [...W.computers, twin] } }));
      const before = renderHook(() => useChatComputer(h, top), { wrapper: wrap });
      await waitFor(() => expect(before.result.current.k).toBe('found'));
      before.unmount();
      await act(async () => { await queryClient.invalidateQueries({ refetchType: 'none' }); });
      s.next = true;
      onlineManager.setOnline(false);
      try {
        const seen: string[] = [];
        const r = renderHook(() => { const v = useChatComputer(h, top); seen.push(v.k); return v; }, { wrapper: wrap });
        await waitFor(() => expect(r.result.current).toEqual({ k: 'offline' }));
        act(() => { onlineManager.setOnline(true); });
        await waitFor(() => expect(r.result.current).toMatchObject({ k: 'missing', ambiguous: true }));
        expect(seen).not.toContain('found');
      } finally { onlineManager.setOnline(true); }
    });

    it(`${who}: a twin on a page that another row makes unreadable still counts: ambiguous, never found`, async () => {
      const seen: string[] = [];
      const r = hook(h, top, [list([...W.computers, twin, null])], seen);
      await waitFor(() => expect(r.result.current).toMatchObject({ k: 'missing', ambiguous: true }));
      expect(seen).not.toContain('found');
    });
  }
  /** A chat opened on the top bar's computer (atlas) with a list that cannot be read; then the top bar shows `next`. */
  async function topMoves(next: { id: string; name: string; project_id: string; server_name: string }, answer: (page: string) => ReturnType<typeof answers.ok> = () => answers.refused(500, 'internal')) {
    const nextTop = { at: { target: { project: { id: next.project_id }, container: { id: next.id, server_name: next.server_name } }, realm: 'all' }, computerName: next.name, handle: handle(next) } as unknown as AiChats;
    bootFixtureCore({ realm: 'all', rules: [reply(containersRoute, (q) => answer(String(q.query.page)))] });
    queryClient.clear();
    const seen: (string | undefined)[] = [];
    const r = renderHook((p: { c: AiChats }) => { const v = useChatComputer(handle(atlas), p.c, 'a'); seen.push(v.k === 'found' ? v.at.id : undefined); return v; }, { wrapper: wrap, initialProps: { c: top } });
    await waitFor(() => expect(r.result.current).toMatchObject({ k: 'found', here: true }));
    r.rerender({ c: nextTop });
    return { r, seen, nextTop };
  }
  it.each([
    ['the list unreadable', undefined],
    ['a list of several pages showing neither', (page: string) => answers.ok({ data: { computers: page === '2' ? [cedar] : [borealis], pagination: { totalPages: 2 } } })],
  ])('an open chat never moves to a twin the top bar moves to, %s: ambiguous, on later renders too; back on its own computer it is found again', async (_n, answer) => {
    const twin = { ...atlas, id: `${'7'.repeat(20)}${atlas.id.slice(-4)}` };
    const { r, seen, nextTop } = await topMoves(twin, answer);
    expect(r.result.current).toMatchObject({ k: 'missing', ambiguous: true });
    r.rerender({ c: nextTop });
    // Read again, and failed again: still not the twin.
    await act(async () => { await queryClient.refetchQueries(); });
    expect(r.result.current).toMatchObject({ k: 'missing', ambiguous: true });
    expect(seen).not.toContain(twin.id);
    r.rerender({ c: top });
    expect(r.result.current).toMatchObject({ k: 'found', here: true, target: TOP });
  });
  it('an open chat stays on its computer when the top bar moves to another one, the list unreadable', async () => {
    const { r } = await topMoves(borealis);
    expect(r.result.current).toMatchObject({ k: 'found', here: false, name: 'atlas', target: TOP });
  });
  it('an open chat whose computer moves to a later page while the list is read again stays found, the same object', async () => {
    const [first, second] = [{ next: false }, [] as string[]];
    const page = (rows: unknown[], delay = 0) => answers.ok({ data: { computers: rows, pagination: { totalPages: 2 } } }, delay);
    const rule = reply(containersRoute, (q) => {
      const two = String(q.query.page) === '2';
      if (!first.next) return page(two ? [cedar] : [atlas, borealis]);
      return two ? page([borealis, cedar], 300) : page([atlas]);
    });
    const r = hook(handle(borealis), top, [rule], second);
    await waitFor(() => expect(r.result.current.k).toBe('found'));
    const was = r.result.current;
    const from = second.length;
    first.next = true;
    await act(async () => { await queryClient.invalidateQueries(); });
    expect(second.slice(from).filter((k) => k !== 'found')).toEqual([]);
    expect(r.result.current).toBe(was);
  });
  /** A chat open on borealis from a list of two pages; `go` answers the next read of the list with these pages. */
  async function twoPages() {
    const s: { pages: unknown[][] } = { pages: [[atlas, borealis], [cedar]] };
    const seen: string[] = [];
    const rule = reply(containersRoute, (q) => answers.ok({ data: { computers: s.pages[Number(q.query.page ?? 1) - 1] ?? [], pagination: { totalPages: s.pages.length } } }));
    const r = hook(handle(borealis), top, [rule], seen);
    await waitFor(() => expect(r.result.current).toMatchObject({ k: 'found', name: 'borealis' }));
    const go = async (...pages: unknown[][]) => { s.pages = pages; await act(async () => { await queryClient.refetchQueries(); }); };
    return { r, seen, go };
  }
  it('an open chat whose computer both pages of a list miss (its row moved between the two reads) stays found, the same object, however often it is read', async () => {
    const { r, seen, go } = await twoPages();
    const was = r.result.current;
    const from = seen.length;
    await go([atlas], [cedar]);
    await go([atlas], [cedar]);
    r.rerender();
    expect(seen.slice(from).filter((k) => k !== 'found')).toEqual([]);
    expect(r.result.current).toBe(was);
    // A list that comes whole in one read without it does say that it is gone.
    await go([atlas, cedar]);
    await waitFor(() => expect(r.result.current).toMatchObject({ k: 'missing', ambiguous: false }));
  });
  it('...and never moves along to a second computer with the handle that those pages show instead: ambiguous; found again once its own row is back', async () => {
    const twin = { ...borealis, id: `${'8'.repeat(20)}${borealis.id.slice(-4)}` };
    const { r, go } = await twoPages();
    await go([atlas, twin], [cedar]);
    expect(r.result.current).toMatchObject({ k: 'missing', ambiguous: true });
    await go([atlas, twin], [cedar]);
    expect(r.result.current).toMatchObject({ k: 'missing', ambiguous: true });
    await go([atlas, borealis], [cedar]);
    expect(r.result.current).toMatchObject({ k: 'found', at: { id: borealis.id } });
  });
  it('...nor when the page with the second one answers first, beside the chat\'s row of the earlier read, and the other page then comes without it', async () => {
    const twin = { ...borealis, id: `${'5'.repeat(20)}${borealis.id.slice(-4)}` };
    let moved = false;
    const page = (rows: unknown[], delay = 0) => answers.ok({ data: { computers: rows, pagination: { totalPages: 2 } } }, delay);
    const rule = reply(containersRoute, (q) => {
      const two = String(q.query.page) === '2';
      if (!moved) return page(two ? [cedar] : [atlas, borealis]);
      return two ? page([twin, cedar]) : page([atlas], 400);
    });
    bootFixtureCore({ realm: 'all', rules: [rule] });
    queryClient.clear();
    const seen: (string | undefined)[] = [];
    const r = renderHook(() => { const v = useChatComputer(handle(borealis), top); seen.push(v.k === 'found' ? v.at.id : undefined); return v; }, { wrapper: wrap });
    await waitFor(() => expect(r.result.current).toMatchObject({ k: 'found', at: { id: borealis.id } }));
    moved = true;
    act(() => { void queryClient.invalidateQueries(); });
    // Page 2 is in, page 1 still out: both show.
    await waitFor(() => expect(r.result.current).toMatchObject({ k: 'missing', ambiguous: true }));
    expect(queryClient.isFetching()).toBeGreaterThan(0);
    await waitFor(() => expect(queryClient.isFetching()).toBe(0));
    r.rerender();
    expect(r.result.current).toMatchObject({ k: 'missing', ambiguous: true });
    expect(seen).not.toContain(twin.id);
    moved = false;
    await act(async () => { await queryClient.invalidateQueries(); });
    expect(r.result.current).toMatchObject({ k: 'found', at: { id: borealis.id } });
  });
  it('...nor after a list that came whole in one read showed both', async () => {
    const twin = { ...borealis, id: `${'4'.repeat(20)}${borealis.id.slice(-4)}` };
    const { r, seen, go } = await twoPages();
    await go([atlas, borealis, twin]);
    await waitFor(() => expect(r.result.current).toMatchObject({ k: 'missing', ambiguous: true }));
    const from = seen.length;
    await go([atlas, twin], [cedar]);
    await waitFor(() => expect(queryClient.isFetching()).toBe(0));
    expect(r.result.current).toMatchObject({ k: 'missing', ambiguous: true });
    expect(seen.slice(from)).not.toContain('found');
  });
  it.each([
    ['the top bar on the chat\'s computer, the pages showing only a second one with its handle', true],
    ['the top bar moved to that second one, the pages showing only the chat\'s', false],
  ])('%s: ambiguous; then All computers in the top bar and only the second one listed: still never moves to it', async (_n, onOwn) => {
    const twin = { ...atlas, id: `${'6'.repeat(20)}${atlas.id.slice(-4)}` };
    const twinTop = { at: { target: { ...TOP, container: { ...TOP.container, id: twin.id } }, realm: 'all' }, computerName: 'atlas', handle: handle(atlas) } as unknown as AiChats;
    let first: unknown[] = [atlas, borealis];
    bootFixtureCore({ realm: 'all', rules: [reply(containersRoute, (q) => answers.ok({ data: { computers: String(q.query.page) === '2' ? [cedar] : first, pagination: { totalPages: 2 } } }))] });
    queryClient.clear();
    const seen: (string | undefined)[] = [];
    const r = renderHook((p: { c: AiChats | null }) => { const v = useChatComputer(handle(atlas), p.c, 'a'); seen.push(v.k === 'found' ? v.at.id : undefined); return v; }, { wrapper: wrap, initialProps: { c: top as AiChats | null } });
    await waitFor(() => expect(r.result.current).toMatchObject({ k: 'found', here: true }));
    const go = async (rows: unknown[]) => { first = rows; await act(async () => { await queryClient.invalidateQueries(); }); };
    if (onOwn) await go([twin, borealis]);
    else r.rerender({ c: twinTop });
    expect(r.result.current).toMatchObject({ k: 'missing', ambiguous: true });
    await go([twin, borealis]);
    r.rerender({ c: null });
    expect(r.result.current).toMatchObject({ k: 'missing', ambiguous: true });
    r.rerender({ c: null });
    expect(r.result.current).toMatchObject({ k: 'missing', ambiguous: true });
    expect(seen).not.toContain(twin.id);
    await go([atlas, borealis]);
    expect(r.result.current).toMatchObject({ k: 'found', here: false, at: { id: atlas.id } });
  });
  const topOn = (c: typeof atlas) => ({ at: { target: { project: { id: c.project_id }, container: { id: c.id, server_name: c.server_name } }, realm: 'all' }, computerName: c.name, handle: handle(c) }) as unknown as AiChats;
  const atlasTwin = { ...atlas, id: `${'3'.repeat(20)}${atlas.id.slice(-4)}` };
  it.each([
    ['the top bar on another computer', topOn(borealis), topOn(borealis)],
    ['All computers in the top bar', null, null],
    ['the top bar on the chat\'s own computer', topOn(atlas), topOn(atlas)],
    ['the top bar moving to the second one', topOn(atlas), topOn(atlasTwin)],
  ])('a list that comes whole in one read and shows, instead of the open chat\'s computer, only a second one with its handle, %s: never moves to it', async (_n, before, after) => {
    let rows: unknown[] = [atlas, borealis];
    bootFixtureCore({ realm: 'all', rules: [reply(containersRoute, () => answers.ok({ data: { computers: rows } }))] });
    queryClient.clear();
    const seen: (string | undefined)[] = [];
    const r = renderHook((p: { c: AiChats | null; chat: string }) => { const v = useChatComputer(handle(atlas), p.c, p.chat); seen.push(v.k === 'found' ? v.at.id : undefined); return v; }, { wrapper: wrap, initialProps: { c: before as AiChats | null, chat: 'a' } });
    await waitFor(() => expect(r.result.current).toMatchObject({ k: 'found', at: { id: atlas.id } }));
    const go = async (...next: unknown[]) => { rows = next; await act(async () => { await queryClient.refetchQueries(); }); };
    await go(atlasTwin, borealis);
    r.rerender({ c: after, chat: 'a' });
    // What is said: the list does not hold this chat's computer (never "two have the same name": it shows one).
    const notListed = { k: 'missing', ambiguous: false, renamed: false };
    expect(r.result.current).toMatchObject(notListed);
    await go(atlasTwin, borealis);
    r.rerender({ c: null, chat: 'a' });
    r.rerender({ c: null, chat: 'a' });
    expect(r.result.current).toMatchObject(notListed);
    await go(atlas, atlasTwin, borealis);
    expect(r.result.current).toMatchObject({ k: 'missing', ambiguous: true, renamed: false });
    // Its own listed under another name, a second one with the old name or not.
    await go({ ...atlas, name: 'atlas-old' }, atlasTwin, borealis);
    expect(r.result.current).toMatchObject({ k: 'missing', ambiguous: false, renamed: true });
    await go({ ...atlas, name: 'atlas-old' }, borealis);
    expect(r.result.current).toMatchObject({ k: 'missing', ambiguous: false, renamed: true });
    // The second one gone too: this chat's computer isn't listed, and reading the list again does not open it for a moment,
    // not even with the top bar on it.
    r.rerender({ c: after?.at.target.container.id === atlasTwin.id ? null : after, chat: 'a' });
    const from = seen.length;
    await go(borealis);
    expect(r.result.current).toMatchObject({ k: 'missing', ambiguous: false });
    await go(borealis);
    // A second one that only comes after that is not the chat's either.
    await go(atlasTwin, borealis);
    expect(r.result.current).toMatchObject(notListed);
    expect(seen.slice(from).filter(Boolean)).toEqual([]);
    // Its own computer listed again: open again.
    await go(atlas, borealis);
    expect(r.result.current).toMatchObject({ k: 'found', at: { id: atlas.id } });
    expect(seen).not.toContain(atlasTwin.id);
    // Another chat is looked up afresh.
    await go(atlasTwin, borealis);
    r.rerender({ c: null, chat: 'b' });
    expect(r.result.current).toMatchObject({ k: 'found', at: { id: atlasTwin.id } });
  });
  it('a chat whose computer was gone, or lost its project, does not open while the list is read again, nor from its first page while the second one is out', async () => {
    const s: { pages: unknown[][]; delay: number } = { pages: [[atlas, borealis]], delay: 0 };
    bootFixtureCore({ realm: 'all', rules: [reply(containersRoute, (q) => answers.ok({ data: { computers: s.pages[Number(q.query.page ?? 1) - 1] ?? [], pagination: { totalPages: s.pages.length } } }, Number(q.query.page ?? 1) === s.pages.length ? s.delay : 0))] });
    queryClient.clear();
    const seen: ReturnType<typeof useChatComputer>[] = [];
    const r = renderHook((p: { c: AiChats | null }) => { const v = useChatComputer(handle(atlas), p.c, 'a'); seen.push(v); return v; }, { wrapper: wrap, initialProps: { c: topOn(atlas) as AiChats | null } });
    await waitFor(() => expect(r.result.current).toMatchObject({ k: 'found', at: { id: atlas.id } }));
    const go = async (delay: number, ...pages: unknown[][]) => { s.pages = pages; s.delay = delay; await act(async () => { await queryClient.refetchQueries(); }); };
    await go(0, [borealis]);
    await waitFor(() => expect(r.result.current).toMatchObject({ k: 'missing', ambiguous: false }));
    // Read again, slowly, with the top bar on the chat's computer: it was reading meanwhile, and never found.
    const from = seen.length;
    await go(100, [borealis]);
    expect(seen.slice(from).map((v) => v.k)).toContain('reading');
    // On page 1 again, while page 2 (a second one with the handle) is still out.
    await go(100, [atlas, borealis], [atlasTwin]);
    await waitFor(() => expect(r.result.current).toMatchObject({ k: 'missing', ambiguous: true, renamed: false }));
    expect(seen.slice(from).filter((v) => v.k === 'found')).toEqual([]);
    // Listed alone again: open. Then, the top bar elsewhere, its row has no project: it cannot be routed to, and a slow read does
    // not open it either.
    await go(0, [atlas, borealis]);
    await waitFor(() => expect(r.result.current).toMatchObject({ k: 'found', at: { id: atlas.id } }));
    r.rerender({ c: null });
    expect(r.result.current).toMatchObject({ k: 'found', at: { id: atlas.id } });
    await go(0, [{ ...atlas, project_id: null }, borealis]);
    await waitFor(() => expect(r.result.current.k).toBe('missing'));
    const lost = seen.length;
    await go(100, [{ ...atlas, project_id: null }, borealis]);
    await waitFor(() => expect(r.result.current.k).toBe('missing'));
    expect(seen.slice(lost).map((v) => v.k)).toContain('reading');
    expect(seen.slice(lost).filter((v) => v.k === 'found')).toEqual([]);
  });
  it('another realm in the top bar starts the page anew under the open chat: it never moves to that realm\'s computer with its handle, and opens again on its own one back in its realm', async () => {
    let rows: unknown[] = [atlas, borealis];
    bootFixtureCore({ realm: W.realms[0]!.id, rules: [reply(containersRoute, () => answers.ok({ data: { computers: rows } }))] });
    queryClient.clear();
    let mounts = 0;
    const seen: (string | undefined)[] = [];
    const r = renderHook(() => {
      useEffect(() => { mounts++; }, []);
      const v = useChatComputer(handle(atlas), null, 'a');
      seen.push(v.k === 'found' ? v.at.id : undefined);
      return v;
    }, { wrapper: ({ children }: { children: ReactNode }) => wrap({ children: <ContextOutlet>{children}</ContextOutlet> }) });
    await waitFor(() => expect(r.result.current).toMatchObject({ k: 'found', at: { id: atlas.id } }));
    rows = [atlasTwin];
    act(() => { setRealm(W.realms[1]!.id); });
    // Said as it is: that realm's list does not hold this chat's computer.
    await waitFor(() => expect(r.result.current).toMatchObject({ k: 'missing', ambiguous: false, renamed: false }));
    expect(mounts,'the page was started anew').toBe(2);
    rows = [atlas, borealis];
    act(() => { setRealm(W.realms[0]!.id); });
    await waitFor(() => expect(r.result.current).toMatchObject({ k: 'found', at: { id: atlas.id } }));
    expect(mounts).toBe(3);
    expect(seen).not.toContain(atlasTwin.id);
  });
  it('a cached list being read again that still holds one computer with the handle: found once it answers', async () => {
    bootFixtureCore({ realm: 'all', rules: [reply(containersRoute, () => answers.ok({ data: { computers: [...W.computers] } }, 200))] });
    queryClient.clear();
    const before = renderHook(() => useChatComputer(handle(borealis), top), { wrapper: wrap });
    await waitFor(() => expect(before.result.current.k).toBe('found'));
    before.unmount();
    await act(async () => { await queryClient.invalidateQueries({ refetchType: 'none' }); });
    const seen: string[] = [];
    const r = renderHook(() => { const v = useChatComputer(handle(borealis), top); seen.push(v.k); return v; }, { wrapper: wrap });
    expect(r.result.current.k).toBe('reading');
    await waitFor(() => expect(r.result.current).toMatchObject({ k: 'found', name: 'borealis' }));
    expect(seen[0]).toBe('reading');
  });

  // The chat's computer (atlas) and a second one with its name and the same last four characters (atlasTwin).
  describe('a link with the end of the computer\'s id', () => {
    const tail = (c: { id: string }) => c.id.slice(-12);
    const opened = (rows: unknown[], cid: string, c: AiChats | null = null) => {
      bootFixtureCore({ realm: 'all', rules: [list(rows)] });
      queryClient.clear();
      const seen: (string | undefined)[] = [];
      const r = renderHook((p: { cid: string }) => { const v = useChatComputer(handle(atlas), c, 'a', true, p.cid); seen.push(v.k === 'found' ? v.at.id : undefined); return v; }, { wrapper: wrap, initialProps: { cid } });
      return { r, seen };
    };
    it.each([['All computers in the top bar', null], ['the top bar on the second one', topOn(atlasTwin)]] as const)('its computer deleted, only a second one with the same name and last four characters left, %s: not listed; a link from before opens the one there is', async (_n, c) => {
      const now = opened([atlasTwin, borealis], tail(atlas), c);
      await waitFor(() => expect(now.r.result.current).toMatchObject({ k: 'missing', ambiguous: false, renamed: false }));
      expect(now.seen.filter(Boolean)).toEqual([]);
      now.r.unmount();
      forgetOpenChat();
      const before = opened([atlasTwin, borealis], '', c);
      await waitFor(() => expect(before.r.result.current).toMatchObject({ k: 'found', at: { id: atlasTwin.id } }));
    });
    it.each([['All computers in the top bar', null], ['the top bar on the second one', topOn(atlasTwin)]] as const)('both listed, %s: opens its own; a link from before opens neither', async (_n, c) => {
      const now = opened([atlasTwin, atlas, borealis], tail(atlas), c);
      await waitFor(() => expect(now.r.result.current).toMatchObject({ k: 'found', at: { id: atlas.id } }));
      expect(now.seen).not.toContain(atlasTwin.id);
      now.r.unmount();
      forgetOpenChat();
      const before = opened([atlasTwin, atlas, borealis], '', c);
      await waitFor(() => expect(before.r.result.current).toMatchObject({ k: 'missing', ambiguous: true }));
      expect(before.seen.filter(Boolean)).toEqual([]);
    });
    it('its computer listed under another name, a second one with the old name: says renamed, also when the chat was never open here', async () => {
      const { r, seen } = opened([{ ...atlas, name: 'atlas-old' }, atlasTwin], tail(atlas));
      await waitFor(() => expect(r.result.current).toMatchObject({ k: 'missing', ambiguous: false, renamed: true }));
      expect(seen.filter(Boolean)).toEqual([]);
    });
    it.each([['it comes with the new name: opens', true], ['that read fails: said, with a retry', false]] as const)('its computer renamed since the list was read, the list being read again: never said to have another name; %s', async (_n, ok) => {
      const now = { ...atlas, name: 'atlas-v2' };
      const s = { next: false };
      bootFixtureCore({ realm: 'all', rules: [reply(containersRoute, () => (!s.next ? answers.ok({ data: { computers: [atlas, borealis] } })
        : ok ? answers.ok({ data: { computers: [now, borealis] } }, 300) : answers.refused(500, 'internal')))] });
      queryClient.clear();
      const before = renderHook(() => useChatComputer(handle(atlas), null, 'z'), { wrapper: wrap });
      await waitFor(() => expect(before.result.current.k).toBe('found'));
      before.unmount();
      await act(async () => { await queryClient.invalidateQueries({ refetchType: 'none' }); });
      s.next = true;
      const seen: string[] = [];
      const r = renderHook(() => { const v = useChatComputer(handle(now), null, 'a', true, tail(atlas)); seen.push(v.k === 'missing' && v.renamed ? 'renamed' : v.k); return v; }, { wrapper: wrap });
      await waitFor(() => expect(r.result.current).toMatchObject(ok ? { k: 'found', at: { id: atlas.id, name: 'atlas-v2' } } : { k: 'unread', failed: true }));
      expect(seen).not.toContain('renamed');
      expect(seen[0]).toBe('reading');
    });
    it('a link to another computer followed that is not listed, its own deleted meanwhile: gone back to, it never opens from before', async () => {
      const s = { rows: [atlas, borealis], slow: 0, asked: 0 };
      bootFixtureCore({ realm: 'all', rules: [reply(containersRoute, () => { s.asked++; return answers.ok({ data: { computers: s.rows } }, s.slow); })] });
      queryClient.clear();
      let seen: string[] = [];
      const r = renderHook((p: { cid: string }) => { const v = useChatComputer(handle(atlas), null, 'a', true, p.cid); seen.push(v.k); return v; }, { wrapper: wrap, initialProps: { cid: tail(atlas) } });
      await waitFor(() => expect(r.result.current).toMatchObject({ k: 'found', at: { id: atlas.id } }));
      r.rerender({ cid: tail(atlasTwin) });
      await waitFor(() => expect(r.result.current.k).toBe('missing'));
      s.rows = [borealis];
      await act(async () => { await queryClient.invalidateQueries(); });
      expect(r.result.current.k).toBe('missing');
      s.slow = 300;
      const asked = s.asked;
      act(() => { void queryClient.invalidateQueries(); });
      await waitFor(() => expect(s.asked).toBeGreaterThan(asked));
      seen = [];
      r.rerender({ cid: tail(atlas) });
      expect(r.result.current.k).toBe('reading');
      await waitFor(() => expect(r.result.current.k).toBe('missing'));
      expect(seen).not.toContain('found');
    });
    it('opened before, then opened again over an older list that has the earlier name (another realm\'s): never said to have another name', async () => {
      const now = { ...atlas, name: 'atlas-v2' };
      const s: { rows: unknown[]; wait?: number } = { rows: [now, borealis] };
      bootFixtureCore({ realm: 'all', rules: [reply(containersRoute, () => answers.ok({ data: { computers: s.rows } }, s.wait))] });
      queryClient.clear();
      const seen: string[] = [];
      const open = () => renderHook(() => { const v = useChatComputer(handle(now), null, 'a', true, tail(atlas)); seen.push(v.k === 'missing' && v.renamed ? 'renamed' : v.k); return v; }, { wrapper: wrap });
      const before = open();
      await waitFor(() => expect(before.result.current.k).toBe('found'));
      before.unmount();
      s.rows = [atlas, borealis];
      await act(async () => { await queryClient.refetchQueries(); });
      await act(async () => { await queryClient.invalidateQueries({ refetchType: 'none' }); });
      s.rows = [now, borealis];
      s.wait = 300;
      seen.length = 0;
      const r = open();
      await waitFor(() => expect(r.result.current).toMatchObject({ k: 'found', at: { id: atlas.id, name: 'atlas-v2' } }));
      expect(seen).not.toContain('renamed');
      expect(seen[0]).toBe('reading');
    });
    it('a link to another computer followed that is not listed yet: the one opened before is forgotten, so a link from before opens the only one there is', async () => {
      const s = { rows: [atlas, borealis] };
      bootFixtureCore({ realm: 'all', rules: [reply(containersRoute, () => answers.ok({ data: { computers: s.rows } }))] });
      queryClient.clear();
      const r = renderHook((p: { cid: string }) => useChatComputer(handle(atlas), null, 'a', true, p.cid), { wrapper: wrap, initialProps: { cid: tail(atlas) } });
      await waitFor(() => expect(r.result.current).toMatchObject({ k: 'found', at: { id: atlas.id } }));
      s.rows = [borealis];
      await act(async () => { await queryClient.invalidateQueries(); });
      r.rerender({ cid: tail(atlasTwin) });
      await waitFor(() => expect(r.result.current.k).toBe('missing'));
      s.rows = [atlasTwin, borealis];
      r.rerender({ cid: '' });
      await act(async () => { await queryClient.invalidateQueries(); });
      await waitFor(() => expect(r.result.current).toMatchObject({ k: 'found', at: { id: atlasTwin.id } }));
    });
    it('the same address with the other computer\'s end (its row pressed) opens on that one, and back again', async () => {
      const { r } = opened([atlasTwin, atlas], tail(atlas));
      await waitFor(() => expect(r.result.current).toMatchObject({ k: 'found', at: { id: atlas.id } }));
      r.rerender({ cid: tail(atlasTwin) });
      await waitFor(() => expect(r.result.current).toMatchObject({ k: 'found', at: { id: atlasTwin.id } }));
      r.rerender({ cid: tail(atlas) });
      await waitFor(() => expect(r.result.current).toMatchObject({ k: 'found', at: { id: atlas.id } }));
    });
  });

  it('while the list is out: reading; a failed list: unread with a retry that reads it again', async () => {
    const slow = hook(handle(borealis), top, [reply(containersRoute, () => answers.ok({ data: { computers: [] } }, 600_000))]);
    expect(slow.result.current.k).toBe('reading');
    slow.unmount();
    let asked = 0;
    const r = hook(handle(borealis), top, [reply(containersRoute, () => { asked++; return answers.refused(500, 'internal'); })]);
    await waitFor(() => expect(r.result.current.k).toBe('unread'));
    const before = asked;
    const cur = r.result.current;
    if (cur.k === 'unread') cur.retry();
    await waitFor(() => expect(asked).toBeGreaterThan(before));
  });

  it('the chat\'s own row: a rename heard while its first read is still out reads it once more after that read answers', async () => {
    const SID = 's-row';
    const REALM = W.realms[0]!.id;
    const BOREALIS: Target = { project: { id: borealis.project_id }, container: { id: borealis.id, server_name: borealis.server_name } };
    let name = 'Before', gets = 0;
    const row = () => ({ id: SID, name, first_message: 'hello', cwd: '/home/ada', realm: REALM, started_at: '2026-12-21T00:00:00Z', last_request_at: '2026-12-21T00:00:00Z', state: 'idle' });
    // The first read answers late, with the name from before the rename; every later read answers at once.
    const one = reply(agent.agentRoutes.session, () => { gets++; return answers.ok({ session: row(), attached: false }, gets === 1 ? 200 : 0); });
    bootFixtureCore({ realm: REALM, rules: [one] });
    queryClient.clear();
    const r = renderHook(() => useChatSessionRow(BOREALIS, REALM, SID), { wrapper: wrap });
    await waitFor(() => expect(gets).toBe(1));
    // Renamed (its menu, or a list row's) while that read is out.
    name = 'After';
    act(() => chatChanged({ computer: handle(borealis), target: borealis.id, realm: REALM, sid: SID }));
    await waitFor(() => expect(r.result.current?.title).toBe('After'));
    expect(gets).toBe(2);
  });

  it('the result is the same object while nothing about the computer changes', async () => {
    const r = hook(handle(borealis), top);
    await waitFor(() => expect(r.result.current.k).toBe('found'));
    const first = r.result.current;
    r.rerender();
    expect(r.result.current).toBe(first);
  });
});
