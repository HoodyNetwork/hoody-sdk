// What the Free part of Plans has to say to this account, on the web and in the terminal: one source for both (FreeCard.tsx and
// FreeCard.term.tsx draw it).
//   const free = useFreePart(banned);
import { useFreePlanStatus, type SetupState } from '@core';
import { useCallback } from 'react';
import { useKindsRead, usePaysForServer, useSubs } from '../data';
import { freeView, type FreeView } from './free.pure';

export interface FreePart {
  /** What stands there; null: nothing (a suspended account, a limited key, or Free is closed to someone who pays already). */
  view: FreeView | 'reading' | 'unread' | null;
  /** The state behind it, for its details (a reason, a time). */
  state: SetupState | null;
  /** Its reason is the country, and only then a page may say so. */
  country: boolean;
  refresh: () => void;
}

export function useFreePart(banned: boolean): FreePart {
  const { status, active, pending, failed, refresh } = useFreePlanStatus();
  const pays = usePaysForServer();
  const again = useCallback(() => { void refresh(); }, [refresh]);
  const kinds = useKindsRead();
  const paidRead = useSubs();
  const holds = !!kinds.data?.free;
  // Closed, but not known yet whether they have servers: its place is kept.
  const settling = pays === null && (kinds.isPending || paidRead.isPending);
  const said = freeView(status);
  // A free server in the account's own list is newer than a status that would still let it be claimed.
  const known = said === 'ready' && holds ? 'have' : said;
  const view = banned || !active ? null
    // Closed to someone who has servers: nothing to say. While that is still read, nothing jumps in and out.
    : known === 'not' ? (pays === true ? null : settling ? 'reading' : pays === false ? known : null)
      : known ?? (pending ? 'reading' : failed && pays !== true ? 'unread' : null);
  return { view, state: status?.next ?? null, country: status?.closedBy === 'country', refresh: again };
}

/** Whether the line that asks for a star stands in the card (WaitStar.tsx says when and why): `place` while that is not known yet. */
export function useWaitStar(): 'star' | 'place' | null {
  const view = freeView(useFreePlanStatus().status);
  const pays = usePaysForServer();
  const kinds = useKindsRead();
  const subs = useSubs();
  const settling = pays === null && (kinds.isPending || subs.isPending);
  if (view !== 'list' || (pays !== false && !settling)) return null;
  return settling ? 'place' : 'star';
}

/** What is said beside the state's own words: the team's reason, the words of a refusal, or when a hold ends. */
export function freeDetail(state: SetupState | null): { reason: string } | { said: string } | { until: string } | null {
  if (state?.kind === 'review' && state.denied && state.deniedReason) return { reason: state.deniedReason };
  if (state?.kind === 'checkRefused' && state.refusedMessage) return { said: state.refusedMessage };
  if (state?.kind === 'held' && state.releaseAt && !state.claim) return { until: state.releaseAt };
  return null;
}
