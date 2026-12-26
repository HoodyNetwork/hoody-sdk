// The Support page's data: the reads through core, and the two keyed writes (a new
// ticket, a reply) as attempts held in core (core/attempts.ts) BEFORE they leave. The hold mints the attempt's
// `client_key`, survives a reload and every tab of the account sees it; while it is held nothing of that target is
// sent again. Only a definite answer to the send frees it (sent, or a recognised refusal), or the person's warned
// Stop tracking. A read never frees it: Check again (check.ts) only looks for a possible match and says so. The
// draft text stays in this module's memory, never in the stored hold: a reload keeps the hold and loses the draft.
// Close sends no body and no key, and is held the same way (one close per ticket while its answer is unknown): a
// repeat changes nothing only while the ticket stays closed, and a reply reopens it. Only a definite answer, a read
// that shows the ticket closed, or the warned Stop tracking frees it.
// Every write passes `recovers`: the page shows its own pending banner and reads the outcome back itself, so core
// sends no second "may have gone through" notice, and a support 503 with its own code stays a definite refusal.
import { REREAD_MS, source, useAccount } from './data.pure';
import type { ListParams } from './data.pure';
export { REREAD_MS, supportTable, invalidateSupport, useAccount, useTickets, useThread, useMarkTicketsRead, useLimits, CREATE_LOCK, replyLock, closeLock, BY_CREATE, BY_REPLY, BY_CLOSE, draftOf, originOf, metaOf, useHeld, useStopping, useCloseWait, clearCloseWaits, useReleasedDraft, clearReleasedDrafts, roomFor, keepAnswer, useUnclaimed, unclaimedLocksForTests, resetUnclaimedForTests, categoryRefused, sendCreate, sendReply, stopTracking, closeTicket, closeLanded, readThreadLatest, readListFirst, checkAgain } from './data.pure';
export type { Draft, OneFieldInput, OneFieldOrigin, AttemptMeta, SendResult, Unclaimed, CloseResult, CheckHint } from './data.pure';
import { useEffect, useMemo, useState } from 'react';
import { hostEnv, useCore, type SourceError } from '@core';
import { COUNT_LIMIT, COUNT_PAGES, reconcileCursors, type TicketPage } from './logic';

/** A failed count read the badge rides out: the network, a timeout, a busy or restarting API (5xx, 429, maintenance),
 *  a token refresh that could not run now, a context that moved. Its page keeps the answer it had (under the same key,
 *  so the same account's). A refusal (this sign-in may not read the list, or there is none) drops it. */
function passing(e: SourceError | null): boolean {
  if (!e) return false;
  if (e.kind === 'network' || e.kind === 'server' || e.kind === 'stale') return true;
  if (e.kind === 'bad_request') return e.status === 429;
  return e.kind === 'not_sent' && (e.code === 'TIMEOUT' || e.code === 'REFRESH_UNAVAILABLE' || e.code === 'API_MAINTENANCE');
}

/** The nav count's reads: the unfiltered list, `limit` 50, page after page while a cursor comes back, at most 4. The
 *  cursors belong to the account that read them (another account starts again from page one), and a refreshed page
 *  whose next cursor moved rebuilds the pages after it (reconcileCursors). A page whose re-read failed for a passing
 *  reason keeps its last answer, so a complete count stays shown; a refusal drops it. In a terminal, which tells the
 *  Hub of no focus or visibility, the pages are read again every REREAD_MS while the count is read. */
export function useCountPages() {
  const account = useAccount();
  const shown = useCore().account;
  const [state, setState] = useState<{ shown: string | null; cursors: (string | null)[] }>({ shown, cursors: [null] });
  if (state.shown !== shown) setState({ shown, cursors: [null] });
  const cursors = useMemo(() => (state.shown === shown ? state.cursors : [null]), [state, shown]);
  const reread = hostEnv().browserPage ? false : REREAD_MS;
  const qs = source.useQueries<TicketPage, ListParams>('list', cursors.map((cursor) => ({ status: null, cursor, limit: COUNT_LIMIT })), { enabled: account, refetchInterval: reread });
  const pages = qs.map((q) => (q.isError && !passing(q.error) ? undefined : q.data));
  const next = pages[pages.length - 1]?.nextCursor ?? null;
  const rebuilt = state.shown === shown ? reconcileCursors(cursors, pages) : null;
  const rebuiltKey = rebuilt ? JSON.stringify(rebuilt) : null;
  useEffect(() => {
    if (rebuiltKey !== null) {
      const c = JSON.parse(rebuiltKey) as (string | null)[];
      setState((s) => (s.shown === shown ? { shown, cursors: c } : s));
      return;
    }
    if (next && cursors.length < COUNT_PAGES && !cursors.includes(next)) setState((s) => (s.shown === shown ? { shown, cursors: [...cursors, next] } : s));
  }, [rebuiltKey, next, cursors, shown]);
  // The window or tab shown again reads the list again (core has no focus refetch): a reply that came meanwhile
  // shows in the count and the list.
  useEffect(() => {
    if (!account) return;
    const again = () => void source.invalidate(['list']);
    const env = hostEnv();
    const visible = () => {
      if (env.visible()) again();
    };
    const offs = [env.onLifecycle('focus', again), env.onLifecycle('pageshow', again), env.onVisibilityChange(visible)];
    return () => { for (const off of offs) off(); };
  }, [account]);
  return { account, pages, failed: qs.some((q) => q.isError) };
}
