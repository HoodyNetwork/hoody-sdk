// The Support page's data minus its one browser-only hook (split out of data.ts so the terminal build shares it; the
// design notes are at the top of data.ts). data.ts re-exports every name here and keeps useCountPages (window focus,
// pageshow and visibility listeners). One core source and one unclaimed-send store: `source` is exported only for
// data.ts, never re-created.
import { alive, api, attemptFor, attemptStored, capture, coreSource, heldAttempts, holdAttempt, onAuthPurge, onBump, outcomeOf, useAttemptsVersion, useCan, useCore, type Ctx, type HeldAttempt, type HubError, type SourceTable } from '@core';
import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react';
import { candidateTickets, categoryFallback, cleanText, LIST_LIMIT, mergeMessages, PAGE_MAX, parseMessage, possibleMatch, reconcileCursors, refusedField, selectClosed, selectLimits, selectList, selectThread, sendVerdict, type AskedFrom, type browsingCountry, type Limits, type Message, type SendVerdict, type Thread, type Ticket, type TicketPage, type TicketStatus } from './logic';
import { routes } from './routes';

export type ListParams = { status: TicketStatus | null; cursor: string | null; limit: number };
type GetParams = { id: string; before: number | null };

export const supportTable: SourceTable = {
  reads: {
    list: {
      route: routes.list,
      input: (p: ListParams) => ({ query: { ...(p.status ? { status: p.status } : {}), ...(p.cursor ? { cursor: p.cursor } : {}), limit: Math.min(p.limit, PAGE_MAX) } }),
      select: selectList,
    },
    get: {
      route: routes.get,
      input: (p: GetParams) => ({ params: { id: p.id }, ...(p.before !== null ? { query: { before_seq: p.before } } : {}) }),
      select: (raw: unknown, p: GetParams) => selectThread(raw, p.id),
    },
    limits: { route: routes.limits, select: selectLimits },
  },
};
export const source = coreSource('support', supportTable);

export const invalidateSupport = () => source.invalidate(['list', 'get', 'limits']);

/** Support is the account's own: a token session sends nothing (core would refuse it unsent too). */
export const useAccount = () => useCan('account');

/** The same array object while every element is the same (a page list changes length as pages load, so it cannot be a
 *  hook's dependency list itself). */
function useSameList<T>(list: readonly T[]): readonly T[] {
  const ref = useRef(list);
  if (ref.current.length !== list.length || ref.current.some((x, i) => x !== list[i])) ref.current = list;
  return ref.current;
}

/** The list under one exact status filter (null = all), in the API's order (last update first; never sorted
 *  here): page one, then each Load more continues with the last page's cursor. A filter change starts again from
 *  page one (a cursor is bound to its filter), and so does another account (its cursors are bound to the account that
 *  read them). A refreshed page whose next cursor moved rebuilds the pages after it from the new cursor. */
/** How often an open list or thread reads again by itself (also in a terminal, which has no focus or visibility signal). */
export const REREAD_MS = 60_000;

export function useTickets(status: TicketStatus | null) {
  const account = useAccount();
  const shown = useCore().account;
  // `depth`: how many pages the person loaded (Load more); a refresh that rebuilds the chain reads back to it.
  type Pages = { status: TicketStatus | null; shown: string | null; cursors: (string | null)[]; depth: number; restarts: number };
  const [pages, setPages] = useState<Pages>({ status, shown, cursors: [null], depth: 1, restarts: 0 });
  // Every filter or account change drops the loaded pages and their cursors, a return to an earlier filter too: its old
  // cursors (and a later page's old error) never come back without a new Load more. The pages read in this very render
  // are already page one alone, so no old cursor is ever asked of the new account.
  const current = pages.status === status && pages.shown === shown;
  if (!current) setPages({ status, shown, cursors: [null], depth: 1, restarts: pages.restarts });
  const cursors = current ? pages.cursors : [null];
  const set = (c: (string | null)[], restarts = pages.restarts) => setPages({ status, shown, cursors: c, depth: c.length, restarts });
  // Read again every minute while the list is shown: a reply that arrives while Support is open shows in its row (the web
  // also reads again when the window or tab is shown again, data.ts; a terminal has no such signal).
  const qs = source.useQueries<TicketPage, ListParams>('list', cursors.map((cursor) => ({ status, cursor, limit: LIST_LIMIT })), { enabled: account, refetchInterval: REREAD_MS });
  const loaded = useSameList(qs.map((q) => q.data));
  // A restart reads page one afresh once the later pages are gone (their reads are not repeated): the cached page
  // one may still carry the refused cursor as its next one.
  useEffect(() => {
    if (pages.restarts > 0) void source.invalidate(['list']);
  }, [pages.restarts]);
  // A refreshed page that now ends elsewhere: the pages after it are read again from its new cursor, back to the depth
  // the person loaded.
  const rebuilt = current ? reconcileCursors(cursors, loaded, pages.depth) : null;
  const rebuiltKey = rebuilt ? JSON.stringify(rebuilt) : null;
  useEffect(() => {
    if (rebuiltKey === null) return;
    const next = JSON.parse(rebuiltKey) as (string | null)[];
    setPages((p) => (p.status === status && p.shown === shown ? { ...p, cursors: next } : p));
  }, [rebuiltKey, status, shown]);
  const rows = useMemo(() => {
    const seen = new Set<string>();
    const out: Ticket[] = [];
    for (const p of loaded) {
      for (const t of p?.tickets ?? []) {
        if (seen.has(t.id)) continue;
        seen.add(t.id);
        out.push(t);
      }
    }
    return out;
  }, [loaded]);
  const last = loaded[loaded.length - 1];
  const first = qs[0];
  const tail = qs[qs.length - 1];
  const error = first?.isError ? first.error : null;
  // A later page the server refused as INVALID_CURSOR. Page one sends no cursor, so only a Load more page can carry
  // this code.
  const cursorRefused = qs.some((q, i) => i > 0 && q.isError && (q.error as { code?: unknown } | null)?.code === 'INVALID_CURSOR');
  return {
    account,
    rows: first?.data ? rows : undefined,
    isPending: account && !!first?.isPending,
    error,
    /** A later page failed: the loaded rows stay, with a band and Try again. */
    partial: qs.slice(1).some((q) => q.isError),
    /** The later page's rejection, shown with the partial band's Details. */
    partialError: qs.slice(1).find((q) => q.isError)?.error ?? null,
    cursorRefused,
    dropped: loaded.reduce((n, p) => n + (p?.dropped ?? 0), 0),
    /** The list has requested another page, so all tickets it fetched stay in view. */
    paged: qs.length > 1,
    nextCursor: last?.nextCursor ?? null,
    loadingMore: qs.length > 1 && !!tail?.isPending,
    loadMore: () => {
      if (!last?.nextCursor) return;
      set([...cursors, last.nextCursor]);
    },
    /** A cursor the server no longer takes (422 INVALID_CURSOR): start again from page one, read afresh. */
    restart: () => set([null], pages.restarts + 1),
    refetch: () => void source.invalidate(['list']),
    /** The partial band's Try again: a refused cursor starts again from page one (reading it again cannot help). */
    retryPartial: () => (cursorRefused ? set([null], pages.restarts + 1) : void source.invalidate(['list'])),
  };
}

/** One ticket's thread: the latest page (which marks it read on the server), plus each older page asked for. Each
 *  latest-page answer re-reads the list, so its unread mark and the nav count follow the read. */
export function useThread(id: string | undefined, o: { paused?: boolean } = {}) {
  const account = useAccount();
  const [older, setOlder] = useState<{ id: string | undefined; before: number[] }>({ id, before: [] });
  const before = older.id === id ? older.before : [];
  const params: GetParams[] = id ? [{ id, before: null }, ...before.map((b) => ({ id, before: b }))] : [];
  // An open thread reads again every minute too: a reply that arrives while it is read shows under the last message.
  // Paused while something covers the thread (the New ticket drawer): a latest-page read marks the ticket read.
  const qs = source.useQueries<Thread, GetParams>('get', params, { enabled: account && !!id, refetchInterval: o.paused ? false : REREAD_MS });
  const latest = qs[0];
  const tail = qs.length > 1 ? qs[qs.length - 1] : undefined;
  const pages = qs.map((q) => q.data);
  const samePages = useSameList(pages);
  const messages = useMemo(() => samePages.reduce<Message[]>((all, p) => (p ? mergeMessages(all, p.messages) : all), []), [samePages]);
  const oldest = pages[pages.length - 1];
  const readAt = latest?.isSuccess ? latest.dataUpdatedAt : 0;
  useEffect(() => {
    if (readAt) void source.invalidate(['list']);
  }, [readAt]);
  // Page i + 1 reads the messages before `before[i]`, so it meets page i when page i starts at or before that seq. New
  // messages move the latest page up past the first older page (a reply arrived, or one's own was sent): one read of
  // the page just before the latest one bridges the two, so the history read with Show older stays. When that bridge
  // does not reach either (more than a page arrived), start again from the latest page rather than show a gap.
  const firsts = qs.map((q) => q.data?.messages.reduce((m, x) => Math.min(m, x.seq), Infinity) ?? Infinity);
  const gapAt = before.findIndex((b, i) => firsts[i] !== undefined && firsts[i] !== Infinity && firsts[i]! > b);
  const latestFirst = firsts[0] ?? Infinity;
  useEffect(() => {
    if (gapAt < 0) return;
    if (gapAt === 0) setOlder({ id, before: [latestFirst, ...before] });
    else setOlder({ id, before: [] });
    // eslint-disable-next-line react-hooks/exhaustive-deps -- once for each gap: the pages it names are in `before`
  }, [gapAt, latestFirst, id]);
  return {
    ticket: latest?.data?.ticket,
    messages,
    hasOlder: (oldest ?? latest?.data)?.hasOlder ?? false,
    /** Show older was used: the thread holds pages before its latest one. */
    olderLoaded: before.length > 0,
    isPending: !!latest?.isPending,
    error: latest?.isError ? latest.error : null,
    /** The last Show older read failed: its band offers Try again, which reads that same page again. */
    olderError: tail?.isError ? tail.error : null,
    loadingOlder: !!tail && (tail.isPending || tail.isFetching),
    showOlder: () => {
      if (tail?.isError) {
        void tail.refetch();
        return;
      }
      const first = messages[0];
      if (!id || !first || before.includes(first.seq)) return;
      setOlder({ id, before: [...before, first.seq] });
    },
    refetch: () => latest?.refetch(),
  };
}

/** Mark all read: the API has no call of its own for it; reading a ticket's latest page is what marks it read, so each
 *  unread ticket is read once (one message is enough), one after the other. A ticket that is gone is left out. One
 *  that fails by itself does not keep the rest from being read; a refusal that would meet every ticket (no answer, not
 *  allowed, too many requests, support not available) ends the run. Either way the first error is reported, with the
 *  tickets that were not read (`left`): another try takes those alone, because a ticket already read may hold a newer
 *  reply by then. The list and the count are then read again, whatever came of it. A switch of account ends the run and
 *  reports nothing. */
export function useMarkTicketsRead() {
  const [running, setRunning] = useState(false);
  // One run at a time: Try again on an older toast does not start a second one beside it.
  const busy = useRef(false);
  const run = useCallback(async (ids: readonly string[]): Promise<{ error: unknown; left: readonly string[] } | null> => {
    if (busy.current) return null;
    busy.current = true;
    const ctx = capture();
    let failed: { error: unknown } | null = null;
    const left: string[] = [];
    setRunning(true);
    try {
      for (const [i, id] of ids.entries()) {
        if (!alive(ctx)) return null;
        try {
          await api(routes.get, { params: { id }, query: { limit: 1 }, ctx });
        } catch (e) {
          const { code, status } = (e ?? {}) as { code?: unknown; status?: unknown };
          if (code === 'SUPPORT_TICKET_NOT_FOUND') continue;
          failed ??= { error: e };
          if (typeof status !== 'number' || [401, 403, 429, 502, 503, 504].includes(status)) {
            left.push(...ids.slice(i));
            break;
          }
          left.push(id);
        }
      }
      return alive(ctx) && failed ? { ...failed, left } : null;
    } finally {
      busy.current = false;
      setRunning(false);
      void source.invalidate(['list']);
    }
  }, []);
  return { running, run };
}

export function useLimits(enabled = true) {
  const account = useAccount();
  return source.useQuery<Limits, void>('limits', undefined, { enabled: account && enabled });
}

// ---- Writes ----

/** The attempts' locks: one new ticket at a time per account, one reply and one close at a time per ticket. */
export const CREATE_LOCK = 'support:create';
export const replyLock = (ticket: string) => `support:reply:${ticket}`;
export const closeLock = (ticket: string) => `support:close:${ticket}`;
export const BY_CREATE = 'support:create';
export const BY_REPLY = 'support:reply';
export const BY_CLOSE = 'support:close';

/** What an attempt holds outside the stored record: the exact text sent. Lost on reload, never stored. */
export interface Draft {
  readonly subject?: string;
  readonly category?: string;
  readonly body: string;
  /** A one-field form's original input (parts/OneField.tsx), before trimming and adding its place. Only the composed body
   *  goes on the wire. */
  readonly serverRequest?: OneFieldInput<ReturnType<typeof browsingCountry>>;
  readonly askTeam?: OneFieldInput<AskedFrom>;
}
/** What a person typed into a one-field form, where they were as it opened, and whose it is. */
export interface OneFieldInput<P> {
  readonly text: string;
  readonly place: P;
  readonly account: Ctx['account'];
  readonly realm: Ctx['realm'];
}
/** The one-field forms, by the Draft field that holds their input. */
export type OneFieldOrigin = 'serverRequest' | 'askTeam';
const drafts = new Map<string, Draft>();
export const draftOf = (holdId: string): Draft | undefined => drafts.get(holdId);
// A sign-out forgets the text of held sends too, as it does the released drafts and close waits below: a long-lived
// runtime (the terminal, the one-file Hub) must not keep a signed-out account's ticket text in memory.
onAuthPurge(() => drafts.clear());

// A single CREATE_LOCK still admits the write. Late answers and released drafts belong to their
// originating form, even if the other form has since sent a ticket with the same subject and category.
type Origin = 'support' | OneFieldOrigin;
export const originOf = (draft: Draft): Origin => draft.serverRequest ? 'serverRequest' : draft.askTeam ? 'askTeam' : 'support';
const recoveryKey = (lock: string, origin: Origin) => origin === 'support' ? lock : `${lock}:${origin}`;

/** The stored hold's plain metadata: never the text. */
export interface AttemptMeta {
  readonly ticket: string | null;
  readonly category: string | null;
}
export const metaOf = (h: HeldAttempt): AttemptMeta => {
  const m = (h.meta ?? {}) as { ticket?: unknown; category?: unknown };
  return { ticket: typeof m.ticket === 'string' ? m.ticket : null, category: typeof m.category === 'string' ? m.category : null };
};

// The holds whose Stop tracking is out (this tab), by id, with the account that pressed it. core hides a hold while its
// removal is queued; the page keeps showing it (and its draft, which goes only once freed) with a busy Stop tracking
// until storage answers: a refused removal never made it vanish in between.
const stopping = new Map<string, { h: HeldAttempt; account: string | null }>();
let stoppingVersion = 0;
const stoppingSubs = new Set<() => void>();
const stoppingChanged = () => {
  stoppingVersion++;
  for (const f of [...stoppingSubs]) f();
};
const subscribeStopping = (f: () => void) => (stoppingSubs.add(f), () => void stoppingSubs.delete(f));

// When a close refused busy may be sent again, per account and ticket. Kept here, not in the thread on screen: leaving
// the ticket and opening it again (the thread mounts anew) keeps the time its answer named.
const closeWaits = new Map<string, number>();
let closeWaitsVersion = 0;
const closeWaitSubs = new Set<() => void>();
const closeWaitKey = (account: string | null, ticket: string) => `${account ?? ''}\n${ticket}`;
/** The close-again time of `ticket` under the account shown, and its setter (undefined: no wait). A time already past
 *  reads as none. */
export function useCloseWait(ticket: string): [number | undefined, (till: number | undefined) => void] {
  useSyncExternalStore((f) => (closeWaitSubs.add(f), () => void closeWaitSubs.delete(f)), () => closeWaitsVersion, () => closeWaitsVersion);
  const account = useCore().account;
  const key = closeWaitKey(account, ticket);
  const till = closeWaits.get(key);
  const set = useCallback((next: number | undefined) => {
    if (next === undefined) closeWaits.delete(key);
    else closeWaits.set(key, next);
    closeWaitsVersion++;
    for (const f of [...closeWaitSubs]) f();
  }, [key]);
  return [till !== undefined && till > Date.now() ? till : undefined, set];
}
/** Forget every close-again time (sign-out, and tests). */
export function clearCloseWaits(): void {
  closeWaits.clear();
  closeWaitsVersion++;
  for (const f of [...closeWaitSubs]) f();
}
onAuthPurge(clearCloseWaits);

// The drafts a Stop tracking let go, per account and lock, until the form of that lock takes them. Kept here, not in
// the box that pressed it: leaving the ticket while storage confirms mounts a new box, which takes the text then.
const released = new Map<string, Draft>();
let releasedVersion = 0;
const releasedSubs = new Set<() => void>();
const releasedChanged = () => {
  releasedVersion++;
  for (const f of [...releasedSubs]) f();
};
/** The draft a Stop tracking released for `lock` under the account shown, and `take`, which hands it over once (the
 *  form makes it its own text) and forgets it. */
export function useReleasedDraft(lock: string, origin: Origin = 'support'): { draft: Draft | undefined; take: () => Draft | undefined } {
  useSyncExternalStore((f) => (releasedSubs.add(f), () => void releasedSubs.delete(f)), () => releasedVersion, () => releasedVersion);
  const key = closeWaitKey(useCore().account, recoveryKey(lock, origin));
  const take = useCallback(() => {
    const d = released.get(key);
    if (d === undefined) return undefined;
    released.delete(key);
    releasedChanged();
    return d;
  }, [key]);
  return { draft: released.get(key), take };
}
/** Forget every released draft (sign-out, and tests). */
export function clearReleasedDrafts(): void {
  released.clear();
  releasedChanged();
}
onAuthPurge(clearReleasedDrafts);

/** True while this hold's Stop tracking waits for storage (its control shows busy). */
export function useStopping(id: string): boolean {
  useSyncExternalStore(subscribeStopping, () => stoppingVersion, () => stoppingVersion);
  return stopping.has(id);
}

/** The attempts held now for a lock (this account's, any tab), re-read when core's holds change; a hold whose Stop
 *  tracking is still out stays in its place. */
export function useHeld(lock: string | null): readonly HeldAttempt[] {
  useAttemptsVersion();
  useSyncExternalStore(subscribeStopping, () => stoppingVersion, () => stoppingVersion);
  if (!lock) return [];
  const held = heldAttempts(lock);
  const account = capture().account;
  const kept = [...stopping.values()].filter((x) => x.h.lock === lock && x.account === account && !held.some((h) => h.id === x.h.id)).map((x) => x.h);
  return kept.length ? [...held, ...kept].sort((a, b) => a.startedAt - b.startedAt) : held;
}

export interface SendResult {
  readonly verdict: SendVerdict | 'held' | 'notSent';
  readonly code?: string;
  readonly status?: number;
  /** Retry-After of a refused send, in milliseconds. */
  readonly retryAfterMs?: number;
  /** The refusal's data (field, rule, limit…), as the server gave it. */
  readonly data?: unknown;
  readonly error?: unknown;
  readonly ticket?: Ticket;
  readonly cleaned?: boolean;
  /** The held attempt, when the answer was lost. */
  readonly hold?: string;
}

const cleanedOf = (raw: unknown): boolean => {
  const d = (raw as { data?: { cleaned?: unknown } } | null)?.data?.cleaned ?? (raw as { cleaned?: unknown } | null)?.cleaned;
  return !!d && typeof d === 'object' && Object.values(d as Record<string, unknown>).some((v) => Array.isArray(v) && v.length > 0);
};
/** A support 503 with its own code is a definite refusal, and so is a duplicate whatever core called it: its error reads failed in the banner's Details,
 *  never "may have gone through". */
const definite = (e: unknown): unknown => (e && typeof e === 'object' ? { ...(e as object), kind: 'failed', pending: false } : e);
const DEFINITE_ANSWER: readonly SendVerdict[] = ['busy', 'unavailable', 'duplicate'];

/** The ticket a create or a reply answers with (`want`: the ticket a reply was sent to; any for a create), when the
 *  answer also carries the message it stored: a whole message from the person whose text is the draft as the server
 *  stores it (cleanText, the rule a possible match uses). Another message proves nothing of this send. */
const ticketOf = (raw: unknown, want: string | null, body: string): Ticket | undefined => {
  const o = raw as { data?: { ticket?: unknown; message?: unknown }; ticket?: unknown; message?: unknown } | null;
  const d = o?.data?.ticket ?? o?.ticket;
  const m = parseMessage(o?.data?.message ?? o?.message);
  if (!m || m.from !== 'you' || m.body !== cleanText(body, false)) return undefined;
  return selectClosed({ data: d }, want) ?? undefined;
};

/** How long a create, a reply or a close waits for its answer. Past it the outcome is unknown, as with any lost answer:
 *  the attempt stays held, and the banner offers Check again and Stop tracking. Without a bound a connection that never
 *  answers would leave the send busy, with neither, for as long as the browser keeps it open. */
const WRITE_TIMEOUT_MS = 60000;

/** One send under its held attempt. The hold is taken first; without it nothing is sent. */
/** A send's request(s) under its hold. `held()`: whether the hold is still this send's in the stored truth (not freed by
 *  another tab's Stop tracking meanwhile); a call that would send a second request reads it first. */
type SendCall = (key: string, ctx: ReturnType<typeof capture>, held: () => boolean) => Promise<unknown>;

async function send(lock: string, by: string, meta: AttemptMeta, draft: Draft, call: SendCall): Promise<SendResult> {
  const ctx = capture();
  const at: SentAt = { lock, draft, ctx, hold: null, freed: false };
  const r = await sendOnce(lock, by, meta, draft, call, ctx, at);
  SENT_CTX.set(r, at);
  return r;
}

async function sendOnce(lock: string, by: string, meta: AttemptMeta, draft: Draft, call: SendCall, ctx: Ctx, at: SentAt): Promise<SendResult> {
  const got = await holdAttempt(lock, { by, meta });
  if (!got.ok) return { verdict: got.code === 'HELD' ? 'held' : 'notSent', code: got.code };
  const hold = got.hold;
  at.hold = hold.id;
  // Whether the hold was freed while the send was out (another tab's Stop tracking): its answer then
  // belongs to no box, since the lock may have taken newer text since. Read from the stored truth (core's authority
  // read, not the display list); an unreadable store counts as freed: the answer is dropped (said nowhere),
  // never kept on a guess. The read, release() and keepAnswer run in one microtask chain, so no other tab's write
  // lands between them.
  const freedMeanwhile = () => attemptStored(hold.id, by).s !== 'ok';
  if (!alive(ctx)) {
    hold.release();
    return { verdict: 'notSent' };
  }
  drafts.set(hold.id, draft);
  try {
    const raw = await call(hold.key, ctx, () => !freedMeanwhile());
    // A success answer proves the send only when it carries the ticket it was sent for and the message it stored
    // (create and reply both answer them): any other success body says the server took something, not what. The hold and the draft stay for Check
    // again, as with a lost answer; nothing is discarded on an answer that cannot be read.
    const ticket = ticketOf(raw, meta.ticket, draft.body);
    if (!ticket) {
      hold.sent();
      void invalidateSupport();
      return { verdict: 'unknown', hold: hold.id };
    }
    at.freed = freedMeanwhile();
    hold.release();
    drafts.delete(hold.id);
    void invalidateSupport();
    return { verdict: 'sent', cleaned: cleanedOf(raw), ticket };
  } catch (e) {
    const err = e as HubError | null;
    const code = typeof err?.code === 'string' ? err.code : undefined;
    const status = typeof err?.status === 'number' ? err.status : undefined;
    const verdict = sendVerdict(outcomeOf(e, true), code);
    const ra = typeof err?.retryAfterMs === 'number' && err.retryAfterMs > 0 ? err.retryAfterMs : typeof err?.retryAfter === 'number' && err.retryAfter > 0 ? err.retryAfter * 1000 : undefined;
    const facts = { ...(code ? { code } : {}), ...(status !== undefined ? { status } : {}), ...(ra !== undefined ? { retryAfterMs: ra } : {}), data: err?.data, error: DEFINITE_ANSWER.includes(verdict) ? definite(e) : e };
    if (verdict === 'unknown') {
      hold.sent();
      void invalidateSupport();
      return { verdict, hold: hold.id, ...facts };
    }
    // A definite answer: the attempt ends, the draft unlocks. The next deliberate press is a new attempt (new key).
    at.freed = freedMeanwhile();
    hold.release();
    drafts.delete(hold.id);
    // A duplicate's earlier copy is saved: the list and the thread read it again.
    if (verdict === 'notFound' || verdict === 'closedForGood' || verdict === 'messageCap' || verdict === 'duplicate') void invalidateSupport();
    return { verdict, ...facts };
  }
}

/** A send's answer whose box or drawer was left before it came (the Thread is keyed per ticket; the palette can leave
 *  the New ticket drawer): kept, in this module's memory like the draft, for the next box or drawer of the same lock,
 *  so a definite refusal is still said and its text is still there to edit, and a created ticket still opens. One per
 *  lock and origin, under the send's own context: another account or realm, a sign-out or a reset never shows it (`alive`), every
 *  entry is dropped at the bump or purge that ends its context, and an answer that comes after that end is never kept.
 *  Never kept: a lost answer ('unknown': its hold is the stored record, and
 *  the banner reads it), nothing sent ('held', 'notSent': no answer came, no text was taken), and an answer whose hold
 *  was freed while it was out (another tab's Stop tracking: the lock may hold newer text since). */
export interface Unclaimed {
  readonly origin: Origin;
  readonly result: SendResult;
  readonly draft: Draft;
  /** The send's hold: a created ticket opens only in a drawer that showed this hold (NewTicket); a box that shows any
   *  other hold of the lock drops the answer unsettled (a newer send, perhaps another tab's, holds the lock now). */
  readonly hold: string;
  /** When the answer came (Date.now()): a busy refusal's wait counts from here, not from when a box takes it. */
  readonly at: number;
}
interface SentAt {
  readonly lock: string;
  readonly draft: Draft;
  readonly ctx: Ctx;
  hold: string | null;
  freed: boolean;
}
const unclaimed = new Map<string, Unclaimed & { readonly ctx: Ctx }>();
const unclaimedListeners = new Set<() => void>();
let unclaimedVersion = 0;
const unclaimedChanged = () => {
  unclaimedVersion++;
  for (const l of unclaimedListeners) l();
};
const SENT_CTX = new WeakMap<SendResult, SentAt>();
/** At most this many kept answers, one per lock and origin. A still-wanted answer is never pushed out:
 *  past the cap, one of an ended context goes first (the oldest); with none, the new answer is not kept. */
const UNCLAIMED_MAX = 8;
/** Room for a kept answer of `lock`, given the kept answers oldest first (`alive`: its context still shown): drop the
 *  named lock's entry (`drop`: its own older answer, or the oldest of an ended context past the cap) and keep the new
 *  one, or `null`: the cap is full of answers still wanted, so the new one is not kept. */
export function roomFor(entries: readonly (readonly [lock: string, alive: boolean])[], lock: string, max: number): { readonly drop: string | null } | null {
  if (entries.some(([l]) => l === lock)) return { drop: lock };
  if (entries.length < max) return { drop: null };
  const dead = entries.find(([, a]) => !a);
  return dead ? { drop: dead[0] } : null;
}
// Any bump (a switch of account or realm, a fallback, an end) ends every context a kept answer was kept under, and a
// sign-out purges: drop them all then, whether or not a support page is mounted.
const clearUnclaimed = () => {
  if (unclaimed.size === 0) return;
  unclaimed.clear();
  unclaimedChanged();
};
onBump(clearUnclaimed);
onAuthPurge(clearUnclaimed);

/** Keep a send's answer for the next box of its lock: called by the box that sent it when it was left before the answer. */
export function keepAnswer(result: SendResult): void {
  const at = SENT_CTX.get(result);
  if (!at?.hold || at.freed || !alive(at.ctx) || result.verdict === 'unknown' || result.verdict === 'held' || result.verdict === 'notSent') return;
  const origin = originOf(at.draft);
  const key = recoveryKey(at.lock, origin);
  const room = roomFor([...unclaimed].map(([l, e]) => [l, alive(e.ctx)] as const), key, UNCLAIMED_MAX);
  if (!room) return;
  if (room.drop !== null) unclaimed.delete(room.drop);
  unclaimed.set(key, { origin, result, draft: at.draft, ctx: at.ctx, hold: at.hold, at: Date.now() });
  unclaimedChanged();
}

/** The kept answer of a lock (read in render, re-read when one is kept or taken), and taking it: the box takes it in an
 *  effect, and settles it only when `take` says it was this very entry (once, whatever re-runs the effect). One of
 *  another context is never shown. */
export function useUnclaimed(lock: string | null, origin: Origin = 'support'): { readonly kept: Unclaimed | null; readonly take: (e: Unclaimed) => boolean } {
  const sub = useCallback((l: () => void) => {
    unclaimedListeners.add(l);
    return () => void unclaimedListeners.delete(l);
  }, []);
  const v = () => unclaimedVersion;
  useSyncExternalStore(sub, v, v);
  const key = lock && recoveryKey(lock, origin);
  const e = key ? unclaimed.get(key) : undefined;
  const kept = e && alive(e.ctx) ? e : null;
  const take = useCallback(
    (want: Unclaimed) => {
      if (!key || want.origin !== origin || unclaimed.get(key) !== want) return false;
      unclaimed.delete(key);
      unclaimedChanged();
      return true;
    },
    [key, origin],
  );
  return { kept, take };
}

/** Tests only: the locks with a kept answer, oldest first (one of a dead context is hidden by `alive`, so only this
 *  shows it). */
export function unclaimedLocksForTests(): string[] {
  return [...unclaimed.keys()];
}

/** Tests only. */
export function resetUnclaimedForTests(): void {
  unclaimed.clear();
  unclaimedChanged();
}

/** True only for an answered, definite refusal of the category itself (400 SUPPORT_FIELD_INVALID naming `category`,
 *  while the context lives): the API took nothing, so the key holds nothing. A lost, late or pending answer, or any
 *  other refusal, is not one. */
export function categoryRefused(e: unknown): boolean {
  const err = e as HubError | null;
  if (!err || outcomeOf(e, true) !== 'failed' || err.status !== 400 || err.code !== 'SUPPORT_FIELD_INVALID') return false;
  return refusedField(err.data) === 'category';
}

/** A new ticket. A category an older API does not take (CATEGORY_FALLBACK: `sales`) is sent once more as its fallback
 *  (`servers`), under the same hold and the same `client_key`, and only after that API answered the definite refusal
 *  of the category (categoryRefused): nothing was saved, so the second send cannot make a second ticket (and were the
 *  key somehow taken, the other body would answer SUPPORT_IDEMPOTENCY_CONFLICT, never a ticket). Any other answer of
 *  the first send, an unknown outcome above all, is the send's own: never sent again. Nor is the fallback sent when
 *  the hold was freed while the first send was out (another tab's Stop tracking: that tab may have sent newer text
 *  under a new key); the refusal is then this send's answer. The hold and the draft keep the category asked for;
 *  Check again looks under both (candidateTickets). Exactly one fallback, never a loop. */
export function sendCreate(v: Draft & { category: string; subject: string }): Promise<SendResult> {
  return send(CREATE_LOCK, BY_CREATE, { ticket: null, category: v.category }, v, async (key, ctx, held) => {
    const post = (category: string) =>
      api(routes.create, { body: { subject: v.subject, category, body: v.body, client_key: key } as never, ctx, recovers: true, timeoutMs: WRITE_TIMEOUT_MS });
    const fallback = categoryFallback(v.category);
    if (!fallback) return post(v.category);
    try {
      return await post(v.category);
    } catch (e) {
      if (!categoryRefused(e) || !held()) throw e;
      return post(fallback);
    }
  });
}

export function sendReply(ticket: string, body: string): Promise<SendResult> {
  return send(replyLock(ticket), BY_REPLY, { ticket, category: null }, { body }, (key, ctx) =>
    api(routes.reply, { params: { id: ticket }, body: { body, client_key: key } as never, ctx, recovers: true, timeoutMs: WRITE_TIMEOUT_MS }));
}

/** The person's warned Stop tracking of the hold that was shown: true only once core removed it from storage (only
 *  its sender, under the account that took it, in the state that was shown, never while a request of it is out). Then
 *  the attempt is forgotten and its draft unlocks; a removal storage refused keeps both (the hold would show again). */
/** Stops tracking one held attempt once storage confirms it. `handOff`: pressed in a form's banner, so the held draft
 *  goes back to the form of its lock (useReleasedDraft), whichever box shows it by then; otherwise it goes with the hold. */
export async function stopTracking(h: HeldAttempt, o: { handOff?: boolean } = {}): Promise<boolean> {
  if (h.inFlight) return false;
  const handle = attemptFor(h.id, h.by);
  if (!handle) return false;
  if (stopping.has(h.id)) return false;
  const account = capture().account;
  stopping.set(h.id, { h, account });
  stoppingChanged();
  try {
    const out = await handle.free('dismissed', { metaVersion: h.metaVersion }).catch(() => 'unresolved' as const);
    if (out !== 'freed') return false;
    const draft = drafts.get(h.id);
    drafts.delete(h.id);
    if (draft && o.handOff) {
      released.set(closeWaitKey(account, recoveryKey(h.lock, originOf(draft))), draft);
      releasedChanged();
    }
    return true;
  } finally {
    stopping.delete(h.id);
    stoppingChanged();
  }
}

export type CloseResult =
  | { outcome: 'done'; ticket: Ticket }
  | { outcome: 'pending' | 'failed' | 'not_sent' | 'stale'; code?: string; verdict?: SendVerdict; retryAfterMs?: number; error: unknown };

/** Close one ticket under its held attempt: while a close of it may have gone through (this tab, a reload, another
 *  tab), no second close is sent (HELD, not sent). */
export async function closeTicket(id: string): Promise<CloseResult> {
  const ctx = capture();
  const got = await holdAttempt(closeLock(id), { by: BY_CLOSE, meta: { ticket: id, category: null } });
  if (!got.ok) return { outcome: 'not_sent', code: got.code, error: { kind: 'not_sent', notSent: true, code: got.code } };
  const hold = got.hold;
  if (!alive(ctx)) {
    hold.release();
    return { outcome: 'not_sent', error: { kind: 'not_sent', notSent: true } };
  }
  try {
    const raw = await api(routes.close, { params: { id }, ctx, recovers: true, timeoutMs: WRITE_TIMEOUT_MS });
    // Only the closed ticket itself proves the close: another success body keeps it held (Check again reads it).
    const ticket = selectClosed(raw, id);
    if (!ticket || ticket.status !== 'closed') {
      hold.sent();
      void invalidateSupport();
      return { outcome: 'pending', verdict: 'unknown', error: null };
    }
    hold.release();
    void invalidateSupport();
    return { outcome: 'done', ticket };
  } catch (e) {
    const err = e as HubError | null;
    const code = typeof err?.code === 'string' ? err.code : undefined;
    const ra = typeof err?.retryAfterMs === 'number' && err.retryAfterMs > 0 ? err.retryAfterMs : typeof err?.retryAfter === 'number' && err.retryAfter > 0 ? err.retryAfter * 1000 : undefined;
    const facts = { ...(code ? { code } : {}), ...(ra !== undefined ? { retryAfterMs: ra } : {}) };
    // A 503 with one of support's own codes is a definite refusal; any other 5xx or a lost answer may have
    // closed it: the hold stays.
    const verdict = sendVerdict(outcomeOf(e, true), code);
    if (verdict === 'unknown') {
      hold.sent();
      void invalidateSupport();
      return { outcome: 'pending', verdict, ...facts, error: e };
    }
    hold.release();
    if (DEFINITE_ANSWER.includes(verdict)) return { outcome: 'failed', verdict, ...facts, error: definite(e) };
    return { outcome: outcomeOf(e, true), verdict, ...facts, error: e };
  }
}

/** A lost close: the ticket read again. A closed status settles it (the hold is freed: the close it held is no
 *  longer needed); open, or a read that failed, keeps it. */
export async function closeLanded(h: HeldAttempt): Promise<boolean | null> {
  const id = metaOf(h).ticket;
  if (!id) return null;
  try {
    const t = selectThread(await api(routes.get, { params: { id }, query: { limit: 1 }, ctx: capture() }), id);
    void invalidateSupport();
    if (t.ticket.status !== 'closed') return false;
    attemptFor(h.id, BY_CLOSE)?.release();
    return true;
  } catch {
    return null;
  }
}

/** Check again's reads (never a write): the latest page of the ticket, or the first unfiltered list page. */
export async function readThreadLatest(id: string): Promise<Thread | null> {
  try {
    const t = selectThread(await api(routes.get, { params: { id }, ctx: capture() }), id);
    void invalidateSupport();
    return t;
  } catch {
    return null;
  }
}
export async function readListFirst(): Promise<TicketPage | null> {
  try {
    const page = selectList(await api(routes.list, { query: { limit: LIST_LIMIT }, ctx: capture() }));
    void invalidateSupport();
    return page;
  } catch {
    return null;
  }
}

/** What Check again found: a possible match (a hint, never a settlement), nothing, or a read that failed. */
export type CheckHint =
  | { readonly kind: 'match'; readonly at: string; readonly ticket: string; /** The matching message, for a reply (its thread is on screen). */ readonly message?: string; readonly checkedAt: number }
  | { readonly kind: 'none'; readonly checkedAt: number }
  | { readonly kind: 'noDraft'; readonly checkedAt: number }
  | { readonly kind: 'failed'; readonly checkedAt: number };

/** Check again for one held attempt: reads only, sends nothing, frees nothing. */
export async function checkAgain(h: HeldAttempt, now: () => number = Date.now): Promise<CheckHint> {
  const meta = metaOf(h);
  const draft = draftOf(h.id);
  if (meta.ticket) {
    const thread = await readThreadLatest(meta.ticket);
    if (!thread) return { kind: 'failed', checkedAt: now() };
    if (!draft) return { kind: 'noDraft', checkedAt: now() };
    const m = possibleMatch(thread.messages, draft.body, h.startedAt);
    return m ? { kind: 'match', at: m.createdAt, ticket: meta.ticket, message: m.id, checkedAt: now() } : { kind: 'none', checkedAt: now() };
  }
  const page = await readListFirst();
  if (!page) return { kind: 'failed', checkedAt: now() };
  if (!draft || draft.subject === undefined || draft.category === undefined) return { kind: 'noDraft', checkedAt: now() };
  for (const t of candidateTickets(page.tickets, draft.category, draft.subject, h.startedAt)) {
    const thread = await readThreadLatest(t.id);
    if (!thread) return { kind: 'failed', checkedAt: now() };
    const m = possibleMatch(thread.messages, draft.body, h.startedAt);
    if (m) return { kind: 'match', at: m.createdAt, ticket: t.id, checkedAt: now() };
  }
  return { kind: 'none', checkedAt: now() };
}
