// The loops list's reads: the computer's loops in every realm this login serves (GET /loops?realm=all), and
// each listed chat's title (GET /sessions/{id}, read in the loop's own realm). Read-only: no change is declared here
// (loop changes are edit.ts).
import { agent, chatPlace, coreSource, defineRoute, markPinned, onPinned, pinnedAt, pinnedRev, useCurrentComputer, useRealms, type SourceError } from '@core';
import { useEffect, useSyncExternalStore } from 'react';
import { activeCount, loopRow, loopsOf, sessionsToRead, chatTitle, type LoopRow } from './logic';

export const loopRoutes = {
  // realm 'list': `all` lists every realm this login serves; rows carry their realm.
  loops: defineRoute({ method: 'GET', path: '/loops', scope: 'agent', realm: 'list' }),
  // realm 'opt', read with realm '': no realm on the wire, the plain listing of an agent pinned to one realm (as core's
  // chat lists' sessionsHere). Never the top bar's realm: under All realms that would be `all` again.
  loopsHere: defineRoute({ method: 'GET', path: '/loops', scope: 'agent', realm: 'opt' }),
} as const;

const REFRESH_MS = 30_000;

const source = coreSource('ai', {
  reads: {
    'auto.loops': {
      route: loopRoutes.loops,
      input: () => ({ realm: 'all' }),
      select: (raw) => loopsOf(raw).map(loopRow),
    },
    'auto.loopsHere': {
      route: loopRoutes.loopsHere,
      input: () => ({ realm: '' }),
      select: (raw) => loopsOf(raw).map(loopRow),
    },
    'auto.loopChat': {
      route: agent.agentRoutes.session,
      input: (p?: { sid: string; realm: string }) => (p ? { params: { id: p.sid }, realm: p.realm || undefined } : {}),
      select: (raw) => chatTitle(raw),
    },
  },
});

export interface LoopsRead {
  rows: LoopRow[] | undefined;
  /** Active loops, over every realm (`scope: 'all'`) or only the realm shown (`'here'`: a pinned agent, or a token
   *  session pinned to one realm, whose `all` core sends as its realm). Null unless the last read answered. */
  active: number | null;
  scope: 'all' | 'here';
  /** Chat titles by `${realm}/${sid}`: the title, null (the chat has none), absent (not read: reading, failed or
   *  past the read bound). */
  titles: ReadonlyMap<string, string | null>;
  isPending: boolean;
  error: SourceError | null;
  refetch: () => void;
}

export function useLoops(): LoopsRead {
  // A realm-pinned agent answers `all` with 400 realm_scope_unsupported: its plain listing is the pinned realm's. Once seen
  // for a computer it holds for the session (core's pinned places, shared with the chat lists, cleared on a teardown), and
  // the `all` read stops: a later `all` answer that fails another way (a lost connection, a 502), or reopening the page,
  // never turns a working table into an error.
  const target = useCurrentComputer();
  const place = target ? chatPlace(target, 'all') : '';
  useSyncExternalStore(onPinned, pinnedRev, pinnedRev);
  const latched = place !== '' && pinnedAt(place);
  const all = source.useQuery<LoopRow[], undefined>('auto.loops', undefined, { enabled: !latched, refetchInterval: latched ? false : REFRESH_MS });
  const refused = all.error?.code === 'realm_scope_unsupported';
  useEffect(() => { if (refused && place) markPinned(place); }, [refused, place]);
  const pinned = latched || refused;
  // A token session's calls carry its pinned realm whatever was asked: a session pinned to one realm lists that realm
  // only; one pinned to 'all' still lists every realm.
  const pin = useRealms().pinned;
  const tokenPinned = pin !== null && pin !== 'all';
  const here = source.useQuery<LoopRow[], undefined>('auto.loopsHere', undefined, { enabled: pinned, refetchInterval: pinned ? REFRESH_MS : false });
  const q = pinned ? here : all;
  const rows = q.data;
  const reads = rows ? sessionsToRead(rows) : [];
  const chats = source.useQueries<string | null, { sid: string; realm: string }>('auto.loopChat', reads);
  const titles = new Map<string, string | null>();
  reads.forEach((p, i) => {
    const c = chats[i];
    if (c?.isSuccess) titles.set(`${p.realm}/${p.sid}`, c.data);
  });
  return {
    rows,
    // A failed refresh keeps the last rows on screen (marked stale by the table) but never their count.
    active: rows && !q.error ? activeCount(rows) : null,
    scope: pinned || tokenPinned ? 'here' : 'all',
    titles,
    isPending: q.isPending,
    error: q.error ?? null,
    refetch: () => void q.refetch(),
  };
}
