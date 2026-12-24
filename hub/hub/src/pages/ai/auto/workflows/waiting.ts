// Which chats wait for a person now, for the runs lists: the agent has no run state for it (a run that waits on an approval or a question
// still reads running), so a running run whose chat waits reads "Needs you". It is the chat list's own read (GET /gates, page 1: the same
// query, so a second reader adds no request of its own), made only while a run is going and the page is shown. Unknown (not read yet, or
// the read failed) says nothing: the run then reads Running.
import { chatListRealm, chatPlace, markPinned, onPinned, pinnedRev, useCurrentComputer, useRealms } from '@core';
import { usePageShown } from '@kit';
import { useEffect, useMemo, useSyncExternalStore } from 'react';
import { source, type PageIn } from '../../parts/data.pure';
import type { GatePage } from '../../parts/chats.logic';
import type { Run } from './runs';
import { useTabVisible } from './runsData.web';

/** How often it is read while a run is going: a person who answers sees it soon, and a run waits minutes, not seconds. */
export const WAITING_MS = 10_000;

export type Waiting = ReadonlySet<string>;
const NONE: Waiting = new Set();
/** A row that names no realm is the computer's own: 'global', as the runs name it. */
const key = (realm: string, sid: string): string => `${realm || 'global'}/${sid}`;

/** A run that is going while its chat waits for the person. */
export const needsYou = (r: Pick<Run, 'state' | 'realm' | 'sid'>, waiting: Waiting | undefined): boolean => r.state === 'running' && !!waiting?.has(key(r.realm, r.sid));

export function useWaitingChats(going: boolean): Waiting {
  const target = useCurrentComputer();
  const shown = useRealms().selected;
  const pageShown = usePageShown();
  const tabVisible = useTabVisible();
  const on = pageShown && tabVisible && going && target !== null;
  useSyncExternalStore(onPinned, pinnedRev, pinnedRev);
  const place = target ? chatPlace(target, shown) : '';
  const { realm, here } = chatListRealm(place, shown);
  const q = source.useQuery<GatePage, PageIn>(here ? 'chats.gatesHere' : 'chats.gates', { target: target ?? { project: { id: '' }, container: { id: '' } }, realm, page: 1 },
    { enabled: on, refetchInterval: on ? WAITING_MS : false });
  // (an agent held to one realm refuses All realms: noted for every reader of the lists, which then ask for its own)
  const refused = q.error?.code;
  useEffect(() => { if (place && !here && refused === 'realm_scope_unsupported') markPinned(place); }, [place, here, refused]);
  const gates = going && !q.error ? q.data?.gates : undefined;
  return useMemo(() => (gates?.length ? new Set(gates.map((g) => key(g.realm, g.sid))) : NONE), [gates]);
}
