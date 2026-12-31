// The home page's data: the overview (who, where, what is set up) and the setup actions, read
// through @core. The overview is composed from the computer list of the shown realm, the realm
// view, the setup state (read only when the account has no computer) and this page's
// account preference.
import {
  computerPresentation, serverDisplay,
  api,
  claimRetryMinute,
  redeemRoute, redeemedWithoutServer, policyChanged,
  resetSetup,
  retrySetupRoute,
  setupLocks,
  useLockedChange,
  type Ctx,
  type HubError,
  type SetupRoom,
  computerColor,
  computerSel,
  computerState,
  computerDisplayState,
  computerNeedsLook,
  useComputersAll,
  pickComputer,
  type ComputerState,
  type ComputerDisplayState,
  useCan,
  useCurrentComputer,
  useRealms,
  realmLabel,
  useSetupState,
  computersPage,
  computersPageOf,
  accountContainersRoute,
  containersRoute as coreContainersRoute,
  changesOverview,
  heldAttempts,
  useAttemptsVersion,
  useChangesVersion,
  realmSetOf,
  hostEnv,
  startingPoll,
  useCore,
  defineQuery,
} from '@core';
import { countryFlag, useShellData } from '@kit';
import { scriptLinks as scripts } from '@kit/path/pages.pure';
import { useCallback, useMemo, useRef, useState } from 'react';
import { beingMade, homeState, redeemProves, unresolvedLines, retryProves, type HeldLine, type UnresolvedInput } from './logic';
import { useWidgetPrefs } from './parts/useWidgetPrefs';

// review / reviewDenied: the free server is given after a review (pending / declined). held / heldClaim: it is on hold
// for a while after sign-up (waiting / heldEnded: its time has passed and the server adds it by itself / heldClaim:
// claim it). emailChange: it waits on a recent email change. paidSetup: a paid plan was bought and is still being set
// up (core reads it again by itself); never a free-server reason.
// checkWaiting … checkRefused: the free-server check (core CheckKind); checkAhead is checkRequired for an invitation
// that came ahead of stock (its own line).
export type SetupKind = 'unavailable' | 'replacing' | 'owned' | 'paidReserved' | 'provisioning' | 'stalled' | 'invite' | 'inviteFailed' | 'waiting' | 'capacity' | 'mailbox' | 'review' | 'reviewDenied' | 'held' | 'heldEnded' | 'heldClaim' | 'emailChange' | 'expired' | 'reinstalled' | 'paidSetup'
  | 'checkWaiting' | 'checkRequired' | 'checkAhead' | 'checkPhone' | 'checkPassed' | 'checkReview' | 'checkRefused';
/** The free-server check states, in every view (as a hold: the panel shows whatever realm is shown when asked). */
export const CHECK_KINDS: readonly SetupKind[] = ['checkWaiting', 'checkRequired', 'checkAhead', 'checkPhone', 'checkPassed', 'checkReview', 'checkRefused'];

/** With one of these there is a server already, or it is on its way. */
const HAS_SERVER: ReadonlySet<SetupKind> = new Set<SetupKind>(['owned', 'paidReserved', 'paidSetup', 'replacing', 'provisioning', 'stalled']);

/** Whether the account has a computer in any realm: true, false (a whole, empty list) or null (not known). */
const everyComputer = defineQuery<unknown, boolean | null>(accountContainersRoute, {
  input: () => ({ query: { page: 1, limit: 1 } }),
  select: (r) => { const { rows, complete } = computersPageOf(r); return rows.length > 0 ? true : complete ? false : null; },
});

export interface HomeComputer {
  id: string;
  name: string;
  running: boolean;
  /** The person's colour for it, "#RRGGBB" (core computerColor). */
  color?: string;
  /** Its state bucket; 'attention' is every status that is not running, stopped, starting or being made (unknown included). */
  state: ComputerState;
  /** How a link names it (core computerSel), never the full id. */
  handle: string;
  /** Regional indicator flag emoji of its server. */
  flag?: string;
  /** The state its card shows (paused and failed keep their own word, as on the Computers page). */
  displayState: ComputerDisplayState;
  /** Its server's country, an upper-case ISO 3166 alpha-2 code as the list gave it. */
  country?: string;
  /** Its server's city as the list gave it. */
  city?: string;
  /** Friendly server label from this computer’s placement. */
  server?: string;
}

export interface Overview {
  /** First name or display name; absent in a shared session. */
  userName?: string;
  /** Test-only: the hour of day (0-23) the greeting uses. */
  hour?: number;
  /** A shared (token) session: no account state is read or shown. */
  shared: boolean;
  realm: { id: string; name: string; all: boolean };
  computers: HomeComputer[];
  /** The computers that need a look, by core's one rule (computerNeedsLook) over every page of the list: the same ones the
   *  Computers page counts and its "Need a look" filter shows. Absent while later pages are still being read. */
  needLook?: { name: string; handle: string }[];
  pickedId?: string;
  /** No computer in the whole account (not only in the shown realm): setup, not an empty realm. */
  accountEmpty?: boolean;
  /** The account has no server of any kind and none is on its way, whichever realm is shown: a free one it waits for, may check or
   *  claim, or one that ended, is none. Undefined while that is not known. */
  noServer?: boolean;
  /** Present only while the account has no computer: what is blocking the first one ('provisioning' while unread). */
  setup?: SetupKind;
  /** The free server is the account's and its computer has not reached the list yet: `setup` is 'provisioning', and
   *  the page checks for it for about an hour, then offers Check again (it never turns into 'stalled': nothing here
   *  needs a new setup). */
  setupComing?: boolean;
  /** setupComing only: when the claim was seen (ms since the epoch); the checks and "Checking for N min" count from it. */
  setupComingSince?: number;
  /** The setup state as the server answered it; absent while unread or failed (never the 'provisioning' fallback). */
  setupRead?: SetupKind;
  /** 'reinstalled' only: core's read of the server list (core reinstalledOffers says what it offers). */
  setupRoom?: SetupRoom | null;
  /** 'held' only: when the hold ends (ISO time), when the server said. */
  setupReleaseAt?: string;
  /** The latest setup read failed (or answered something unknown) and `setup` is an earlier answer: the panel is read-only. */
  setupUnknown?: boolean;
  /** That read's rejection, for the panel's details. */
  setupError?: unknown;
  setupCanStart?: boolean;
  setupPreparing?: boolean;
  setupInviteAllowed?: boolean;
  /** The account is known to pay for nothing (core SetupState.nothingPaid); absent when it pays or that is not known. */
  nothingPaid?: boolean;
  replacement?: boolean;
  reserved?: boolean;
  /** 'expired' and 'reinstalled' only: the reservations could not be read (core SetupState.reservedUnread). */
  reservedUnread?: boolean;
  /** With `reserved`: a computer can be made already, on another server (core SetupState.reservedMore). */
  reservedMore?: boolean;
  /** 'reviewDenied' only: why, in the Hoody team's words (plain text), when the server said. */
  setupDeniedReason?: string;
  /** 'checkRefused' only: the message written for the person (plain text), when one was written. */
  setupRefusedMessage?: string;
  /** The list answer is the realm's whole list (one page). False: rows beyond it may exist, so no row missing from it
   *  proves absence. */
  listWhole: boolean;
  /** Seconds the first computer has been in setup when the page loaded. */
  setupAgeSec?: number;
  /** No computer in the whole account and no setup screen (All realms only): its free server can be claimed now
   *  ('free'), or the account has a server, its free one or a paid one ('claimed'; core setup.ts: an 'empty' state in
   *  All realms that is not free to claim comes only from a server the account has). Absent when neither is known. */
  noComputer?: 'free' | 'claimed';
  /** Home saw a Bot of this account once (stored flag): the Start here card's last step stays done. */
  botMade?: boolean;
  /** Home saw this account being onboarded (stored flag). */
  onboarding: boolean;
  /** The person hid the Welcome panel (stored flag). */
  introHidden: boolean;
  /** Home opened or offered the tour before (stored flag in hub_home_v1, which sign-out purges: once per sign-in in this browser). */
  toured?: boolean;
  /** The stored flags above are read: the store is open and its value opens here. While it opens (or a saved value does
   *  not open on this browser) they read as defaults, so nothing that happens once may be decided from them. */
  prefsRead?: boolean;
  /** The All-realms view's whole list is one computer, still being made. Never a single-realm view: realm usage leaves
   *  out computers with no realm, so one computer there does not prove the account has one. */
  firstMaking?: boolean;
  /** The All-realms view's whole list is one computer, and it runs. */
  firstRunning?: boolean;
  /** A shown computer was made more than a week ago: the account is past its first days, whatever this browser saw. */
  settled?: boolean;
  bands: { offline?: boolean; stale?: boolean; partial?: number; lastDataAt?: string };
}

interface RawComputer {
  id?: unknown;
  name?: unknown;
  status?: unknown;
  server_expired?: unknown;
  project_id?: unknown;
  server_name?: unknown;
  created_at?: unknown;
  color?: unknown;
  realm_ids?: unknown;
  server?: { country?: unknown; city?: unknown } | null;
}

// The one containers route of core: the shell's own list read and this page's share it, so fixture states and the cache see one read.
export const containersRoute = coreContainersRoute;

/** The first word of the account name; an all-lowercase username reads as a name ("ada" becomes "Ada"). */
function firstName(name: string | undefined): string | undefined {
  const word = name?.trim().split(/\s+/)[0];
  if (!word) return undefined;
  return word === word.toLowerCase() ? word.charAt(0).toUpperCase() + word.slice(1) : word;
}

// A server's flag, for every country: kit countryFlag (the emoji on the web, which the Hub's flag face draws on every
// system; the code in a terminal, where the emoji is two cells wide and font-dependent). No code, no flag.
const flagOf = (country: string): string | undefined => countryFlag(country) || undefined;

interface Row extends HomeComputer {
  projectId: string;
  status: unknown;
  needsLook: boolean;
  realmIds: string[];
  /** When it was made (ms since the epoch); NaN when the list did not say. */
  madeAt: number;
}

const WEEK_MS = 7 * 24 * 3_600_000;

export function rowOf(r: RawComputer | null): Row | null {
  if (!r || typeof r.id !== 'string' || !r.id) return null;
  const placement = computerPresentation(r);
  const country = typeof r.server?.country === 'string' ? r.server.country.toUpperCase() : '';
  const name = typeof r.name === 'string' && r.name ? r.name : r.id.slice(0, 8);
  const color = typeof r.color === 'string' ? computerColor({ color: r.color }) : null;
  return {
    id: r.id,
    name,
    ...(color ? { color } : {}),
    running: computerState(r.status) === 'running',
    state: homeState(r.status),
    displayState: computerDisplayState(r.status),
    handle: computerSel({ id: r.id, name }),
    flag: flagOf(country),
    country: /^[A-Z]{2}$/.test(country) ? country : undefined,
    city: placement.city || undefined,
    server: r.server || r.server_name || placement.display ? serverDisplay(placement).label : undefined,
    projectId: typeof r.project_id === 'string' ? r.project_id : '',
    status: r.status,
    needsLook: computerNeedsLook(r),
    // Core's strict reader (realmSetOf): a list holding anything but realm ids is no membership, never the ids that parse.
    realmIds: realmSetOf(r.realm_ids) ?? [],
    madeAt: typeof r.created_at === 'string' ? Date.parse(r.created_at) : NaN,
  };
}

// The computers list is core's computersPage (the shell's read, one cache entry): a body without a list is a read error, never
// "no computers", and `complete` is the whole list (totalPages <= 1, else fewer than 100 rows). The setup read-back reads it too.
export const toRows = (wire: readonly unknown[]): Row[] => wire.map((c) => rowOf(c as RawComputer | null)).filter((x): x is Row => x !== null);

/**
 * A setup read-back's answers with each computers answer's rows cut to the rows Home can show (a nonempty string id):
 * only such a row proves a computer, so a body like `containers: [{}]` proves nothing. The setup states pass as read.
 */
export function provenAnswers(answers: readonly (readonly unknown[])[]): Array<readonly unknown[]> {
  const page = (a: unknown): unknown => (a && typeof a === 'object' && Array.isArray((a as { rows?: unknown }).rows) ? { ...a, rows: toRows((a as { rows: unknown[] }).rows) } : a);
  return [(answers[0] ?? []).map(page), ...answers.slice(1)];
}

export interface OverviewResult {
  data: Overview | undefined;
  isPending: boolean;
  isFetching: boolean;
  error: unknown;
  /** Re-reads the list and the setup state; true when every read answered. */
  refetch: () => Promise<boolean>;
}

/**
 * The rows the shown realm holds. Behind a realm host the list is already the realm's; with realm host scoping off
 * it is the whole account's, and the Hub filters it in the browser with core's one rule (pickComputer answers a row
 * asked for by its own id only when the realm holds it), exactly as the shell's picker does.
 */
export function inRealm<T extends { id: string; status: unknown; projectId: string; realmIds: string[] }>(rows: readonly T[], realm: string): T[] {
  return rows.filter((r) => {
    const c = { id: r.id, status: r.status, project_id: r.projectId, realm_ids: r.realmIds };
    return pickComputer([c], { realm, remembered: r.id }) === c;
  });
}

/** Once a terminal saw the free server become the account's, the page checks for the computer every `ms`, `max`
 *  times, then every `slowMs`, until `untilMs` after the claim was seen; then it stops and offers Check again (tests
 *  shorten them). Core's one rule for a computer on its way: the shell follows a starting one at the same pace. */
export const ownedPoll = startingPoll;
// The setup states that end away from the page (core SETUP_AWAY: on the list, the free-server check and its review,
// a passed check).
const AWAY: readonly string[] = ['waiting', 'checkRequired', 'checkPhone', 'checkPassed', 'checkReview', 'checkWaiting'];

/**
 * A terminal hears no return to the page, so core reads the away-ending setup states again by itself (setup.ts, Home's
 * awayPoll). When such a read then says the free server is the account's (setup answers 'empty' with `claimed`: claim
 * reason already_claimed), the computer is on its way but the list read before it still says none. From then until it
 * arrives the page shows the computer being prepared and checks for it (view.tsx Setup), never "you have no computers,
 * get one". Only on evidence: this mount saw an away state for the shown account, then a claimed answer (reason none
 * is no claim). It ends when the computer exists anywhere in the account (a row in this view, or the account-wide read
 * of a named realm), or on any later state that is neither away nor claimed; it is then forgotten, so a list that is
 * empty again later never starts it over. A realm switch alone does not end it: the claim is the account's. Never on a
 * web page (a return to it reads again). `since`: when the claim was seen (the checks' clock).
 */
function useComingComputer(o: { account: boolean; empty: boolean; rows: number; state: { kind: string; claimed?: boolean; accountComputers?: boolean | null } | undefined; shownAccount: string }): { coming: boolean; since: number | undefined } {
  const seen = useRef<{ account: string; since?: number } | null>(null);
  const st = o.state;
  if (seen.current && seen.current.account !== o.shownAccount) seen.current = null;
  const arrived = o.rows > 0 || (st?.kind === 'empty' && st.accountComputers === true);
  if (arrived) seen.current = null;
  else if (st && AWAY.includes(st.kind)) seen.current = { account: o.shownAccount };
  else if (st && !st.claimed) seen.current = null;
  const coming = hostEnv().browserPage !== true && o.account && o.empty && seen.current !== null && st?.claimed === true;
  if (coming && seen.current && seen.current.since === undefined) seen.current.since = Date.now();
  return { coming, since: coming ? seen.current?.since : undefined };
}

/** setupAsked: the page was opened for the free-server panel (links.setup, ?setup=1): a held account's panel shows
 *  whatever realm is shown. */
export function useOverview(o: { setupAsked?: boolean } = {}): OverviewResult {
  const realms = useRealms();
  const shell = useShellData();
  const core = useCore();
  const current = useCurrentComputer();
  const account = useCan('account');
  const { prefs, status: prefsStatus } = useWidgetPrefs();
  const list = computersPage.use(undefined);
  // A failed refetch keeps the last whole answer (core restores it), shown under the stale band with Try again: what it says,
  // absence included, is that read's, and a held setup change keeps its Check again and Dismiss. A first read that fails (or
  // whose body holds no list) has no rows: the read error with Try again.
  const rows = useMemo(() => (list.data ? inRealm(toRows(list.data.rows), realms.selected) : undefined), [list.data, realms.selected]);
  const whole = list.data?.complete === true;
  // What needs a look is counted over the whole list, as the Computers page counts it: a realm of more than one page is
  // walked (core's walk, one cache with that page), and nothing is said while a page is still to come. Where the walk
  // stands still (offline, a page that failed, the most pages core reads) what was read counts, as on that page.
  const walk = useComputersAll({ enabled: list.data !== undefined && !whole });
  const needLook = useMemo(() => {
    const every = whole ? rows : walk.rows && (!walk.more || walk.paused) ? inRealm(toRows(walk.rows), realms.selected) : undefined;
    return every?.filter((r) => r.needsLook).map(({ name, handle }) => ({ name, handle }));
  }, [whole, rows, walk.rows, walk.more, walk.paused, realms.selected]);
  // Empty only when the answer is the whole list: a realm whose computers sit beyond page 1 is not empty.
  const empty = !!rows && rows.length === 0 && whole;
  // Home follows a setup through: it alone reads the away-ending states again by itself (core setup.ts).
  const setup = useSetupState({ enabled: account && empty, awayPoll: true });
  // One realm is shown and it is empty: whether the account has a computer in another one. Most setup states do not say it, so the
  // account's own list is asked then; null when it could not be read or is not whole.
  const named = account && empty && realms.selected !== 'all' && setup.data !== undefined && setup.data.accountComputers === undefined;
  const anywhere = everyComputer.use(undefined, { enabled: named });
  const everyRealm = !named ? undefined : anywhere.data ?? null;
  const unread = named && anywhere.isPending;
  const setupAsked = o.setupAsked === true;
  const { coming, since: comingSince } = useComingComputer({ account, empty, rows: rows?.length ?? 0, state: setup.data, shownAccount: core.account ?? '' });
  // Check again on a setup state never read: while it reads, the query has no answer and no error, so the last error
  // stands until the new answer comes (the notice and its focused Check again stay; a skeleton never replaces them).
  const lastSetupError = useRef<{ account: string; error: unknown } | null>(null);
  const shownAccountKey = core.account ?? '';
  if (setup.data !== undefined || (lastSetupError.current && lastSetupError.current.account !== shownAccountKey)) lastSetupError.current = null;
  if (setup.isError && setup.data === undefined) lastSetupError.current = { account: shownAccountKey, error: setup.error };
  else if (!setup.isFetching) lastSetupError.current = null;
  const setupError = setup.data === undefined ? lastSetupError.current?.error ?? null : null;

  const data = useMemo<Overview | undefined>(() => {
    if (!rows) return undefined;
    const row = realms.rows?.find((r) => r.id === realms.selected);
    const all = realms.selected === 'all';
    // A realm the list does not hold yet keeps its own name (alias, else short id), never a blank one.
    const shown = row ? row.name : realmLabel(realms.selected);
    const name = 'text' in shown ? shown.text : '';
    const known = realms.rows?.map((r) => r.computers) ?? [];
    const total = known.length > 0 && known.every((n): n is number => typeof n === 'number') ? known.reduce((a, b) => a + b, 0) : null;
    const state = setup.data;
    // Zero computers in the account (not only in this realm): the realm list counts them and the all-realms
    // view is the whole account. A realm with none while another holds computers is only an empty realm.
    const holdState = state?.kind === 'unavailable' || state?.kind === 'replacing' || state?.kind === 'owned' || state?.kind === 'paidReserved' || state?.kind === 'review' || state?.kind === 'held' || state?.kind === 'emailChange' || (!!state && CHECK_KINDS.includes(state.kind as SetupKind));
    const elsewhere = state?.accountComputers === undefined ? everyRealm : state.accountComputers;
    const accountEmpty = empty && (all || (elsewhere !== true && elsewhere !== null && (elsewhere === false || total === 0 || (setupAsked && holdState))));
    // The one computer is the shown one only when the list is whole (another may sit on a later page).
    const pickedId = rows.find((c) => c.id === current?.container.id)?.id ?? (rows.length === 1 && whole ? rows[0]?.id : undefined);
    // No setup state read yet (or none readable) is no state: never "being prepared" (unread waits on the skeleton, failed is the read error).
    // The free server became the account's a moment ago (seen here): its computer is being prepared, whatever the
    // list read before it says.
    const sk: SetupKind | undefined = !accountEmpty || !state ? undefined
      : coming ? 'provisioning'
      : state.kind === 'empty' ? undefined
      : state.kind === 'invite' && state.signupCodeFailed ? 'inviteFailed'
      : state.kind === 'review' && state.denied ? 'reviewDenied'
      : state.kind === 'held' && state.claim ? 'heldClaim'
      : state.kind === 'held' && state.ended ? 'heldEnded'
      : state.kind === 'checkRequired' && state.ahead ? 'checkAhead'
      : state.kind;
    // A free server that can be claimed: no setup screen says so ('empty'), and the account has none yet.
    const claimable = accountEmpty && state?.kind === 'empty' && !coming && (state.freeSetup === true || state.noServer === true);
    return {
      noServer: !account || !empty ? false : !state || unread ? undefined : claimable || (sk !== undefined && !coming && !HAS_SERVER.has(sk) && !(sk === 'reinstalled' && state.room !== 'none')), // reinstalled: another server may be there
      userName: account ? firstName(shell.account?.name) : undefined,
      shared: !account,
      realm: { id: realms.selected, name, all },
      computers: rows.map(({ id, name: n, running, state: st, displayState, handle, flag, country, city, server, color }) => ({ id, name: n, running, state: st, displayState, handle, flag, country, city, server, ...(color ? { color } : {}) })),
      needLook,
      pickedId,
      accountEmpty: accountEmpty && (state?.kind !== 'empty' || coming), // 'empty' is the empty realm view
      ...(sk === 'provisioning' && coming ? { setupComing: true, setupComingSince: comingSince } : {}),
      setup: sk,
      setupCanStart: state?.canStart,
      setupPreparing: state?.preparing,
      setupInviteAllowed: state?.inviteAllowed,
      nothingPaid: state?.nothingPaid,
      reserved: state?.reserved,
      reservedUnread: state?.reservedUnread,
      reservedMore: state?.reservedMore,
      replacement: state?.replacement,
      setupRead: accountEmpty && state ? sk : undefined,
      ...(sk === 'reinstalled' || sk === 'owned' ? { setupRoom: state?.room ?? null } : {}),
      // An earlier answer under a failed latest read: shown read-only (no new send from a state that may be gone).
      ...(sk && setup.isError ? { setupUnknown: true, setupError: setup.error } : {}),
      ...(sk === 'held' && state?.releaseAt ? { setupReleaseAt: state.releaseAt } : {}),
      ...(sk === 'reviewDenied' && state?.deniedReason ? { setupDeniedReason: state.deniedReason } : {}),
      ...(sk === 'checkRefused' && state?.refusedMessage ? { setupRefusedMessage: state.refusedMessage } : {}),
      listWhole: whole,
      setupAgeSec: 0,
      // A computer in another realm counts: the account has one even when this realm has none.
      ...(accountEmpty && (all || claimable) && state?.kind === 'empty' && !coming && !setup.isError ? { noComputer: claimable && !state.claimed ? 'free' as const : 'claimed' as const } : {}),
      botMade: prefs.botMade === true,
      onboarding: prefs.onboarding === true,
      introHidden: prefs.introHidden === true,
      toured: prefs.toured === true,
      prefsRead: prefsStatus !== 'loading' && prefsStatus !== 'locked',
      firstMaking: whole && all && rows.length === 1 && beingMade(rows[0]?.status),
      firstRunning: whole && all && rows.length === 1 && rows[0]?.running === true,
      settled: rows.some((r) => Date.now() - r.madeAt > WEEK_MS),
      bands: {
        offline: list.isError && (list.error as { kind?: string } | null)?.kind === 'network' ? true : undefined,
        stale: list.isError ? true : undefined,
        lastDataAt: list.isError && list.dataUpdatedAt ? new Date(list.dataUpdatedAt).toISOString() : undefined,
      },
    };
  }, [rows, needLook, realms, shell.account?.name, current, account, prefs, prefsStatus, setup.data, setup.isError, setup.error, everyRealm, unread, setupAsked, empty, whole, coming, comingSince, list.isError, list.error, list.dataUpdatedAt]);

  const refetch = useCallback(async () => {
    // A read under way is waited for, never cut short by the next check (a slow list read would never finish).
    const rs = await Promise.all([list.refetch({ cancelRefetch: false }), empty ? setup.refetch({ cancelRefetch: false }) : undefined, named ? anywhere.refetch({ cancelRefetch: false }) : undefined]);
    return rs.every((r) => !r || !r.isError);
  }, [list, setup, empty, named, anywhere]);
  // An empty list whose setup state is not read yet waits on the skeleton, in one realm too (nothing says "this realm has none" to
  // somebody who has none at all); one that could not be read is the read error.
  const setupUnread = empty && account && ((setup.isPending && !setup.data && setupError === null) || unread);
  return { data, isPending: list.isPending || setupUnread, isFetching: list.isFetching || setup.isFetching, // An account with no computer whose setup state could not be read is unknown, never "provisioning".
    error: rows ? (empty && account && setupError !== null ? setupError : null) : list.error, refetch };
}

/** One change's controls for the setup panel (core's unknown-outcome lock under the hood). */
interface Run<V> {
  mutate: (vars: V) => void;
  isPending: boolean;
  /** An uncertain answer ("may have gone through"): nothing is sent again until a read-back succeeds. */
  locked: boolean;
  /** Reads again; the lock opens only when every read answered. */
  recheck: () => Promise<void>;
  /** The send of this change held now (core's hold token), followed as holds move here or in another tab: a warned
   *  Dismiss question takes it when it opens. Undefined while none or more than one is held. */
  hold: string | undefined;
  /** Every held send this page may free (its own, and any with no recorded sender), by hold token: a band lists each
   *  with its own Stop tracking. Empty while none is held. */
  holds: readonly string[];
  /** The person's warned Dismiss of the send `hold` names: frees it only while it is still that send, key kept. A
   *  later send of the same change (the shown one settled in another tab, then sent again) stays held. True once
   *  freed. */
  dismiss: (hold: string) => Promise<boolean>;
  /** Whose hold it is: 'self' (Check again / Dismiss work), 'other' (another page's: only it can free it). */
  heldBy: 'self' | 'other' | undefined;
  data: { outcome: 'done' | 'pending' | 'failed' | 'not_sent' | 'stale'; code?: string; status?: number } | undefined;
  /** A 200 that says setup is blocked: shown, and the polling does not restart. */
  blocked: 'support' | 'code' | undefined;
}

// The reads that prove a setup change's effect: the computer list, and the setup state while it is read.
const isSetupState = (k: readonly unknown[]) => k.includes('setup-state');

const unsent = (code: string) => ({ kind: 'not_sent', notSent: true, code });

/**
 * Runs a setup change once through core's unknown-outcome lock (useLockedChange): a pending answer locks the action for
 * the account, across remounts and realm switches, until a read-back proves the state; a press while locked
 * only reads again and never sends. A done answer re-reads at once and starts the polling again.
 */
function useSetup<V, R>(id: string, send: (vars: V, ctx: Ctx) => Promise<R>, afterDone: () => void, afterRefused: (() => void) | undefined, opts: { lock: string; lockKey?: (vars: V) => unknown },
  blockedOf: (answer: R | undefined) => 'support' | 'code' | undefined,
  proves: (identity: unknown, answers: readonly (readonly unknown[])[]) => 'applied' | undefined,
): Run<V> {
  const reads = useMemo(() => [computersPage, isSetupState] as const, []);
  // page 'home': the sender is l:home:<id>, so another page sharing the lock shows this hold as Home's, with a link.
  const locked = useLockedChange<V, R>((vars, _idem, ctx) => send(vars, ctx), reads, id, { ...opts, page: 'home', proves: (identity, answers) => proves(identity, provenAnswers(answers)) });
  const [blocked, setBlocked] = useState<'support' | 'code' | undefined>(undefined);
  const mutate = useCallback(
    (vars: V) => {
      void locked.run(vars).then((r) => {
        // A press that sent nothing (cooldown, read-back first) leaves the last answer's alert alone.
        if (r.outcome !== 'not_sent') setBlocked(undefined);
        // A definite refusal can have changed the state it refused from (a claim that turned into a review): read again.
        if (r.outcome === 'failed') {
          if (policyChanged(r)) afterDone();
          else afterRefused?.();
        }
        if (r.outcome !== 'done') return;
        const b = blockedOf(r.data);
        if (b) setBlocked(b);
        else afterDone();
      });
    },
    [locked, afterDone, afterRefused, blockedOf],
  );
  const recheck = useCallback(async () => {
    await locked.readBack();
  }, [locked]);
  // The held sends this page may free (its own, and any that records no sender: core's held()), each by its hold
  // token. A setup lock holds one change per account, so there is one in practice; a band lists each, never none
  // with its Stop tracking. Read again on every move of core's changes, so a send settled or replaced in another tab
  // is not the one shown.
  const changes = useChangesVersion();
  const holds = useMemo(
    () => locked.held().map((h) => h.hold),
    // changes: core's version, read so the holds follow every move of the registry.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [changes, locked, locked.heldBy],
  );
  const hold = holds.length === 1 ? holds[0] : undefined;
  const dismiss = useCallback(async (shown: string): Promise<boolean> => {
    const h = locked.held().find((x) => x.hold === shown);
    return h ? locked.dismissOne(h.identity, { hold: shown }) : false;
  }, [locked]);
  return { mutate, recheck, hold, holds, dismiss, heldBy: locked.heldBy, isPending: locked.state === 'running', locked: locked.state === 'pending', data: locked.last, blocked };
}

/**
 * Retry a stalled setup. An answer that did not come back is pending ("may have gone through"):
 * the page reads again and never resends.
 */
// support_required is the current name; admin_recovery_required is the older name an older API may still send.
const retryBlocked = (a: { data?: { blocked_reason?: unknown } } | undefined) => {
  const b = a?.data?.blocked_reason;
  return b === 'support_required' || b === 'admin_recovery_required' ? ('support' as const) : undefined;
};

// One send a minute per account (the server's rule): core's claim (claimRetryMinute), the same minute the computers
// page's retry takes.
// A request that provably never went out frees its own claim only.
export function useRetrySetup(afterDone: () => void, afterRefused?: () => void) {
  return useSetup<void, { data?: { blocked_reason?: unknown } }>(
    'setup.retry',
    async (_v, ctx) => {
      const claim = claimRetryMinute();
      if (!claim) throw unsent('COOLDOWN');
      try {
        return await api(retrySetupRoute, { body: {}, ctx });
      } catch (e) {
        if ((e as HubError | null)?.notSent) claim.release();
        throw e;
      }
    },
    afterDone,
    afterRefused,
    // What the retry acts on is the account's setup: any press while one is unknown is the same change.
    setupLocks.retry,
    retryBlocked,
    retryProves,
  );
}

// A 200 without a computer and with a reason other than the ones the setup state already shows: the two below, and
// the free-server check's (check_*: the code was taken and the account goes on to the check; the next read shows it).
const redeemBlocked = (a: { data?: { server?: unknown; claim_blocked_reason?: unknown } } | undefined) => {
  const r = a?.data?.claim_blocked_reason;
  return a?.data && !a.data.server && typeof r === 'string' && !['none', 'not_available', 'replacement_pending', 'already_claimed', 'hold_waiting', 'hold_review', 'invite_required', 'email_change_window'].includes(r) && r !== 'pool_empty' && r !== 'mailbox_already_used' && !r.startsWith('check_') ? ('code' as const) : undefined;
};

export function useRedeemInvite(afterDone: () => void, receipt?: () => void) {
  return useSetup<{ code: string }, { data?: { server?: unknown; claim_blocked_reason?: unknown } }>(
    'invite.redeem',
    (v, ctx) => {
      const code = v.code.trim().toUpperCase();
      if (!code) return Promise.reject(unsent('EMPTY_CODE'));
      return api(redeemRoute, { query: { eligibility: 'full' }, body: { code }, ctx }).then(answer => {
        if (redeemedWithoutServer(answer)) receipt?.();
        return answer;
      });
    },
    afterDone,
    undefined,
    // One redeem per account while one is unknown, whatever the code; the code is never part of the identity.
    setupLocks.redeem,
    redeemBlocked,
    redeemProves,
  );
}

/** Tests only: forgets the retry minute (core's, per account). */
export function resetActionHolds() {
  resetSetup();
}

/** An attempt hold's sender (core holdAttempt `by`) names its page: alone ('keys': a token mint and a share) or first, then
 *  '.' or ':' and the action ('programs.add', 'apps:openwith', 'apps.github'). Exported for its test only. */
export const attemptPage = (by: string): string | null => /^([a-z0-9-]+)(?:[.:]|$)/.exec(by)?.[1] ?? null;

/**
 * This account's changes not settled yet in this browser, in either of core's registries (changes and attempts): the
 * held ones named (heldLine), and how many are being sent. A change filed under a realm other than the shown one is left
 * out (core's view filter); in setup the setup panel shows its own holds, so `withoutSetup` leaves those out; Scripts' read-only
 * questions are never named (unresolvedLines: SCRIPT_QUESTION_BASES). Read-only:
 * Home never frees, dismisses or sends any of them; each line links to the page that checks it.
 */
// An attempt's line id: opaque (its id is never put in the page), stable for that hold's incarnation.
const attemptRefs = new Map<string, string>();
let attemptRefN = 0;
function attemptRef(id: string, incarnation: string): string {
  const k = id + '\u0000' + incarnation;
  let r = attemptRefs.get(k);
  if (r === undefined) {
    if (attemptRefs.size >= 1024) attemptRefs.clear();
    r = 'a' + (++attemptRefN).toString(36);
    attemptRefs.set(k, r);
  }
  return r;
}
export function useUnresolved(withoutSetup: boolean, realm: { id: string; all: boolean }, computers: readonly HomeComputer[]): { held: HeldLine[]; sending: number } {
  const cv = useChangesVersion();
  const av = useAttemptsVersion();
  return useMemo(() => {
    const shown = realm.all ? 'all' : realm.id;
    const rows: UnresolvedInput[] = changesOverview({ realm: shown, except: withoutSetup ? [setupLocks.retry.lock, setupLocks.redeem.lock] : [] })
      .map((c) => ({ ref: c.ref, base: c.base, page: c.from?.page ?? null, identity: c.identity, target: c.target, at: c.at, held: c.held }));
    for (const a of heldAttempts()) {
      if (!realm.all && a.realm !== null && a.realm !== realm.id) continue;
      rows.push({ ref: attemptRef(a.id, a.incarnation), base: null, page: attemptPage(a.by), identity: a.identity, target: null, at: a.startedAt, held: a.inFlight === false });
    }
    rows.sort((a, b) => a.at - b.at);
    return unresolvedLines(rows, computers, scripts.script);
    // cv/av: core's change and attempt versions, read so the list follows every change of either registry.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [cv, av, withoutSetup, realm.id, realm.all, computers]);
}
