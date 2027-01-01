// The TODOs list's reads, in the realm shown: the list (GET /todos, with its store poll cursor), the cursor
// alone (GET /todos/revision, polled), and one todo with its thread (GET /todos/{id}, in the same realm view: a realm's
// view holds its own todos and the global ones, and a realm-pinned agent refuses any other realm). When the
// polled cursor moves past the list's, the list and the open todo are read again. Read-only: TODO actions are actions.ts.
// "The realm shown" is the page's (aiRealm.ts): under All realms the computer's own, named on every read, since the
// context's is then 'all', which these one-realm routes refuse unsent.
import { coreSource, defineRoute, isRealmOrGlobal, useCurrentComputer, type SourceError } from '@core';
import { useEffect, useMemo, useRef, useState } from 'react';
import { useAiRealm } from '../../aiRealm';
import { cursorOf, moved, threadOf, todoList, type Thread, type TodoList, type TodoRow } from './logic';

/** How many TODOs one answer holds. The list is read page by page, the first one shown at once. */
export const PAGE_ROWS = 500;
/** A page carries every TODO's text, which can be more than a route's usual megabyte. */
export const LIST_BYTES = 16 * 1024 * 1024;

export const todoRoutes = {
  list: defineRoute({ method: 'GET', path: '/todos', scope: 'agent', realm: 'realm', query: ['page', 'limit'], maxBytes: LIST_BYTES }),
  revision: defineRoute({ method: 'GET', path: '/todos/revision', scope: 'agent', realm: 'realm' }),
  todo: defineRoute({ method: 'GET', path: '/todos/:id', scope: 'agent', realm: 'realm' }),
} as const;

/** How often the store cursor is polled. */
export const POLL_MS = 10_000;

interface TodosPage { page: number; realm?: string }

const source = coreSource('ai', {
  reads: {
    'auto.todos': {
      route: todoRoutes.list,
      input: (p?: TodosPage) => ({ query: { page: p?.page ?? 1, limit: PAGE_ROWS }, ...(p?.realm ? { realm: p.realm } : {}) }),
      select: (raw) => todoList(raw, Date.now()),
    },
    'auto.todosRev': {
      route: todoRoutes.revision,
      input: (realm?: string) => (realm ? { realm } : {}),
      select: (raw) => cursorOf((raw as { revision?: unknown } | null)?.revision),
    },
    'auto.todo': {
      route: todoRoutes.todo,
      input: (p?: { id: string; realm?: string }) => (p ? { params: { id: p.id }, ...(p.realm ? { realm: p.realm } : {}) } : {}),
      select: (raw) => threadOf(raw, Date.now()),
    },
  },
});

/** What a list of several pages still lacks: `coming` while it is on its way and no page failed, `error` when a later page could not
 *  be read. */
export interface TodosRest {
  read: number;
  total: number;
  coming: boolean;
  error: SourceError | null;
  /** Reads again what could not be read, and nothing that is here. */
  retry: () => void;
}

export interface TodosRead {
  /** Every TODO read so far. */
  list: TodoList | undefined;
  /** Undefined once `list` holds every TODO: only then may a number be said, or that one is not there. */
  rest: TodosRest | undefined;
  isPending: boolean;
  /** The first page's read error. */
  error: SourceError | null;
  /** The cursor poll failed or answered malformed, or a later page could not be read again: the list shown may be out of date. */
  pollError: SourceError | null;
  refetch: () => void;
  /** Checks the cursor again. */
  repoll: () => void;
}

/** The page's one realm, named on the call; none (the context's) when it has none to name. Reads and actions both use it:
 *  a realm's view holds its global TODOs too, and a realm-pinned agent refuses any other realm. */
export function useNamedRealm(): string | undefined {
  const { realm } = useAiRealm();
  return isRealmOrGlobal(realm) ? realm : undefined;
}

/** The pages read so far as one list, in the order of the pages. One that moved between two reads can be on both: it is there once,
 *  as the later read had it. */
function joined(parts: readonly { data: TodoList | undefined; dataUpdatedAt: number }[]): TodoRow[] {
  const rows = new Map<string, TodoRow>(), at = new Map<string, number>();
  for (const p of parts) for (const r of p.data?.rows ?? []) {
    if (p.dataUpdatedAt < (at.get(r.key) ?? 0)) continue;
    at.set(r.key, p.dataUpdatedAt);
    rows.set(r.key, r);
  }
  return [...rows.values()];
}

/** The list, all its pages: the first one, then the others one after the other, as many as the first one's total asks for. A list of
 *  one page is one read. Pages answered at different cursors are no list yet (a TODO can stand on two of them, or on none): the older
 *  ones are read again until all are of one cursor. A list that was whole stays, with what is newer of its rows, until the next is. */
function useAllTodos(realm: string | undefined, o?: { enabled?: boolean; refetchInterval?: number }) {
  const at = realm === undefined ? {} : { realm };
  /** Whose list it is: the account, the realm and the computer. A kept list is never shown under another. */
  const key = source.useQueryHash<TodosPage>('auto.todos', { page: 1, ...at });
  const first = source.useQuery<TodoList, TodosPage>('auto.todos', { page: 1, ...at }, o);
  // An older agent knows no pages: its first answer holds them all.
  const held = first.data?.rows.length ?? 0, total = first.data?.total ?? 0;
  const pages = held < total ? Math.ceil(total / (held || PAGE_ROWS)) : 1;
  const [reached, setReached] = useState(2);
  const later = source.useQueries<TodoList, TodosPage>('auto.todos', Array.from({ length: Math.max(0, Math.min(reached, pages) - 1) }, (_, i) => ({ page: i + 2, ...at })), { enabled: o?.enabled !== false });
  const tail = later[reached - 2]?.data !== undefined;
  useEffect(() => { if (tail && reached < pages) setReached(reached + 1); }, [tail, reached, pages]);

  const all = [first, ...later];
  const revision = first.data?.revision;
  const read = later.length === pages - 1 && all.every((q) => q.data !== undefined);
  const whole = read && all.every((q) => q.data?.revision === revision);
  const busy = all.some((q) => q.isFetching);
  const failed = all.some((q) => q.isError);
  const answers = all.map((q) => q.dataUpdatedAt).join();
  // Read again at once three times, then at the pace of the poll: a store that keeps moving is not read without end.
  const tries = useRef(0);
  const again = useRef(() => {});
  again.current = () => {
    tries.current++;
    const newest = all.reduce((x, q) => (q.dataUpdatedAt >= x.dataUpdatedAt ? q : x), all[0]!).data?.revision;
    for (const q of all) if (q.data?.revision !== newest) void q.refetch({ cancelRefetch: false });
  };
  useEffect(() => {
    if (whole) tries.current = 0;
    if (whole || !read || busy || failed) return;
    if (tries.current < 3) return again.current();
    const id = setTimeout(() => again.current(), POLL_MS);
    return () => clearTimeout(id);
  }, [whole, read, busy, failed, answers]);

  const now = useMemo<TodoList | undefined>(
    () => first.data && (later.length === 0 ? first.data : { ...first.data, rows: joined(all) }),
    // eslint-disable-next-line react-hooks/exhaustive-deps -- `answers` moves with every page's answer
    [first.data, answers],
  );
  const [last, setLast] = useState<{ key: string; list: TodoList } | null>(null);
  // A list of one page too: it may grow into two.
  useEffect(() => { if (whole && now) setLast({ key, list: now }); }, [whole, now, key]);
  const kept = !whole && now && last?.key === key ? last.list : undefined;
  const list = useMemo<TodoList | undefined>(() => {
    if (!kept) return now;
    const newer = new Map(now?.rows.map((r) => [r.key, r]));
    return { ...kept, rows: kept.rows.map((r) => newer.get(r.key) ?? r) };
  }, [kept, now]);
  const lost = later.filter((q) => q.isError && !q.isFetching);
  const rest: TodosRest | undefined = now && !whole && !kept
    ? {
        read: Math.min(now.rows.length, now.total),
        total: now.total,
        coming: !first.isError && lost.length === 0,
        error: lost.find((q) => q.data === undefined)?.error ?? null,
        retry: () => { for (const q of all) if (q.isError) void q.refetch(); },
      }
    : undefined;
  /** A page that is here could not be read again: what is shown may be out of date. */
  const stale = rest?.error ? null : lost[0]?.error ?? null;
  return { first, list, rest, stale, refetch: () => { for (const q of all) void q.refetch(); } };
}

/** How often the menu reads the list again. */
const MENU_MS = 60_000;

/** How many TODOs stand under the page's "Needs you", for its row in the menu: the page's own list and rule, so both always say the
 *  same. Undefined while it is not known, and where the page has no computer or no one realm to read. */
export function useTodosWaiting(): number | undefined {
  const target = useCurrentComputer();
  const realm = useNamedRealm();
  const q = useAllTodos(realm, { enabled: !!target && realm !== undefined, refetchInterval: MENU_MS });
  return q.first.isError || q.rest ? undefined : q.list?.rows.filter((r) => r.tab === 'waiting').length;
}

/** The list, read again whenever the polled store cursor moves past the one it was read at. */
export function useTodos(): TodosRead {
  const realm = useNamedRealm();
  const { first: q, list, rest, stale, refetch } = useAllTodos(realm);
  const rev = source.useQuery<number, string | undefined>('auto.todosRev', realm, { refetchInterval: POLL_MS, enabled: q.data !== undefined });
  const listRev = q.data?.revision;
  const polled = rev.data;
  // The polled cursor that was last held against the list: each polled value triggers at most one re-read, even when the
  // re-read list answers at yet another cursor, and a list that answers newer than the last poll triggers none.
  // Cleared when the poll has no value (a realm or account change drops it).
  const handled = useRef<number | undefined>(undefined);
  useEffect(() => {
    if (polled === undefined) handled.current = undefined;
    else if (listRev !== undefined && handled.current !== polled) {
      handled.current = polled;
      if (moved(listRev, polled)) void source.invalidate(['auto.todos']);
    }
  }, [listRev, polled]);
  // The list answered at another cursor, whoever had it read (the poll, the menu, the person): the open TODO is read again after
  // it. Read beside it, its answer could be of a moment before the list's, and no later poll would tell.
  const lastRev = useRef(listRev);
  useEffect(() => {
    const was = lastRev.current;
    lastRev.current = listRev;
    if (was !== undefined && listRev !== undefined && listRev !== was) void source.invalidate(['auto.todo']);
  }, [listRev]);
  return {
    list,
    rest,
    isPending: q.isPending,
    error: q.error ?? null,
    pollError: rev.error ?? stale,
    refetch: () => {
      refetch();
      if (rev.error) void rev.refetch();
    },
    repoll: () => {
      if (stale) refetch();
      void rev.refetch();
    },
  };
}

export function useTodo(id: string | undefined) {
  const realm = useNamedRealm();
  return source.useQuery<Thread, { id: string; realm?: string } | undefined>('auto.todo', id ? { id, ...(realm ? { realm } : {}) } : undefined, { enabled: !!id });
}
