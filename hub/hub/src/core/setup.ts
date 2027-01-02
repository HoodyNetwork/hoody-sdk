// setup.ts: why an account has no computer yet, and the two actions that help.
//
// Contract, in plain words:
//   - readSetupState() / useSetupState(): 'reinstalled' (the server of an expired computer was reinstalled: its
//     computers are gone, delete them in Projects; room: from one more read of the server list made only then:
//     'room' (a server or slice with room for a new computer), 'maybe' (a slice whose room the answer does not say),
//     'none' (no server it could go on), null (the read failed or has no list); reinstalledOffers says what a page
//     offers for each: Create only with a server to create on, Rent unless one has room, so no account is stuck; reserved:
//     beside it and beside 'expired', a new machine is reserved and not there yet: it stands in Rent's place;
//     reservedUnread: the reservations could not be read, so that is said there, with a read again, and no server is
//     offered that the person may have paid for already) | 'expired' (a server of the account expired: rent another; with a live paid server the state is 'empty' instead, and with a plan being set up 'paidSetup', see below) | 'invite' (an
//     invite code is needed; signupCodeFailed when the sign-up code did not work) | 'waiting' (no free server is
//     available now and the server says the account is on the list: one is added automatically when one becomes
//     available, and the account is emailed; free_server_waiting true with claim reason pool_empty. Nothing to
//     press, no check again) | 'capacity' (no free server now and the account is not on that list: it comes back to claim one) |
//     'mailbox' (this mailbox already had a free computer) | 'review' (the account's free server is given only after
//     a review by the Hoody team: denied true once the review was declined, with deniedReason, the team's own words
//     for the person, when the answer holds some; an invite code still gets the server) | 'held' (the free server is
//     on hold for a while after sign-up: releaseAt, when the answer gives a valid time still to come; ended true when
//     that time has passed and the answer still says wait (nothing to press: the server goes on by itself); claim true
//     once a free server can be claimed now: the hold has ended, or the server says a claim would pass; the setup
//     retry claims it) | 'emailChange' (the account's email address was changed recently: the free server waits until that
//     change can no longer be undone) | 'paidSetup' (a paid plan was bought and its server is still being set up, and
//     no paid server takes a computer yet: a computer can be made once it is ready; never a free-server reason. Not
//     when the account owns its free server (already_claimed) or, in a realm, has computers elsewhere: those keep
//     'empty', with its Get a computer and import offer) | 'empty' (no computer here and no evidence that one
//     is being set up: the page offers to create one). 'provisioning' (the free computer is being set up) stays in
//     the type for a server signal that would prove it; no read answers it today. On 'empty',
//     freeSetup: all realms only, the account can still get its free computer (claim reason 'none'; the setup retry
//     claims it); accountComputers: a realm only, whether the account has a computer in any realm (this one included; on a
//     page whose realm list is empty, that means elsewhere: the import offer), from one more read of the
//     account-wide list made only then: true when it shows a row, false only when it is whole and empty, null when
//     it failed or is not whole (unknown, never a guess either way). Two reads under one context: the
//     account's containers including expired and deleting ones, and the free-tier status. A failed read of either
//     fails the whole read with that error: the state is unknown, never a guess (a failed read is no proof of
//     'provisioning' or of no expired server). already_claimed only says the account owns a free server: it is
//     no proof that anything prepares its computer (the free-tier status checks no readiness and no job),
//     and no other read reports a queued job or a ready server
//     ("being prepared" only with positive evidence). So it is 'empty' without free setup
//     (the free server is already claimed), in every view; a realm never holds the free computer anyway (it is the
//     account's default one, in no realm). A free-tier answer without a known reason, or one
//     that does not hold together (an invite reason with the gate off), is unknown too. The page decides what an
//     unknown state shows (it must not strand the account behind an invite wall). A context that moved on fails it
//     as stale. Home shows it when the list has no computer.
//     Paid servers come before the free-server claim: two more reads, the subscriptions (every page) and the rentals.
//     A live paid server (a plan paidPlaceable takes a computer on, or a live rental: liveRental) makes the state
//     'empty' whatever the claim says; else a plan being set up (paidSettingUp) makes it 'paidSetup' (unless the free
//     server is owned or, in a realm, computers are elsewhere: 'empty', see above). The claim itself
//     is left as it is (the account keeps its place on any list). A paid read that fails or stalls (PAID_READ_MS) is
//     no answer: a free-server reason is then unknown (that read's error), never shown to an account that may be
//     paying; 'expired', 'reinstalled' and 'empty' stay as the other reads say (they name no free server).
//   - useSetupState() reads 'paidSetup' again by itself on every page (paidSetupPoll), so the page moves on to Get a
//     computer once the plan is ready, without a reload.
//   - useSetupState({ awayPoll: true }) (Home only) reads again by itself where the page cannot hear a return to it
//     (a terminal): every setupAwayPoll.ms while the state is one that ends away from the page (SETUP_AWAY), slower as the wait goes on,
//     and not after a failed read. Visible availability also refreshes when its 30-second window expires.
//   - A token session never reads it (can('account') is false): it is refused unsent; useSetupState stays idle.
//   - The setup sends (redeem an invite code, set the computer up again) are made only by pages, through locked
//     changes with setupLocks (redeemRoute, retrySetupRoute), so an unknown answer holds every page. The server allows
//     one retry a minute per account: claimRetryMinute() takes it for one press (retrySetupWait() says how long);
//     only a request that provably never went out releases it.
//   - setupFixtures: fixture rules for each state, for pages' fixture states.
import { useQuery, type UseQueryResult } from '@tanstack/react-query';
import { useRef } from 'react';
import { api, type HubError } from './api';
import { alive, capture, onBump, snapshot, type Ctx } from './ctx';
import { keepsChanges } from './changes';
import { resetClaimCheck } from './claim-check';
import { prefix, queryClient, useCore } from './query';
import { commerceRoutes, walkReservations, pollReservations, resPendingCount, resStillPending, type ResWalk } from './commerce';
import { containersRoute } from './computer';
import { hostEnv } from './host-env';
import { pageOf } from './power';
import { defineRoute } from './routes';
import { can } from './token';
import { reply, type FixtureRule } from './transport';

export type SetupKind = 'expired' | 'reinstalled' | 'invite' | 'waiting' | 'capacity' | 'mailbox' | 'review' | 'held' | 'emailChange' | 'provisioning' | 'paidSetup' | 'empty'
  | 'unavailable' | 'replacing' | 'paidReserved' | 'owned' | CheckKind;
/** The free-server check states (claim reasons check_*): not invited yet (checkWaiting); invited, the check to do
 *  (checkRequired, with `ahead` when the invitation came ahead of stock); the check asked on a phone (checkPhone); a
 *  pass, in line (checkPassed: hold and ready read the same, so a release is never shown); in review (checkReview);
 *  refused (checkRefused, with the person's message when one was written). */
export type CheckKind = 'checkWaiting' | 'checkRequired' | 'checkPhone' | 'checkPassed' | 'checkReview' | 'checkRefused';
/** Reinstalled's room (see the contract): 'room' | 'maybe' | 'none'; null when the server list could not be read. */
export type SetupRoom = 'room' | 'maybe' | 'none';
export interface SetupState {
  readonly kind: SetupKind;
  readonly replacement?: boolean;
  /** A new machine is reserved and its reservation is pending (never said on the older API). */
  readonly reserved?: boolean;
  /** expired and reinstalled only: the reservations could not be read and none is known to be pending, so a new machine may
   *  be reserved already (never said where the status answer is the older API's, which has no reservations). */
  readonly reservedUnread?: boolean;
  /** expired only: a server of the account may stand beside the ended one (a plan to pay or on hold, a rental, its free
   *  server), or a read that would say so did not answer. Without it the account has no server any more. */
  readonly standing?: boolean;
  /** With `reserved`: the account has a server a computer can be made on already, so nobody waits for the reserved one. */
  readonly reservedMore?: boolean;
  readonly inviteAllowed?: boolean;
  readonly canStart?: boolean;
  /** A free-server state only: true when the paid reads above say the account pays for nothing: no plan or rental that has
   *  not ended (a past-due one or one on hold counts as paid) and no machine ordered. Absent when it does, or when any of
   *  them is not known. */
  readonly nothingPaid?: boolean;
  /** invite only: the code given at sign-up did not work. */
  readonly signupCodeFailed?: boolean;
  /** empty only: the account can still get its free computer (the setup retry claims it; it lands in no realm). */
  readonly freeSetup?: boolean;
  /** empty in a realm only: the account has a computer in any realm (true/false), or null (unknown). */
  readonly accountComputers?: boolean | null;
  /** empty in a realm only, with accountComputers true: no computer can be made now. 'full': every server of the account is
   *  known to be full; 'renew': its servers wait for a payment. Absent when one may take a computer, or when that is not known. */
  readonly blocked?: 'full' | 'renew';
  /** empty in a realm only: the account has no computer and no server, and its free one can be claimed (all realms: freeSetup). */
  readonly noServer?: boolean;
  readonly preparing?: boolean;
  /** empty or owned: true when the answer says the account already owns its free server (claim reason already_claimed),
   *  in every view; absent otherwise (reason none is no claim). */
  readonly claimed?: boolean;
  /** reinstalled only: the server list shows a server or slice a new computer can be made on (true/false), or null (unknown). */
  readonly room?: SetupRoom | null;
  /** review only: the review was declined. */
  readonly denied?: boolean;
  /** review, declined only: why, in the Hoody team's words for the person (plain text; absent when none was given). */
  readonly deniedReason?: string;
  /** held only: when the hold ends (ISO time), when the answer says. */
  readonly releaseAt?: string;
  /** held only: a free server can be claimed now (the setup retry). */
  readonly claim?: boolean;
  /** held, not claimable, only: the hold's time has passed (or none is said): nothing is left to wait out; the server
   *  adds the free server by itself when one can be assigned. No releaseAt then (a past time is never shown). */
  readonly ended?: boolean;
  /** checkRequired only: the invitation came ahead of stock (its own line). */
  readonly ahead?: boolean;
  /** checkRefused only: the message written for the person (plain text; absent when none was written). */
  readonly refusedMessage?: string;
}

type GateAnswer = { statusCode?: unknown; message?: unknown; data?: { free_eligible?: unknown; free_ineligibility_reason?: unknown; free_ineligibility_detail?: unknown; unlocked?: unknown; has_free_server?: unknown; can_claim?: unknown; claim_blocked_reason?: unknown; gate_enabled?: unknown; signup_code_failed?: unknown; free_server_waiting?: unknown; hold?: unknown; claim_check?: unknown } | null };
// The check reasons and the claim state each one stands for (claim_check.state when the answer holds the object).
const CHECK_REASONS: Readonly<Record<string, { kind: CheckKind; states: readonly string[] }>> = {
  check_waiting: { kind: 'checkWaiting', states: ['not_invited'] },
  check_required: { kind: 'checkRequired', states: ['invited'] },
  check_phone: { kind: 'checkPhone', states: ['invited'] },
  check_hold: { kind: 'checkPassed', states: ['hold'] },
  check_ready: { kind: 'checkPassed', states: ['ready'] },
  check_review: { kind: 'checkReview', states: ['review'] },
  check_refused: { kind: 'checkRefused', states: ['refused'] },
};
/** A check reason's state, read from the answer's claim_check field by field: null when the object contradicts the
 *  reason or a field read is not of its type (unknown, never a guess). An invited claim must carry the object (its
 *  `ahead` says which line it gets); the others may leave it out. */
function checkStateOf(reason: string, raw: unknown): SetupState | null {
  const r = CHECK_REASONS[reason];
  if (!r) return null;
  if (raw === null || raw === undefined) return r.kind === 'checkRequired' || r.kind === 'checkPhone' ? null : { kind: r.kind };
  if (typeof raw !== 'object') return null;
  const c = raw as { state?: unknown; ahead?: unknown; refused_reason?: unknown };
  if (typeof c.state !== 'string' || !r.states.includes(c.state)) return null;
  if (c.ahead !== undefined && c.ahead !== null && typeof c.ahead !== 'boolean') return null;
  if (c.refused_reason !== undefined && c.refused_reason !== null && typeof c.refused_reason !== 'string') return null;
  if (r.kind === 'checkRequired') return { kind: r.kind, ahead: c.ahead === true };
  if (r.kind === 'checkRefused') {
    // Cut by code points (the server's own bound), so a character outside the basic plane is never split.
    const msg = typeof c.refused_reason === 'string' ? Array.from(c.refused_reason.trim()).slice(0, DENIED_MAX).join('') : '';
    return msg ? { kind: r.kind, refusedMessage: msg } : { kind: r.kind };
  }
  return { kind: r.kind };
}
// The hold of the free-tier answer, read field by field: anything not a known value is absent, never a guess.
interface Hold { present: boolean; nextAction?: string; reviewState?: string; releaseAt?: string; deniedReason?: string }
const DENIED_MAX = 500;
function holdOf(v: unknown): Hold {
  if (!v || typeof v !== 'object') return { present: false };
  const x = v as { next_action?: unknown; review_state?: unknown; release_at?: unknown; denied_reason?: unknown };
  const at = typeof x.release_at === 'string' && Number.isFinite(Date.parse(x.release_at)) ? x.release_at : undefined;
  // Cut by code points (the server's own bound), so a character outside the basic plane is never split.
  const why = typeof x.denied_reason === 'string' ? Array.from(x.denied_reason.trim()).slice(0, DENIED_MAX).join('') : '';
  return {
    present: true,
    ...(typeof x.next_action === 'string' ? { nextAction: x.next_action } : {}),
    ...(typeof x.review_state === 'string' ? { reviewState: x.review_state } : {}),
    ...(at ? { releaseAt: at } : {}),
    ...(why ? { deniedReason: why } : {}),
  };
}
/** The shared unknown-outcome locks of the setup actions: every page that sends them must spread these into its
 *  useLockedChange options or its coreSource change, so one pending send shows and holds on every page (a page
 *  that sends one without them gets a lock of its own and is not held). A read-back frees only the change its
 *  own page sent (changes.ts `by`); another page's stays held until that page proves it.
 *  - retry: one change per account (any press while one is unknown is the same change).
 *  - redeem: one change per account too: while one redeem is unknown, any redeem press, whatever
 *    its code, is refused until a read-back. The identity is a constant, never the code. */
export const setupLocks = Object.freeze({
  retry: Object.freeze({ lock: 'setup.retry', lockKey: (): string => 'account-setup' }),
  redeem: Object.freeze({ lock: 'invite.redeem', lockKey: (): string => 'invite' }),
});
/** The account-wide computer list (this page's host: every realm), for setup's accountComputers. */
export const accountContainersRoute = defineRoute<{ data?: { computers?: unknown[] } }>({ method: 'GET', path: '/computers', scope: 'base', query: ['page', 'limit', 'realm_id'] });
/** The account's servers (rentals and the free slice) on the page's host: reinstalled's room reads it, and the
 *  computers page's servers list and server detail read the same route (one fixture answer for all three). */
export const serversRoute = defineRoute<{ data?: unknown }>({ method: 'GET', path: '/servers', scope: 'realm' });
/** The same list for the whole account, whatever realm is shown: only there a slice says how full it is. */
export const accountServersRoute = defineRoute<{ data?: unknown }>({ method: 'GET', path: '/servers', scope: 'base' });
const policyCodes = ['FREE_TIER_NOT_ELIGIBLE', 'FREE_SERVER_REPLACEMENT_PENDING', 'FREE_TIER_STATUS_UNAVAILABLE'] as const;
export function policyChanged(e: { status?: number; code?: string } | undefined): boolean {
  return (e?.status === 403 && e.code === policyCodes[0]) || (e?.status === 409 && e.code === policyCodes[1]) || (e?.status === 503 && e.code === policyCodes[2]);
}
export const freeTierRoute = defineRoute<GateAnswer>({ method: 'GET', path: '/users/me/free-tier-status', scope: 'base', query: ['eligibility'], codes: policyCodes });
export const redeemRoute = defineRoute<{ data?: { server?: unknown; claim_blocked_reason?: unknown } }, { code: string }>({ method: 'POST', path: '/users/me/redeem-invite', scope: 'base', query: ['eligibility'], codes: policyCodes, refuses: ['FREE_TIER_STATUS_UNAVAILABLE'], body: ['code'] });
export const retrySetupRoute = defineRoute<{ data?: { blocked_reason?: unknown; computer?: unknown } }>({ method: 'POST', path: '/users/me/retry-setup', scope: 'base', codes: policyCodes, refuses: ['FREE_TIER_STATUS_UNAVAILABLE'], body: [] });

// A read that stopped because its context moved on: stale, cancelled, or refused unsent because the session was
// replaced ({status: 401, superseded}, which carries no stale flag).
const stopped = (e: unknown) => { const x = e as HubError | null; return !!(x && (x.stale || x.cancelled || x.superseded || x.kind === 'stale')); };
// Where the server list says a new computer may land (the rows the Create drawer offers: active, or no status said,
// and not full; pages/computers/logic.ts offered). A slice is capped (free or paid platform slice: is_free_tier, or
// server.is_vm): the API sends its gauge (server.computer_capacity) only to an account session on the base host,
// never on a realm host, so a slice without a gauge may be full: 'maybe'. A dedicated server has no cap: 'room'.
function roomOf(list: unknown): SetupRoom | null {
  if (!Array.isArray(list)) return null;
  let maybe = false;
  for (const r of list) {
    if (!r || typeof r !== 'object') continue;
    const x = r as { status?: unknown; is_free_tier?: unknown; server?: { is_vm?: unknown; computer_capacity?: { used?: unknown; max?: unknown } | null } | null };
    const st = typeof x.status === 'string' ? x.status : '';
    if (st !== 'active' && st !== '') continue;
    const sv = x.server && typeof x.server === 'object' ? x.server : null;
    const c = sv ? sv.computer_capacity : null;
    const cap = c && typeof c.used === 'number' && typeof c.max === 'number' ? { used: c.used, max: c.max } : null;
    // max 0: the server takes no computer now (paused): no room.
    if (cap) { if (cap.max <= 0 || cap.used >= cap.max) continue; return 'room'; }
    if (x.is_free_tier === true || sv?.is_vm === true) { maybe = true; continue; }
    return 'room';
  }
  return maybe ? 'maybe' : 'none';
}

/** What a reinstalled zero state offers beside Projects: Create only with a server or slice to create on ('room', or
 *  'maybe': a slice whose room is not said), Rent unless one is known to have room (so an account with no server, or
 *  whose server list could not be read, is never stuck). A new machine that is reserved stands in Rent's place: its
 *  reservation is said, and no second one is offered. So does a reservations read that failed (`unread`): that is said,
 *  with a read again, since a second server would be paid for as well. */
export function reinstalledOffers(room: SetupRoom | null | undefined, reserved = false, unread = false): { create: boolean; rent: boolean; reserved: boolean; unread: boolean } {
  const wanted = room !== 'room';
  return { create: room === 'room' || room === 'maybe', rent: wanted && !reserved && !unread, reserved: wanted && reserved, unread: wanted && !reserved && unread };
}
/**
 * A paid subscription whose server takes a new computer now: live (`active`), it names its server (id and name), no change of the
 * plan is running (`active_operation_id`) and its paid period has not ended (`paid_through` past: the renewal is
 * due). The API refuses a new computer in every other case. One rule for the setup state below and the computers
 * page's placement (usePlaceServers). Reads a raw list row: anything else is false.
 */
export function paidPlaceable(sub: unknown, now = Date.now()): boolean {
  if (!sub || typeof sub !== 'object') return false;
  const x = sub as { state?: unknown; server_id?: unknown; server_name?: unknown; active_operation_id?: unknown; paid_through?: unknown };
  // A server with no name cannot be shown in a picker, so it is not one to offer.
  if (x.state !== 'active' || typeof x.server_id !== 'string' || !x.server_id || typeof x.server_name !== 'string' || !x.server_name || x.active_operation_id) return false;
  const until = typeof x.paid_through === 'string' ? Date.parse(x.paid_through) : NaN;
  return Number.isNaN(until) || until > now;
}
/** A plan bought and still being set up (`provisioning`, with or without its server named yet): no computer can go on
 *  it now, one can as soon as it is ready. Reads a raw list row: anything else is false. */
export function paidSettingUp(sub: unknown): boolean {
  return !!sub && typeof sub === 'object' && (sub as { state?: unknown }).state === 'provisioning';
}
/** A live rental (a server rented from the marketplace): status `active` and not the free server (is_free_tier). Its
 *  server takes a new computer (the Create drawer says when it is full). Reads a raw list row: anything else is false. */
export function liveRental(row: unknown): boolean {
  if (!row || typeof row !== 'object') return false;
  const x = row as { status?: unknown; is_free_tier?: unknown };
  return x.status === 'active' && x.is_free_tier !== true;
}
/** Bound of each paid read the setup state waits for: a stalled one is no answer (unknown, see the contract). */
const PAID_READ_MS = 15_000;
/** The subscriptions are read a page at a time, at most this many pages (an account has far fewer). */
const PAID_PAGE = 200;
const PAID_PAGES = 10;
/** What the account's paid servers say: a server that takes a computer now, 'livePlan' a paid plan's (the servers list
 *  never holds it) or else 'liveRental' a rental's (the servers list holds it); 'settingUp' a plan being set up (and
 *  nothing live), 'renew' a lapsed subscription, 'other' a plan or rental that has not ended and is none of these (a
 *  change running on the plan, a rental on hold), 'none' otherwise. */
type PaidFact = 'livePlan' | 'liveRental' | 'settingUp' | 'renew' | 'other' | 'none';
/** The states a plan or a rental has ended in; any other word is a paid one (never "nothing paid" on an unknown). */
const PLAN_ENDED: readonly unknown[] = ['terminated', 'host_wiped', 'wiping'];
const RENTAL_ENDED: readonly unknown[] = ['terminated', 'expired'];
const isLive = (p: PaidFact | null): boolean => p === 'livePlan' || p === 'liveRental';
const unreadable = (): HubError => ({ kind: 'unavailable', status: 0, code: 'UNAVAILABLE' } as HubError);

/** The subscriptions, on every page the list's total names: 'livePlan' at the first usable plan (paidPlaceable), else
 *  'settingUp' when one is being set up. A page that fails rejects; so does an answer without a list, and a list
 *  longer than the pages read (a live plan could sit beyond them). */
async function plansRead(ctx: Ctx): Promise<PaidFact> {
  let settingUp = false, renew = false, other = false;
  for (let page = 0, offset = 0; page < PAID_PAGES; page += 1) {
    const r = (await api(commerceRoutes.subsListRoute, { query: { limit: PAID_PAGE, offset }, ctx, timeoutMs: PAID_READ_MS })) as { data?: unknown; total?: unknown; offset?: unknown; limit?: unknown } | null;
    const d = r?.data;
    if (!Array.isArray(d)) throw unreadable();
    if (d.some((x) => paidPlaceable(x))) return 'livePlan';
    if (d.some((x) => paidSettingUp(x))) settingUp = true;
    if (d.some(x => record(x) && (x.state === 'held' || x.state === 'past_due' ||
      (x.state === 'active' && typeof x.paid_through === 'string' && Date.parse(x.paid_through) <= Date.now())))) renew = true;
    if (d.some((x) => !record(x) || !PLAN_ENDED.includes(x.state))) other = true;
    if (typeof r?.total !== 'number' || !Number.isSafeInteger(r.total) || r.total < offset + d.length || (r.offset !== undefined && r.offset !== offset)) throw unreadable();
    offset += d.length;
    if (!d.length && offset < r.total) throw unreadable();
    if (offset >= r.total) return settingUp ? 'settingUp' : renew ? 'renew' : other ? 'other' : 'none';
  }
  throw unreadable();
}
/** The rentals, account-wide: whether one is live (liveRental), else whether one that is not the free server has not
 *  ended. An answer without a list rejects. */
async function rentalRead(ctx: Ctx): Promise<PaidFact> {
  const r = (await api(commerceRoutes.rentalsRoute, { ctx, timeoutMs: PAID_READ_MS })) as { data?: unknown } | null;
  const d = r?.data;
  if (!Array.isArray(d)) throw unreadable();
  if (d.some((x) => liveRental(x))) return 'liveRental';
  return d.some((x) => !record(x) || (x.is_free_tier !== true && !RENTAL_ENDED.includes(x.status))) ? 'other' : 'none';
}
/** Both paid reads: a live server on either side proves it whatever the other did (a live plan first: it is the one
 *  the servers list does not hold); otherwise a failed read rejects (a stopped one first), so nothing is decided on
 *  half the evidence. */
async function paidRead(ctx: Ctx): Promise<PaidFact> {
  const [plans, rental] = await Promise.allSettled([plansRead(ctx), rentalRead(ctx)]);
  if (plans.status === 'fulfilled' && plans.value === 'livePlan') return 'livePlan';
  if (rental.status === 'fulfilled' && rental.value === 'liveRental') return 'liveRental';
  const failed = [plans, rental].flatMap((x) => (x.status === 'rejected' ? [x.reason as unknown] : []));
  if (failed.length > 0) throw failed.find((e) => stopped(e)) ?? failed[0];
  return plans.status === 'fulfilled' && plans.value !== 'none' ? plans.value : rental.status === 'fulfilled' ? rental.value : 'none';
}

/** The pair is optional as a unit. Legacy replies have no stored policy. */
export interface FreePlanStatus {
  policy: 'legacy' | 'eligible' | 'unavailable';
  holding: boolean;
  next: SetupState | null;
  offer: boolean;
  /** Why the Free plan is closed to the account, only where the answer says it exactly: its country is not on the list
   *  (core/freeCountries.ts). Absent for every other or unnamed reason: a page then names none. */
  closedBy?: 'country';
}
const record = (x: unknown): x is Record<string, unknown> => !!x && typeof x === 'object' && !Array.isArray(x);
const time = (v: unknown) => v === null || (typeof v === 'string' && /^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d(?:\.\d+)?Z$/.test(v) && Number.isFinite(Date.parse(v)));
function validHold(h: unknown): boolean {
  if (!record(h) || !time(h.release_at) || !['wait', 'claim', 'review_pending', 'use_invite'].some(a => a === h.next_action)) return false;
  if (h.denied_reason !== null && !(h.review_state === 'denied' && typeof h.denied_reason === 'string')) return false;
  return h.kind === 'timed' ? h.review_state === 'none' : h.kind === 'review' && ['none','pending','denied'].some(s => s === h.review_state);
}

/** A committed redemption can succeed even though no server was assigned. Never infer a receipt from a refusal. */
export function redeemedWithoutServer(raw: unknown): boolean {
  if (!record(raw) || raw.statusCode !== 200 || typeof raw.message !== 'string' || !record(raw.data)) return false;
  const d = raw.data;
  return d.unlocked === true && d.required === true && d.free_server_waiting === false &&
    d.server === null && d.project === null && d.computer === null &&
    (d.claim_blocked_reason === 'not_available' || d.claim_blocked_reason === 'replacement_pending' || d.claim_blocked_reason === 'pool_empty');
}

export function parseFreePlan(answer: GateAnswer): FreePlanStatus {
  const g = answer?.data;
  if (!g) throw unreadable();
  const r = g.claim_blocked_reason;
  if (!Object.hasOwn(g, 'free_eligible') && !Object.hasOwn(g, 'free_ineligibility_reason')) {
    return { policy: 'legacy', holding: r === 'already_claimed', next: freeServerState(g), offer: true };
  }
  const yes = g.free_eligible;
  const holding = g.has_free_server;
  if (answer.statusCode !== 200 || typeof answer.message !== 'string' || typeof yes !== 'boolean' || typeof holding !== 'boolean' ||
      g.free_ineligibility_reason !== (yes ? null : 'not_available') || typeof r !== 'string' ||
      typeof g.gate_enabled !== 'boolean' || typeof g.unlocked !== 'boolean' || g.can_claim !== (r === 'none') ||
      typeof g.signup_code_failed !== 'boolean' || (g.signup_code_failed && r !== 'invite_required') ||
      typeof g.free_server_waiting !== 'boolean' || (r !== 'pool_empty' && g.free_server_waiting !== (r === 'check_hold' || r === 'check_ready'))) throw unreadable();

  const policy = yes ? 'eligible' : 'unavailable';
  if (r === 'already_claimed' || r === 'replacement_pending' || r === 'not_available') {
    if (g.hold !== null || g.claim_check !== null || (r === 'already_claimed' && !holding) || (r === 'not_available' && yes)) throw unreadable();
    return { policy, holding, offer: false, next: r === 'already_claimed' ? null : { kind: r === 'replacement_pending' ? 'replacing' : 'unavailable' },
      ...(!yes && g.free_ineligibility_detail === 'country' ? { closedBy: 'country' as const } : {}) };
  }
  if (!yes || (r === 'invite_required' && (!g.gate_enabled || g.unlocked)) ||
      (g.hold !== null && !validHold(g.hold)) || (r.startsWith('hold_') && g.hold === null)) throw unreadable();
  const c = g.claim_check;
  if (Object.hasOwn(CHECK_REASONS, r)) {
    if (!record(c) || !time(c.invited_at) || !time(c.passed_at) || typeof c.ahead !== 'boolean' || typeof c.can_start !== 'boolean' ||
        (c.can_start && c.state !== 'invited') || (c.review_reason !== null && (c.state !== 'review' || typeof c.review_reason !== 'string')) ||
        (c.refused_reason !== null && (c.state !== 'refused' || typeof c.refused_reason !== 'string'))) throw unreadable();
  } else if (c !== null) throw unreadable();
  let next = freeServerState(g);
  if (r === 'none' && !next) next = { kind: 'held', claim: true };
  if (next && record(c)) next = { ...next, canStart: c.can_start === true };
  if (next?.kind === 'review' || next?.kind === 'held') next = { ...next, inviteAllowed: holdOf(g.hold).nextAction === 'use_invite' };
  const offer = r === 'none' || r === 'invite_required' || next?.canStart === true || next?.claim === true || next?.inviteAllowed === true;
  return { policy, holding, next, offer };
}

const FULL = { eligibility: 'full' } as const;
const FRESH = 30_000;
const statusKey = () => [...prefix(snapshot()), freeTierRoute.id, FULL];
let throttle: { gen: number; until: number; error: HubError } | undefined;
async function loadStatus(ctx: Ctx, signal: AbortSignal): Promise<FreePlanStatus> {
  if (!can('account')) throw refused();
  if (throttle?.gen === ctx.gen && Date.now() < throttle.until) throw throttle.error;
  try {
    const status = parseFreePlan(await api(freeTierRoute, { ctx, query: FULL, signal, timeoutMs: PAID_READ_MS }));
    if (!alive(ctx) || signal.aborted) throw { stale: true };
    if (status.policy === 'unavailable' || status.next?.kind === 'replacing') resetClaimCheck();
    return status;
  } catch (error) {
    const e = error as HubError;
    if (e?.status === 429 && alive(ctx)) throttle = { gen: ctx.gen, until: Date.now() + 1000 * (e.retryAfter || 30), error: e };
    throw error;
  }
}
export function readFreePlanStatus(ctx = capture()): Promise<FreePlanStatus> {
  if (!alive(ctx) || !can('account')) return Promise.reject(refused());
  // The setup read's own owner read is always fresh (it follows a claim, a redeem or a purchase); a read already in
  // flight is shared. Nothing polls it: the setup read runs on mount, on a return to the window and after an action.
  return queryClient.fetchQuery({ queryKey: statusKey(), queryFn: ({ signal }) => loadStatus(ctx, signal), staleTime: 0, retry: false });
}
/** The owner read for a screen. No timer: it is read on mount once stale, on a return to the window and after an
 *  invalidation (claim, purchase, account change). The last answer is kept through a refetch and through a failed
 *  background refetch: `status` is the data whenever there is any, so a blip never flips a screen that has an answer;
 *  `failed` is true only when there is no answer at all and the read failed. */
export function useFreePlanStatus(enabled = true) {
  useCore();
  const active = enabled && can('account');
  const q = useQuery<FreePlanStatus, HubError>({
    queryKey: statusKey(), queryFn: ({ signal }) => loadStatus(capture(), signal), enabled: active,
    retry: false, retryOnMount: false, staleTime: FRESH, refetchOnWindowFocus: 'always',
  });
  const status = active ? q.data : undefined;
  return { status, pending: active && !status && (q.isFetching || q.isPending), failed: active && !status && q.isError, refresh: q.refetch, active };
}

const poolsRoute = defineRoute<{ data?: unknown }>({ method: 'GET', path: '/pools', scope: 'realm' });
const poolRoute = defineRoute<{ data?: unknown }>({ method: 'GET', path: '/pools/:id', scope: 'realm' });
interface SharedServer { id: string; name: string }
async function sharedServers(ctx: Ctx, signal: AbortSignal) {
  const found = new Map<string, SharedServer>();
  const options = { ctx, signal, timeoutMs: PAID_READ_MS };
  const { data } = await api(poolsRoute, options);
  if (!Array.isArray(data)) throw unreadable();
  const pending: string[] = [];
  let complete = true;
  for (const p of data) {
    if (!record(p) || typeof p.id !== 'string' || !/^[a-f0-9]{24}$/.test(p.id) || !Number.isSafeInteger(p.server_count) || Number(p.server_count) < 0) complete = false;
    else if (p.server_count !== 0) pending.push(p.id);
  }
  if (pending.length > 20) { complete = false; pending.length = 20; }
  async function worker() {
    for (let id = pending.shift(); id; id = pending.shift()) {
      if (!alive(ctx) || signal.aborted) throw { stale: true };
      try {
        const { data: d } = await api(poolRoute, { ...options, params: { id } });
        if (!record(d) || !Array.isArray(d.servers)) { complete = false; continue; }
        for (const row of d.servers) {
          if (!record(row) || typeof row.id !== 'string' || !/^[a-f0-9]{24}$/.test(row.id) || typeof row.name !== 'string' || !row.name.trim() ||
              typeof row.rental_status !== 'string' || typeof row.is_ready !== 'boolean' || typeof row.shared_placement !== 'boolean') { complete = false; continue; }
          if (row.shared_placement && row.is_ready && row.rental_status === 'rented') found.set(row.id, { id: row.id, name: row.name });
        }
      } catch (e) { if (stopped(e)) throw e; complete = false; }
    }
  }
  await Promise.all([worker(), worker(), worker()]);
  return { rows: [...found.values()], complete };
}
const sharedKey = () => [...prefix(snapshot()), 'shared-placement'];
export function useSharedPlacement() {
  useCore();
  return useQuery({ queryKey: sharedKey(), enabled: can('account'), staleTime: FRESH, retry: false, queryFn: ({ signal }) => sharedServers(capture(), signal) });
}
/** How many other people are in the account's own default pool, where a newly rented server goes. Null: not read, not readable, or no such pool. */
export function useDefaultPoolOthers(enabled: boolean): number | null {
  useCore();
  const q = useQuery({
    queryKey: [...prefix(snapshot()), 'default-pool-others'], enabled: enabled && can('account'), staleTime: FRESH, retry: false,
    queryFn: async ({ signal }) => {
      const { data } = await api(poolsRoute, { ctx: capture(), signal, timeoutMs: PAID_READ_MS });
      if (!Array.isArray(data)) throw unreadable();
      const own = data.find((p) => record(p) && p.is_default === true && p.user_role === 'owner') as Record<string, unknown> | undefined;
      // The owner is counted in member_count.
      return own && Number.isSafeInteger(own.member_count) ? Math.max(0, Number(own.member_count) - 1) : null;
    },
  });
  return q.isError ? null : q.data ?? null;
}
function refused(): HubError { return { kind: 'not_sent', notSent: true, code: 'TOKEN_SESSION_REFUSED' }; }

// Keep a pending walk scoped to this session. A poll follows older pending ids off page one.
// New or completed walks start from the newest page on the next availability refresh.
const ordersKey = () => [...prefix(snapshot()), 'setup-orders'];
function setupOrders(ctx: Ctx) {
  const queryKey = ordersKey();
  return queryClient.fetchQuery({
    queryKey, staleTime: 0, retry: false, structuralSharing: false,
    queryFn: async () => {
      const last = queryClient.getQueryData<ResWalk>(queryKey);
      if (!last || !resPendingCount(last)) return walkReservations(ctx);
      return pollReservations(ctx, last);
    },
  });
}

/** Every reservation the account has is in `orders`: only then does none pending mean that nothing is reserved. */
const allOrders = (orders: ResWalk | null): boolean => !!orders && !orders.more && orders.total === orders.rows.length;

/** What a state whose server is gone says about a new machine. `orders`: this read's reservations, null when it failed.
 *  Then the last ones read for this session decide: one that was pending is still said, unless another page's read has
 *  seen it end. With none known to be pending the answer is open after a failed read (one may have been made since) and
 *  after a list read in part (one may be in the rest), never "nothing is reserved". */
function goneOrders(orders: ResWalk | null): Pick<SetupState, 'reserved' | 'reservedUnread'> {
  if (orders ? resPendingCount(orders) > 0 : resStillPending(queryClient.getQueryData<ResWalk>(ordersKey()))) return { reserved: true };
  return allOrders(orders) ? {} : { reservedUnread: true };
}

/** The account's setup state under `ctx` (see the contract). Rejects when a read failed (unknown), when the
 *  context moved on, or in a token session. */
export async function readSetupState(ctx: Ctx = capture()): Promise<SetupState> {
  if (!can('account')) throw refused();
  // An expired row seen on any page proves "expired" ("reinstalled" when one says host_reinstalled); none seen proves nothing unless the page is the whole list
  // (power.ts pageOf: a body without a list throws BAD_LIST). Not whole: unknown, never "provisioning" or a gate state.
  const hidden = api(containersRoute, { query: { page: 1, limit: 100, include_expired: true, include_deleting: true }, ctx }).then((r) => {
    const { rows, complete } = pageOf(r);
    const seen = (rows as Array<{ server_expired?: unknown; status?: unknown } | null>).filter((x) => !!(x && x.server_expired));
    // A reinstalled server (status host_reinstalled) says more than an ended one: its computers are gone, nothing renews them.
    if (seen.some((x) => x?.status === 'host_reinstalled')) return 'reinstalled' as const;
    if (seen.length > 0) return 'expired' as const;
    if (!complete) throw { kind: 'unavailable', status: 0, code: 'UNAVAILABLE' } as HubError;
    return null;
  });
  const gate = readFreePlanStatus(ctx);
  const shared = queryClient.fetchQuery({ queryKey: sharedKey(), queryFn: ({ signal }) => sharedServers(ctx, signal), staleTime: FRESH }).catch(() => null);
  const reserved = setupOrders(ctx).catch(() => null);
  // The account's paid servers: a live one means a computer can be made now, whatever the free-server claim says (that
  // claim, its place on any list included, is left as it is); a plan being set up means one can be soon. A failed or
  // stalled read is no answer (null below).
  const paidP = paidRead(ctx);
  // All settle before anything is decided; a stale context wins over a failed read.
  const [h, gt, pd] = await Promise.allSettled([hidden, gate, paidP]);
  if (!alive(ctx)) throw { kind: 'stale', stale: true } as HubError;
  for (const x of [h, gt, pd]) if (x.status === 'rejected' && stopped(x.reason)) throw x.reason;
  const status = gt.status === 'fulfilled' ? gt.value : undefined;
  const expired = h.status === 'fulfilled' ? h.value : null, paid: PaidFact | null = pd.status === 'fulfilled' ? pd.value : null;
  // A server that expired, and no paid server live or coming: rent or renew (also when the paid read did not answer:
  // this billing-led state names no free server). With a live paid server the account can make a computer now, so it
  // gets the plain empty state below (Get a computer); with a plan being set up, that plan's own state.
  const legacy = status?.policy === 'legacy';
  if (expired === 'expired' && !isLive(paid) && paid !== 'settingUp' && legacy) return { kind: expired, ...(paid !== 'none' || status.holding ? { standing: true } : {}) };
  if (expired === 'reinstalled') {
    // Its computers are gone: whether a new one can be made at once (Create) or a server must be rented first (Rent). A
    // new machine that is reserved has no row in the servers list, so the reservations say it. Nor has a server that is
    // shared with the account: a computer can be made on one.
    const [listed, orders, pools] = await Promise.all([
      api(serversRoute, { ctx }).then((r) => roomOf(r && r.data)).catch((e: unknown) => { if (stopped(e)) throw e; return null; }),
      legacy ? null : reserved,
      shared,
    ]);
    if (!alive(ctx)) throw { kind: 'stale', stale: true } as HubError;
    const room = pools?.rows.length ? 'room' : listed;
    // A paid plan being set up brings the next server: that is awaited, as after an end, and no second one is rented.
    if (paid === 'settingUp' && room !== 'room') return { kind: 'paidSetup', ...(resPendingCount(orders) > 0 ? { reserved: true } : {}) };
    // A live paid plan's server is a server to create on that the servers list never holds; its room is not known
    // here, so it is 'maybe' (Create and Rent both offered) unless the list already proves room. A live rental's server
    // is in that list, so the list's own answer stands (a full one is never offered as room).
    return { kind: 'reinstalled', room: paid === 'livePlan' && room !== 'room' ? 'maybe' : room, ...(legacy ? {} : goneOrders(orders)) };
  }
  const [pools, orders, servers, elsewhere] = await Promise.all([
    shared, reserved,
    legacy || !status ? null : api(serversRoute, { ctx, timeoutMs: PAID_READ_MS }).then(r => r.data).catch(() => null),
    legacy && status.next && !isLive(paid) && paid !== 'settingUp' ? { kind: 'empty' } as SetupState : emptyState(ctx, false, {}),
  ]);
  if (!alive(ctx)) throw { kind: 'stale', stale: true } as HubError;
  const pending = resPendingCount(orders) > 0;
  // Only already_claimed proves the base. A retained extra can coexist with any other reason.
  const claimed = status?.holding && !status.next ? { claimed: true } : {};
  const extras = {
    ...(pending ? { reserved: true } : {}),
    ...(status?.next?.kind === 'replacing' ? { replacement: true } : {}),
  };
  const active = Array.isArray(servers) ? servers.filter(x => record(x) && x.status === 'active') : [];
  const usable = active.filter(x => {
    const machine: unknown = x.server;
    // Placement is keyed by rental and server id. The nested display name is never a routing identity.
    return record(machine) && machine.is_ready !== false && typeof machine.id === 'string' && machine.id.length > 0;
  });
  const room = roomOf(usable);
  // The account has no computer in any realm: said on every recovery state too, so a named realm's empty page shows
  // the setup, reservation or renewal guidance instead of its plain "no computers here".
  const noneElsewhere = elsewhere.accountComputers === false ? { accountComputers: false as const } : {};
  const live = paid === 'livePlan' || (paid === 'liveRental' && (legacy || !status)) ||
    (pools?.rows.length ?? 0) > 0 || room === 'room';
  if (live) return { ...elsewhere, ...extras, ...(pending ? { reservedMore: true } : {}), ...claimed };
  if (expired === 'expired' && paid !== 'settingUp') {
    const standing = paid !== 'none' || !status || status.holding || active.length > 0 || !Array.isArray(servers) || !pools?.complete;
    return { kind: expired, ...extras, ...goneOrders(orders), ...(standing ? { standing: true } : {}) };
  }
  if (h.status === 'rejected') {
    // Paid and not there yet is known without the list of computers: no second server is offered over a failed read.
    if (pending && !legacy && elsewhere.accountComputers !== true) return { kind: paid === 'settingUp' ? 'paidSetup' : 'paidReserved', ...extras, ...noneElsewhere };
    throw h.reason;
  }
  if (status && !legacy && elsewhere.accountComputers !== undefined && elsewhere.accountComputers !== false) {
    // The realm is empty and the account has computers elsewhere: why no new one can be made here, when that is known. A
    // shared server, a machine on its way or a server that is not ready leaves it open. A realm's host never says how full a
    // slice is, so only then the account's own list is read as well.
    if (elsewhere.accountComputers !== true || !Array.isArray(servers) || !pools?.complete || pending || paid === 'settingUp') return elsewhere;
    if (!active.length) return paid === 'renew' ? { ...elsewhere, blocked: 'renew' } : elsewhere;
    if (usable.length !== active.length) return elsewhere;
    const known = room !== 'maybe' ? room : await api(accountServersRoute, { ctx, timeoutMs: PAID_READ_MS }).then((r) => roomOf(r.data)).catch(() => null);
    if (!alive(ctx)) throw { kind: 'stale', stale: true } as HubError;
    return known === 'none' ? { ...elsewhere, blocked: 'full' } : elsewhere;
  }
  if (paid === 'settingUp') {
    if (legacy && status.holding) return { ...elsewhere, claimed: true };
    if (elsewhere.accountComputers === true) return elsewhere;
    return { kind: 'paidSetup', ...extras, ...noneElsewhere };
  }
  if (pending && !legacy) return { kind: 'paidReserved', ...extras, ...noneElsewhere };
  if (!legacy && (active.length || status?.holding || paid === 'liveRental')) {
    if (extras.replacement) return { kind: 'replacing', ...extras, ...noneElsewhere };
    const preparing = claimed.claimed && active.some(x => x.is_free_tier === true && record(x.server) && x.server.is_ready === false);
    return { kind: 'owned', room: usable.length ? room : null, ...extras, ...claimed,
      ...(preparing ? { preparing: true } : {}), ...(elsewhere.accountComputers === false ? { accountComputers: false } : {}) };
  }
  if (paid === 'renew' && status?.next?.kind === 'unavailable') {
    return { kind: 'owned', ...extras, ...noneElsewhere };
  }
  if (gt.status === 'rejected') throw gt.reason;
  if (!status) throw unreadable();
  const next = !legacy && status.next && elsewhere.accountComputers === false ? { ...status.next, accountComputers: false } : status.next;
  if (next?.kind === 'unavailable' || next?.kind === 'replacing') return next;
  const ordersRead = allOrders(orders);
  if (!legacy && (!pools?.complete || !ordersRead || !Array.isArray(servers))) throw unreadable();
  if (pd.status === 'rejected' && (status.next || !legacy)) throw pd.reason;
  if (next) return paid === 'none' && ordersRead && !pending ? { ...next, nothingPaid: true } : next;
  return { ...elsewhere, freeSetup: ctx.realm === 'all' && !status.holding, ...(status.holding ? { claimed: true } : {}),
    ...(paid && !status.holding && elsewhere.accountComputers === false ? { noServer: true } : {}) };
}

/** The free-server claim's own state from the free-tier answer: a reason the account has no free server yet (invite,
 *  list, check, hold, review…), or null when there is none (reason 'none' with no hold, or 'already_claimed': the
 *  empty state). A reason this Hub does not know, or one that does not hold together, throws (unknown). */
function freeServerState(g: NonNullable<GateAnswer['data']>): SetupState | null {
  const reason = g.claim_blocked_reason;
  if (reason === 'mailbox_already_used') return { kind: 'mailbox' };
  if (reason === 'invite_required' && g.gate_enabled) return { kind: 'invite', signupCodeFailed: !!g.signup_code_failed };
  // The free-server check: its state from the reason, checked against the claim object; a contradiction is unknown.
  if (typeof reason === 'string' && Object.hasOwn(CHECK_REASONS, reason)) {
    const c = checkStateOf(reason, g.claim_check);
    if (!c) throw unreadable();
    return c;
  }
  // On the list (only an exact true, with the reason that says none is available now): one comes by itself.
  // Anything else with pool_empty (false, absent, not a boolean) is capacity: never a promise on an unknown.
  if (reason === 'pool_empty') return g.free_server_waiting === true ? { kind: 'waiting' } : { kind: 'capacity' };
  // The account email changed recently: the free server waits until that change can no longer be undone.
  if (reason === 'email_change_window') return { kind: 'emailChange' };
  const hold = holdOf(g.hold);
  // Declined only on an exact 'denied'; the reason only then (the team wrote it for the person).
  if (reason === 'hold_review') {
    const denied = hold.reviewState === 'denied';
    return { kind: 'review', denied, ...(denied && hold.deniedReason ? { deniedReason: hold.deniedReason } : {}) };
  }
  // On hold: claimable only when the answer says so (next_action 'claim'); else it waits, with its end when given.
  if (reason === 'hold_waiting') {
    if (hold.nextAction === 'claim') return { kind: 'held', claim: true, ...(hold.releaseAt ? { releaseAt: hold.releaseAt } : {}) };
    // No valid time said (none, one that is no date, or no hold object): on hold, with no end shown and nothing
    // promised on an unknown.
    if (!hold.releaseAt) return { kind: 'held', claim: false };
    // Still 'wait' with its time passed: the hold itself has ended and the server goes on by itself when a free server
    // can be assigned. A past time is never shown as the hold's end.
    if (Date.parse(hold.releaseAt) <= Date.now()) return { kind: 'held', claim: false, ended: true };
    return { kind: 'held', claim: false, releaseAt: hold.releaseAt };
  }
  // Reason 'none' with a hold still on the account: a free server can be claimed now (the hold has ended, or
  // something on the account releases it at the claim, whatever the hold's own next action says), and only a claim
  // of the person is sure to take it: the page offers the claim (in every view, as an invite: the account has no free
  // server). 'none' with no hold stays the plain empty state.
  if (reason === 'none' && hold.present) return { kind: 'held', claim: true };
  if (reason !== 'already_claimed' && reason !== 'none') throw unreadable();
  return null;
}

/** The empty state: with every realm shown it is the account's; in one realm, whether the account has computers
 *  elsewhere (one more read; unknown, null, when it fails). */
async function emptyState(ctx: Ctx, freeSetup: boolean, claimed: { claimed?: boolean }): Promise<SetupState> {
  if (ctx.realm === 'all') return { kind: 'empty', freeSetup, ...claimed };
  const accountComputers = await api(accountContainersRoute, { query: { page: 1, limit: 1 }, ctx }).then((r) => {
    const { rows, complete } = pageOf(r);
    return rows.length > 0 ? true : complete ? false : null;
  }).catch((e: unknown) => { if (stopped(e)) throw e; return null; });
  // A failed account-wide read is only unknown (null) while the context lives: a context that moved on rejects.
  if (!alive(ctx)) throw { kind: 'stale', stale: true } as HubError;
  return { kind: 'empty', freeSetup: false, accountComputers, ...claimed };
}

/** The setup state for the page's account and realm; idle (never read) in a token session or when disabled.
 *  `awayPoll`: this page reads the away-ending states again by itself where no return to it can be heard (Home only:
 *  the page that follows a setup through; another page keeps the state it read until a return or a press). */
export function useSetupState(o: { enabled?: boolean; awayPoll?: boolean } = {}): UseQueryResult<SetupState, HubError> {
  const s = useCore();
  const allowed = can('account');
  // The answers this page had when it first read 'paidSetup' (null while another state shows): its poll counts from there.
  const paidSince = useRef<number | null>(null);
  return useQuery<SetupState, HubError>({
    queryKey: [...prefix(s), 'setup-state'],
    queryFn: () => readSetupState(capture()),
    enabled: (o.enabled ?? true) && allowed,
    retry: false,
    // On the list: every return to the page reads again (stale or not), so the card goes on the first read that shows
    // the free server owned.
    // The free-server check is done in another tab: back on the Hub, the state is read again (a pass, a review).
    // Every state but the plain empty one is read again on a return too: a plan bought in another tab (Billing, the
    // website) makes the account's next state 'empty' (Get a computer) whatever the free-server state was.
    refetchOnWindowFocus: (q) => (q.state.data !== undefined && q.state.data.kind !== 'empty' ? 'always' : false),
    staleTime: FRESH,
    // Where no return to the page can be seen (a terminal has no window focus to hear), the states that end by
    // themselves or in a browser are read again on a slow timer instead, so the page moves on without a restart.
    // It slows down as the wait goes on and stops after a failed read (the panel then offers Check again; a read that
    // answers starts it again). It ends with the page: no observer, no timer.
    // A plan being set up is read again on every page, web included (paidSetupPollMs): nothing on the page ends it, and
    // the person waits on it to make the first computer.
    refetchInterval: (q) => {
      const failed = q.state.status === 'error';
      if (q.state.data?.kind === 'paidSetup') {
        paidSince.current ??= q.state.dataUpdateCount;
        return paidSetupPollMs(q.state.dataUpdateCount - paidSince.current, failed);
      }
      paidSince.current = null;
      // Only a state that ends by itself or in a browser is read again on a timer (setupAwayPollMs, up to its own max);
      // a settled answer (unavailable, empty, invite, the old API's states) is never polled.
      return o.awayPoll === true ? setupAwayPollMs(q.state.data?.kind, hostEnv().browserPage === true, { reads: q.state.dataUpdateCount, failed }) : false;
    },
  });
}

/** How often a plan being set up ('paidSetup') is read again while a page shows it: every `ms` for the first `fast`
 *  reads (about 10 minutes, the usual set-up time), then every `slowMs` up to `max` reads (about an hour more), then
 *  no more (a return to the page, or Check again where offered, reads it again). Tests shorten it. */
export const paidSetupPoll = { ms: 15_000, fast: 40, slowMs: 60_000, max: 100 };
/** The read-again interval of 'paidSetup' (pure): `reads` the answers since the page first showed it; none after a read
 *  that failed (the page shows the read error with its own Check again). */
export function paidSetupPollMs(reads: number, failed: boolean): number | false {
  if (failed) return false;
  return reads < paidSetupPoll.fast ? paidSetupPoll.ms : reads < paidSetupPoll.max ? paidSetupPoll.slowMs : false;
}



/** How often a setup state that ends away from the page is read again where the page hears no return to it (a
 *  terminal): every `ms` for the first `fast` reads (about 10 minutes), then every `slowMs` up to `slow` reads (about
 *  an hour), then every `idleMs` up to `max` reads (about a day), then no more. Tests shorten it. */
export const setupAwayPoll = { ms: 20_000, fast: 30, slowMs: 120_000, slow: 55, idleMs: 600_000, max: 190 };
/** The states that end away from the page: on the list (a free server comes by itself), the free-server check (done in
 *  a browser), its review and its wait (their result comes by itself), and a passed check (the server follows). */
export const SETUP_AWAY: readonly SetupKind[] = ['replacing', 'paidReserved', 'waiting', 'checkRequired', 'checkPhone', 'checkPassed', 'checkReview', 'checkWaiting'];
/**
 * The read-again interval for a setup state (pure): none on a web page (a return to it reads again), none for a state
 * that only a press here can end, none after a read that failed (reading on at full rate would only repeat the
 * failure; the panel offers Check again), and slower the longer the state has been read (`reads`: the answers this
 * page has had), ending after `setupAwayPoll.max`.
 */
export function setupAwayPollMs(kind: SetupKind | undefined, browserPage: boolean, o: { reads?: number; failed?: boolean } = {}): number | false {
  if (browserPage || !kind || !SETUP_AWAY.includes(kind) || o.failed) return false;
  const reads = o.reads ?? 0;
  return reads < setupAwayPoll.fast ? setupAwayPoll.ms : reads < setupAwayPoll.slow ? setupAwayPoll.slowMs : reads < setupAwayPoll.max ? setupAwayPoll.idleMs : false;
}

const RETRY_MS = 60000;
// The server's minute is per account: each account's own minute (keyed strictly by the account that pressed;
// another account, e.g. from another tab without a bump, never waits on it, and nothing one account's request
// does touches another's). An account change or a sign-out (a bump whose reason does not keep account state)
// resets them all.
const retryUntil = new Map<string, { until: number }>();
const ACCOUNTLESS = '\u0000';
const ownerKey = (): string => snapshot().account ?? ACCOUNTLESS;
onBump((reason) => { if (!keepsChanges(reason)) retryUntil.clear(); });
/** Milliseconds until the setup retry may send again (0 = now), for the shown account. */
export function retrySetupWait(): number { const m = retryUntil.get(ownerKey()); return m ? Math.max(0, m.until - Date.now()) : 0; }

/** Takes the shown account's retry minute for one press, or null while it runs. every setup retry (Home's locked
 *  retry) takes it, so they share one minute per account. `release` is for a request
 *  that provably never went out: it frees this claim only (never a later press's, never another account's). */
export function claimRetryMinute(): { release: () => void } | null {
  if (retrySetupWait()) return null;
  const owner = ownerKey(), mine = { until: Date.now() + RETRY_MS };
  retryUntil.set(owner, mine);
  return { release: () => { if (retryUntil.get(owner) === mine) retryUntil.delete(owner); } };
}

/** Fixture rules for readSetupState's answer `kind` (for pages' fixture states). The answer depends on the view
 *  as the read's does. 'empty' (claim reason none) answers 'empty' with free setup on All realms. 'provisioning'
 *  stands for the free server claimed (already_claimed): no read answers 'provisioning' today, so it answers
 *  'empty' without free setup; the key stays for the pages' existing fixture states. In a named realm both answer
 *  'empty' without free setup (the free computer never lands in a realm). accountComputers: what the account-wide list
 *  shows for 'empty' in a realm (default: no computer). servers: what the server list shows, for 'reinstalled':
 *  true a dedicated server ('room'), 'slice' a free slice without its gauge ('maybe'), default none ('none').
 *  'review': denied (with deniedReason) for a declined review. 'held': releaseAt (null: none said; a past time or none answers `ended`), claim (a
 *  free server can be claimed now).
 *  The paid reads, after any page rule that answers them (a page's own subscriptions rule goes first): no plan and no
 *  rental, unless `settingUp` (a plan just bought, naming no server yet) or `rental` (a live marketplace rental).
 *  'paidSetup' is the free-server check's waiting list (check_waiting) with a plan being set up. */
export function setupFixtures(kind: SetupKind, o: { full?: boolean; old?: boolean; partial?: boolean; signupCodeFailed?: boolean; accountComputers?: boolean; servers?: boolean | 'slice'; denied?: boolean; deniedReason?: string; releaseAt?: string | null; claim?: boolean; ahead?: boolean; ready?: boolean; refusedMessage?: string; settingUp?: boolean; rental?: boolean; /** unavailable only: the answer names the country as its reason. */ country?: boolean } = {}): FixtureRule[] {
  // The claim object of a check reason, as the free-tier read answers it (no address, device or reason code).
  const claim = (state: string, extra: Record<string, unknown> = {}) => ({ state, invited_at: state === 'not_invited' ? null : '2026-11-20T09:00:00.000Z', ahead: !!o.ahead, passed_at: null, review_reason: null, refused_reason: null, can_start: state === 'invited', ...extra });
  const gate: Record<SetupKind, Record<string, unknown>> = {
    unavailable: { claim_blocked_reason: 'not_available', ...(o.country ? { free_ineligibility_detail: 'country' } : {}) },
    owned: { claim_blocked_reason: 'already_claimed', has_free_server: true },
    replacing: { claim_blocked_reason: 'replacement_pending' },
    paidReserved: { claim_blocked_reason: 'not_available' },
    expired: { claim_blocked_reason: 'none' },
    reinstalled: { claim_blocked_reason: 'none' },
    invite: { gate_enabled: true, claim_blocked_reason: 'invite_required', signup_code_failed: !!o.signupCodeFailed },
    waiting: { gate_enabled: true, claim_blocked_reason: 'pool_empty', free_server_waiting: true },
    capacity: { gate_enabled: true, claim_blocked_reason: 'pool_empty', free_server_waiting: false },
    mailbox: { claim_blocked_reason: 'mailbox_already_used' },
    review: { claim_blocked_reason: 'hold_review', hold: { kind: 'review', release_at: null, next_action: o.denied ? 'use_invite' : 'review_pending', review_state: o.denied ? 'denied' : 'pending', denied_reason: o.denied ? (o.deniedReason ?? null) : null } },
    // claim: the hold has ended, as the server answers it (reason none, the hold kept until it is claimed).
    held: o.claim
      ? { claim_blocked_reason: 'none', hold: { kind: 'timed', release_at: o.releaseAt ?? '2026-01-01T00:00:00.000Z', next_action: 'claim', review_state: 'none', denied_reason: null } }
      : { claim_blocked_reason: 'hold_waiting', hold: { kind: 'timed', release_at: o.releaseAt === undefined ? '2030-01-02T15:04:00.000Z' : o.releaseAt, next_action: 'wait', review_state: 'none', denied_reason: null } },
    emailChange: { claim_blocked_reason: 'email_change_window' },
    provisioning: { claim_blocked_reason: 'already_claimed' },
    empty: { claim_blocked_reason: 'none' },
    checkWaiting: { gate_enabled: true, claim_blocked_reason: 'check_waiting', free_server_waiting: false, claim_check: claim('not_invited') },
    checkRequired: { gate_enabled: true, claim_blocked_reason: 'check_required', free_server_waiting: false, claim_check: claim('invited') },
    checkPhone: { gate_enabled: true, claim_blocked_reason: 'check_phone', free_server_waiting: false, claim_check: claim('invited') },
    checkPassed: { gate_enabled: true, claim_blocked_reason: o.ready ? 'check_ready' : 'check_hold', free_server_waiting: true, claim_check: claim(o.ready ? 'ready' : 'hold', { passed_at: '2026-11-21T10:00:00.000Z' }) },
    checkReview: { gate_enabled: true, claim_blocked_reason: 'check_review', free_server_waiting: false, claim_check: claim('review', { review_reason: 'alt' }) },
    checkRefused: { gate_enabled: true, claim_blocked_reason: 'check_refused', free_server_waiting: false, claim_check: claim('refused', { refused_reason: o.refusedMessage ?? null }) },
    paidSetup: { gate_enabled: true, claim_blocked_reason: 'check_waiting', free_server_waiting: false, claim_check: claim('not_invited') },
  };
  const isFull = o.full || o.partial || ['unavailable', 'owned', 'replacing', 'paidReserved'].includes(kind);
  const eligible = kind !== 'unavailable' && kind !== 'paidReserved';
  const status = !isFull && !o.old ? { data: gate[kind] } : { statusCode: 200, message: 'Free-tier status retrieved', data: {
    ...(o.old ? {} : { free_eligible: eligible, ...(o.partial ? {} : { free_ineligibility_reason: eligible ? null : 'not_available' }) }),
    gate_enabled: false, unlocked: false, has_free_server: gate[kind].claim_blocked_reason === 'already_claimed',
    can_claim: gate[kind].claim_blocked_reason === 'none', signup_code_failed: false, hold: null, free_server_waiting: false, claim_check: null, ...gate[kind],
  } };
  const reservations = kind === 'paidReserved' ? [{ id: 'a'.repeat(24), state: 'pending' }] : [];
  // A plan in its first moments: being set up, no server named yet (the page names nothing it was not given).
  const plans = o.settingUp || kind === 'paidSetup' ? [{ id: 'sub_setup1', state: 'provisioning', server_id: null, server_name: null, paid_through: '2099-01-01T00:00:00.000Z', active_operation_id: null }] : [];
  return [
    // Only setup's own check (it asks for expired and deleting rows): the computer list falls through to its own rule.
    reply(containersRoute, { status: 200, body: { data: { computers: kind === 'expired' ? [{ server_expired: true }] : kind === 'reinstalled' ? [{ server_expired: true, status: 'host_reinstalled' }] : [] } } }, { when: (req) => req.query.include_expired === 'true' }),
    reply(freeTierRoute, { status: 200, body: status }),
    reply(poolsRoute, { status: 200, body: { data: [] } }),
    reply(commerceRoutes.reservationsRoute, { status: 200, body: { data: reservations, total: reservations.length, limit: 200, offset: 0 } }),
    reply(accountContainersRoute, { status: 200, body: { data: { computers: o.accountComputers ? [{}] : [] } } }),
    reply(serversRoute, { status: 200, body: { data: o.servers === 'slice' ? [{ status: 'active', is_free_tier: true, server: { id: 's2', name: 'ash-3', is_vm: true } }] : o.servers ? [{ id: 'r1', status: 'active', server: { id: 's1', name: 'n12', is_vm: false } }] : [] } }),
    // Only setup's own subscriptions read (it asks for no locale: Billing's does), so no other page's read changes.
    reply(commerceRoutes.subsListRoute, { status: 200, body: { data: plans, total: plans.length, limit: PAID_PAGE, offset: 0 } }, { when: (req) => req.query.locale === undefined }),
    reply(commerceRoutes.rentalsRoute, { status: 200, body: { data: o.rental ? [{ id: 'r1', status: 'active', is_free_tier: false, server_id: 's1', server: { id: 's1', name: 'n12', is_vm: false } }] : [] } }),
  ];
}

/** The setup retry marks forgotten (session disposal, dispose.ts; tests). */
export function resetSetup(): void { throttle = undefined; retryUntil.clear(); }
