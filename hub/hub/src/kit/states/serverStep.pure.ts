// What an account with no server can do next, from its setup state (core/setup.ts) or the owner's own read. One mapping,
// so every place without a server (FreePlanAvailability and the drawers that ask before they draw a form) says the same.
import type { FreePlanStatus, SetupState } from '@core';

/** `choices`: a paid server. `invite`: the same, and a code helps. `unavailable`: the Free plan is closed to it.
 *  `queue`: in line for a free server. `status`: its free server is held up (a review, a hold, none free). `claim`: its
 *  free server can be claimed now, on top of the plans (a terminal: on Home). `home`: the check comes first, in the same
 *  place. The rest: a server is there or on its way, or the read
 *  (`reservedMore`: one more is reserved, beside a server that takes computers; said by Home, never a step;
 *  `reservedUnread`: the old server is gone and the reservations could not be read, so one may be on its way). */
export type ServerStep = 'choices' | 'invite' | 'unavailable' | 'queue' | 'status' | 'claim' | 'home'
  | 'replacing' | 'paidReserved' | 'reservedMore' | 'reservedUnread' | 'paidSetup' | 'owned' | 'preparing' | 'full' | 'unknown' | 'checking';

/** The steps of an account that has no server and none on its way: nothing can run yet. */
const NONE_YET: readonly ServerStep[] = ['choices', 'invite', 'unavailable', 'queue', 'status', 'claim', 'home'];
export const noServerYet = (step: ServerStep | undefined): boolean => !!step && NONE_YET.includes(step);

/** Null: no such step (a computer can be made, or its server expired or was reinstalled and no new one is reserved: the
 *  page has its own words). */
export function serverStep(state: SetupState | null | undefined): ServerStep | null {
  if (!state) return null;
  switch (state.kind) {
    case 'replacing':
    case 'paidReserved':
    case 'paidSetup':
      return state.preparing ? 'preparing' : state.kind;
    case 'owned':
      return state.preparing ? 'preparing' : state.room === 'none' ? 'full' : 'owned';
    case 'unavailable':
      return state.preparing ? 'preparing' : 'unavailable';
    case 'invite':
      return 'invite';
    case 'review':
      return state.denied || state.inviteAllowed ? 'invite' : 'status';
    case 'held':
      return state.claim ? 'claim' : state.inviteAllowed ? 'invite' : 'status';
    // The older API names no state for a free server that nobody has claimed yet.
    case 'empty':
      return state.freeSetup === true || state.noServer === true ? 'claim' : null;
    case 'checkRequired':
    case 'checkPhone':
      return 'home';
    case 'waiting':
    case 'checkPassed':
      return 'queue';
    case 'capacity':
    case 'emailChange':
    case 'checkWaiting':
    case 'checkReview':
    case 'checkRefused':
      return 'status';
    case 'mailbox':
      return 'choices';
    case 'expired':
    case 'reinstalled':
      if (state.room === 'room' || state.room === 'maybe') return null;
      return state.reserved ? 'paidReserved' : state.reservedUnread ? 'reservedUnread' : null;
    default:
      return null;
  }
}

/** The step from the owner's read (useFreePlanStatus), for a place that already knows the account has no server. Null on
 *  the older API, whatever it says is next: its answer has no policy, and the place keeps its own words. */
export function ownerStep(status: FreePlanStatus | undefined): ServerStep | null {
  if (!status) return 'unknown';
  if (status.policy === 'legacy') return null;
  if (status.next?.kind === 'replacing') return 'replacing';
  if (status.holding) return 'owned';
  return serverStep(status.next) ?? (status.policy === 'unavailable' ? 'unavailable' : null);
}
