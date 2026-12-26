// whole-list.ts: every entry of a list the API answers in pages, for a chooser that must find any of them and for a number that
// counts them all. (The computers of the shown realm have their own reader with stricter proofs: power.ts useComputersAll.)
//
// Contract, in plain words:
//   - defineWholeList({name, route, input, rows, max?}) declares it. `name` is its own among all of them (the cache key), `input`
//     is page n's call (100 entries a page), `rows` turns one answer into its entries. An answer it cannot read throws there, and
//     the read fails: never an empty list.
//   - use({first, enabled, opening}) reads all pages one after the other in ONE read, up to `max` pages (WHOLE_PAGES_MAX: 2,000
//     entries), and answers when it is through. `first` is the caller's own answer of page 1: it shows at once, a page that is
//     not full is the whole list and nothing more is read, and when it changes (an entry was made or renamed) the list is read
//     again. A caller without a page of its own leaves `first` out. `firstIsAll`: what that answer itself says about being the
//     whole list, in place of its length. `opening`: another number starts from nothing, for a chooser that may offer no entry
//     of an earlier answer (a dialog counts its openings).
//   - rows: `first`, then every other entry read. more: what is not in `rows` yet, as the kit's pickers take it (ListMore);
//     undefined once nothing is missing, and while `enabled` is false.
//   - state: 'reading' (no answer yet), 'whole' (every entry is in `rows`), 'part' (the list is longer than `max` pages, or it
//     changed while it was read, twice), 'failed' (no answer, and the last read failed). A number may be shown, and "nothing
//     found" said, only at 'whole'. A later read that fails keeps the answer and sets `error` beside it.
//   - 'whole' needs the same total on every page and as many entries. Pages are read at different moments, so an entry added or
//     removed in between can push another one past the reader; the total moves with it, and the list is read once more. (The
//     entries alone do not show it: a removed one that was read already stands in for the one that was missed.)
//     It is still no proof that ONE entry is gone (one added and one removed keep the total): ask for that entry itself.
//   - An entry read on two pages is there once, as the first page had it.
//   - Each page has a time limit, so 'reading' always ends. Bound to the account, realm and generation like every core read.
import { useQuery } from '@tanstack/react-query';
import { useCallback, useEffect, useMemo, useRef } from 'react';
import { api, type HubError } from './api';
import { alive, capture, type Ctx } from './ctx';
import { noLaterPage } from './power';
import { prefix, useCore } from './query';
import type { CallInput, Route } from './routes';

/** The most pages one whole list takes (100 entries each). */
export const WHOLE_PAGES_MAX = 20;
const PAGE_ROWS = 100;
const PAGE_MS = 15_000;

export interface WholeList<T> {
  /** The caller's first page, then every other entry read; undefined until there is one of them. */
  readonly rows: T[] | undefined;
  readonly state: 'reading' | 'whole' | 'part' | 'failed';
  /** What `rows` leaves out, for a picker. */
  readonly more: { readonly state: 'loading' | 'missing'; readonly error?: unknown; readonly onRetry?: () => void } | undefined;
  /** The last read's failure, also beside an earlier answer. */
  readonly error: HubError | null;
  /** Reads the whole list again. */
  retry(): void;
}

interface Read<T> { readonly entries: readonly T[]; readonly whole: boolean }

export interface WholeListDef<T> {
  use(o?: { first?: readonly T[] | undefined; firstIsAll?: boolean | undefined; enabled?: boolean; opening?: number }): WholeList<T>;
}

const paginationOf = (raw: unknown): { total?: unknown; totalPages?: unknown } => {
  const p = (raw as { data?: { pagination?: unknown } | null } | null)?.data?.pagination;
  return p && typeof p === 'object' ? p : {};
};

/** Declares a list read as a whole (see the contract). */
export function defineWholeList<T extends { readonly id: string }>(def: {
  readonly name: string;
  readonly route: Route;
  readonly input: (page: number) => Pick<CallInput, 'query'>;
  readonly rows: (raw: unknown) => readonly T[];
  readonly max?: number;
}): WholeListDef<T> {
  const max = def.max ?? WHOLE_PAGES_MAX;

  async function walk(ctx: Ctx, signal: AbortSignal): Promise<Read<T> & { capped: boolean }> {
    const entries = new Map<string, T>();
    let counted: unknown;
    let steady = true;
    for (let page = 1; ; page += 1) {
      const raw = await api(def.route, { ...def.input(page), ctx, signal, timeoutMs: PAGE_MS });
      const rows = def.rows(raw);
      for (const r of rows) if (!entries.has(r.id)) entries.set(r.id, r);
      const { total, totalPages } = paginationOf(raw);
      if (page > 1 && total !== counted) steady = false;
      counted = total;
      // One page is one read: whole without a count. Several need the same count on each, and as many entries.
      if (noLaterPage(totalPages, page, rows.length, PAGE_ROWS)) return { entries: [...entries.values()], whole: page === 1 || (steady && total === entries.size), capped: false };
      if (page >= max) return { entries: [...entries.values()], whole: false, capped: true };
    }
  }

  async function read(ctx: Ctx, gen: number, signal: AbortSignal): Promise<Read<T>> {
    // The key's generation is the context's: a read that starts after it moved is not sent.
    if (ctx.gen !== gen || !alive(ctx)) throw { kind: 'not_sent', stale: true, notSent: true } as HubError;
    const got = await walk(ctx, signal);
    return got.whole || got.capped ? got : walk(ctx, signal);
  }

  return {
    use(o = {}) {
      const s = useCore();
      const { first, enabled = true, opening = 0 } = o;
      const short = first !== undefined && (o.firstIsAll ?? first.length < PAGE_ROWS);
      // A caller that brings its first page has the others read once that page is there and full.
      const on = enabled && !short && !('first' in o && first === undefined);
      const q = useQuery<Read<T>, HubError>({
        // Not the route's own id: a change's read-back of the route's other reads never waits for, or fails on, this one.
        queryKey: [...prefix(s), `whole:${def.name}`, opening],
        queryFn: ({ signal }) => read(capture(), s.gen, signal),
        enabled: on,
        staleTime: 30_000,
      });
      const { refetch } = q;
      const seen = useRef(first);
      useEffect(() => {
        if (!on || first === undefined) return;
        const changed = seen.current !== undefined && seen.current !== first;
        seen.current = first;
        if (changed) void refetch();
      }, [on, first, refetch]);
      const retry = useCallback(() => { void refetch(); }, [refetch]);

      const entries = short ? undefined : q.data?.entries;
      const rows = useMemo(() => {
        if (!first || !entries) return first || entries ? [...(first ?? entries ?? [])] : undefined;
        const mine = new Set(first.map((r) => r.id));
        return [...first, ...entries.filter((r) => !mine.has(r.id))];
      }, [first, entries]);
      const state: WholeList<T>['state'] = short ? 'whole' : q.data ? (q.data.whole ? 'whole' : 'part') : q.isError && !q.isFetching ? 'failed' : 'reading';
      const error = short || q.isFetching ? null : q.error;
      const more = useMemo<WholeList<T>['more']>(() => (
        !enabled || state === 'whole' ? undefined
          : state === 'reading' ? { state: 'loading' }
            : { state: 'missing', ...(error ? { error, onRetry: retry } : {}) }
      ), [enabled, state, error, retry]);
      return { rows, state, more, error, retry };
    },
  };
}
