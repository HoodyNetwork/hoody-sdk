// Vitest: a Notes page as a tile: what the notebook and page lists keep, a page address, and the pages
// read a hundred at a time on core's fixture transport.
import { answers, boardFixtureRoute, bootFixtureCore, CoreQueryProvider, fixtureWorld, reply } from '@core';
import { act, renderHook, waitFor } from '@testing-library/react';
import { createElement, type ReactNode } from 'react';
import { describe, expect, it } from 'vitest';
import type { BoardComputer } from './computers';
import { notebooksOf, notesLink, pagesOf, PAGE_SIZE, useNotebooks, useNotesPages } from './notesPages';

const ID = (c: string) => c.repeat(24);
const atlas = fixtureWorld.computers.find((c) => c.name === 'atlas')!;
const computer = { id: atlas.id, name: atlas.name, project_id: atlas.project_id, server_name: atlas.server_name, status: 'running' } as BoardComputer;
const wrapper = ({ children }: { children: ReactNode }) => createElement(CoreQueryProvider, null, children);

describe('notebooksOf / pagesOf / notesLink', () => {
  it('keeps the notebooks the viewer can open, with the viewer\'s own id, sorted by name', () => {
    expect(notebooksOf({ notebooks: [
      { id: ID('b'), name: 'Zeta', user: { id: ID('u'), role: 'guest' } },
      { id: ID('a'), name: ' Alpha\nteam ', user: { id: ID('v'), role: 'owner' } },
      { id: ID('c'), name: 'None', user: { id: ID('u'), role: 'none' } },
      { id: 'short', name: 'Bad id', user: { id: ID('u'), role: 'owner' } },
      { id: ID('d'), name: 'No user' },
      { id: ID('e'), user: { id: ID('w'), role: 'admin' } },
    ] })).toEqual([{ id: ID('e'), name: '', userId: ID('w') }, { id: ID('a'), name: 'Alpha team', userId: ID('v') }, { id: ID('b'), name: 'Zeta', userId: ID('u') }]);
    expect(notebooksOf({ notebooks: [] })).toEqual([]);
    // No notebooks list is an unreadable answer (a failed read), never "no notebooks".
    expect(notebooksOf([])).toBeNull();
    expect(notebooksOf({ notebooks: 'x' })).toBeNull();
    expect(notebooksOf({})).toBeNull();
  });

  it('keeps only pages with a Notes id, and the count when given', () => {
    expect(pagesOf({ nodes: [{ id: ID('1'), type: 'page', name: 'A' }, { id: ID('2'), type: 'folder', name: 'F' }, { id: 'x', type: 'page', name: 'Bad' }, { id: ID('3'), type: 'page' }], total: 9 }))
      .toEqual({ pages: [{ id: ID('1'), name: 'A' }, { id: ID('3'), name: '' }], total: 9, answered: 4, unread: 1 });
    expect(pagesOf({ nodes: [], total: -1 })).toEqual({ pages: [], total: null, answered: 0, unread: 0 });
    // A node of another type is skipped; a page without a Notes id, a node with no type and a non-object are unreadable.
    expect(pagesOf({ nodes: [{ id: ID('2'), type: 'folder' }, { id: ID('4') }, null, { id: 7, type: 'page' }] })).toMatchObject({ pages: [], answered: 4, unread: 3 });
    // No nodes list is an unreadable answer (a failed read), never the end of the list.
    expect(pagesOf(null)).toBeNull();
    expect(pagesOf({ total: 3 })).toBeNull();
    expect(pagesOf({ nodes: 'x' })).toBeNull();
  });

  it('reads the ids from a Notes page address: the route behind it, or the address bar\'s own short form; nothing else', () => {
    expect(notesLink(` https://n.example/notebook/${ID('u')}/${ID('p')}?x=1 `)).toEqual({ userId: ID('u'), nodeId: ID('p') });
    expect(notesLink(`/notebook/${ID('u')}/${ID('p')}`)).toEqual({ userId: ID('u'), nodeId: ID('p') });
    expect(notesLink(`/notebook/${ID('u')}/${ID('p')}x`)).toEqual({ userId: ID('u'), nodeId: ID('p') + 'x' });
    expect(notesLink(` https://notes.example/${ID('n')}/${ID('p')} `)).toEqual({ notebookId: ID('n'), nodeId: ID('p') });
    expect(notesLink(`/${ID('n')}/${ID('p')}/`)).toEqual({ notebookId: ID('n'), nodeId: ID('p') });
    // Only the path is read: a supported path keeps its own query or fragment; a Notes route in a query or fragment is not one.
    expect(notesLink(`https://n.example/notebook/${ID('u')}/${ID('p')}#top`)).toEqual({ userId: ID('u'), nodeId: ID('p') });
    expect(notesLink(`/notebook/${ID('u')}/${ID('p')}?x=1`)).toEqual({ userId: ID('u'), nodeId: ID('p') });
    expect(notesLink(`https://n.example/${ID('n')}/${ID('p')}?x=/notebook/a#b`)).toEqual({ notebookId: ID('n'), nodeId: ID('p') });
    for (const bad of [`https://help.example/guide?next=/notebook/${ID('u')}/${ID('p')}`, `https://help.example/guide#/notebook/${ID('u')}/${ID('p')}`, `/help?x=/notebook/${ID('u')}/${ID('p')}`, `/notebook/${ID('u')}/${ID('p')}/more`]) expect(notesLink(bad)).toBeNull();
    for (const bad of [`/notebook/${ID('u')}`, `/notebook/${ID('U')}/${ID('p')}`, `/notebook/${ID('u')}/${'p'.repeat(29)}`, `https://x.example/app/${ID('n')}/${ID('p')}`, `/${ID('n')}/${ID('p')}/more`, `${ID('n')}/${ID('p')}`, '']) expect(notesLink(bad)).toBeNull();
  });
});

describe('useNotesPages / useNotebooks', () => {
  it('reads a hundred pages, then the next hundred on More, until the count is reached', async () => {
    const offsets: string[] = [];
    bootFixtureCore({ rules: [reply(boardFixtureRoute('notes', 'GET', `/api/v1/notes/notebooks/${ID('n')}/nodes`), (req) => {
      offsets.push(req.query.offset + '/' + req.query.limit + '/' + req.query.type);
      const from = Number(req.query.offset);
      const n = Math.min(PAGE_SIZE, 150 - from);
      return answers.ok({ nodes: Array.from({ length: n }, (_, i) => ({ id: (from + i).toString(36).padStart(24, '0'), type: 'page', name: 'P' + (from + i) })), total: 150 });
    })] });
    const { result } = renderHook(() => useNotesPages(computer, ID('n')), { wrapper });
    await waitFor(() => expect(result.current.pages).toHaveLength(100));
    expect(result.current.hasMore).toBe(true);
    act(() => result.current.more());
    await waitFor(() => expect(result.current.pages).toHaveLength(150));
    expect(result.current.hasMore).toBe(false);
    act(() => result.current.more());
    expect(offsets).toEqual(['0/100/page', '100/100/page']);
  });

  it('an answer without its list is a failed read: notebooks fail (retry), and a later page keeps the pages and its offset', async () => {
    bootFixtureCore({ rules: [
      reply(boardFixtureRoute('notes', 'GET', '/api/v1/notes/capabilities'), answers.ok({ hasNotebook: true })),
      reply(boardFixtureRoute('notes', 'GET', '/api/v1/notes/notebooks'), () => answers.ok({})),
    ] });
    const books = renderHook(() => useNotebooks(computer), { wrapper });
    await waitFor(() => expect(books.result.current.rows).toBe('failed'));
    const offsets: number[] = [];
    let broken = true;
    bootFixtureCore({ rules: [reply(boardFixtureRoute('notes', 'GET', `/api/v1/notes/notebooks/${ID('n')}/nodes`), (req) => {
      const from = Number(req.query.offset);
      offsets.push(from);
      if (from > 0 && broken) return answers.ok({ total: 150 });
      const n = Math.min(PAGE_SIZE, 150 - from);
      return answers.ok({ nodes: Array.from({ length: n }, (_, i) => ({ id: (from + i).toString(36).padStart(24, '0'), type: 'page', name: 'P' + (from + i) })), total: 150 });
    })] });
    const { result } = renderHook(() => useNotesPages(computer, ID('n')), { wrapper });
    await waitFor(() => expect(result.current.pages).toHaveLength(100));
    act(() => result.current.more());
    await waitFor(() => expect(result.current.failed).toBe(true));
    expect(result.current.pages).toHaveLength(100);
    expect(result.current.hasMore).toBe(true);
    broken = false;
    act(() => result.current.more());
    await waitFor(() => expect(result.current.pages).toHaveLength(150));
    expect(offsets).toEqual([0, 100, 100]);
  });

  it('a later page with no nodes while its total says more: failed, the offset kept, and Try again reads it again', async () => {
    const offsets: number[] = [];
    let empty = true;
    bootFixtureCore({ rules: [reply(boardFixtureRoute('notes', 'GET', `/api/v1/notes/notebooks/${ID('n')}/nodes`), (req) => {
      const from = Number(req.query.offset);
      offsets.push(from);
      const n = from > 0 && empty ? 0 : Math.min(PAGE_SIZE, 150 - from);
      return answers.ok({ nodes: Array.from({ length: n }, (_, i) => ({ id: (from + i).toString(36).padStart(24, '0'), type: 'page', name: 'P' + (from + i) })), total: 150 });
    })] });
    const { result } = renderHook(() => useNotesPages(computer, ID('n')), { wrapper });
    await waitFor(() => expect(result.current.pages).toHaveLength(100));
    act(() => result.current.more());
    await waitFor(() => expect(result.current.failed).toBe(true));
    expect(result.current.pages).toHaveLength(100);
    expect(result.current.hasMore).toBe(true);
    empty = false;
    act(() => result.current.more());
    await waitFor(() => expect(result.current.pages).toHaveLength(150));
    expect(result.current.failed).toBe(false);
    expect(result.current.hasMore).toBe(false);
    expect(offsets).toEqual([0, 100, 100]);
  });

  it('a short page whose total says more keeps its rows, is failed, and reads on from where they end', async () => {
    const offsets: number[] = [];
    bootFixtureCore({ rules: [reply(boardFixtureRoute('notes', 'GET', `/api/v1/notes/notebooks/${ID('n')}/nodes`), (req) => {
      const from = Number(req.query.offset);
      offsets.push(from);
      const n = from === 0 ? 40 : Math.min(PAGE_SIZE, 90 - from);
      return answers.ok({ nodes: Array.from({ length: n }, (_, i) => ({ id: (from + i).toString(36).padStart(24, '0'), type: 'page', name: 'P' + (from + i) })), total: 90 });
    })] });
    const { result } = renderHook(() => useNotesPages(computer, ID('n')), { wrapper });
    await waitFor(() => expect(result.current.pages).toHaveLength(40));
    expect(result.current.failed).toBe(true);
    expect(result.current.hasMore).toBe(true);
    act(() => result.current.more());
    await waitFor(() => expect(result.current.pages).toHaveLength(90));
    expect(result.current.hasMore).toBe(false);
    expect(offsets).toEqual([0, 40]);
  });

  const nodes = (ids: number[]) => ids.map((i) => ({ id: i.toString(36).padStart(24, '0'), type: 'page', name: 'P' + i }));
  const range = (from: number, to: number) => Array.from({ length: Math.max(0, to - from) }, (_, i) => from + i);

  it('an empty retry with no usable total, after a total said more: the count is kept, still failed with Try again', async () => {
    const offsets: number[] = [];
    let step = 0;
    bootFixtureCore({ rules: [reply(boardFixtureRoute('notes', 'GET', `/api/v1/notes/notebooks/${ID('n')}/nodes`), (req) => {
      const from = Number(req.query.offset);
      offsets.push(from);
      step++;
      if (step === 1) return answers.ok({ nodes: nodes(range(0, 40)), total: 90 });
      if (step === 2) return answers.ok({ nodes: [] });
      if (step === 3) return answers.ok({ nodes: [], total: 'many' });
      return answers.ok({ nodes: nodes(range(from, 90)), total: 90 });
    })] });
    const { result } = renderHook(() => useNotesPages(computer, ID('n')), { wrapper });
    await waitFor(() => expect(result.current.pages).toHaveLength(40));
    expect(result.current).toMatchObject({ failed: true, hasMore: true, total: 90 });
    for (const n of [2, 3]) {
      act(() => result.current.more());
      await waitFor(() => expect(offsets).toHaveLength(n));
      await waitFor(() => expect(result.current.loading).toBe(false));
      expect(result.current).toMatchObject({ failed: true, hasMore: true, total: 90 });
      expect(result.current.pages).toHaveLength(40);
    }
    act(() => result.current.more());
    await waitFor(() => expect(result.current.pages).toHaveLength(90));
    expect(result.current).toMatchObject({ failed: false, hasMore: false, total: 90 });
    expect(offsets).toEqual([0, 40, 40, 40]);
  });

  it('a last page that repeats an earlier page while the total stands: failed, and Try again walks from the start', async () => {
    const offsets: number[] = [];
    let moved = true;
    bootFixtureCore({ rules: [reply(boardFixtureRoute('notes', 'GET', `/api/v1/notes/notebooks/${ID('n')}/nodes`), (req) => {
      const from = Number(req.query.offset);
      offsets.push(from);
      // The list moved by one under the walk: the second answer starts at the first answer's last page.
      if (from === 100 && moved) return answers.ok({ nodes: nodes(range(99, 149)), total: 150 });
      return answers.ok({ nodes: nodes(range(from, Math.min(from + PAGE_SIZE, 150))), total: 150 });
    })] });
    const { result } = renderHook(() => useNotesPages(computer, ID('n')), { wrapper });
    await waitFor(() => expect(result.current.pages).toHaveLength(100));
    act(() => result.current.more());
    await waitFor(() => expect(result.current.failed).toBe(true));
    expect(result.current.pages).toHaveLength(149);
    expect(result.current.hasMore).toBe(true);
    moved = false;
    act(() => result.current.more());
    await waitFor(() => expect(offsets).toEqual([0, 100, 0]));
    await waitFor(() => expect(result.current.loading).toBe(false));
    expect(result.current).toMatchObject({ failed: false, hasMore: true });
    act(() => result.current.more());
    await waitFor(() => expect(result.current.pages).toHaveLength(150));
    expect(result.current).toMatchObject({ failed: false, hasMore: false });
    expect(offsets).toEqual([0, 100, 0, 100]);
  });

  it('a node the list cannot show does not count toward the end: failed, and Try again reads the same offset', async () => {
    const offsets: number[] = [];
    let bad = true;
    bootFixtureCore({ rules: [reply(boardFixtureRoute('notes', 'GET', `/api/v1/notes/notebooks/${ID('n')}/nodes`), (req) => {
      const from = Number(req.query.offset);
      offsets.push(from);
      const list: unknown[] = nodes(range(from, 30));
      if (bad) list[29] = { id: 'x', type: 'page', name: 'Bad' };
      return answers.ok({ nodes: list, total: 30 });
    })] });
    const { result } = renderHook(() => useNotesPages(computer, ID('n')), { wrapper });
    await waitFor(() => expect(result.current.failed).toBe(true));
    expect(result.current.pages).toHaveLength(29);
    expect(result.current.hasMore).toBe(true);
    bad = false;
    act(() => result.current.more());
    await waitFor(() => expect(result.current.pages).toHaveLength(30));
    expect(result.current).toMatchObject({ failed: false, hasMore: false });
    expect(offsets).toEqual([0, 0]);
  });

  it('a failed read keeps what was read and can be tried again; no notebook or a stopped computer reads nothing', async () => {
    let fail = true;
    let reads = 0;
    bootFixtureCore({ rules: [
      reply(boardFixtureRoute('notes', 'GET', '/api/v1/notes/capabilities'), answers.ok({ hasNotebook: true })),
      reply(boardFixtureRoute('notes', 'GET', '/api/v1/notes/notebooks'), () => { reads++; return fail ? answers.refused(500, 'SERVER_ERROR') : answers.ok({ notebooks: [{ id: ID('n'), name: 'N', user: { id: ID('u'), role: 'owner' } }] }); }),
    ] });
    const { result } = renderHook(() => useNotebooks(computer), { wrapper });
    await waitFor(() => expect(result.current.rows).toBe('failed'));
    fail = false;
    act(() => result.current.retry());
    await waitFor(() => expect(result.current.rows).toEqual([{ id: ID('n'), name: 'N', userId: ID('u') }]));
    const stopped = renderHook(() => useNotebooks({ ...computer, status: 'stopped' }), { wrapper });
    const none = renderHook(() => useNotesPages(computer, null), { wrapper });
    let pageReads = 0;
    bootFixtureCore({ rules: [reply(boardFixtureRoute('notes', 'GET', `/api/v1/notes/notebooks/${ID('n')}/nodes`), () => { pageReads++; return answers.ok({ nodes: [] }); })] });
    const stoppedPages = renderHook(() => useNotesPages({ ...computer, status: 'stopped' }, ID('n')), { wrapper });
    await act(async () => { await new Promise((r) => setTimeout(r, 20)); });
    expect(stopped.result.current.rows).toBeNull();
    expect(none.result.current).toMatchObject({ pages: [], loading: false, hasMore: false });
    expect(stoppedPages.result.current).toMatchObject({ pages: [], loading: false, hasMore: false });
    expect(reads).toBe(2);
    expect(pageReads).toBe(0);
  });
});
