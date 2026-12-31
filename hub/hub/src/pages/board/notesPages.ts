// A Notes page as a tile: the computer's notebooks and their pages, read through core's Board requests
// (boardSend) for the picker, never kept. The tile stores ids only: the Notes view 'node' with {userId, nodeId}.
//
// Contract, in plain words:
//   - notebooksOf(body) → the notebooks Notes lists ({notebooks: [...]}) that the viewer can open: an id and the
//     viewer's own user id in it (both Notes ids, 24-28 lowercase letters and digits), a role other than 'none', and
//     the name (or '' for none). Sorted by name. A body without a `notebooks` list is unreadable: null (a failed read,
//     never "no notebooks").
//   - pagesOf(body) → {pages, total, answered, unread}: the nodes of type 'page' ({nodes: [...], total}) with a Notes id,
//     and their name ('' for none); total is the notebook's count when the answer gives one, else null; answered is how
//     many nodes the answer listed (the paging cursor moves by it); unread is how many of them were a page without a
//     Notes id or named no type (a node of another type is skipped and not counted). A body without a `nodes` list is
//     unreadable: null (a failed read that keeps its offset, never the end of the list).
//   - notesLink(text) → the ids in a Notes page address, or null. Only the address's path is read (never its query or
//     fragment): the address Notes' own address bar shows, /<notebookId>/<nodeId> (the whole path), gives {notebookId,
//     nodeId}, and the caller finds the viewer's user id in that notebook (notebooksOf); the route behind it, a path
//     ending …/notebook/<userId>/<nodeId>, gives {userId, nodeId}.
//   - useNotebooks(computer) → {rows, retry}: rows are the notebooks, null while reading, 'failed' when the read
//     failed (retry reads again); nothing is read for no computer or one that is not running (null). A computer
//     change drops the old answer and aborts its read.
//   - useNotesPages(computer, notebookId) → {pages, total, failed, loading, hasMore, more}: the first PAGE_SIZE pages, then
//     `more()` reads the next PAGE_SIZE (one read at a time; a failed one can be tried again). A new notebook or
//     computer starts again from the first page. The walk is whole only when its offsets reach the last count a
//     readable answer gave (a retry or an answer without a count keeps that count), no answer held a node it could
//     not show (that offset is read again) and no page came twice (the list moved: the walk starts again, the pages
//     shown stay).
import { boardSend, computerState } from '@core';
import { hubLocale } from '@kit/pure';
import { useCallback, useEffect, useRef, useState } from 'react';
import type { BoardComputer } from './computers';
import { boardTarget } from './termSessions';

export const PAGE_SIZE = 100;
const NOTES_ID = /^[0-9a-z]{24,28}$/;

export interface Notebook { readonly id: string; readonly name: string; readonly userId: string }
export interface NotesPage { readonly id: string; readonly name: string }

const rec = (v: unknown): Record<string, unknown> => (v && typeof v === 'object' && !Array.isArray(v) ? (v as Record<string, unknown>) : {});
const nameOf = (v: unknown): string => (typeof v === 'string' ? v.replace(/[\u0000-\u001f\u007f-\u009f\u2028\u2029]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 200) : '');
const byName = <T extends { name: string }>(a: T, b: T) => a.name.localeCompare(b.name, hubLocale());

export function notebooksOf(body: unknown): Notebook[] | null {
  const list = rec(body).notebooks;
  if (!Array.isArray(list)) return null;
  const out: Notebook[] = [];
  for (const it of list) {
    const r = rec(it), u = rec(r.user);
    if (typeof r.id !== 'string' || !NOTES_ID.test(r.id) || typeof u.id !== 'string' || !NOTES_ID.test(u.id) || u.role === 'none') continue;
    out.push({ id: r.id, name: nameOf(r.name), userId: u.id });
  }
  return out.sort(byName);
}

export function pagesOf(body: unknown): { pages: NotesPage[]; total: number | null; answered: number; unread: number } | null {
  const o = rec(body);
  if (!Array.isArray(o.nodes)) return null;
  const list: unknown[] = o.nodes;
  const pages: NotesPage[] = [];
  let unread = 0;
  for (const it of list) {
    const r = rec(it);
    // A node of another type is not a page (skipped). A page without a Notes id, or a node that names no type, is
    // one this list cannot show: counted, so the caller never takes the answer for the whole of its range.
    if (typeof r.type === 'string' && r.type !== 'page') continue;
    if (r.type !== 'page' || typeof r.id !== 'string' || !NOTES_ID.test(r.id)) { unread++; continue; }
    pages.push({ id: r.id, name: nameOf(r.name) });
  }
  return { pages, total: typeof o.total === 'number' && Number.isInteger(o.total) && o.total >= 0 ? o.total : null, answered: list.length, unread };
}

export type NotesLink = { readonly userId: string; readonly nodeId: string } | { readonly notebookId: string; readonly nodeId: string };

export function notesLink(text: string): NotesLink | null {
  const s = text.trim();
  // The path only: a Notes route in a query or a fragment (a help page's ?next=/notebook/…) is not this address's page.
  let path = s.replace(/[?#][\s\S]*$/, '');
  try { path = new URL(s).pathname; } catch { /* a bare path */ }
  const m = /\/notebook\/([0-9a-z]{24,28})\/([0-9a-z]{24,28})\/?$/.exec(path);
  if (m) return { userId: m[1]!, nodeId: m[2]! };
  const short = /^\/([0-9a-z]{24,28})\/([0-9a-z]{24,28})\/?$/.exec(path);
  return short ? { notebookId: short[1]!, nodeId: short[2]! } : null;
}

const keyOf = (c: BoardComputer | null) => (c && computerState(c.status) === 'running' ? c.project_id + '\n' + c.id + '\n' + (c.server_name ?? '') : '');

async function readNotebooks(computer: BoardComputer, signal: AbortSignal) {
  const get = (path: string) => boardSend({ kit: 'notes', index: 1 }, 'GET', path, { target: boardTarget(computer), signal });
  try {
    const caps = await get('/api/v1/notes/capabilities');
    if (rec(caps).hasNotebook === false) return [];
  } catch (error) {
    if (rec(error).status !== 404) throw error;
  }
  if (signal.aborted) return null;
  return notebooksOf(await get('/api/v1/notes/notebooks'));
}

export function useNotebooks(computer: BoardComputer | null): { readonly rows: readonly Notebook[] | null | 'failed'; readonly retry: () => void } {
  const key = keyOf(computer);
  const [tries, setTries] = useState(0);
  const [got, setGot] = useState<{ key: string; rows: Notebook[] | 'failed' } | null>(null);
  useEffect(() => {
    setGot(null);
    if (!key || !computer) return;
    const ac = new AbortController();
    readNotebooks(computer, ac.signal).then(
      (rows) => { if (!ac.signal.aborted) setGot({ key, rows: rows ?? 'failed' }); },
      () => { if (!ac.signal.aborted) setGot({ key, rows: 'failed' }); },
    );
    return () => ac.abort();
    // The key names the computer; the object changes with every list read.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, tries]);
  return { rows: got && got.key === key ? got.rows : null, retry: () => setTries((n) => n + 1) };
}

export interface NotesPages {
  readonly pages: readonly NotesPage[];
  readonly total: number | null;
  readonly loading: boolean;
  readonly failed: boolean;
  /** More pages than these are in the notebook (or the last read failed and can be tried again). */
  readonly hasMore: boolean;
  /** Reads the next PAGE_SIZE pages (nothing while a read runs or when every page is in). */
  readonly more: () => void;
}

interface PagesState {
  readonly key: string;
  readonly pages: NotesPage[];
  readonly offset: number;
  /** The last count a readable answer gave: a retry or an answer without one never forgets it. */
  readonly total: number | null;
  /** The page ids this walk has passed (the answers before `offset`): one of them again means the list moved. */
  readonly walk: ReadonlySet<string>;
  readonly loading: boolean;
  readonly failed: boolean;
  readonly done: boolean;
}
const NO_WALK: ReadonlySet<string> = new Set();

export function useNotesPages(computer: BoardComputer | null, notebookId: string | null): NotesPages {
  const at = keyOf(computer);
  const key = at && notebookId && NOTES_ID.test(notebookId) ? at + '\n' + notebookId : '';
  const [st, setSt] = useState<PagesState>({ key: '', pages: [], offset: 0, total: null, walk: NO_WALK, loading: false, failed: false, done: false });
  const ac = useRef<AbortController | null>(null);
  const read = useCallback((k: string, offset: number, prev: NotesPage[], known: number | null, walk: ReadonlySet<string>) => {
    if (!computer || !notebookId) return;
    ac.current?.abort();
    const c = new AbortController();
    ac.current = c;
    setSt({ key: k, pages: prev, offset, total: known, walk, loading: true, failed: false, done: false });
    boardSend({ kit: 'notes', index: 1 }, 'GET', '/api/v1/notes/notebooks/' + notebookId + '/nodes', { target: boardTarget(computer), query: { type: 'page', limit: PAGE_SIZE, offset }, signal: c.signal }).then(
      (body) => {
        if (c.signal.aborted) return;
        const r = pagesOf(body);
        // An unreadable answer is a failed read: the pages already in stay, and Try again reads the same offset.
        if (!r) { setSt((s) => ({ ...s, loading: false, failed: true })); return; }
        const seen = new Set(prev.map((p) => p.id));
        const pages = [...prev, ...r.pages.filter((p) => !seen.has(p.id))];
        // The count a readable answer gives replaces the one known; an answer without one keeps it.
        const total = r.total ?? known;
        // A page this walk already passed, sent again: the list moved under the walk, so its offsets no longer name
        // the same pages and one can be missing. Failed; Try again walks from the start (the pages shown stay).
        if (r.pages.some((p) => walk.has(p.id))) { setSt({ key: k, pages, offset: 0, total, walk: NO_WALK, loading: false, failed: true, done: false }); return; }
        // A node the list cannot show: its range is not all here. Failed, and Try again reads the same offset.
        if (r.unread > 0) { setSt({ key: k, pages, offset, total, walk, loading: false, failed: true, done: false }); return; }
        const answered = r.answered;
        const reached = total !== null && offset + answered >= total;
        // A short page (an empty one included) is the end only when no total says more: one that does contradicts it,
        // so the read is failed, its rows kept and the offset where they end, and Try again reads on from there.
        const short = answered < PAGE_SIZE;
        const torn = short && !reached && total !== null;
        const passed = new Set(walk);
        for (const p of r.pages) passed.add(p.id);
        setSt({ key: k, pages, offset: offset + answered, total, walk: passed, loading: false, failed: torn, done: reached || (short && !torn) });
      },
      () => { if (!c.signal.aborted) setSt((s) => ({ ...s, loading: false, failed: true })); },
    );
    // The key names computer and notebook.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);
  useEffect(() => {
    if (key) read(key, 0, [], null, NO_WALK);
    return () => ac.current?.abort();
  }, [key, read]);
  const cur = key && st.key === key ? st : null;
  const more = () => { if (cur && !cur.loading && !cur.done) read(key, cur.offset, cur.pages, cur.total, cur.walk); };
  return { pages: cur?.pages ?? [], total: cur?.total ?? null, loading: !!key && (!cur || cur.loading), failed: !!cur?.failed, hasMore: !!cur && !cur.done && !cur.loading, more };
}
