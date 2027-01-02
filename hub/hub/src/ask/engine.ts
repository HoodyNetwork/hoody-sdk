// engine.ts: one Ask conversation's life on one computer. It owns the network (through AgentIO), the stream, the timers
// and the record in hub_ask_v1, and
// publishes an immutable snapshot that the panel draws (subscribe/getSnapshot, for useSyncExternalStore).
//
// Rules:
//   - nothing is sent before the person presses Send; typed text stays in memory;
//   - every mutation carries its key; an unknown outcome keeps key and text, and Check status repeats exactly
//     that (create: k1 + the stored body; a turn: its key; a follow-up: its command key). Once a message may
//     have reached the agent it never goes out under another key: a definite refusal of a replay keeps it
//     unknown, and Send again reuses the key. A follow-up's key (and its command id once queued) is stored
//     (k3, c3): after a reload its row is read back by id, or dismissed, and never takes new typing. A reused key
//     (422) never reads as Not sent; a follow-up older than 12 h is never sent again (the agent forgets its key);
//   - switched Off, nothing goes out until a read of the session taken now says Off;
//   - a decision names the gate the person saw (id + generation + request id) and stays pending until the agent
//     answers; a lost answer is read back (Check status), never sent again on its own;
//   - Escape never stops or denies; a stopped turn says earlier steps may have run;
//   - the engine ends when the account, realm generation or computer it was made for is gone: on its next
//     network step, or at once when core bumps the generation (registry.ts calls checkAlive).
import * as A from './attach';
import { provenTurns, revisionOf, savedOf, transcript, turnIds, type Transcript } from './saved';
import { reservePublication, publishTranscript } from './transcriptCache';
import * as C from './conv';
import { ConversationStore, Conversations, pointer, type Origin, type ReadStamp } from './conversation';
import type { AgentIO, StreamHandlers } from './data';
import { approvalModeOf, leaseRoutes } from './data';
import * as F from './fork';
import { ForkRecovery, checkAnswer, drainReplyPending, markMaking, type ForkRow } from './forkRecovery';
import * as G from './gates';
import * as L from './logic';
import type { AskRecord, AskStore, Gate } from './logic';
import { agent, computerBeingMade, computerDisplayState, computerStanding, computerState, hostEnv, plan, providers, RANKS, type Level, type Rank, type Target, type Ticket } from '@core';
import { dropLevel, pickedLevel, pickedModel } from './modelPick';
import { tix, type ApproverHandle, type ApproverRef } from '@kit/agent/approver';
import { approvers } from '@kit/agent/approver-live';
import { parseRateLimit, rateLimitSupersedes, type RateLimitReading } from '@kit/agent/rateLimit';
import type { SendOutcome, WithdrawOutcome } from '@kit/agent/source';
import { askOwnWords } from '@kit/ask.pure';
import { aboutIds } from '@kit/askAbout.pure';
import { aboutHolds, aboutSettled, aboutTime, aboutWaits } from '@kit/askAboutEnded';
import { agentLogin } from '@kit/pure';
import { canWithdraw, fileCount, retryFor, retryOutcome, retryWaits } from './rowActions';
import { clearCandidates, idleKeys, judgeVerification, stillClearable, type ClearEnv, type ClearKey, type ClearOutcome, type ClearPlan } from './recentClear';
import { SendToken, currentAccount, dismissal, dockLockAvailable, forkLockName, guardIO, holdChatLock, holdIfFree, legacyRead, okHandle, stripEvidence, type Accepts, type Entry, type ForkHold, type Late, type Settled as JournalSettled, type FirstState, type JRec, type Journal, type NotSentWhy, type Op, type Verdict } from './journal';

/** A journaled send that never left (nothing was sent and its entry is gone). */
class NotSentErr { constructor(readonly why: NotSentWhy) {} }
/** What is proven of one decision request (decisionProof). */
export type DecisionProof = 'applied' | 'refused' | 'elsewhere' | 'chatElsewhere' | 'notKept' | 'notTaken';
/** A fork reply that PROVES another binding: checkStarted MISMATCH on what is known. While this page's owner is not known yet (empty),
 *  the owner is not compared (the reply stays unknown, as before), so only a proven realm or computer mismatch, or an owner mismatch
 *  against a known owner, refuses and marks the key for good. */
export function forkBoundElsewhere(b: unknown, want: { realm: string; container: string; owner: string }): boolean {
  if (want.owner) return L.checkStarted(b, want) === 'MISMATCH';
  const s = L.isObj(b) && L.isObj(b.started) ? b.started : null;
  const got = s && typeof s.owner_fingerprint === 'string' ? s.owner_fingerprint : '';
  return got !== '' && L.checkStarted(b, { ...want, owner: got }) === 'MISMATCH';
}
/** A journaled send that left: its verdict (settled and admitted ones resolve instead) and the raw rejection, if any. */
class SentErr { constructor(readonly v: Verdict, readonly e: unknown) {} }
/** What sendJ copies out of the door's outcome: the verdict, what its settlement returned, and (after a cancel that found the call claimed) the call's own settlement. */
interface SendOut { v?: Verdict; settled?: JournalSettled; late?: Promise<Late> }

export interface Clock {
  now(): number;
  set(fn: () => void, ms: number): unknown;
  clear(id: unknown): void;
  random(n: number): Uint8Array | null;
}
export const realClock: Clock = {
  now: () => Date.now(),
  set: (fn, ms) => setTimeout(fn, ms),
  clear: (id) => clearTimeout(id as ReturnType<typeof setTimeout>),
  random: (n) => { const b = new Uint8Array(n); try { crypto.getRandomValues(b); return b; } catch { return null; } },
};

export interface Slot {
  account: string;
  project: string;
  computer: string;
  /** The top bar's realm: a 24-hex id, 'global', or 'all'. */
  realm: string;
  /** The computer's display name (a label for the person; never a host). */
  name: string;
  /** The SERVER the computer runs on (`container.server_name`): the host label the agent's address is built from. Absent while
   *  it is not known; the engine then reaches no agent (core/hosts.ts makes no address) rather than a guessed host. */
  server?: string;
}

/** The one place a Target is made from a slot's parts: the server (never the display name) is the container's `server_name`,
 *  and an unknown server names none. */
export function targetOf(project: string, id: string, server?: string): Target {
  return { project: { id: project }, container: server ? { id, server_name: server } : { id } };
}

export interface StoreBase {
  read(account: string): AskStore;
  /** Runs fn while no other tab of this browser runs one (navigator.locks). Absent, or when it rejects before running fn: fn runs
   *  unlocked (the agent still refuses a second decision as pending). A rejection after fn ran (fn threw) runs nothing again. */
  lock?(fn: () => void): Promise<void>;
}
/** A store that takes snapshots: a journal view (one session's record) and the in-memory test store. */
export interface WriteStore extends StoreBase {
  /** false when the browser did not keep it (storage blocked or full); anything else counts as kept. A journal view's write answers with a
   *  PROMISE of the same (the record lock is asynchronous): that is pending, not kept - only a caller that awaits it may treat it as kept. */
  write(account: string, st: AskStore | null, opts?: { admit?: string }): boolean | void | Promise<boolean>;
  apply?: never;
}
/** The dock's shared store: ONE per-key operation at a time, applied to the fresh stored list. It has no snapshot path, so no caller can hand
 *  it a view that would drop a record another tab added. */
export interface ApplyStore extends StoreBase {
  /** One change to one record. false: not kept; 'recentFull': refused by the capacity rule (nothing written). */
  apply(account: string, op: C.DockOp): C.DockAnswer | Promise<C.DockAnswer>;
  write?: never;
}
export type StoreIO = WriteStore | ApplyStore;

/** The column's state when there is no usable conversation yet. */
export type Blocked = {
  key: string; act: 'retry' | 'agent' | 'none'; tone: 'warn' | 'bad' | 'muted'; agent: boolean;
  /** The agent is signed in to another account (key 'ask.otherAccount'): which view (logic OtherView), whose computer it is
   *  (absent: not said), `busy` while a replace runs, and for 'failed' its words and whether Try again can help. */
  other?: { view: L.OtherView; mine: boolean; busy: boolean; why?: string; again?: boolean };
};
export type Band =
  /** `refused`: the last Start was refused (an answer, not a lost one): the computer stays stopped, and the host says so. `expired`: its
   *  server ended, so nothing can start it. */
  | { k: 'stopped'; refused?: true; expired?: true }
  | { k: 'starting' }
  | { k: 'provisioning' }
  /** `chat`: the agent answered, but not for this conversation (404: gone, or hidden from this account): the chat cannot be read, its
   *  agent and computer can. */
  | { k: 'unreachable'; chat?: true }
  | { k: 'lost' }
  /** `waits`: the turn in the way waits for the person's answer (the refusal named its question or approval). */
  | { k: 'busy'; waits?: true }
  | null;

/** `errE`: the rejection behind `err` when the session refused the switch with an error of its own (the note's Details); it is
 *  meaningful only while `err` is set, and absent for the notes with no rejection (an unread mode, an answer that differs). */
export interface AutoState { cap: boolean; on: boolean | null; busy: boolean; err: string; errE?: unknown; note: string }
/** One parked approval or question as the panel draws it. `decision`: this page's answer to it is on its way
 *  (sending) or its outcome was lost (unknown): no second decision until the agent's own evidence settles it.
 *  `addressing`: the agent reported it before its answerable identity: shown, not answerable yet. `helper`: a
 *  helper's gate, answered here like the main agent's; `helperCall`: the tool call that started that helper, when the agent names it. */
/** `held`: no decision can go from this card yet: one is waiting for the cross-tab lock (claiming), or K3_MAX
 *  decisions are unsettled (full). `answerRefused`: the agent refused this card's last answer and the question still waits: its own
 *  reason, '' when it gave none. */
export interface CardView { key: string; declineKey?: string; declineRefused?: true; answerRefused?: string; gate: Gate; helper: boolean; helperCall?: string; addressing: boolean; decision: 'sending' | 'unknown' | null; held: 'claiming' | 'full' | null; decidable: boolean }
/** How a page's start went: the agent took it, nothing reached the agent, or it may have. */
export type StartOutcome = 'sent' | 'notSent' | 'unknown';
/** Hears how a start went, with the row its first message went as (null: no row was made, nothing left). */
export type StartTell = (o: StartOutcome, row: string | null) => void;

/** `realm`: only where the list holds chats of more than one realm. */
export interface RecentRow { k1: string; title: string; at: number; ph: string; current: boolean; realm?: string }

export interface Snapshot {
  savedCuts?: number;
  retryChecking?: string;
  phase: 'checking' | 'ready' | 'blocked' | 'ended';
  blocked: Blocked | null;
  band: Band;
  starting: boolean;
  conv: C.Conv;
  status: C.Status;
  /** Every gate the session holds, oldest first (the session's own evidence decides this list, never a turn). */
  gates: CardView[];
  /** The session's approval mode could not be read and a gate is parked: it is held to the strict rule, and Check again reads it (checkMode). */
  modeUnread?: true;
  /** The first of the lead's own cards (the composer's note, the "needs you" dot). */
  gate: Gate | null;
  /** The single question can be skipped now, and when its message will be read. */
  skipQuestion?: 'next_step' | 'turn_end';
  /** The chat is shown from what this browser remembers while the agent is asked what happened meanwhile (loadPhase `catching_up`):
   *  a turn shown at an open whose receipt has not said yet whether it still runs, or a turn that ended unseen being read back from
   *  the transcript. Nothing is proven running. */
  catchingUp?: true;
  /** History is still owed, even if its last read failed or watching was paused. */
  incomplete?: true;
  /** `notKept`: the last decision was not sent because the journal did not keep its record (nothing left; decide again).
   *  `elsewhere`: it was not sent because this chat's create key is marked bound elsewhere (nothing more is sent to it from here). */
  decision: { pending: boolean; unknown: boolean; notKept?: boolean; elsewhere?: true };
  /** The agent has no live session for this conversation now (nothing runs, nothing can be parked). */
  dormant: boolean;
  /** The open gate came from this turn's frames and nothing here can answer it (policy changed). */
  checking: boolean;
  /** A stream that was open broke and has not opened again (streamLost): only then is a catch-up told as "Reconnecting…"
   *  (source.ts showsReconnecting). Absent = true (snapshots built by hand keep the old wording). */
  streamBroke?: boolean;
  auto: AutoState;
  needLogin: boolean;
  /** Follow-ups while a turn runs (POST /sessions/{id}/commands) are supported by this agent. */
  followUps: boolean;
  recent: RecentRow[] | null;
  /** The realms whose chats in Recent could not be read (their rows stay, without a title); loadRecent() reads again. */
  recentUnread?: readonly string[];
  /** Recent is full of conversations that are still running or waiting to be checked, so this one is not listed there yet (a refused dock save). */
  recentFull?: true;
  version: unknown;
  /** Send can work now (see canSend). */
  sendable: boolean;
  /** A page's text owes a new conversation, but a first message that may exist still stands: nothing goes over it until it is checked. */
  freshHeld?: true;
  /** Send held a message that may duplicate a waiting follow-up (the composer offers Send anyway): `earlier` when the
   *  waiting row lost its text in a reload, so it cannot be compared. */
  dup: { text: string; earlier: boolean } | null;
  /** The draft's images and text files, why the last files picked were not added, why a draft's files
   *  were let go (a strings key, or ''), and whether picked files are still being read. In memory only. */
  att: { items: A.Att[]; refused: A.Refusal[]; dropped: string; reading: boolean };
  /** While the conversation has no session yet (a first message whose create may not have left), the key the journal files that
   *  message under: the CREATE key, not the row's turn key. Once the session exists the row's own key is its request (kind turn). */
  createKey?: string;
  /** Details > Usage: the turns this page saw stream with counts in this session (C.usageTurns), kept across a rebuild from the
   *  transcript and the same chat opened again (C.mergeUsage). Absent on a snapshot not built by the engine: read from `conv`. */
  usage?: readonly C.UsageEntry[];
  /** The account's last usage-limit reading (event.rate_limit, or the event.replay snapshot's rate_limit) for this
   *  conversation's session, absent until one arrives. Account state: kept across /clear, a new incarnation and a lagged stream;
   *  only a reading that supersedes it replaces it, and nothing clears it (the chip ages each window out at its reset). Another
   *  conversation opened in this slot starts with none. */
  rateLimit?: RateLimitReading;
  /** The newest review a person asked for ("Review now") in this conversation's session, as the stream reported it (event.auto_review
   *  with requested true): never a turn of the conversation. `since`: when this page saw it start (null: it did not). `stop`: this
   *  page's Stop of it (the cancel of the task that records it): on its way, forwarded (the review's report says how it ended), its
   *  answer lost (it may have gone through: only Check again, which reads the reports), or refused. Memory only. */
  requestedReview?: RequestedReview;
  /** ConversationStore.reviewsDone: moves whenever a review's report is seen (Details > Reviews reads again). */
  reviewsRev?: number;
  /** The turn the agent's last applied /state named (null: none), since this conversation was (re)opened here; absent until one
   *  was applied. Until the turn shown agrees with it, the turn shown may come from the stored record only (a turn another tab
   *  started is not in it, and a stored turn's receipt can end it first), so it is no proof that a turn ended. */
  stateTurn?: string | null;
}

/** The newest review a person asked for in one session (Snapshot.requestedReview). `inc`/`seq`: the stream place of the frame that
 *  gave it. `turns`: how many turns the conversation had when this page first saw the review; once it is over, any turn started since
 *  (its fix turn included, even one that started before the report came) retires it from the conversation (the report stays in the
 *  session's reports). */
type Rq = { sid: string; inc: string; seq: number; r: agent.AutoReview; since: number | null; stop?: ReviewStop; turns?: number; lost?: true };
/** The requested review a session's conversation store keeps (ConversationStore.requested), if it is one of `sid`. */
function rqOf(store: ConversationStore, sid: string): Rq | undefined {
  const q = store.requested as Rq | null;
  return q && q.sid === sid ? q : undefined;
}

/** The Stop of a review a person asked for, as this page sent it (Snapshot.requestedReview). */
export type ReviewStop = 'sending' | 'sent' | 'unknown' | 'refused';
export interface RequestedReview { review: agent.AutoReview; since: number | null; stop?: ReviewStop;
  /** It was running when its session went dormant and no report of it could be read: it runs no more, and how it ended is unknown. */
  lost?: true }

/** The files a Retry carries: the failed message's own. */
type Carry = Pick<C.UserMsg, 'imgs' | 'files'>;
/** Why a message that had to wake its chat first did not go, by the wake's answer. */
/** Why the agent's own Hoody login stopped a request (loginStopped). */
type LoginWords = 'ask.agentOut' | 'ask.agentUnsure' | 'ask.hoodyAway' | 'ask.signShared' | 'ask.signSharedUnsure';
/** What waking a chat came to; the agent's own login may be what stopped it. */
type Woken = 'ok' | 'failed' | 'helperGates' | 'gone' | LoginWords;
type CardVisit = {
  state: 'reading' | 'ready' | 'restoring' | 'failed' | 'done';
  status?: 'waiting' | 'not_decided';
  read?: Promise<void>;
  retryAt?: number;
};
const wakeReason = (a: Exclude<Woken, 'ok'>): string => (a === 'helperGates' ? 'ask.helperGatesOff' : a === 'gone' ? 'ask.attachGone' : a === 'failed' ? 'ask.attachFailed' : a);
const hasAtt = (u: Carry): boolean => !!(u.imgs?.length || u.files?.length);
const carried = (c: Carry): Carry => ({ ...(c.imgs?.length ? { imgs: c.imgs } : {}), ...(c.files?.length ? { files: c.files } : {}) });
const READ_MS = 20000, WAKE_MS = 3000, START_POLL_MS = 5000, START_POLLS = 36;
const RECEIPT_POLL_MS = 1500, RECEIPT_POLLS = 20, STOP_POLL_MS = 2000, STOP_POLLS = 45, PAINT_MS = 40;
/** No frame for this long while the panel watches: the session is read again (a silent stream, another tab's work). */
const QUIET_MS = 30000;
/** What a new conversation arms on its first send. */
const AUTO_DEFAULT = true;
/** A dormant session is read again this often while the panel is open. */
const DORMANT_MS = 30000;
/** The answer each saved record on this page came from, when the agent named its revision: an automatic read asks only
 *  for what stands behind its turns, and an unmoved record is not sent again (readHistory). */
const readAs = new WeakMap<Transcript, Record<string, unknown>>();
/** Without a stream (watch level `state`, or a stream the budget refused), the session's state is read this often. */
const STATE_MS = 5000;
/** Sessions with counts whose Details > Usage turns a UsageLedger keeps (Snapshot.usage); the one folded longest ago goes first. */
export const USAGE_SESSIONS = 32;
/** Wake-ups (visibility, online, another tab's store write) read the session at most this often. */
const WAKE_GAP_MS = 2000;

type Settled<T = unknown> = { ok: true; b: T } | { ok: false; e: unknown };
function settle<T>(p: Promise<T>): Promise<Settled<T>> {
  return p.then((b) => ({ ok: true as const, b }), (e: unknown) => ({ ok: false as const, e }));
}
function lostAnswer(e: unknown): boolean {
  const x = L.isObj(e) ? e : null;
  return !x || x.pending === true || typeof x.status !== 'number' || x.status === 0 || x.status >= 500;
}
/** What the agent holds under a turn key: `hit` (the turn that key admitted), `miss` (nothing under it, which proves nothing: the request may still
 *  be on its way), `bad` (not read, or not readable: never "no turn") or `stale` (the record or its key moved while the read was out: the
 *  answer is about a key this conversation no longer holds, so it is applied nowhere). The turn list names no key, so it never stands in for this. */
type KeyedTurn = { k: 'hit'; id: string; state: string } | { k: 'miss' } | { k: 'bad' } | { k: 'stale' };
/** The person's plans on the computer; `def`: the one new chats run on here by the computer's own default (null: none, or not known).
 *  `own`: the model the computer's default agent has, for its name; null where a plan is the default, or it was not read.
 *  `from`: when it was asked (epoch ms). */
export interface PlansNow { claude: plan.ClaudeCode; agy: plan.Antigravity; def: plan.PlanMember | null; own?: string | null; from: number }
/** The default agent's model as GET /agents says it; an agent without one runs on Hoody Free (pages/ai logic `defaults`). */
export function ownModelOf(body: unknown): string | null {
  const b = body as { agents?: unknown; items?: unknown } | null;
  const rows = Array.isArray(b?.agents) ? b.agents : Array.isArray(b?.items) ? b.items : [];
  const row = (rows as ReadonlyArray<{ is_configured_default?: unknown; model?: unknown } | null>).find((r) => r?.is_configured_default === true);
  return !row ? null : typeof row.model === 'string' && row.model ? row.model : providers.FREE;
}
/** The person's plan a create runs on, or null for a Hoody model or one paid with a key. */
const planOfOpts = (o: L.CreateOpts): plan.PlanMember | null => (o.claude ? 'claude' : o.antigravity ? 'antigravity' : null);
/** The same choices on the model's own thinking level. */
function withoutLevel(o: L.CreateOpts): L.CreateOpts {
  const { effort: _level, ...rest } = o;
  return rest.antigravity ? { ...rest, antigravity: { model: rest.antigravity.model } } : rest;
}

/** The words of a refusal that is proven (nothing ran). errorView reads the status alone, where any 5xx may have gone through:
 *  beside "Not sent" that would contradict itself. */
const provenKey = (v: L.ErrorView): string => (v.unknown ? 'ask.failed' : v.key as string);
function codeOf(e: unknown): string {
  if (!L.isObj(e)) return '';
  if (typeof e.code === 'string') return e.code;
  const d = L.isObj(e.data) ? e.data : null;
  return d && typeof d.code === 'string' ? d.code : '';
}

function retryState(body: unknown, sid: string): 'idle' | 'busy' | undefined {
  if (!L.isObj(body) || body.session_id !== sid ||
      (body.state !== 'idle' && body.state !== 'running' && body.state !== 'parked')) return;
  const id = body.current_turn_id;
  const queued = body.queued_turn_ids;
  if (id != null && id !== '' && !L.seg(id) ||
      queued !== undefined && (!Array.isArray(queued) || !queued.every(L.seg)) ||
      body.pending_gate != null && !L.isObj(body.pending_gate)) return;
  return body.state === 'idle' && !id && !body.pending_gate && !queued?.length ? 'idle' : 'busy';
}

function retryRows(body: unknown, sid: string): { id: string; failed: boolean }[] | undefined {
  if (!L.isObj(body) || body.session_id !== sid || !Array.isArray(body.turns)) return;
  const rows: { id: string; failed: boolean }[] = [];
  const ids = new Set<string>();
  for (const row of body.turns) {
    if (!L.isObj(row) || !L.seg(row.turn_id) || ids.has(row.turn_id) ||
        !(L.isTerminalState(row.state) || row.state === 'accepted' || row.state === 'dispatched' || row.state === 'running') ||
        row.outcome !== undefined && (!L.isTerminalState(row.state) || row.outcome !== row.state)) return;
    rows.push({ id: row.turn_id, failed: row.state === 'failed' });
    ids.add(row.turn_id);
  }
  return rows;
}

function noTurnsRoute(e: unknown): boolean {
  if (!L.isObj(e)) return false;
  const code = codeOf(e);
  return e.status === 404 || e.status === 405 || e.status === 501 || code === 'unsupported' || code === 'unknown_method';
}

/** The wait for the chat lock ends after this long: nothing is sent and the row says so. */
const LOCK_WAIT_MS = 10000;
const forkTarget = (h: string, r: string, parent: string, idx: number | null, on?: 'llm'): string => `${h}|${r}|${parent}|${idx === null ? 'all' : idx}${on ? `|${on}` : ''}`;
/** The fork creates in flight, per journal (every engine on the page shares them): a press on a target while one is unsettled joins it, whichever
 *  engine (the dock's, a pinned chat's, a reopened one) made it. */
const forkFlights = new WeakMap<Journal, Map<string, Promise<F.ForkOutcome>>>();

// An agent may advertise the feature and then be downgraded. Remember a
// strict field refusal across the conversations sharing this page's journal.
const noScopedDecline = new WeakMap<Journal | AskEngine, Set<string>>();

/** Check status re-sends a follow-up only this long after it was sent (the agent keeps its key 24 h after it settles). */
const FOLLOW_CHECK_MS = 12 * 3600 * 1000;

/** Sign-ins that may have gone through (core answered signed in, unknown, or dropped the call when the Hub moved away), by
 *  account and computer, for the life of the page: never a second sign-in for them. A later send only reads the agent's
 *  status; a ready read of that agent taken after the hold was recorded lets it go, whichever read it is (the
 *  open, a realm check or the read after a send). Module-wide, so a new engine for the same computer keeps it.
 *  Each hold keeps its place in `signSeq`; a read notes `signSeq` when it starts, so a read already out before
 *  the hold (an answer from before the sign-in) never lifts it. */
const signHeld = new Map<string, number>();
let signSeq = 0;
/** Chats whose "Allow everything" the person turned Off in this page while nothing has said Off yet: the answer is still out, was lost or
 *  refused, or the wake before the write failed. Kept beyond the engine and its reset(): the chat left and opened again, or moved to its
 *  own engine, still owes that Off, so an On read there is not kept. It ends when the session says Off, or with a press of On. */
const offOwed = new Set<string>();
/** Tests only. */
export function resetSignHoldsForTests(): void { signHeld.clear(); signSeq = 0; offOwed.clear(); }

/** What a recovery that proved nothing tells the person (journal/recover.ts `check`): the verdict's machine reason, never its text. */
function unknownReason(why: string): string {
  switch (why) {
    case 'heldElsewhere': return 'ask.sendingElsewhere';
    case 'inFlight': return 'ask.createStarting';
    case 'allocatedNoSession': return 'ask.createMayExist';
    case 'noId': case 'noEntry': case 'wrongDestination': case 'noDestination': case 'noKeyRead': case 'admittedUnknown': case 'retiredUnknown': return 'ask.noResend';
    default: return 'ask.checkFailed';
  }
}

/** The ONE predicate for "this key never reached the agent": parsed evidence in the record (na), never the person's dismissal (dk). */
const notAdmitted = (rec: { na?: string[] }, key: string): boolean => !!key && (rec.na ?? []).includes(key);

/** The Details > Usage turns each session's views listed (C.mergeUsage), memory only: of the sessions with counts, the USAGE_SESSIONS
 *  folded most recently, by the caller's key (account, computer and session). One per page (registry.ts), shared by its engines. */
export class UsageLedger {
  private m = new Map<string, C.UsageEntry[]>();
  /** `now` (C.usageTurns of a view of session `key`) merged into what was kept for it, kept, and returned. */
  fold(key: string, now: readonly C.UsageEntry[]): C.UsageEntry[] {
    const had = this.m.get(key);
    // A session with nothing counted takes no place: only one with counts can push another out.
    if (!had && now.length === 0) return [];
    const merged = C.mergeUsage(had ?? [], now);
    this.m.delete(key);
    this.m.set(key, merged);
    while (this.m.size > USAGE_SESSIONS) this.m.delete(this.m.keys().next().value as string);
    return C.shownUsage(merged);
  }
}

export class AskEngine {
  private readonly io: AgentIO;
  private readonly store: StoreIO;
  private readonly clock: Clock;
  readonly slot: Slot;
  private gen = 0;
  private timers: unknown[] = [];
  private es: { close(): void; setRank?(r: Rank): void } | null = null;
  private listeners = new Set<() => void>();
  private snap: Snapshot;
  private paintQueued = false;
  // flow state
  private version: unknown = null;
  private rd: L.Readiness | null = null;
  private realm = '';
  private computerRealms: string[] | null = null;
  private rec: AskRecord | null = null;
  private owner = new ConversationStore();
  private readonly conversations: Conversations;
  private get conv(): C.Conv { return this.owner.view; }
  private set conv(value: C.Conv) {
    if (value.sid && value.sid !== this.owner.sid) {
      this.bind(value.sid);
      for (const id of value.loose) this.owner.merge({ kind: 'journal', row: this.inThisChat(value.users[id]!) });
      return;
    }
    this.owner.merge({ kind: 'local', value });
  }
  /** A row that comes into the chat just made. A page's start with choices of its own (Strict, a folder, an agent) that was not sent, and
   *  whose own create did not make this chat, can never go here: the chat does not have them. It stays readable and says why. */
  private inThisChat(u: C.UserMsg): C.UserMsg {
    if (!u.ownChoices || u.state !== 'notSent' || (this.rec && this.rowKey.get(u.id) === this.rec.k1)) return u;
    return { ...u, otherChat: true, reason: 'ask.otherChat' };
  }
  private bind(sid: string): void {
    const next = this.conversations.get(this.slot.account, this.slot.computer, this.rec?.r ?? this.realm, sid);
    if (this.owner === next) return;
    next.ids = Math.max(next.ids, this.owner.ids);
    if (!this.owner.sid) for (const [url, revoke] of this.owner.thumbnails) next.thumbnails.set(url, revoke);
    if (this.owner.sid && !--this.owner.holders) {
      this.owner.detach();
      this.owner.binding++;
      this.owner.automatic = null;
    }
    this.owner = next;
    if (!next.holders++) { next.binding++; next.automatic = null; }
  }
  conversation(): ConversationStore { return this.owner; }
  private conn = { lost: false, reconnecting: false };
  /** True from a stream's loss (streamLost) until a stream opens again; a deliberate close (dock closed, watch level
   *  lowered) and a reset clear it. Every catch-up keeps `conn.reconnecting` (the turn's state is unsure, so the chat shows
   *  loading), but only this says a connection broke (Reconnecting…): a slow first read or a reopened dock is not one. */
  private broke = false;
  /** The current stream said open (its `open` handler ran): a loss of it is a broken connection; a stream that never opened is not. */
  private esOpen = false;
  private cgen = 0;
  private syncing = 0;
  private stateTurn: string | null | undefined = undefined;
  private declineRefused: { id: string; generation: number } | undefined;
  private delivery: Snapshot['skipQuestion'];
  private claude: boolean | 'reading' | undefined;
  /** The usage-limit reading and the session whose frames gave it: a reading belongs to that session (the daemon keeps one per
   *  session), so another conversation picked or started in this slot never shows it. */
  private rl: { sid: string; r: RateLimitReading } | null = null;
  /** The newest review a person asked for in a session (Snapshot.requestedReview), with the stream place of the frame that gave it
   *  (`inc`, `seq`): a frame of another review replaces it only from a later place, so a replayed older review never comes back. */
  private syncN = 0;
  private again = false;
  /** A fresh resync was asked for while one was out: it runs when that one answers (one resync read at a time). */
  private syncOwed = false;
  /** The owed resync is the person's Check (it is not gated at off). */
  private syncOwedExplicit = false;
  /** The generation whose receipt read is in flight (0: none): a reset's new conversation is never held by it. */
  private reading = 0;
  /** The turn whose receipt `reading` is out for: a read of an older turn never holds back the current one's. */
  private readingTurn = '';
  private rpolls = 0;
  /** The session's gates (gates.ts): the only source of the cards. */
  private book: G.Book = G.emptyBook();
  /** This page's decisions not settled yet, by gate id: never a second one while one is out or unknown. */
  /** Decisions whose outcome this page does not know, by gate key. `own`: this page sent it (and stores it); the others
   *  came from the stored record (another tab, or this tab before a reload) and stay only while the store holds them.
   *  `tok`: the order token when the attempt became known here (a snapshot issued after it can retire it). */
  private attempts = new Map<string, { origin?: Origin; rid: string; status: 'sending' | 'unknown'; kind: C.Decided['kind']; tool: string; text: string; said?: Said; own: boolean; tok: number; done?: boolean }>();
  /** Request ids of decision attempts settled here: a merge with another tab's record never brings them back. A
   *  later attempt on the same gate has its own request id, so it is kept. */
  private goneRid = new Set<string>();
  /** Settlements made here that the store does not hold yet (the next write adds them): gates seen to end (dg), and
   *  per gate a definite refusal that left it answerable, or its end, which clears that (dr). */
  private dgNew: string[] = [];
  private drOps: [string, string | null][] = [];
  /** A decision this page settled. `refused`: a definite refusal, the gate stays answerable; otherwise the gate is over
   *  (answered, or it ended). A held card (no request id of its own) only passes the gate's end on. */
  private settleRid(key: string, rid: string, refused = false): void {
    if (rid) this.goneRid.add(rid);
    if (refused) this.drOps.push([key, rid]);
    else { this.dgNew.push(key); this.drOps.push([key, null]); }
  }
  /** Gates whose decision is waiting for the cross-tab lock: no second click goes meanwhile. */
  private claiming = new Set<string>();
  /** Request ids whose claim waits for the cross-tab store lock: nothing of them is sent, attempted or proved yet. */
  private claimRids = new Set<string>();
  // Snapshot order: every /state read records the token current when it went out; a snapshot reaches the book only
  // when it went out after the last applied snapshot (or decision answer) arrived, so the book never takes an older
  // view after a newer one (two reads can carry the same watermark, which is read before the content).
  private tokN = 0;
  private appliedTok = 0;
  private dormant = false;
  private chatViews = new Set<() => void>();
  private cardVisit: CardVisit | null = null;
  // The reconcile loop: one read of /state in flight; a trigger meanwhile asks for one more pass after it.
  private rcBusy = false;
  private rcDirty = false;
  private rcFail = 0;
  private rcTimer: unknown = null;
  private rcWhy = new Set<string>();
  private quietT: unknown = null;
  private auto: AutoState = { cap: false, on: null, busy: false, err: '', note: '' };
  // Approve automatically starts On for a NEW conversation: the first send arms it through the session's own answer, so its first action already runs in the
  // chosen mode. A conversation that already exists is never switched On for the person (reopen and endStart start Off),
  // and turning it back On by hand after Off asks first (the Composer's confirm). Off is guarded (turnOut): nothing that
  // can start a turn goes out before the session confirms Off. A chat keeps the mode its chip shows, where the agent asks before each
  // purchase (mayStay): a chat opened again, or moved to this engine, whose On a read or the session's own event brought to the chip
  // stays On (onStays). A message then writes nothing; only a new conversation's first send and a press ever write On. Any other On
  // the session shows is put Off before the next turn, visibly: the chip turns Off with its note. That is an On of an older agent, one
  // nobody here has seen (the chip said Off, and only the read before a message finds it), and one that shows while the person's own
  // Off is not confirmed yet (offOwed). Any Off seen ends the wish; a refused or unconfirmed On ends it too (a locked or Strict
  // policy), and the chip says why.
  // One narrow exception (StartOpts.askFirst, New workflow's start): that start goes Off so the person sees the workflow on its save
  // card. That is a usability choice, a review step they asked for, not containment; the same Off guard applies, and they can turn
  // it On in the Agent panel (the chat page has no switch). autoAside keeps the wish that start set aside and gives it back when that
  // conversation is left, so the next start gets the choice from before, not the default.
  private wantAuto = true;
  private autoAside: boolean | null = null;
  /** What the person themselves chose with the switch here since the last New conversation, or null: only this is carried to a page's
   *  start (nextWish). `wantAuto` is also false for a chat that was opened again or that another client put Off: nobody chose that for
   *  the next new chat. */
  private autoPick: boolean | null = null;
  /** The On this chat's chip shows is the chat's own and stays: no message turns it Off. Never a reason to write On. */
  private onStays = false;
  /** The mode this chat's chip last told since the chat was opened here (null: none yet). */
  private modeSeen: boolean | null = null;
  /** Off was pressed while the stored chat was not picked up yet: it is that chat's, and reopen notes it there (offOwed). */
  private offEarly = false;
  /** A page's start waiting to be sent or watched, and a prefill's owed new conversation. */
  private pend: { text: string; tell: StartTell; uid: string | null; told: StartOutcome | null; opts?: L.CreateOpts; askFirst?: true; pick?: { spec: string; level: string }; carry?: Carry; realm?: string; again?: boolean } | null = null;
  // A start's explicit choices while its send() runs (nextOpts), then by its row (rowOpts), and each create's options by its
  // key k1 (createOpts); in memory only: a reload recovers by reading, never by sending again.
  private nextOpts: L.CreateOpts | null = null;
  private rowOpts = new Map<string, L.CreateOpts>();
  private createOpts = new Map<string, L.CreateOpts>();
  /** Rows whose create the agent refused for the plan and that went once more (refusedCreate): one time per press of Send. */
  private readied = new Set<string>();
  /** Each first-message row's create key, once its record is made (read by the start provider: the key a start keeps). */
  private rowKey = new Map<string, string>();
  private freshOwed = false;
  /** The slot's stored conversation has been picked up (or there was none) since the last open(): a new
   *  conversation made before that would be replaced by the stored one when it is. */
  private loaded = false;
  private pumping = false;
  private pumpQueued = false;
  // Mode reads in issue order: an answer older than one already applied is stale (it may say On after Off).
  private readN = 0;
  private readApplied = 0;
  /** The session auto.on was read from: an answer counts only for that session (Off in B is not Off in A). */
  private autoSid: string | null = null;
  /** Moves at each Off/On request: an approval read started before it answers about the past and is ignored. */
  private autoSeq = 0;
  /** The switch writes still out (setAuto's `outcome`, each a once): every one ends exactly once, by its own answer or by reset(). */
  private autoWrites = new Set<(o: 'answered' | 'unknown') => void>();
  private suspended = false;
  /** What the holders ask of the stream (setWatch; the registry's aggregate for a pinned engine). The dock's own engine stays at stream/dock. */
  private wLevel: Level = 'stream';
  private wRank: Rank = 'dock';
  /** The rank the open stream was asked at. */
  private esRank: Rank | null = null;
  /** The budget (or another tab's locks) gave the stream no slot: it is waited for with state reads, and a good read is the
   *  recovery (not a lost connection). Cleared when a stream opens or is lost for another reason. */
  private budgetWait = false;
  private recoveryTimer: unknown = null;
  private pollTimer: unknown = null;
  private polling = false;
  private restoring: string | null = null;
  /** The newest turn whose frames this engine took live from its open stream (not a replay): this page watched it run, so the
   *  history read that a frame of it makes owed (its end, a follow-up it took) files what the page already shows (catchingUpNow). */
  private watched: string | null = null;
  /** Follow-ups being read back by their command id (no journal): one read per row at a time. */
  private cmdChecks = new Set<string>();
  /** What a Remove or Edit press on a queued row was for, by row, kept while its answer is out or unknown: a read that later proves the
   *  message withdrawn removes the row for a Remove, and leaves it as Taken back (its text for Edit) otherwise. */
  private get wdIntent() { return this.owner.withdrawals; }
  /** Rows whose withdraw answered 404: "cannot be taken back here" shows only once a read proves the command still queued. */
  private readonly wd404 = new Set<string>();

  private recent: RecentRow[] | null = null;
  private recentUnread: readonly string[] = [];
  /** Each loadRecent() takes a fresh read generation; only the newest read's titles are published (and Clear bumps it). */
  private recentGen = 0;
  /** The Recent popover is open on this engine (the panel's effect sets it; unmount and engine replacement clear it). */
  private recentShown = false;
  /** The conversation the person picked while this engine was still loading: loading opens it, whatever the store's order is by then. */
  private want: { k1: string; seq: number } | null = null;
  private selSeq = 0;
  /** A dock save that was not kept, owed to the store: the conversation, the generation it belongs to, and whether the capacity rule refused
   *  it (sticky per conversation and generation until a kept put or a reset). */
  private dockOwed: { k1: string; gen: number; full: boolean } | null = null;
  /** The row of the newest dock put this engine sent (a retry re-sends it; it never touches the journal or the record's clock). */
  private lastDockRow: AskRecord | null = null;
  private dockRetrying = false;
  /** Messages that may have reached the agent (an answer was lost once): never sent again under another key. */
  private maybe = new Set<string>();
  /** Follow-up keys this page settled or dismissed: a merge with another tab's record never brings them back. */
  private goneK3 = new Set<string>();
  /** Displaced turn keys (kw) this page settled: a save drops them even when another tab still lists them. */
  private goneKw = new Set<string>();
  /** The turn pointer (k2, t) this page last read or wrote: a stored record that moved past it was moved by another tab. */
  private ptr: { k1: string; k2: string; t: string | null } | null = null;
  private dupNow: Snapshot['dup'] = null;
  /** Text-less waiting rows the person already sent past (Send anyway): they do not ask again. */
  private dupSeen = new Set<string>();
  /** The session this engine is pinned to (a conversation named by its reference), or null for the dock's engine, which
   *  follows its slot's current conversation. A pinned engine is that conversation only: it never makes or switches to
   *  another, and sends nothing without its session. */
  readonly pinSid: string | null;
  /** The create key of the record a pinned engine made for a session no journal record held (proceed): its first message goes as a
   *  later turn (routeOut). Derived from the chat (L.pinKey: account, computer, realm, session), the same in every tab and after a
   *  reload; never another chat's key. */
  private unstoredPin: string | null = null;
  /** The journal this engine's request evidence is written into (ask/journal), with its computer's handle. Present: every
   *  keyed request (create, turn, follow-up, decision) is admitted by the journal's door (its entry written and read back)
   *  before it leaves; the engine's io is the guard that refuses a keyed send without that door's ticket; an entry is removed
   *  only by proof (a classified reply, a read by id, a frame, or the person); and the engine never asks again under a key. */
  private readonly jr: { j: Journal; handle: string } | null;
  /** The cancel tokens of the sends in progress: ending the engine cancels every one (a wait is never stranded). */
  private holds = new Set<SendToken>();
  /** This engine's one approver-lease handle, opened on first need with the conversation's realm (a draft engine's is
   *  known only at its create) and closed when the conversation changes or the engine ends. A non-Strict handle sends nothing:
   *  it only mints tickets. Null for an engine without a journal. */
  private lease: ApproverHandle | null = null;
  private leaseRef(r: string, sid: string | null): ApproverRef {
    const target = targetOf(this.slot.project, this.slot.computer, this.slot.server);
    return { computer: this.slot.computer, realm: r, sid, target };
  }
  private leaseHandle(r: string): ApproverHandle | null {
    if (!this.jr) return null;
    if (!this.lease) this.lease = approvers().open(this.leaseRef(r, this.rec?.s ?? this.pinSid));
    return this.lease;
  }
  private dropLease(): void { const h = this.lease; this.lease = null; this.strictMode = null; this.handleStrict = false; this.modeLost = false; if (h) h.close(); }
  /** What the handle was last told: Strict (the page must hold the lease) or not. */
  private handleStrict = false;
  /** Approval reads in flight (this generation) and not given up on: each is bounded (READ_MS), so a read nobody answers cannot hold
   *  the handle shut for good. */
  private readPending = 0;
  /** The approval mode could not be read (the read timed out or failed and none answered since): the chat counts Strict, the
   *  handle follows the parked gate on that footing, and the card says so with a Check again (checkMode). */
  private modeLost = false;
  /** Reads the approval mode again (the Check again beside a gate whose mode could not be read). */
  checkMode(): void { this.readAuto(undefined, false); }
  /** The one place that matches the approver handle to the facts: the page needs the lease while the chat is Strict (the mode as
   *  activation() counts it: only a read 'default' relaxes it) AND a gate card is parked; it opens the handle and tells it Strict
   *  then, and tells it not Strict when either fact goes (a lease held for a gate that left is given back). While the mode is not
   *  known and a read is in flight it changes nothing (the answer decides). Called from every transition that moves one of its facts:
   *  publish() (a card added or removed by a frame, a state reconcile or a decision; a read answering publishes too), and a read
   *  dropped by an Off/On request (which publishes nothing); a yolo frame moves neither fact but asks a dropped read again. A
   *  conversation change or the end closes the handle (dropLease). */
  private reconcileApproverHandle(): void {
    const rec = this.rec;
    if (!this.jr || !rec || !rec.s || !rec.r || this.phaseNow === 'ended') return;
    if (this.readPending > 0 && this.strictMode === null && !this.leaseCard()) return;
    const want = this.strictNow() && this.book.list.length > 0;
    // A lease already held for a parked gate is kept while that card stays (a read that relaxes the chat does not take it back
    // mid-gate); it goes back when the card does.
    if (want || (this.handleStrict && this.book.list.length > 0)) {
      if (!this.handleStrict) { this.handleStrict = true; this.leaseHandle(rec.r)?.setStrict(true); }
      return;
    }
    if (this.handleStrict) { this.handleStrict = false; this.lease?.setStrict(false); }
  }
  /** The session's approval mode as the last read told it (Strict is `always`); null until one has. */
  private strictMode: boolean | null = null;
  /** An open approval the agent takes only with the chat's approver lease. */
  private leaseCard(): boolean { return this.book.list.some((x) => x.gate.leaseRequired); }
  /** The chat counts as Strict: as its mode was read, or by an open approval that says so (another client switched it since). */
  private strictNow(): boolean { return this.leaseCard() || (this.strictMode ?? this.auto.cap); }
  /** What a host needs besides the journal to let this engine's chat send: read only, changes nothing.
   *  `journal`: this engine admits its sends at the journal's door. `ref`: the chat's lease address (null until the session
   *  and its realm are known). `strict`: the chat needs a HELD approver lease; a chat whose approval mode was not read yet
   *  counts as Strict when the agent has an approval route at all (never "not needed" by default), and as not Strict when it has none. */
  activation(): { journal: boolean; ref: ApproverRef | null; strict: boolean } {
    const sid = this.rec?.s ?? this.pinSid, r = this.rec?.r;
    return { journal: !!this.jr && this.journalReady(), ref: this.jr && sid && r ? this.leaseRef(r, sid) : null, strict: this.strictNow() };
  }
  /** What this page's own decisions are known to have become, by request id: `applied` (the agent took exactly this
   *  request), `refused` (a definite refusal; the card stays or goes, nothing applied), `elsewhere` (another request won the
   *  gate), `chatElsewhere` (never sent: the chat's create key is marked bound elsewhere, journal NotSentWhy 'elsewhere'), `notKept`
   *  (never sent: the journal kept no record of it), `notTaken` (never sent: its claim found the card gone or taken). Only these
   *  are proof; a gate that merely left the snapshot proves nothing and records none. Bounded. */
  private proofs = new Map<string, DecisionProof>();
  private prove(rid: string, o: DecisionProof): void {
    if (!rid) return;
    this.proofs.set(rid, o);
    if (this.proofs.size > 64) this.proofs.delete(this.proofs.keys().next().value as string);
  }
  decisionProof(rid: string): DecisionProof | undefined { return this.proofs.get(rid); }
  /** Whether this request's claim still waits for the cross-tab lock (its card may already be gone; the claim then proves notTaken). */
  claimWaiting(rid: string): boolean { return this.claimRids.has(rid); }
  /** This page's own decision attempt on a gate (its request id and whether the answer is still on its way or was lost). */
  attemptOf(key: string): { rid: string; status: 'sending' | 'unknown' } | undefined {
    const a = this.attempts.get(key);
    return a && a.own && a.rid ? { rid: a.rid, status: a.status } : undefined;
  }
  /** A decline is checked by its message key, even on a restored card. */
  private declineRow(key: string): C.UserMsg | undefined {
    const rid = this.attempts.get(key)?.rid;
    return rid ? Object.values(this.conv.users).find((u) => u.via === 'command' && u.key === rid) : undefined;
  }
  /** The request ids of this page's own decisions whose answer was lost (their outcome is not known). */
  unknownDecisions(): string[] { return [...this.attempts.values()].filter((a) => a.own && a.rid && a.status === 'unknown').map((a) => a.rid); }
  /** A state or approval read: the stamp is taken just before the call, the epoch it names is told after it. */
  private leaseRead(rec: AskRecord, read: () => Promise<unknown>): Promise<unknown> {
    const stamp = this.jr ? approvers().stamp() : 0;
    return read().then((b) => {
      const e = agent.approverEpochOf(b);
      if (this.jr && e !== null && rec.s) approvers().noteEpoch(this.leaseRef(rec.r, rec.s), e, stamp);
      return b;
    });
  }
  /** A decision was not sent because the journal did not keep its record (nothing left; decide again). */
  /** The gate whose decision did not leave because its record was not kept: said only while that very card is still listed. */
  private notKept: { key: string; gen: number } | null = null;
  /** The gate (card key) whose decision was refused because the chat is marked bound elsewhere (NotSentWhy 'elsewhere'): the snapshot
   *  says so only while that card is still shown, and a new decision or a fresh session clears it. */
  private decisionElsewhere: { key: string; gen: number } | null = null;
  /** The answers the agent refused while their question stayed parked, by card key, with the agent's reason. The next answer on
   *  that card, or a fresh session, takes it away. */
  private answersRefused = new Map<string, { gen: number; why: string }>();
  /** Keys this page settled or the person dismissed: a store that still holds their entry (a removal owed) never shows them
   *  as another tab's rows. */
  private settledHere = new Set<string>();
  constructor(slot: Slot, io: AgentIO, store: StoreIO, clock: Clock = realClock, opts: { sid?: string; journal?: { j: Journal; handle: string }; usage?: UsageLedger; conversations?: Conversations; ownRealm?: boolean } = {}) {
    this.slot = slot; this.store = store; this.clock = clock;
    this.ownRealm = opts.ownRealm === true;
    this.conversations = opts.conversations ?? new Conversations();
    this.usage = opts.usage ?? new UsageLedger();
    this.jr = opts.journal ?? null;
    this.io = this.jr ? guardIO(io, { acct: slot.account, container: slot.computer }) : io;
    this.pinSid = typeof opts.sid === 'string' && L.seg(opts.sid) ? opts.sid : null;
    this.snap = this.build('checking', null, null);
  }

  // ---- the snapshot ----
  subscribe = (fn: () => void): (() => void) => { this.listeners.add(fn); return () => { this.listeners.delete(fn); }; };
  getSnapshot = (): Snapshot => this.snap;
  private phaseNow: Snapshot['phase'] = 'checking';
  private att: { items: A.Att[]; refused: A.Refusal[]; dropped: string } = { items: [], refused: [], dropped: '' };
  /** Files being read for this draft (beginRead tokens). A token leaves when its files arrive, or when the draft it
   *  was read for goes (New conversation, the engine ending): late files are then let go. */
  private attReads = new Set<number>();
  /** This page's own unsure verdict not kept by the store yet (see save): the conversation and turn it was about,
   *  and whether it was unsure. It stays through a write the browser refused, until a later save keeps it. */
  private uOp: { k1: string; t: string; set: boolean } | null = null;
  private readSeq = 0;
  /** The object URLs of sent messages' thumbnails (a draft's are its items' own), revoked when the conversation goes. */
  private get urls() { return this.owner.thumbnails; }
  /** How object URLs are let go (attachio.revoke in the browser; tests count). */
  revokeUrl: (url: string) => void = () => {};
  private blockedNow: Blocked | null = null;
  private bandNow: Band = null;
  private startingNow = false;
  /** The latest check of the agent (preflight): an older one still out (a stopped computer's, before a Start brought it up)
   *  settles nothing. */
  private preflights = 0;
  /** A stopped computer's check came back (its agent did not answer) while a Start ran, and so settled nothing: that Start's
   *  refusal settles it (stoppedSettled). Cleared by every new check. */
  private stoppedChecked = false;
  /** A journaled decision can stay unknown after the agent reuses the id for another generation. */
  private cardAttempt(x: G.SGate) {
    const a = this.attempts.get(x.key);
    if (this.jr && x.gate.kind === 'confirm' && a?.status === 'unknown' && a.kind !== 'answered' && a.kind !== 'declined' &&
        a.origin && a.origin.generation !== x.gate.generation) return undefined;
    return a;
  }
  private cards(): CardView[] {
    return this.book.list.map((x) => {
      const a = this.cardAttempt(x);
      const decision = a ? a.status : null;
      const held = decision ? null : this.claiming.has(x.key) ? 'claiming' as const : this.journalFull() ? 'full' as const : null;
      const declineKey = a && this.declineRow(x.key)?.key;
      const refused = this.declineRefused?.id === x.key && this.declineRefused.generation === x.gate.generation;
      const no = this.answersRefused.get(x.key);
      return { key: x.key, ...(declineKey ? { declineKey } : {}), ...(refused ? { declineRefused: true as const } : {}), ...(no?.gen === x.gate.generation ? { answerRefused: no.why } : {}), gate: x.gate, helper: !!x.helper, ...(x.call ? { helperCall: x.call } : {}), addressing: x.addressing, decision, held, decidable: !x.addressing && !decision && !x.gate.invalid && !x.gate.blocked && !held };
    });
  }
  /** Snapshot.catchingUp: the turn adopted at an open is still running here and undecided (its receipt decides, resync), or a
   *  history read the chat owes (a turn that ended unseen) is out. A read owed after a turn this engine watched live, with no
   *  frame of it missed, is not a catch-up: the turn ran and ended (or runs on) in view, and the read only files it. Saying
   *  "Catching up" there made the working bar come back for the read after every reply, and flip in the middle of a turn. */
  private catchingUpNow(): boolean {
    const t = C.current(this.conv);
    if (this.restoring && t && t.s.turnId === this.restoring && C.running(t)) return true;
    if (!this.owner.owed || !this.owner.automatic) return false;
    return !(t && t.s.turnId && t.s.turnId === this.watched && !t.blind);
  }
  private build(phase: Snapshot['phase'], blocked: Blocked | null, band: Band): Snapshot {
    const gates = this.cards();
    const lead = gates.find((c) => !c.helper && !c.gate.invalid) ?? null;
    // Waiting is the session's own word, as afterChange saves it: a lead gate in the book while the turn runs (a helper's approval
    // also opens on the turn's state, which keeps it for its signatures).
    const st = C.statusOf(this.conv, this.conn);
    const status = st === 'waiting' || st === 'working' ? (this.book.list.some((x) => !x.helper) ? 'waiting' : 'working') : st;
    return {
      phase, blocked, band, starting: this.startingNow,
      conv: this.conv,
      savedCuts: phase === 'ready' && this.owner.actionable ? this.conv.saved?.cuts.length : 0,
      status,
      gates,
      ...(this.modeLost && gates.length > 0 ? { modeUnread: true as const } : {}),
      gate: lead ? lead.gate : null,
      ...(this.skipCard() ? { skipQuestion: this.delivery } : {}),
      ...(this.catchingUpNow() ? { catchingUp: true as const } : {}),
      ...(this.owner.incomplete ? { incomplete: true as const } : {}),
      decision: { pending: !!lead && lead.decision === 'sending', unknown: !!lead && lead.decision === 'unknown', notKept: this.listed(this.notKept, gates), ...(this.listed(this.decisionElsewhere, gates) ? { elsewhere: true as const } : {}) },
      dormant: this.dormant,
      checking: this.syncing !== 0,
      streamBroke: this.broke,
      auto: { ...this.auto },
      // Not where the last try said that the agent is another account's: sending does not sign it in then.
      needLogin: !!this.rd && this.rd.state === 'login' && !Object.values(this.conv.users).some((u) => u.state === 'notSent' && u.reason === 'ask.otherAccount'),
      followUps: this.followUps,
      recent: this.recent,
      ...(this.recentUnread.length ? { recentUnread: this.recentUnread } : {}),
      ...(this.recentFullNow() ? { recentFull: true as const } : {}),
      version: this.version,
      sendable: this.canSend(),
      ...(this.retryCheck?.gen === this.gen ? { retryChecking: this.retryCheck.uid } : {}),
      ...(this.freshOwed && this.holdsUnknownCreate() ? { freshHeld: true as const } : {}),
      dup: this.dupNow,
      att: { items: [...this.att.items], refused: [...this.att.refused], dropped: this.att.dropped, reading: this.attReads.size > 0 },
      ...(this.rec && !this.rec.s ? { createKey: this.rec.k1 } : {}),
      ...(this.stateTurn !== undefined ? { stateTurn: this.stateTurn } : {}),
      ...(this.rl && this.rl.sid === this.rec?.s ? { rateLimit: this.rl.r } : {}),
      ...(this.shownRq() ?? {}),
      ...(this.owner.reviewsDone ? { reviewsRev: this.owner.reviewsDone } : {}),
      usage: this.foldUsage(),
    };
  }
  /** What each session's view listed for Details > Usage (Snapshot.usage), from the ledger this engine was given (the page's, so an
   *  engine that replaced this one, or another on the same chat, lists what this one saw). Folded at every build, at every stream frame
   *  (painted later) and at every reply (its commands may drop the turn it filled before the next publish), so nothing that replaces
   *  the conversation before the next publish (open, reopen, a history rebuild, a new turn's command) loses a count. */
  private usage: UsageLedger;
  private foldUsage(): C.UsageEntry[] {
    const sid = this.conv.sid, now = C.usageTurns(this.conv);
    // Keyed by the whole conversation identity: a session id is the agent's per realm, so the same id in another realm of the
    // computer is another chat and never lists this one's questions.
    return sid ? this.usage.fold(JSON.stringify([this.slot.account, this.slot.computer, this.rec?.r ?? this.realm, sid]), now) : now;
  }
  private followUps = true;
  private publish(): void {
    // Teardown empties the view, but a pending claim must survive in the store.
    if (this.phaseNow === 'ready') this.syncDeclines();
    this.keepObserved();
    this.reconcileApproverHandle();
    this.markFirstRows();
    this.snap = this.build(this.phaseNow, this.blockedNow, this.bandNow);
    for (const f of [...this.listeners]) { try { f(); } catch { /* a listener's own */ } }
    // Never from inside the step that published (it goes on after, and a reset under it would be undone): next.
    if ((this.pend || this.freshOwed) && !this.pumpQueued) {
      this.pumpQueued = true;
      queueMicrotask(() => { this.pumpQueued = false; this.pumpStart(); });
    }
  }
  /** Repaint soon (stream frames: at most every 40 ms). */
  private paint(): void {
    if (this.paintQueued) return;
    this.paintQueued = true;
    this.later(() => { this.paintQueued = false; this.publish(); }, PAINT_MS);
  }
  private set(phase: Snapshot['phase'], o: { blocked?: Blocked | null; band?: Band } = {}): void {
    const opening = this.phaseNow === 'checking';
    this.phaseNow = phase;
    if (o.blocked !== undefined) this.blockedNow = o.blocked;
    if (o.band !== undefined) this.bandNow = o.band;
    this.publish();
    if (opening && phase === 'ready') this.historyLater();
  }
  private block(key: string, o: Partial<Blocked> = {}): void {
    this.closeStream();
    this.set('blocked', { blocked: { key, act: o.act ?? 'retry', tone: o.tone ?? 'warn', agent: o.agent ?? true, ...(o.other ? { other: o.other } : {}) } });
  }

  // ---- life ----
  /** Still this engine's flow; a context that is gone (account, realm generation, computer) ends the engine. */
  private live(g: number): boolean {
    if (g !== this.gen || this.phaseNow === 'ended') return false;
    if (this.io.alive()) return true;
    this.end();
    return false;
  }
  /** False (and the engine ended) when its context is gone; registry.ts asks on every core generation bump. */
  checkAlive(): boolean { return this.live(this.gen); }
  private later(fn: () => void, ms: number): unknown {
    const g = this.gen;
    const id = this.clock.set(() => { this.timers = this.timers.filter((x) => x !== id); if (this.live(g)) fn(); }, ms);
    this.timers.push(id);
    return id;
  }
  private cancel(id: unknown): void { this.clock.clear(id); this.timers = this.timers.filter((x) => x !== id); }
  private releaseConversation(): void {
    if (!this.owner.sid) this.owner.releaseImages(true);
    if (!this.owner.sid || --this.owner.holders === 0) this.owner.detach();
    if (!this.owner.holders) { this.owner.binding++; this.owner.automatic = null; }
    this.owner = new ConversationStore();
  }
  private reset(): void {
    this.endAside();
    // Every generation change goes through here (a new conversation, an opened one, the same one opened again, end): a switch
    // write still out can no longer be told by its own answer (live(g) drops it), so it ends now, as unknown, before the
    // generation moves.
    for (const done of [...this.autoWrites]) done('unknown');
    // So does a requested review's Stop still out: its answer may still mark it (by session and review), else Check again reads it.
    { const q = this.owner.requested as Rq | null; if (q && q.stop === 'sending') this.owner.requested = { ...q, stop: 'unknown' }; }
    // And this engine's Stop of a turn: nobody reads for it any more. The conversation outlives the engine, and a turn that waits
    // for the person would stay "stopping" there for good, its approval locked.
    if (this.stopOut !== null) this.conv = C.onTurn(this.conv, { type: 'stopUnsure', turnId: this.stopOut });
    this.stopOut = null;
    // A message that still waits for the agent's sign-in, or for its page (postMessage), was not sent, for certain: its row says so
    // before the conversation goes (a row still "sending" would read as one that may have gone through, and hold every later message
    // back), and whoever waits for it learns it. In a chat that exists the row stays, with Send again; a conversation without one takes
    // its rows with it. One that waits for its page has its key stored already: that goes too.
    for (const uid of this.signing) {
      const u = this.conv.users[uid];
      if (!u || !this.waitsForSignIn(uid)) continue;
      this.unTurn(uid);
      this.unsent.set(u.key, !!this.owner.sid && !this.owner.deleted);
      if (this.rec?.k2 === u.key || this.rec?.k3?.includes(u.key)) this.unlist(uid);
      this.conv = C.patchUser(this.conv, uid, { state: 'notSent', reason: 'ask.startNotSent' });
    }
    this.signing.clear();
    this.gen++;
    this.cardVisit = null;
    if (this.waking?.opening) this.waking = null; // This reset cancels the opening's timeout too.
    this.broke = false;
    this.want = null;
    this.dockOwed = null;
    this.lastDockRow = null;
    this.readPending = 0;
    this.modeLost = false;
    this.stateTurn = undefined;
    this.delivery = undefined;
    this.declineRefused = undefined;
    this.claude = undefined;
    for (const t of [...this.holds]) t.cancel();
    this.holds.clear();
    this.closeStream();
    for (const t of this.timers) this.clock.clear(t);
    this.timers = [];
    this.paintQueued = false;
    this.releaseConversation();
    this.restoring = null;
    this.recoveryTimer = this.pollTimer = null;
    this.polling = false;
    this.pollTicks = 0;
    this.cmdChecks.clear();
    this.recovering.clear();
    this.budgetWait = false;
    this.rcBusy = false; this.rcDirty = false; this.rcFail = 0; this.rcTimer = null; this.rcWhy.clear(); this.quietT = null;
    this.claiming.clear(); this.claimRids.clear();
    this.syncOwed = false;
    this.syncOwedExplicit = false;
    this.gating.clear();
    this.regate.clear();
    this.intents.clear();
    this.dismissing.clear();
    this.admitted.clear();
    this.inGate = null;
  }
  /** A new conversation (or the same one read again from scratch): its gates and this page's decisions start over
   *  from the record and the agent. */
  private freshSession(): void {
    this.dropLease();
    this.book = G.emptyBook();
    this.attempts.clear();
    this.notKept = null; this.decisionElsewhere = null; this.answersRefused.clear();
    this.dormant = false;
  }
  private closeStream(): void { this.esOpen = false; if (this.es) { this.es.close(); this.es = null; this.esRank = null; } }
  /** The watch level in force: `off` holds while the engine has nothing of its own to settle; with a send, a decision or words
   *  only it holds (not quiet), it reads the state instead, so a hidden holder never strands this engine's own work. */
  private level(): Level { return this.wLevel === 'off' && !this.quiet() ? 'state' : this.wLevel; }
  /** Rule (a), the read gate: no automatic read (a state read, a receipt, a history rebuild or a step of one, a retry timer) is
   *  dispatched at an effective `off`. The person's own Check, Stop and decisions are not automatic; the engine's own work lifts
   *  `off` to `state` (quiet()). What a gated read would have recovered stays owed for when the watch rises. */
  private autoOff(): boolean { return this.level() === 'off'; }
  private invalidateHistory(): void {
    if (this.rec?.s) this.owner.merge({ kind: 'require' });
  }
  private markBlind(suspended = false): void {
    if (this.rec?.s) this.owner.merge({ kind: 'gap', suspended });
  }
  /** Watched without a stream (by the level, or waiting for a slot): after a good read the chat is not reconnecting. */
  private streamless(): boolean { return !this.es && (this.level() !== 'stream' || this.budgetWait); }
  /** One observer rule, checked on every publish: at `state` something always watches: a read out, or the next one due. So the
   *  engine's own work that lifts a quiet `off` (a follow-up, a decision) is observed whatever came before. At `off`, the reads end
   *  at their next turn (recon). */
  private keepObserved(): void {
    if (this.level() !== 'state' || this.es || this.rcTimer || this.rcBusy || this.suspended || this.phaseNow !== 'ready' || !this.rec?.s) return;
    this.readLater('own');
  }
  /** The holders' watch. `stream`: the session's stream at `rank` (reopened from
   *  this page's cursor when `rank` is better; moved in place, with no reconnect, when it is worse). `state`: no stream, the state read
   *  every STATE_MS. `off`: no stream and no reads while quiet. Leases are the holders' (a hold keeps its lease pinned). */
  setWatch(level: Level, rank?: Rank): void {
    const was = this.level(), r0 = this.esRank;
    this.wLevel = level;
    if (rank) this.wRank = rank;
    const now = this.level();
    if (this.suspended || this.phaseNow !== 'ready' || !this.rec?.s) return;
    if (was === 'off' && now !== 'off') { this.readLedger(); this.historyLater(); }
    if (now !== 'stream') {
      if (this.es) { this.closeStream(); this.cgen++; }
      this.broke = false;
      this.markBlind(now === 'off' && was !== 'off');
      if (was !== now) this.publish();
      if (now === 'off') { if (this.rcTimer) { this.cancel(this.rcTimer); this.rcTimer = null; } return; }
      return this.readLater('state');
    }
    if (this.es) {
      if (r0 && RANKS.indexOf(this.wRank) < RANKS.indexOf(r0)) { this.closeStream(); this.cgen++; this.openStream(this.obsCursor()); }
      // A worse rank (the better holder let go) moves the open stream in place, so the budget cuts it in its new place.
      else if (r0 && this.wRank !== r0 && this.es.setRank) { this.es.setRank(this.wRank); this.esRank = this.wRank; }
      return;
    }
    if (was === 'stream') return;
    // Watched again: as at resume(), a running turn is read back by a resync (state, replay, stream); otherwise a state read reopens the stream.
    if (C.running(C.current(this.conv))) { this.conn.reconnecting = true; this.publish(); this.resync(false); return; }
    if (this.rcTimer) { this.cancel(this.rcTimer); this.rcTimer = null; }
    this.recon('watch');
  }
  /** The next state read in STATE_MS, unless one is already due. */
  private readLater(why: string): void {
    if (this.rcTimer || this.suspended) return;
    this.rcTimer = this.later(() => { this.rcTimer = null; this.recon(why); }, STATE_MS);
  }
  /** Ends observation for good (the account, realm or computer changed, or the panel went away). */
  end(): void {
    if (this.phaseNow === 'ended') return;
    this.dropDraft('');
    this.reset();
    this.conv = C.emptyConv();
    this.set('ended', { blocked: null, band: null });
    this.listeners.clear();
    this.freshOwed = false;
    this.dropLease();
    if (this.pend) this.endStart(this.pend.uid ? 'unknown' : 'notSent');
  }
  /** The dock closed: no stream stays open. resume() picks it up again from the session's own state. */
  private dockClosed = false;
  private lent = false;
  lend(watched: boolean): void {
    this.lent = watched;
    if (this.dockClosed) {
      if (watched) { this.resume(); this.dockClosed = true; }
      else this.suspend();
    }
  }
  suspend(): void {
    this.dockClosed = true;
    if (this.lent) return;
    if (this.suspended) return;
    this.suspended = true;
    this.broke = false;
    this.closeStream();
    this.cgen++;
    // The opening read also restores journal rows and finishes initialization.
    // Leave it eligible across a close. A rebind still invalidates its stamp.
    if (this.phaseNow !== 'checking') {
      this.owner.request++;
      this.owner.automatic = null;
    }
    this.markBlind(true); // polling also stops while the dock is closed
    // The panel closed or another computer took it: the draft's files stay with its text for when it opens again, and
    // files still being read for it join them when they arrive.
    this.publish();
  }
  resume(): void {
    this.dockClosed = false;
    if (!this.suspended) return;
    this.suspended = false;
    if (this.phaseNow !== 'ready' || !this.rec?.s) return;
    // Decisions another tab sent or settled while this dock was closed (its storage wakes did not reach a closed panel).
    this.importDa();
    this.reassertDa();
    const running = C.running(C.current(this.conv));
    if (running) { this.conn.reconnecting = true; this.publish(); this.resync(false); }
    // Queued rows are read back by their id (a commit can fall out of the replay); the session's state says what
    // runs and what is parked now (reads only; nothing is sent).
    for (const u of Object.values(this.conv.users)) if (u.state === 'queued' && u.via === 'command' && u.commandId) this.checkCommand(u.id);
    this.invalidateHistory(); this.historyLater();
    this.recon('resume');
  }
  /** The page became visible again, came back online, or another tab changed this account's conversations. */
  /** Only positive settlement or explicit dismissal resolves a journal row.
   * A missing entry by itself leaves the request available to check. */
  heal(): void {
    if (!this.jr || this.phaseNow === 'ended') return;
    const g = this.gen, jr = this.jr;
    void jr.j.sweep().then(() => {
      if (!this.live(g)) return;
      const rec = this.rec;
      if (!rec) return;
      this.reconcileEntries(rec);
      if (this.rec !== rec) return;
      if (rec.t && !jr.j.has(jr.handle, rec.r, rec.s, rec.k1)) this.save({ front: true });
      this.adoptEntries();
      for (const u of Object.values(this.conv.users)) if (u.state === 'unknown' && this.isFirstRow(u)) this.firstTurn(u.id, 'owed');
    });
  }
  /** Only a positive dismissal releases an unresolved row. A storage wake
   *  after another tab's settlement recovers by the captured destination. */
  private reconcileEntries(rec: AskRecord): void {
    const entries = this.scanSure();
    if (!entries || !this.jr) return;
    const have = new Set(entries.filter(e => e.r === rec.r && e.s === rec.s).map(e => e.k));
    const record = rec.s ? this.jr.j.find(this.jr.handle, rec.r, rec.s) : null;
    for (const u of Object.values(this.conv.users)) {
      if (u.state !== 'unknown' && u.state !== 'queued' || this.isFirstRow(u) || have.has(u.key)) continue;
      const fact = record?.results?.[u.key];
      if (fact?.state === 'dismissed' || record?.dk?.includes(u.key)) { this.dismissRow(u.id, true); continue; }
      if (u.via === 'command' && fact?.state === 'committed' && fact.turn && fact.how) {
        if (fact.command) this.conv = C.patchUser(this.conv, u.id, { commandId: fact.command });
        this.dropK3(u.key);
        this.commandCommitted(u.id, fact.how, fact.turn);
        this.publish();
      } else if (u.via === 'command' && (fact?.state === 'refused' || fact?.state === 'superseded') &&
          (!u.commandId || !fact.command || u.commandId === fact.command)) {
        this.dropK3(u.key);
        this.maybe.delete(u.id);
        if (fact.reason === 'withdrawn') { this.withdrawnProven(u.id); continue; }
        this.conv = C.patchUser(this.conv, u.id, { state: fact.state, reason: fact.reason === 'hook' ? 'ask.refusedHook' : 'ask.failed' });
        if (u.skipQuestion) {
          this.declineRefused = u.skipQuestion;
          if (this.attempts.get(u.skipQuestion.id)?.rid === u.key) this.attempts.delete(u.skipQuestion.id);
        }
        this.publish();
      } else if (u.via === 'command' || u.via === 'turn') {
        this.invalidateHistory();
        if (!this.autoOff() && !this.suspended) this.checkJ(u.id);
      }
    }
    for (const [key, a] of this.attempts) {
      if (a.status !== 'unknown' || have.has(a.rid) || a.kind === 'declined') continue;
      if (!record?.results?.[a.rid] && !record?.dk?.includes(a.rid)) continue;
      this.attempts.delete(key);
      this.goneRid.add(a.rid);
      this.publish();
      this.recon('decision');
    }
  }
  /** A request of this page still on its way (its row is `sending`): its entry may not be readable yet by a scan taken in between. */
  private sending(key: string): boolean { return Object.values(this.conv.users).some((u) => u.key === key && u.state === 'sending'); }
  /** Entries of this chat that another tab wrote since this page read it show as their own rows here, Not sure (a turn or follow-up
   *  this page did not see): they are never asked under again, and the person checks or dismisses them. */
  private adoptEntries(): void {
    const rec = this.rec, entries = this.scanSure();
    if (!this.jr || !rec || !rec.s || !entries || this.phaseNow !== 'ready') return;
    let changed = false;
    const shown = new Set(Object.values(this.conv.users).map((u) => u.key));
    for (const e of entries) {
      if (e.r !== rec.r || e.s !== rec.s || e.c !== rec.k1 || (e.kind !== 'turn' && e.kind !== 'message')) continue;
      if (shown.has(e.k) || this.settledHere.has(e.k) || rec.dk?.includes(e.k)) continue;
      if (e.kind === 'message') {
        rec.k3 = [...(rec.k3 ?? []).filter((k) => k !== e.k), e.k];
        this.owner.merge({ kind: 'journal', row: this.restoredCommand(e.k, rec) });
      } else {
        if (e.k === rec.k2 && rec.w) continue;
        rec.kw = [...(rec.kw ?? []).filter((k) => k !== e.k), e.k];
        if (e.f) rec.kwf = [...(rec.kwf ?? []).filter((k) => k !== e.k), e.k];
        this.conv = C.addUser(this.conv, { ...this.lostUser(e.k, 'turn'), reason: 'ask.otherTab' });
      }
      shown.add(e.k);
      changed = true;
    }
    if (changed) this.publish();
  }
  wake(): void {
    this.retryDock();
    this.heal();
    // Another tab's decision is taken in at once (its card offers no second one), and one it settled is let go,
    // whatever the read throttle says. A write that dropped this page's own attempt is undone.
    if (this.importDa()) this.publish();
    this.reassertDa();
    if (this.suspended || this.clock.now() - this.wokeAt < WAKE_GAP_MS) return;
    this.wokeAt = this.clock.now();
    this.invalidateHistory(); this.historyLater();
    this.recon('wake');
  }
  private wokeAt = -Infinity;

  /** Only a mounted chat (or a focused Board tile) opts in. A stream, a lease or a subscriber alone can be a background reader. */
  showChat(onCleared?: () => void): () => void {
    const cleared = () => onCleared?.();
    // Coming back asks again: the agent may have been signed in, or another card saved, since. A read or a wake still out goes on, also
    // when the person leaves, so that a message waiting for it never passes a card.
    const arrive = () => {
      if (this.cardVisit?.state === 'done' || this.cardVisit?.state === 'failed') this.cardVisit = null;
      this.restoreCard();
    };
    const first = !this.chatViews.size;
    this.chatViews.add(cleared);
    const off = hostEnv().onVisibilityChange(() => { if (hostEnv().visible()) arrive(); });
    if (first) arrive(); else this.restoreCard();
    return () => {
      off();
      this.chatViews.delete(cleared);
    };
  }

  /** /state cannot name a saved approval until attach. The row is read once per arrival and per sleep, never on every state read. */
  private restoreCard(): void {
    const rec = this.rec;
    if (!rec?.s || !this.dormant || this.freshOwed || this.pend || this.phaseNow !== 'ready' || this.suspended || this.wLevel !== 'stream' ||
        !this.chatViews.size || !L.capOn(this.version, 'chat_card_status') || !hostEnv().visible() || !this.checkAlive()) return;
    const visit = this.cardVisit;
    if (!visit || (visit.retryAt !== undefined && this.clock.now() >= visit.retryAt)) {
      const check: CardVisit = { state: 'reading' };
      this.cardVisit = check;
      const retryAt = this.clock.now() + DORMANT_MS;
      check.read = this.withinReadLimit(settle(this.io.cardStatus(rec.s, rec.r)), { ok: false, e: null } as const).then(r => {
        delete check.read;
        if (this.cardVisit !== check || check.state !== 'reading') return;
        if (!r.ok || !r.b) {
          check.state = 'done';
          if (!r.ok) check.retryAt = retryAt;
          return;
        }
        check.status = r.b;
        check.state = 'ready';
        this.restoreCard();
      });
      return;
    }
    if (visit.state === 'ready') this.wakeCard(rec.s, visit);
  }

  /** The opening and a message after sign-in both need the gate's new identity from /state. */
  private wakeCard(sid: string, visit: CardVisit, then?: (answer: Woken) => void): void {
    visit.state = 'restoring';
    this.wakeNow(sid, answer => {
      if (answer === 'ok') {
        this.appliedTok = ++this.tokN; // A state read issued before attach cannot put the chat back to sleep.
        if (visit.status === 'waiting') this.owner.noteSleep();
        this.recon('card');
        if (visit.status === 'not_decided' && this.cardVisit === visit) for (const cleared of this.chatViews) cleared();
      } else if (this.cardVisit === visit && (this.dormant || answer === 'gone')) {
        visit.state = 'failed';
        if (answer === 'failed' || answer === 'gone' || answer === 'helperGates') this.set('ready', { band: { k: 'unreachable', chat: true } });
        else this.publish(); // A login refusal leaves Send available to sign the agent in.
      }
      then?.(answer);
    }, true);
    if (visit.status === 'waiting') this.publish();
  }

  // ---- the reconcile loop: the session's own state decides what the panel shows ----
  /** Reads GET /state (one in flight; a trigger meanwhile runs one more pass after it) and applies it: the gates it
   *  holds, the turn it runs, and the stream from its watermark. A failed or incomplete read is read
   *  again with backoff while the panel is open. */
  private recon(why: string): void {
    const rec = this.rec;
    if (this.suspended || this.phaseNow !== 'ready' || !rec || !rec.s) return;
    // A quiet `off` reads nothing: wakes, timers and continuations armed before it end here (the engine's own work lifts it: level()).
    if (this.autoOff()) return;
    this.rcWhy.add(why);
    if (this.rcBusy) { this.rcDirty = true; return; }
    if (this.rcTimer) { this.cancel(this.rcTimer); this.rcTimer = null; }
    this.rcBusy = true;
    const g = this.gen, sid = rec.s, ep = this.book.epoch, whys = [...this.rcWhy], issued = this.tokN;
    this.rcWhy.clear();
    void settle(this.leaseRead(rec, () => this.io.state(sid, rec.r))).then((r) => {
      if (g !== this.gen) return;
      this.rcBusy = false;
      if (!this.live(g) || this.rec?.s !== sid) return;
      const again = () => { if (this.rcDirty) { this.rcDirty = false; this.recon('again'); } };
      if (!r.ok) {
        if (L.isObj(r.e) && r.e.status === 404) {
          // A 404 read while anything sent is unsettled (a decision or a message) proves nothing either: a hidden session answers the
          // same as a deleted one, and calling the chat gone would end it for good. What was sent stays unknown and the read is tried
          // again with backoff.
          this.invalidateHistory();
          this.historyLater();
          this.set('ready', { band: { k: 'unreachable', chat: true } });
          this.retry('hidden');
          return again();
        }
        this.retry('failed');
        return again();
      }
      if (!this.applyState(r.b, ep, issued, whys.includes('quiet'))) { this.rcDirty = false; this.recon('epoch'); return; }
      again();
    });
  }
  /** Applies one /state snapshot (the reconcile loop's, or the one a turn resync read alongside its replay) to the
   *  gate book, the turn shown and the stream. `ep`: the book's epoch when the read began; `issued`: the order token
   *  when it went out; `quiet`: the watchdog asked (a stream behind it is reopened); `sync`: a resync's snapshot
   *  (the resync opens its own stream). False: the read began before the book moved to another incarnation (it may
   *  name one this page never saw), or before a newer snapshot or decision answer arrived (its content may be older
   *  though its watermark is not), so nothing is applied and the caller reads again. */
  private applyState(body: unknown, ep: number, issued: number, quiet: boolean, sync = false): boolean {
    if (ep !== this.book.epoch || issued < this.appliedTok) return false;
    const so = G.onState(this.book, body);
    if (so.stale) { this.retry('stale'); return true; }
    const b = body as Record<string, unknown>;
    if (!L.isObj(b) || !this.owner.merge({ kind: 'state', body: b, watermark: so.wm })) { this.retry('epoch'); return true; }
    this.stateTurn = L.isObj(body) && L.seg(body.current_turn_id) ? body.current_turn_id : null;
    this.book = so.book;
    // The book retains questions opened after a snapshot's watermark. That
    // snapshot cannot tell us how a command at the newer gate is delivered.
    const covered = this.book.list.every((x) => x.gate.kind !== 'question' || x.src !== 'event' ||
      (so.wm !== null && x.at !== null && so.wm >= x.at));
    const capability = covered && L.isObj(body) && body.session_id === this.rec?.s ? body.command_capability : undefined;
    this.delivery = capability === 'next_step' || capability === 'turn_end' ? capability : undefined;
    this.appliedTok = ++this.tokN;
    this.forgetAttempts(so.removed);
    if (!so.addressing) this.retireUnseen(issued);
    this.rcFail = 0;
    // Only an awake snapshot ends this sleep. An accepted attach alone must not start another wake.
    if (!so.dormant) this.cardVisit = null;
    else if (!this.dormant && this.cardVisit && this.cardVisit.state !== 'failed') {
      this.cardVisit.state = 'done';
      delete this.cardVisit.retryAt;
    }
    this.dormant = so.dormant;
    if (this.bandNow?.k === 'unreachable' && this.cardVisit?.state !== 'failed') this.bandNow = null;
    // The one read gate: an answer that arrives at a quiet `off` updates the gates it names and starts nothing (no adoption, receipt,
    // history, stream or next read).
    if (so.dormant && C.running(C.current(this.conv))) this.receipt();
    if (this.autoOff()) { if (so.dormant) this.closeStream(); this.publish(); return true; }
    this.pollLater();
    for (const id of this.owner.awaiting) if (!this.owner.receipts.has(id) && id !== this.stateTurn &&
        this.owner.identified.get(id)?.s.done) this.recoverReceipt(id);
    if (so.dormant) {
      this.closeStream();
      void this.settleDormantReview();
      if (this.rcTimer) this.cancel(this.rcTimer);
      this.rcTimer = this.later(() => { this.rcTimer = null; this.recon('dormant'); }, DORMANT_MS);
      this.historyLater(); // GET transcript reads a sleeping session without attaching
      this.restoreCard();
      this.publish();
      return true;
    }
    this.adoptCurrent(b);
    // /state reports timing, but turn_end also covers models that cannot
    // decline a question. Only Claude Code can use this path in the Hub.
    const rec = this.rec;
    if (this.delivery === 'turn_end' && this.claude === undefined && rec?.s && this.book.list.some((x) => x.gate.kind === 'question')) {
      const g = this.gen;
      this.claude = 'reading';
      void settle(this.io.claudeCode(rec.s, rec.r)).then((r) => {
        if (!this.live(g) || this.rec !== rec) return;
        this.claude = r.ok ? r.b === true : undefined;
        this.publish();
      });
    }
    // A silent stream: the session moved past what it delivered. It is opened again from this page's cursor.
    if (this.es && quiet && so.wm !== null && so.wm > this.book.seq) this.closeStream();
    // Judged before observe() asks for a stream again (a refused one answers later, through overBudget).
    if (!this.es && so.wm !== null && so.wm > this.owner.sequence && C.running(C.current(this.conv)) &&
        !C.current(this.conv)?.blind) this.markBlind();
    if (!sync && this.streamless()) {
      // No frames: a good read is the recovery (the reply is read back at the turn's end), and queued follow-ups are read back by
      // their command id (a commit frame never comes).
      if (this.conn.lost || this.conn.reconnecting) { this.markBlind(); this.conn = { lost: false, reconnecting: false }; }
      for (const u of Object.values(this.conv.users)) if (u.state === 'queued' && u.via === 'command' && u.commandId) this.checkCommand(u.id);
    }
    // A history still owed (its read failed or was superseded) is read again once nothing runs, one read at a time.
    if (!sync) this.historyLater();
    if (!sync) this.observe();
    // A stream kept open is watched again (a silent one that missed nothing yet may still go dead).
    if (this.es && !this.quietT) this.armQuiet();
    if (so.addressing) this.retry('addressing');
    this.publish();
    return true;
  }
  private retry(why: string): void {
    if (this.rcTimer || this.suspended || this.autoOff()) return;
    const ms = L.backoff(this.rcFail++);
    this.rcTimer = this.later(() => { this.rcTimer = null; this.recon(why); }, ms);
  }
  /** The turn the session runs now: shown when the panel shows none running (its frames went by unseen, so its
   *  reply is read from the history when it ends); a turn shown as running that the session no longer runs is
   *  read back by its receipt. No row is attributed to it and nothing is sent. */
  private adoptCurrent(b: Record<string, unknown>): void {
    const rec = this.rec as AskRecord;
    const cur = L.seg(b.current_turn_id) ? b.current_turn_id : null;
    const shown = C.current(this.conv);
    if (shown && C.running(shown) && shown.s.turnId && shown.s.turnId !== cur && (cur || b.state === 'idle')) { this.receipt(); return; }
    if (!cur || this.owner.receipts.has(cur) || C.running(shown) || this.conv.turns.some((x) => x.s.turnId === cur && !x.background)) return;
    this.markFirstRows();                                       // a first-message row stays one when the page learns this turn
    // (t, k2) is one pair: the session's state names a turn, not the key that made it, and it may be another tab's. A journaled
    // page records the turn only together with its key, from the durable record when that holds this very turn; otherwise it shows the
    // turn and records neither (the turn is settled through its own request entry, by Check, as the key is known there).
    if (this.jr) {
      const st = this.jr.j.firstState(this.jr.handle, rec.r, rec.k1, rec.k2);
      if (st.id === 'R7' && st.rec.t === cur) this.adoptRec(st);
    } else { rec.t = cur; rec.ph = 'working'; this.save(); }
    const retained = this.owner.identified.get(cur);
    this.conv = retained ? { ...this.conv, turns: [...this.conv.turns.filter(t => t !== retained), { ...retained, background: false }] }
      : C.addTurn(this.conv, { turnId: cur, now: this.clock.now() });
    this.invalidateHistory();
    this.conn.reconnecting = true;
    this.later(() => { if (!this.autoOff()) this.resync(false); }, 0);
  }
  /** The stream stays open while the panel is open and the session is live, whether or not a turn runs here: an
   *  approval of another tab's turn, or of a follow-up's new turn, arrives on it. */
  private observe(): void {
    if (this.suspended || this.phaseNow !== 'ready' || !this.rec?.s || this.dormant || this.es) return;
    // A turn adopted at the open is read whole first (its receipt decides what is shown of it, resync): a stream opened before
    // that would resume from the session's start and fill the turn with frames the transcript may already hold. The resync
    // opens the stream once it has decided; one is started here when none is out (the watch was off at the open).
    const t = C.current(this.conv);
    if (this.restoring && t && t.s.turnId === this.restoring && C.running(t)) { if (!this.syncing) this.resync(false); return; }
    this.openStream(this.obsCursor());
  }
  private obsCursor(): L.Cursor | null {
    // A state watermark need not cover missing output. Resume delivery from
    // the last actual frame before contact was lost.
    const lost = C.current(this.conv)?.blind;
    if (lost?.incarnation && lost.incarnation === this.owner.incarnation)
      return { incarnation: lost.incarnation, since: lost.since };
    const a = this.cursor(), b = G.cursorOf(this.book);
    if (!b) return a;
    if (!a || a.incarnation !== b.incarnation) return b;
    return a.since >= b.since ? a : b;
  }
  private armQuiet(): void {
    if (this.quietT) this.cancel(this.quietT);
    this.quietT = this.later(() => { this.quietT = null; if (this.es) this.recon('quiet'); }, QUIET_MS);
  }
  /** Gates that left the book: this page's decisions on them are over (applied, refused, or the gate ended). An
   *  answer still on its way stays: it says whose the decision was. */
  private forgetAttempts(gone: G.SGate[]): void {
    let dirty = false;
    for (const x of gone) {
      const a = this.attempts.get(x.key);
      if (!a || a.status === 'sending') continue;
      // With a journal a gate that merely left the snapshot proves nothing about an unknown decision.
      if (this.jr && a.status === 'unknown') continue;
      this.attempts.delete(x.key); this.settleRid(x.key, a.rid); dirty = true;
    }
    if (dirty) this.saveAttempts();
  }
  /** The stored record's decisions (da) and settlements (dg, dr), or null when this conversation has no stored record. */
  private storedDa(): { da: Record<string, string>; dg: string[]; dr: Record<string, string> } | null {
    const rec = this.rec;
    if (!rec || !rec.s) return null;
    const mine = C.convsFor(this.store.read(this.slot.account), this.slot.account, { p: rec.p, c: rec.c, r: rec.r }).find((x) => x.k1 === rec.k1);
    if (!mine) return null;
    // With a journal the decisions come from the request entries read now: an unreadable scan gives no record to conclude from.
    const seen = this.jr ? this.jr.j.attach(this.jr.handle, mine) : mine;
    return seen ? { da: seen.da ?? {}, dg: seen.dg ?? [], dr: seen.dr ?? {} } : null;
  }
  /** Decisions any tab sent on this conversation and nothing settled yet (the stored record's da): a card here
   *  offers no second one. Reconciles the attempts taken in earlier:
   *  - one a page refused definitely (dr names it for its gate) goes, and the card is answerable again;
   *  - one the store replaced with a newer attempt on that gate goes, and the newer one is taken in;
   *  - one whose gate a page saw end (dg names the gate) stays until a snapshot read after now settles it: this page's
   *    own view may still hold the gate, and the card must not offer a decision on a gate that is over. A gate in dg
   *    that this page still shows with no attempt is held the same way (an attempt with no request id);
   *  - one merely missing from da stays: a stale whole-record write may have dropped it, and its own tab stores it
   *    again.
   *  True when the page's attempts changed. */
  private restoreAttempt(key: string, rid: string, done = false): void {
    const e = this.scanSure()?.find(x => x.k === rid && x.g === key && x.r === this.rec?.r && x.s === this.rec?.s) ?? this.rec?.gateAttempts?.[rid];
    const kind = e?.kind === 'message' ? 'declined' : e?.kind === 'answer' ? 'answered' : 'once';
    this.attempts.set(key, { rid, kind, status: 'unknown', tool: '', text: '', own: false, tok: ++this.tokN,
      ...(e?.gn !== undefined ? { origin: { generation: e.gn, turn: e.turn ?? null, incarnation: e.inc ?? null } } : {}), ...(done ? { done } : {}) });
  }
  private importDa(): boolean {
    // An unreadable request store concludes nothing about an adopted decision.
    if (this.jr && !this.scanSure()) return false;
    const st = this.storedDa();
    if (!st) return false;
    const { da, dg, dr } = st;
    let changed = false, ended = false;
    for (const [k, a] of this.attempts) {
      if (a.own) continue;
      if (!a.done && (dr[k] === a.rid || (k in da && da[k] !== a.rid))) { this.attempts.delete(k); changed = true; }
      else if (!a.done && dg.includes(k)) { a.done = true; a.tok = ++this.tokN; ended = true; }
    }
    for (const [k, rid] of Object.entries(da)) {
      if (this.attempts.has(k) || this.goneRid.has(rid) || dr[k] === rid) continue;
      const done = dg.includes(k);
      this.restoreAttempt(k, rid, done);
      changed = true; ended ||= done;
    }
    for (const x of this.book.list) {
      if (!dg.includes(x.key) || this.attempts.has(x.key)) continue;
      this.attempts.set(x.key, { rid: '', status: 'unknown', kind: 'once', tool: '', text: '', own: false, tok: ++this.tokN, done: true });
      changed = true; ended = true;
    }
    if (ended) this.recon('decision');
    return changed;
  }
  /** Another tab's whole-record write that read the store before this page's claim landed (localStorage across
   *  processes is eventually consistent) dropped an attempt of this page: it is stored again. One a page settled
   *  (its gate in dg, or it in dr) is not: that page judged it over, and storing it again would answer its write with
   *  another. */
  private reassertDa(): void {
    const st = this.storedDa();
    if (!st) return;
    for (const [k, a] of this.attempts) if (a.own && !this.goneRid.has(a.rid) && !st.dg.includes(k) && st.dr[k] !== a.rid && !(k in st.da)) return this.saveAttempts();
  }

  /** A snapshot issued after an attempt became known here that holds no gate under its key: the gate is not parked,
   *  so the decision is over (applied or not). An answer still on its way stays (it says whose the decision was).
   *  This settles attempts restored from the store whose gates this page never saw (their frames left the replay). */
  private retireUnseen(issued: number): void {
    let dirty = false;
    for (const [k, a] of this.attempts) {
      if (a.status === 'sending' || a.tok > issued || this.book.list.some((x) => x.key === k)) continue;
      if (this.jr && a.status === 'unknown') continue;
      this.attempts.delete(k); this.settleRid(k, a.rid); dirty = true;
    }
    if (dirty) this.saveAttempts();
  }
  /** The journal holds K3_MAX unsettled decisions: no new one goes until one settles (none is ever dropped). */
  private journalFull(): boolean { return this.attempts.size >= L.K3_MAX; }
  private saveAttempts(): void { this.save(); }

  // ---- the store (references only) ----
  private slotKey() { return { p: this.slot.project, c: this.slot.computer, r: this.realm }; }
  /** Saves the chat record. Fire-and-forget: a caller that authorizes a send, removes evidence or settles a turn uses `saveKept` and
   *  waits for the answer (a pinned engine's store is the journal's view, whose write is a promise of "kept", never a bare true).
   *  `admit`: the key the turn this save names was admitted under, passed only by a caller holding that answer (records.ts put, kp). */
  private save(o: { front?: boolean; admit?: string } = {}): void { void this.saveKept(o); }
  /** Resolves true when the journal kept the record of this save (a create leaves only when it did); a store without a journal, when
   *  its write was kept. */
  private saveKept(o: { front?: boolean; admit?: string } = {}): Promise<boolean> {
    const rec = this.rec;
    if (!rec) return Promise.resolve(false);
    rec.at = this.clock.now();
    const cur = this.store.read(this.slot.account);
    // Another tab on this conversation may have stored follow-up keys this page has not seen: they are kept (a key
    // lost would lose its row), except the ones this page settled or dismissed.
    const mine = this.jr ? this.storedOf(rec) : C.convsFor(cur, this.slot.account, { p: rec.p, c: rec.c, r: rec.r }).find((x) => x.k1 === rec.k1);
    // The same chat stored under another create key (two tabs opened a session this browser had no record of and each minted
    // one): the stored identity is the chat's, and this page takes it.
    if (this.jr && mine && mine.k1 !== rec.k1 && rec.s && mine.s === rec.s) { this.invalidateHistory(); rec.k1 = mine.k1; this.ptr = null; }
    // Another tab dismissed this conversation's first message and dropped its record: a stale save never brings it
    // back (a stored record always knows its turn once one started, and only a new conversation saves to the front).
    if (!mine && !o.front && !rec.t && !this.pinSid) return Promise.resolve(false);
    // Another tab moved this conversation to another turn since this page last read or wrote it, and this page did
    // not move it: a late answer here (a failure, a phase) describes the older turn, so the stored pointer and the
    // phase and pending key that go with it stay.
    const p = this.ptr;
    let admit = o.admit;
    if (mine && p && p.k1 === rec.k1 && p.k2 === rec.k2 && p.t === rec.t && (mine.k2 !== rec.k2 || mine.t !== rec.t)) {
      // The stored pointer is adopted, not learned from an answer: it carries no admitted key.
      admit = undefined;
      rec.k2 = mine.k2; rec.t = mine.t; rec.ph = mine.ph;
      this.invalidateHistory();
      if (mine.w) rec.w = true; else delete rec.w;
      if (mine.wf) rec.wf = true; else delete rec.wf;
    }
    // The unsure mark (u) is the store's: this page changes it only by its own verdict on that same turn (uOp), so a
    // stale copy here never drops a mark another tab set, nor brings back one it cleared.
    // A verdict about another conversation or an older turn is obsolete: it goes.
    if (this.uOp && (this.uOp.k1 !== rec.k1 || this.uOp.t !== rec.t)) this.uOp = null;
    const op = this.uOp;
    const keptU = op ? (op.set ? op.t : undefined) : mine ? (mine.t === rec.t ? mine.u : undefined) : rec.u;
    if (keptU && keptU === rec.t) rec.u = keptU; else delete rec.u;
    const prev = rec.s ? mine : undefined;
    // Keys dismissed in any tab stay dismissed: their follow-up row, pending turn key (w) and live phase never return.
    const dk = [...(mine?.dk ?? []), ...(rec.dk ?? [])].filter((k, i, a) => a.indexOf(k) === i).slice(-L.K3_MAX);
    if (dk.length) rec.dk = dk;
    const na = [...(mine?.na ?? []), ...(rec.na ?? [])].filter((k, i, a) => a.indexOf(k) === i).slice(-L.K3_MAX);
    if (na.length) rec.na = na;
    if (dk.includes(rec.k2)) {
      delete rec.w;
      if (C.isLivePhase(rec.ph) && mine && !C.isLivePhase(mine.ph) && rec.t === mine.t) rec.ph = mine.ph;
    }
    const theirs = (prev?.k3 ?? []).filter((k) => !this.goneK3.has(k) && !dk.includes(k) && !rec.k3?.includes(k));
    const own = (rec.k3 ?? []).filter((k) => !dk.includes(k));
    // A turn key another tab sent (w) and no answer settled yet is never overwritten by this page's newer turn key:
    // it moves to kw, and its row stays until a page settles it or the person dismisses it.
    const kw = [...(mine?.kw ?? []), ...(rec.kw ?? [])];
    if (mine?.w && mine.k2 !== rec.k2) kw.push(mine.k2);
    const kwOut = kw.filter((k, i, a) => a.indexOf(k) === i && k !== rec.k2 && k !== rec.k1 && !this.goneKw.has(k) && !dk.includes(k)).slice(-L.JOURNAL_MAX);
    if (kwOut.length) rec.kw = kwOut; else delete rec.kw;
    // Which of them carried files (kwf) moves with them, from every copy: such a key never takes retyped text alone.
    const kwf = [...(mine?.kwf ?? []), ...(rec.kwf ?? []), ...(mine?.w && mine.wf && mine.k2 !== rec.k2 ? [mine.k2] : [])];
    const kwfOut = kwOut.filter((k) => kwf.includes(k));
    if (kwfOut.length) rec.kwf = kwfOut; else delete rec.kwf;
    let out: AskRecord = rec;
    if (theirs.length || own.length !== (rec.k3?.length ?? 0)) {
      const k3 = [...theirs, ...own].slice(-L.K3_MAX);
      const c3: Record<string, string> = {};
      for (const k of k3) { const id = rec.c3?.[k] ?? prev?.c3?.[k]; if (id) c3[k] = id; }
      out = { ...rec, k3, ...(Object.keys(c3).length ? { c3 } : {}) };
    }
    // Another tab's decisions not settled yet stay (a second tab never decides a gate the first one may have
    // answered), except the attempts this page settled (by request id: a newer attempt on that gate stays). This page
    // writes only its own attempts: the ones it took in stay as their tab left them (written from here, a stale copy
    // would bring back one its tab settled), and the record copy's da is never written back.
    const ownDa: Record<string, string> = {};
    for (const [k, a] of this.attempts) if (a.own) ownDa[k] = a.rid;
    const da = { ...(prev?.da ?? {}), ...ownDa };
    // The gates seen to end, which every page reads as evidence: the stored ones plus the ones this page saw.
    const dg = [...(prev?.dg ?? []), ...this.dgNew.filter((r, i, a) => !prev?.dg?.includes(r) && a.indexOf(r) === i)].slice(-L.SETTLED_MAX);
    if (dg.length) out = { ...out, dg }; else if (out.dg) { out = { ...out }; delete out.dg; }
    // Per gate, the latest definite refusal a page made (the gate stays answerable), cleared by the gate's end.
    const dr: Record<string, string> = { ...(prev?.dr ?? {}) };
    for (const [k, rid] of this.drOps) { delete dr[k]; if (rid) dr[k] = rid; }
    const drk = Object.keys(dr).slice(-L.SETTLED_MAX);
    if (drk.length) out = { ...out, dr: Object.fromEntries(drk.map((k) => [k, dr[k] as string])) }; else if (out.dr) { out = { ...out }; delete out.dr; }
    for (const [k, rid] of Object.entries(da)) if (this.goneRid.has(rid)) delete da[k];
    const dak = Object.keys(da).slice(-L.JOURNAL_MAX);
    if (dak.length || out.da) out = { ...out, ...(dak.length ? { da: Object.fromEntries(dak.map((k) => [k, da[k] as string])) } : {}) };
    if (!dak.length && out.da) { out = { ...out }; delete out.da; }
    // With a journal the record is state only: the request evidence (w, k3, kw, da) lives in per-key entries and is never written
    // into a record. The dock's engine mirrors its record into the journal (a pinned engine's store is the journal's view).
    const row = this.jr ? stripEvidence(out) : out;
    const putOpts = admit ? { admit } : undefined;
    let kept: Promise<boolean> = Promise.resolve(false);
    if (C.validPut(this.slot.account, row)) {
      const op = this.uOp;
      const w = this.storeOp({ k: 'put', rec: row, front: o.front }, putOpts);
      this.dgNew = []; this.drOps = [];
      // The unsure mark's op is settled when the write is kept: at once for a store that answers at once, when it resolves for one
      // that answers with a promise (the journal's view). A refused write leaves it for a later save.
      if (w instanceof Promise) { kept = w.then((v) => v !== false); void kept.then((k) => { if (k && this.uOp === op) this.uOp = null; }); }
      else { kept = Promise.resolve(w !== false); if (w !== false) this.uOp = null; }
      if (this.jr && !this.pinSid) kept = this.jr.j.put(this.jr.handle, row, putOpts).then((r) => r === 'ok');
    }
    this.ptr = { k1: rec.k1, k2: rec.k2, t: rec.t };
    return kept;
  }
  /** Drops the chat record from the journal and the old store; true when the journal kept the removal (a store without a journal: its write). */
  /** `keepJournal`: the dock's pointer goes but the journal's record stays (a first message claimed null in it: its other tab reads R6). */
  private dropRec(rec: AskRecord, keepJournal = false, acct?: string): Promise<boolean> {
    const jdrop = this.jr && !this.pinSid && !keepJournal ? this.jr.j.drop(this.jr.handle, rec.r, rec.s, rec.k1, acct) : Promise.resolve(true);
    const w = this.storeOp({ k: 'drop', p: rec.p, c: rec.c, r: rec.r, k1: rec.k1 });
    return Promise.all([jdrop, Promise.resolve(w)]).then(([a, b]) => a && b !== false);
  }
  /** THE door to the store for a dock save or removal: one per-key op. A store with `apply` takes it as is (and may answer
   *  later, 'recentFull' when the capacity rule refused it); a snapshot store gets the op applied to its own read. An invalid put sends
   *  nothing and answers false; a drop with nothing to drop answers kept. A dock put's answer is also recorded (dockOwed, retryDock). */
  private storeOp(op: C.DockOp, o: { admit?: string; retry?: boolean } = {}): boolean | void | Promise<boolean> {
    const acct = this.slot.account;
    const s = this.store;
    let sent: C.DockOp = op;
    if (op.k === 'put') {
      const rec = L.validRec(op.rec);
      if (!rec || !C.validAccount(acct)) return false;
      sent = { ...op, rec };
      this.lastDockRow = rec;
    }
    if (!s.apply) {
      const st = C.applyOp(s.read(acct), acct, sent);
      return st ? (o.admit ? s.write(acct, st, { admit: o.admit }) : s.write(acct, st)) : true;
    }
    const g = this.gen;
    const k1 = sent.k === 'put' ? sent.rec.k1 : null;
    const note = (a: C.DockAnswer): boolean => { if (k1 !== null) this.dockAnswered(k1, g, a, !!o.retry); return a === true; };
    let ans: C.DockAnswer | Promise<C.DockAnswer>;
    try { ans = s.apply(acct, sent); } catch { ans = false; }
    return ans instanceof Promise ? ans.then(note, () => note(false)) : note(ans);
  }
  /** The expression the snapshot's `recentFull` is: the capacity refusal of this conversation's dock save, in this generation. */
  private recentFullNow(): boolean { return !!this.dockOwed && this.dockOwed.full && this.dockOwed.gen === this.gen && this.dockOwed.k1 === this.rec?.k1; }
  /** A dock put's answer: kept clears what is owed for that conversation; 'recentFull' sets the sticky capacity flag;
   *  a plain refusal owes the save and leaves the flag as it was. A change of what the panel shows publishes; a kept retry refreshes a
   *  Recent list on screen. An answer of an older generation changes nothing. */
  private dockAnswered(k1: string, g: number, a: C.DockAnswer, retry: boolean): void {
    if (g !== this.gen || this.phaseNow === 'ended') return;
    const before = this.recentFullNow();
    if (a === true) { if (this.dockOwed?.k1 === k1) this.dockOwed = null; }
    else if (a === 'recentFull') this.dockOwed = { k1, gen: g, full: true };
    else if (!(this.dockOwed && this.dockOwed.k1 === k1 && this.dockOwed.gen === g)) this.dockOwed = { k1, gen: g, full: false };
    if (before !== this.recentFullNow()) this.publish();
    if (a === true) {
      if (retry && this.recentShown) this.loadRecent();
      try { this.onDockKept?.(); } catch { /* the registry's own */ }
    }
  }
  /** Sends the owed dock save of the current conversation once (never save(), the journal or the record's clock). Called by wake(), the
   *  registry after a Clear and after another engine's kept dock write: an engine with nothing owed does nothing. */
  retryDock(): void {
    const o = this.dockOwed, row = this.lastDockRow;
    if (!o || o.gen !== this.gen || this.rec?.k1 !== o.k1 || !row || row.k1 !== o.k1 || this.dockRetrying || this.phaseNow === 'ended') return;
    this.dockRetrying = true;
    void Promise.resolve(this.storeOp({ k: 'put', rec: row }, { retry: true })).then(() => { this.dockRetrying = false; }, () => { this.dockRetrying = false; });
  }
  /** Told by the registry: this engine's dock put was kept (the other engines of the account may retry what the room it freed allows). */
  onDockKept: (() => void) | null = null;
  /** The Recent popover is open on this engine (AskPanel's effect; cleared on unmount and on engine replacement). */
  setRecentShown(v: boolean): void { this.recentShown = v; }
  private key(route: 'create' | 'turn' | 'command' = 'turn'): string | null { return this.jr ? this.jr.j.mint(route) : L.newKey(this.clock.random(16)); }
  private requestId(route: 'confirm' | 'answer'): string | null { return this.jr ? this.jr.j.mint(route) : L.newRequestId(this.clock.random(12)); }
  /** The computer's handle names the journal's entries; one that is not well-formed sends nothing. */
  private journalReady(): boolean { return !this.jr || okHandle(this.jr.handle); }
  /** THE send door of a journaled engine: admit (the entry is written and read back) -> `onAdmit` -> post (the key's lock, one
   *  call with the ticket). Resolves with the reply when its verdict is settled or admitted; rejects NotSentErr (never left) or
   *  SentErr (left; the verdict is not a settlement). Cancelled by the engine's end/reset at any phase. `accepts` (a create): the
   *  engine's test of a 2xx body; one it does not accept is an unknown verdict, so it settles nothing; the literal 'refuse' (a reply that
   *  proves another binding) is settled as refused by the journal in one update: the chat record goes, nothing moves to that session. */
  private async sendJ(fields: Record<string, unknown>, call: (t: readonly Ticket[]) => Promise<unknown>, onAdmit?: () => void, accepts?: Accepts, out?: SendOut): Promise<unknown> {
    const jr = this.jr;
    if (!jr) return Promise.reject(new NotSentErr('invalid'));
    const rec = this.rec;
    // A first-time pin can answer a gate before it has ever sent a turn.
    // Give its settlements a durable address without inventing a dispatch.
    if (rec?.s && rec.k1 === this.unstoredPin && fields.sid === rec.s && fields.route !== 'turn' &&
        !jr.j.find(jr.handle, rec.r, rec.s)) {
      const g = this.gen;
      const result = await jr.j.put(jr.handle, rec, { pin: true });
      if (result !== 'ok' || !this.live(g) || rec !== this.rec || !jr.j.find(jr.handle, rec.r, rec.s)) throw new NotSentErr('invalid');
    }
    const tok = new SendToken();
    this.holds.add(tok);
    const done = () => { this.holds.delete(tok); };
    const a = jr.j.admit({ acct: this.slot.account, container: this.slot.computer, h: jr.handle, ...fields } as Op, tok);
    if ('kind' in a) { done(); return Promise.reject(new NotSentErr(a.why)); }
    try { onAdmit?.(); } catch { /* a listener never breaks the send */ }
    const box: { r: { ok: true; b: unknown } | { ok: false; e: unknown } | null } = { r: null };
    const go = (t: Ticket): Promise<unknown> => {
      let p: Promise<unknown>;
      try { p = Promise.resolve(call([t])); } catch (e) { p = Promise.reject(e); }
      return p.then((b) => { box.r = { ok: true, b }; return b; }, (e: unknown) => { box.r = { ok: false, e }; throw e; });
    };
    return jr.j.post(a, go, accepts).then((o) => {
      done();
      if (o.kind === 'notSent') throw new NotSentErr(o.why);
      const v = o.v, r = box.r;
      if (out) { out.v = v; out.settled = o.settled; if (o.late) out.late = o.late; }
      if (v.t === 'settled' || v.t === 'admitted') return r && r.ok ? r.b : v.body;
      throw new SentErr(v, r && !r.ok ? r.e : undefined);
    }, (e: unknown) => { done(); throw e; });
  }
  /** Whether the open thing a message names still counts: it may have been deleted since the message took it along. */
  private pageHolds(u: C.UserMsg): boolean { return aboutHolds(u.text, u.pageAt ?? 0); }
  /** Sign-in, session creation and journal admission can all wait: judged at the call that carries the words. */
  private postMessage(u: C.UserMsg, call: () => Promise<unknown>): Promise<unknown> {
    if (!this.pageHolds(u)) return Promise.reject(new NotSentErr('cancelled'));
    const g = this.gen, at = u.pageAt ?? 0;
    if (!aboutWaits(u.text, at)) return call();
    // Whether it was taken back is known in a moment: nothing leaves before. Until then New waits, and a chat that is left keeps the
    // message as not sent (reset); one that may have left earlier stays unknown.
    if (!this.maybe.has(u.id)) this.signing.add(u.id);
    return aboutSettled(u.text, at).then(() => {
      if (!this.live(g)) return Promise.reject(new NotSentErr('cancelled'));
      this.signing.delete(u.id);
      if (this.conv.users[u.id]?.key !== u.key) return Promise.reject(new NotSentErr('cancelled'));
      // The answer comes a step later: another wait may have begun since.
      return this.postMessage(u, call);
    });
  }
  /** Why a send that never left says so. */
  private notSentReason(e: NotSentErr, u?: C.UserMsg): string { return u && !this.pageHolds(u) ? 'ask.queuedNext.pageEnded' : e.why === 'full' ? 'ask.checkEarlier' : e.why === 'elsewhere' ? 'ask.chatElsewhere' : 'ask.notRemembered'; }
  /** The entries of the stored journal, or null when they cannot be read now (concludes nothing). */
  private scanSure(): readonly Entry[] | null {
    if (!this.jr) return null;
    const sc = this.jr.j.scan(this.jr.handle);
    return sc.s === 'ok' && sc.acct === currentAccount() ? sc.entries : null;
  }
  /** The next row's number. A new conversation counts from the start again, so what an earlier conversation's row of this number kept
   *  (a start's choices, its create key, its one repeat for the plan, the doubt whether it arrived) goes here, before the new row can
   *  read it. */
  private uid(): string {
    const n = String(++this.owner.ids), id = 'u' + n;
    this.rowOpts.delete(id); this.rowKey.delete(id); this.readied.delete(id); this.maybe.delete(id);
    return n;
  }

  // ---- open: computer, readiness, realm ----
  /** Starts (or restarts) the flow: the computer's state, the agent's readiness, the realm, then the stored conversation. */
  open(): void {
    // An ended engine never comes back (its context is gone, or a holder let it go): a new engine is made instead (registry).
    if (this.phaseNow === 'ended') return;
    const known = this.owner.sid;
    this.loaded = false;
    this.reset();
    this.conv = C.emptyConv();
    this.rec = null; this.rd = null; this.version = null; this.maybe.clear();
    this.freshSession();
    this.conn = { lost: false, reconnecting: false };
    this.startingNow = false;
    this.stoppedChecked = false;
    if (this.pinSid) this.realm = this.slot.realm;
    else if (!this.realm) this.realm = this.slot.realm;
    this.entered = null;
    this.enterFailed = false;
    const front = !this.pinSid && !known && this.realm &&
      C.convsFor(this.store.read(this.slot.account), this.slot.account, this.recentScope())[0];
    if (front && this.wide()) this.realm = front.r;
    const retained = this.pinSid ?? known ?? (front && front.s && !this.held?.(front.r, front.s) ? front.s : null);
    if (retained) this.bind(retained);
    this.set('checking', { blocked: null, band: null });
    // A listener may have ended the engine in that publish: no request is made for it.
    if ((this.phaseNow as Snapshot['phase']) === 'ended') return; // (the compiler narrowed the phase at the set() above)
    const g = this.gen;
    void settle(this.io.computer(this.slot.computer)).then((r) => {
      if (!this.live(g)) return;
      const row = r.ok && L.isObj(r.b) ? (L.isObj(r.b.data) ? r.b.data : r.b) : null;
      this.computerRealms = row && Array.isArray(row.realm_ids) ? (row.realm_ids as unknown[]).filter((x): x is string => typeof x === 'string') : null;
      const st = row ? String(row.status || '').toLowerCase() : 'running';
      if (st === 'stopped' || st === 'paused') return this.standsStopped(g, row);
      // On its way in core's words, as every page reads them: being made for the first time (copied and claimed too), or starting.
      if (computerBeingMade(st)) { this.startingWait(g, 'provisioning'); return; }
      if (computerState(st) === 'starting') { this.startingWait(g, 'starting'); return; }
      if (st === 'failed' || st === 'error') return this.block('ask.computerFailed', { act: 'none', tone: 'bad', agent: false });
      this.preflight(g, false);
    });
  }

  // A computer on its way up: its row is read again every 5 s (3 min for a start, 12 for a new computer), until it runs, or until its
  // row says that it won't: it failed, it is gone, or it stands stopped. `pressed`: the person pressed Start here, so the row may
  // still say stopped from before; that counts only once the row has said that the computer is on its way.
  private startingWait(g: number, k: 'starting' | 'provisioning', pressed = false): void {
    this.startingNow = k === 'starting';
    this.set('checking', { band: { k } });
    let n = 0, stopped = 0, onItsWay = !pressed, last: Record<string, unknown> | null = null;
    const max = k === 'starting' ? START_POLLS : START_POLLS * 4;
    const over = () => { this.startingNow = false; this.bandNow = null; };
    const again = () => this.later(() => {
      if (++n > max) {
        this.startingNow = false;
        if (stopped > 0) return this.standsStopped(g, last);
        this.set('checking', { band: { k: 'unreachable' } });
        return;
      }
      void settle(this.io.computer(this.slot.computer)).then((r) => {
        if (!this.live(g)) return;
        const row = r.ok && L.isObj(r.b) ? (L.isObj(r.b.data) ? r.b.data : r.b) : null;
        last = row;
        const st = row ? String(row.status || '').toLowerCase() : '';
        if (st === 'running') { over(); this.preflight(g, false); return; }
        if (st === 'failed' || st === 'error') { over(); return this.block('ask.computerFailed', { act: 'none', tone: 'bad', agent: false }); }
        const stands = computerDisplayState(st);
        if ((!r.ok && L.isObj(r.e) && (r.e.status === 404 || r.e.status === 410)) || stands === 'gone' || stands === 'reinstalled') { over(); return this.unreachable(false); }
        if (stands === 'starting') onItsWay = true;
        // Twice in a row: a restart passes through stopped too.
        stopped = computerState(st) === 'stopped' ? stopped + 1 : 0;
        // Its server ended meanwhile: nothing brings it up, so nothing is waited for.
        if (stopped > 0 && row && computerStanding(row) === 'expired') { over(); return this.standsStopped(g, row); }
        if (onItsWay && stopped > 1) { over(); return this.standsStopped(g, row); }
        again();
      });
    }, START_POLL_MS);
    again();
  }
  /** The computer is stopped: the band says so and offers Start (none where its server ended: nothing can start it), while its agent is
   *  asked once more. */
  private standsStopped(g: number, row: Record<string, unknown> | null): void {
    this.set('checking', { band: { k: 'stopped', ...(row && computerStanding(row) === 'expired' ? { expired: true as const } : {}) } });
    this.preflight(g, true);
  }

  /** Start the stopped computer (an unknown outcome reads the row back; never sent twice on its own). */
  startComputer(): void {
    if (this.startingNow || (this.bandNow?.k === 'stopped' && this.bandNow.expired)) return;
    const g = this.gen;
    this.startingNow = true;
    this.publish();
    void settle(this.io.start(this.slot.computer)).then((r) => {
      if (!this.live(g)) return;
      // Core's own refusal (this access key may not start it, say) has no status, but says that nothing was sent or nothing changed.
      if (!r.ok && (!lostAnswer(r.e) || (L.isObj(r.e) && (r.e.notSent === true || r.e.notApplied === true)))) {
        this.startingNow = false;
        // The stopped computer's check came back while this Start ran (and settled nothing then): the refusal is that check's
        // end too, so the engine settles ready with the refusal said. A check still out settles later (stoppedSettled keeps it).
        const checked = this.stoppedChecked;
        this.stoppedChecked = false;
        // Its server ended meanwhile: the band says that, and offers no Start.
        const band: Snapshot['band'] = codeOf(r.e) === 'COMPUTER_EXPIRED' ? { k: 'stopped', expired: true } : { k: 'stopped', refused: true };
        if (checked) this.set('ready', { band, blocked: null });
        else this.set(this.phaseNow, { band });
        return;
      }
      this.startingWait(g, 'starting', true);
    });
  }

  private preflight(g: number, stopped: boolean): void {
    const health = () => settle(this.io.health()).then((x) => {
      if (x.ok || !L.isObj(x.e) || (x.e.status !== 502 && x.e.status !== 503)) return x;
      return new Promise<Settled>((res) => this.later(() => { void settle(this.io.health()).then(res); }, WAKE_MS));
    });
    let since = signSeq;
    const reads: Promise<Settled[]> = health().then((x): Settled[] | Promise<Settled[]> => { since = signSeq; return x.ok ? Promise.all([x, settle(this.io.version()), settle(this.io.authStatus())]) : [x]; });
    let timedOut = false;
    this.stoppedChecked = false;
    const mine = ++this.preflights;
    const budget = this.later(() => { if (mine !== this.preflights) return; timedOut = true; this.unreachable(stopped); }, READ_MS);
    void reads.then((r) => {
      if (!this.live(g) || timedOut || mine !== this.preflights) return;
      this.cancel(budget);
      for (const x of r) {
        if (!x.ok) {
          if (stopped) return this.stoppedSettled();   // a stopped computer's agent does not answer: the band says why
          const v = L.readView(x.e);
          if (v.drop) return;
          if (v.key === 'ask.unreachable') return this.unreachable(false);
          return this.block(v.key as string, { act: v.key === 'ask.unsupported' ? 'agent' : 'retry', agent: v.key !== 'ask.accessRefused' });
        }
      }
      this.version = (r[1] as { b: unknown }).b;
      this.followUps = true;
      this.auto.cap = L.capOn(this.version, 'approval_policy');
      this.decideRealm(g, (r[2] as { b: unknown }).b, since);
    });
  }
  private unreachable(stopped: boolean): void {
    if (this.phaseNow === 'ready' && this.bandNow) return;
    if (stopped) return this.stoppedSettled();
    this.set('ready', { band: { k: 'unreachable' }, blocked: null });
  }
  /** A stopped computer's check is over (its agent did not answer, or not in time): the stopped band settles, the one shown
   *  now kept (a Start refused meanwhile still says so). A Start that runs, or a band another step set since, is left alone:
   *  a late check never turns "starting" or "couldn't start" back into a plain "stopped". */
  private stoppedSettled(): void {
    // A Start that runs settles it: up, by its own check; refused, by its refusal (which reads this).
    if (this.startingNow) { this.stoppedChecked = true; return; }
    if (this.bandNow && this.bandNow.k !== 'stopped') return;
    this.set('ready', { band: this.bandNow ?? { k: 'stopped' }, blocked: null });
  }

  private decideRealm(g: number, status: unknown, since: number): void {
    const rd = L.readiness(this.version, status, this.slot.account);
    this.rd = rd;
    this.rdBefore = null;
    this.liftSignHold(rd, since);
    if (rd.state === 'unsupported') return this.block('ask.unsupported', { act: 'agent' });
    if (rd.state === 'identity') return this.block('ask.identityUnknown');
    if (rd.state === 'otherAccount') return this.otherAccount(g, rd);
    const login = rd.state === 'login';
    const rr = this.ruleFor(rd, this.slot.realm);
    if (this.wide()) {
      this.noteNew(rr);
      const rec = this.pickUp();
      return rec ? this.enter(g, rec.r, () => this.proceed(g)) : this.newHere(g, true);
    }
    if ('choices' in rr) return this.block('ask.pickRealmTop', { act: 'none', agent: false });
    if ('error' in rr) return this.block(rr.error === 'PINNED' ? 'ask.pinned' : 'ask.realmNeeded', { act: 'none' });
    if (this.owner.sid && this.realm !== rr.realm) this.releaseConversation();
    this.realm = rr.realm;
    if (login) return this.proceed(g);
    this.canAct(g, (k) => { if (k === 'renew') this.rd = { state: 'login', renew: true, pinned: rd.pinned }; this.proceed(g); });
  }

  // ---- All realms at the top, a new chat in the computer's own realm (opts.ownRealm) ----
  // The panel then lists this computer's chats of every realm. `realm` is that of the chat open here, so what is read and sent for it
  // goes there; `newRealm` is where the next new chat is made, and says nothing about the open one.
  private readonly ownRealm: boolean;
  /** The person's pick, where the computer is in several realms. */
  private realmPick: string | null = null;
  /** Where a new chat is made; null: not known, and `newBlock` says why. */
  private newRealm: string | null = null;
  private newBlock: { key: string; o: Partial<Blocked> } = { key: 'ask.pickRealmTop', o: { act: 'none', agent: false } };
  /** The realm the agent was last found able to act in, since open(). */
  private entered: string | null = null;
  private enterFailed = false;
  private wide(): boolean { return this.ownRealm && !this.pinSid && this.slot.realm === 'all'; }
  /** The conversations Recent holds: the slot's, or under All realms those of every realm. */
  private recentScope(): { p: string; c: string; r: string | null } { return this.wide() ? { ...this.slotKey(), r: null } : this.slotKey(); }
  private ruleFor(rd: Extract<L.Readiness, { state: 'ready' | 'login' }>, selected: string): L.RealmPick {
    const login = rd.state === 'login';
    return L.realmFor({
      selected, pinned: rd.pinned, restricted: login ? false : rd.restricted, loginRealms: login ? null : rd.loginRealms,
      computerRealms: this.computerRealms, picked: this.realmPick, own: this.ownRealm,
    });
  }
  private noteNew(rr: L.RealmPick): void {
    this.newRealm = 'realm' in rr ? rr.realm : null;
    if ('choices' in rr) this.newBlock = { key: 'ask.pickRealmTop', o: { act: 'none', agent: false } };
    else if ('error' in rr) this.newBlock = this.computerRealms === null ? { key: 'ask.realmsUnread', o: { agent: false } } : { key: rr.error === 'PINNED' ? 'ask.pinned' : 'ask.realmNeeded', o: { act: 'none' } };
  }
  /** Goes to a realm: `then` once the agent can act there; else the panel says why, and New chat and Recent still work. */
  private enter(g: number, realm: string, then: () => void): void {
    if (this.owner.sid && this.realm !== realm) this.releaseConversation();
    this.realm = realm;
    const rd = this.rd, inside = (): void => { this.entered = realm; this.enterFailed = false; then(); };
    if (this.entered === realm || rd?.state === 'login') return inside();
    this.canAct(g, (k) => { if (k === 'renew') this.rd = { state: 'login', renew: true, pinned: rd?.state === 'ready' ? rd.pinned : null }; inside(); },
      () => { this.loaded = true; this.enterFailed = true; });
  }
  /** An empty new chat stands here, in its realm; where that is still to be chosen or not known, the panel says so. */
  private newHere(g: number, opening = false): void {
    this.loaded = true;
    const to = this.newRealm;
    if (this.owner.sid) this.releaseConversation();
    if (to === null) return this.block(this.newBlock.key, this.newBlock.o);
    const off = this.chatGone() || this.enterFailed || (opening && this.bandNow?.k !== 'stopped');
    const here = (): void => {
      // Another one picked while this one was being checked.
      if (this.newRealm !== to) return this.newHere(g);
      this.offEarly = false;
      this.set('ready', { blocked: null, ...(off ? { band: null } : {}) });
    };
    if (this.entered !== to) this.set('checking', { blocked: null });
    this.enter(g, to, here);
  }
  /** The realm the person's new chat goes to, where the computer is in several. It moves an empty new chat (what is typed stays); a chat
   *  that is open or on its way keeps its own. */
  pickRealm(realm: string, byStart = false): void {
    // A start on its way has a realm of its own: what the panel's line shows meanwhile does not move it.
    if (!byStart && this.pend?.realm && !this.pend.uid) return;
    const rd = this.rd;
    if (!this.wide() || this.realmPick === realm || !this.computerRealms?.includes(realm)) return;
    this.realmPick = realm;
    if (rd?.state !== 'ready' && rd?.state !== 'login') return;
    this.noteNew(this.ruleFor(rd, 'all'));
    if (!this.loaded || this.newRealm === null || this.hasConversation() || this.newWaits()) return;
    // Blocked for want of a realm (noteNew): there is one now.
    const asked = this.phaseNow === 'blocked' && ['ask.pickRealmTop', 'ask.realmNeeded', 'ask.pinned', 'ask.realmsUnread'].includes(this.blockedNow?.key ?? '');
    if (asked || (this.phaseNow === 'ready' && this.realm !== this.newRealm)) this.newHere(this.gen);
  }
  /** What the realm choice rests on: the realms the computer is in (null: not read), those its agent's login is limited to (null: none)
   *  and the one realm the agent itself is kept to (null: none). */
  get realmFacts(): { computer: readonly string[] | null; allowed: readonly string[] | null; pinned: string | null } {
    const rd = this.rd;
    return {
      computer: this.computerRealms, allowed: rd?.state === 'ready' && rd.restricted ? rd.loginRealms ?? [] : null,
      pinned: rd?.state === 'ready' || rd?.state === 'login' ? rd.pinned : null,
    };
  }

  // ---- the agent is signed in to another account ----
  // Whose computer this is: the platform's answer (core), read only when the replace could be offered (a capable agent, an
  // account session). Only "this account's" shows the action; core asks again before it makes a key, and the agent asks Hoody
  // itself before it replaces anything.
  private otherOwner: L.OwnerOf = 'unknown';
  private otherAccount(g: number, rd: Extract<L.Readiness, { state: 'otherAccount' }>): void {
    const st = this.io.signInState();
    const view = (owner: L.OwnerOf) => L.otherLoginView({ replace: rd.replace, rejected: rd.rejected, shared: st.shared, offered: st.offered, unsure: st.unsure, owner });
    this.otherOwner = 'unknown';
    if (!L.offersReplace(view('mine'))) return this.blockOther(view('unknown'));
    let timedOut = false;
    const budget = this.later(() => { timedOut = true; this.blockOther(view('unknown')); }, READ_MS);
    void settle(this.io.owner()).then((p) => {
      if (!this.live(g) || timedOut) return;
      this.cancel(budget);
      this.otherOwner = p.ok && (p.b === 'mine' || p.b === 'other') ? p.b : 'unknown';
      this.blockOther(view(this.otherOwner));
    });
  }
  private blockOther(view: L.OtherView, o: { busy?: boolean; why?: string; again?: boolean } = {}): void {
    this.block('ask.otherAccount', {
      act: view === 'unsure' || view === 'ownerUnread' ? 'retry' : 'agent',
      other: { view, mine: this.otherOwner === 'mine', busy: o.busy === true, ...(o.why ? { why: o.why } : {}), ...(o.again ? { again: true } : {}) },
    });
  }
  /** The press on "Sign the agent in to my account": one replace through core, then what it found. Nothing is sent unless the
   *  dock shows a view that offers it, and never a second one while one runs or after an unknown outcome (core holds it). */
  replaceLogin(): void {
    const b = this.blockedNow;
    if (this.phaseNow !== 'blocked' || !b?.other || b.other.busy) return;
    if (!(L.offersReplace(b.other.view) || (b.other.view === 'failed' && b.other.again === true))) return;
    if (this.rd?.state !== 'otherAccount' || !this.rd.replace) return;
    const g = this.gen;
    const was = b.other.view === 'failed' ? (this.rd.rejected ? 'dead' : 'maybe') : b.other.view;
    this.blockOther(was, { busy: true });
    // Core's call resolves, never rejects; a throw or rejection is a bug, read like a lost answer.
    void Promise.resolve().then(() => this.io.replaceLogin()).then((r) => r, () => ({ kind: 'unknown' }) as const).then((r) => {
      if (!this.live(g)) return;
      const v = L.replaceView(r);
      if ('reopen' in v) return this.open();
      if ('drop' in v) return this.blockOther(was);
      if (v.view === 'shared' || v.view === 'ownerUnread') this.otherOwner = v.view === 'shared' ? 'other' : 'unknown';
      this.blockOther(v.view, { why: v.why, again: v.again });
    });
  }

  // The realm read makes the agent resolve the realm's tokens, read-only; the status read after it says how
  // that went (the old canAct, decided from typed signals only).
  // `failed`: told when it ends any other way than done (refused, timed out, dropped); nothing was sent by it.
  private canAct(g: number, done: (k: 'ok' | 'renew') => void, failed?: () => void): void {
    // The realm asked about, whatever another pick makes of it meanwhile.
    const realm = this.realm;
    if (L.realmAuth(null, realm, null) === 'ok') return done('ok');
    let timedOut = false;
    const budget = this.later(() => { timedOut = true; this.unreachable(false); failed?.(); }, READ_MS);
    // The status read's place among sign-in holds, noted as it starts (after the probe).
    let since = signSeq;
    void settle(this.io.probe(realm)).then((p) => { since = signSeq; return settle(this.io.authStatus()).then((s) => [p, s] as const); }).then(([p, s]) => {
      if (!this.live(g) || timedOut) return;
      this.cancel(budget);
      const fail = (key: string | null, o: Partial<Blocked> = {}) => { if (key) this.block(key, o); failed?.(); };
      // A ready status proves the sign-in whatever the probe says: the hold goes before a probe fault stops the check.
      if (s.ok) this.liftSignHold(L.readiness(this.version, s.b, this.slot.account), since);
      if (L.probeFault(p)) { const v = L.readView((p as { e: unknown }).e); return fail(v.drop ? null : (v.key as string)); }
      if (!s.ok) { const v = L.readView(s.e); return fail(v.drop ? null : (v.key as string)); }
      const rd = L.readiness(this.version, s.b, this.slot.account);
      if (rd.state === 'otherAccount') return fail('ask.otherAccount', { act: 'agent' });
      if (rd.state === 'login') return done('renew');
      if (rd.state !== 'ready' || this.rd?.state !== 'ready' || rd.owner !== this.rd.owner) return fail('ask.identityUnknown');
      const k = L.realmAuth(s.b, realm, p);
      if (k === 'update') return fail('ask.unsupported', { act: 'agent' });
      if (k === 'read') { const v = L.readView((p as { e?: unknown }).e); return fail(v.drop ? null : (v.key as string)); }
      done(k);
    });
  }

  /** The stored conversation this engine opens with: the one picked while it loaded, else the front one; null: an empty one. */
  private pickUp(): AskRecord | null {
    const convs = C.convsFor(this.store.read(this.slot.account), this.slot.account, this.recentScope());
    const w = this.want && convs.find((r) => r.k1 === this.want?.k1);
    if (w && !(w.s && this.held?.(w.r, w.s))) return w;
    // Under All realms the last one of a realm this agent can be used in (one whose realms were not read may be).
    const rd = this.rd;
    const may = (r: AskRecord): boolean => {
      if (!this.wide() || (rd?.state !== 'ready' && rd?.state !== 'login')) return true;
      const x = this.ruleFor(rd, r.r);
      return 'realm' in x || ('error' in x && x.error === 'UNKNOWN');
    };
    // The front record may be a conversation another engine holds now (handed to its reference), or a start without a session that the
    // person stopped tracking: this engine starts blank. The stopped one stays in Recent, where a pick opens it with its Check.
    const rec = convs.find(may);
    return rec && !(rec.s ? this.held?.(rec.r, rec.s) : this.stoppedCreate(rec.k1)) ? rec : null;
  }
  /** Ready: the slot's current conversation is picked up where it is, else an empty one. */
  private proceed(g: number): void {
    this.loaded = true;
    const convs = C.convsFor(this.store.read(this.slot.account), this.slot.account, this.slotKey());
    if (this.pinSid) {
      const sid = this.pinSid;
      // By session id alone within convs: slotKey() carries the realm decided above (decideRealm) and convsFor keeps only records
      // of that project, computer and realm, so the same session id in another realm is never this chat's record.
      const mine = convs.find((r) => r.s === sid);
      if (mine) return this.reopen(g, mine);
      // Not stored here: the session is read from the agent with a record of its own; it is stored by its first save. Its create key
      // is the chat's own (L.pinKey), the same in every tab and after a reload, so the entries of a send made from it stay reachable.
      const k1 = L.pinKey(this.slot.account, this.slot.computer, this.realm, sid);
      // A send made from it before (an earlier page life, or another tab) whose answer was lost is still journaled under that key:
      // the newest such turn entry is the record's own waiting turn (w), so it opens as that turn's unknown outcome, which Check
      // status reads by its key, never as another tab's row. Without one, a fresh turn key.
      const ent = k1 ? (this.scanSure() ?? []).filter((e) => e.kind === 'turn' && e.r === this.realm && e.s === sid && e.c === k1).sort((a, b) => b.at - a.at)[0] : undefined;
      const k2 = ent?.k ?? this.key('turn');
      // A pinned chat this page cannot track (no keys can be made): it says so, never an empty idle chat.
      if (!k1 || !k2) return this.block('ask.cantOpenHere', { act: 'retry', agent: false });
      this.unstoredPin = k1;
      return this.reopen(g, {
        p: this.slot.project, c: this.slot.computer, r: this.realm, s: sid, t: null, k1, k2, rc: 'custom', n: null, at: this.clock.now(), i: null, q: 0, ph: 'completed', l: 'en',
        ...(ent ? { w: true as const, ...(ent.f ? { wf: true as const } : {}) } : {}),
      });
    }
    // The person picked a conversation while this engine loaded: it opens, unless another engine holds it now or it is gone (then the
    // front record decides, as without a pick).
    const rec = this.pickUp();
    this.want = null;
    // Under All realms another chat may have been picked meanwhile, of another realm: that one is gone to first.
    if (rec) return this.wide() && this.entered !== rec.r ? this.enter(g, rec.r, () => this.reopen(g, rec)) : this.reopen(g, rec);
    if (this.wide()) return this.newHere(g, true);
    this.offEarly = false;   // no stored chat: an Off pressed meanwhile is the new conversation's wish (wantAuto)
    if (this.owner.sid) this.releaseConversation();
    this.set('ready', { blocked: null, band: this.bandNow && this.bandNow.k === 'stopped' ? this.bandNow : null });
  }

  // ---- reopening a stored conversation ----
  // `listed`: the pending turn key (w) was read BY KEY and said so ('hit': the turn it admitted; 'none': nothing under it, which proves
  // nothing; 'failed': not read).
  private reopen(g: number, rec0: AskRecord, listed?: 'hit' | 'none' | 'failed'): void {
    // With a journal the request evidence (w, k3, kw, da) is what its entries hold, joined to the record.
    const rec = this.jr ? this.jr.j.attach(this.jr.handle, rec0) ?? stripEvidence(rec0) : rec0;
    // A conversation that already exists is never switched On for the person: only a new one starts with the default. One that runs On
    // is read as On and stays On (onStays).
    this.wantAuto = this.onStays = false;
    // The same engine opened again still shows this chat's last answer (open() keeps it); any other chat's is gone.
    this.modeSeen = rec.s && this.autoSid === rec.s ? this.auto.on : null;
    this.rec = { ...rec };
    if (this.offEarly) { this.offEarly = false; this.owe(); }
    this.ptr = { k1: rec.k1, k2: rec.k2, t: rec.t };
    if (rec.s) this.bind(rec.s);
    else if (this.owner.sid) this.releaseConversation();
    // Decisions this page (or another tab) sent whose outcome is not known: their cards offer no second one. They stay
    // the store's: this page writes only its own attempts.
    for (const [k, rid] of Object.entries(rec.da ?? {})) if (!this.attempts.has(k)) this.restoreAttempt(k, rid);
    this.set('checking', { blocked: null });
    if (!rec.s) {
      // The create may have made a session: its text is gone (never stored), so Check status repeats the
      // create with the same key and stored body and then reads the session's turns.
      this.conv = C.addUser(this.conv, this.lostUser(rec.k2, 'create'));
      return this.set('ready', {});
    }
    if (rec.w && !listed) {
      // A turn key whose answer never came (w): the agent is asked what it holds under THAT key. A turn it admitted under it is the
      // record's turn. Nothing under it proves nothing (the request may still be on its way): the row waits for Check status or the
      // retyped text (under the same key). The agent's newest turn is never taken for it (it may be another tab's, a follow-up's or
      // another client's), and a page that cannot read by key adopts nothing.
      const held = this.rec, k2 = rec.k2;
      void this.keyedTurn(rec).then((t0) => {
        if (!this.live(g)) return;
        // The record or its key moved between the read and this callback (a queued heal, a stored pair adopted): the answer is about another key,
        // and the obsolete `rec` is never installed again. The conversation opens again from the record it holds now.
        if (t0.k === 'stale' || this.rec !== held || held?.k2 !== k2) return this.rec ? this.reopen(g, this.rec) : undefined;
        if (t0.k === 'bad') return this.reopen(g, rec, 'failed');
        if (t0.k === 'miss') return this.reopen(g, rec, 'none');
        this.reopen(g, rec, 'hit');
      });
      return;
    }
    const pending = !!rec.w;
    const live = !pending && C.isLivePhase(rec.ph);
    const store = this.owner;
    this.invalidateHistory();
    const stamp = this.issue(rec);
    void this.readHistory(store, stamp, rec.s, rec.r, g).then(t => {
      if (!this.live(g) || store !== this.owner || !store.current(stamp)) return;
      const stored = this.storedOf(rec);
      if (pointer(this.rec) !== pointer(rec)) return this.reopen(g, stored ?? this.rec ?? rec);
      const ok = t.ok && this.install(stamp, rec, t.b);
      if (!ok) {
        if (this.pinSid && !this.said && !store.view.saved && !store.view.rewritePending && !store.view.turns.length &&
            !store.view.loose.length && !rec.w && !rec.t && !rec.k3?.length && !rec.kw?.length &&
            !this.attempts.size && !t.ok && L.isObj(t.e) && t.e.status === 404) return this.block('ask.goneOrUnreachable');
        // A 404 of the saved history alone is never "can't reach": it may not be written yet (a chat's first answer still runs), or the
        // agent finds it again only with the next saved turn (after its first sign-in). It is read again; a chat that is really gone
        // is told by the session's own /state read below.
        if (t.ok || !L.isObj(t.e) || t.e.status !== 404) this.bandNow = { k: 'unreachable' };
        this.retryHistory(store);
      }
      if (!this.autoOff()) this.readLedger(t.ok && L.isObj(t.b) && t.b.live === false);
      if (pending && rec.t) this.recoverReceipt(rec.t);
      let conv = this.conv;
      // Follow-ups not settled when the page went (k3: an answer lost, or queued and not read yet): their text is
      // gone, their keys are not; each shows as its own row, never bound to new typing (two text-less rows cannot
      // be told apart). A row with a command id is read back by it; one without is dismissed by the person.
      const settled = (key: string) => {
        const attempt = store.attempts.get(key);
        return attempt?.state === 'sent' && !!attempt.turnId;
      };
      for (const k of rec.k3 ?? []) if (!settled(k) && !Object.values(conv.users).some(u => u.key === k)) conv = C.addUser(conv, this.restoredCommand(k, rec));
      // The same for a turn key no turn in the list answers.
      let owed: string | null = null;
      if (pending && !settled(rec.k2)) {
        const previous = Object.values(conv.users).find(u => u.key === rec.k2);
        const lost = { ...(previous ?? this.lostUser(rec.k2, 'turn')), reason: listed === 'failed' ? 'ask.checkFailed' : '' };
        if (!previous) conv = C.addUser(conv, lost);
        // The agent holds a turn under this key: the row is read by that key through the journal, the one consumer that settles the
        // entry, moves the record's (turn, key) pair and shows the turn (Check status, by itself).
        if (listed === 'hit') owed = lost.id;
      }
      // Turn keys a newer one replaced before they settled (another tab): no read can tie a turn to them, so each
      // stays a row the person dismisses.
      for (const k of rec.kw ?? []) if (!settled(k) && !Object.values(conv.users).some(u => u.key === k)) conv = C.addUser(conv, { ...this.lostUser(k, 'turn'), reason: 'ask.otherTab' });
      store.merge({ kind: 'local', value: conv });
      if ((live || rec.ph === 'interrupted') && rec.t) {
        const tid = rec.t;
        if (rec.ph === 'interrupted') {
          this.recoverReceipt(tid);
        } else if (!store.receipts.has(tid)) {
          if (!store.identified.has(tid)) {
            const next = C.addTurn(this.conv, { turnId: tid, now: this.clock.now() });
            const cur = C.current(next)!;
            cur.startedAt = null;
            cur.s.provisional = true;
            store.merge({ kind: 'local', value: next });
          }
          this.restoring = tid;
          this.conn.reconnecting = true;
          this.set('ready', {});
          this.readAuto();
          this.checkRestored();
          this.resync(false);
          this.recon('open');
          return;
        }
      }
      if (live && !rec.t) {
        this.checkRestored();
        return this.adoptTurn(g);
      }
      this.set('ready', {});
      this.readAuto();
      this.checkRestored();
      this.reconcileEntries(rec);
      this.recon('open');
      if (owed) this.check(owed);
    });
  }
  /** Restored follow-up rows with a command id are read back at once: one the agent already settled goes. */
  private checkRestored(): void {
    for (const u of Object.values(this.conv.users)) if (u.via === 'command' && !u.text && (u.commandId || u.skipQuestion) && u.state === 'unknown') this.checkCommand(u.id);
  }
  private restoredCommand(k: string, rec: AskRecord): C.UserMsg {
    const e = this.scanSure()?.find(x => x.k === k && x.r === rec.r && x.s === rec.s) ?? rec.gateAttempts?.[k];
    return { ...this.lostUser(k, 'command'), commandId: rec.c3?.[k] ?? e?.ci ?? null,
      ...(e?.kind === 'message' && e.g && e.gn !== undefined ? { skipQuestion: { id: e.g, generation: e.gn }, ...(e.explicit ? { decline: true as const } : {}) } : {}) };
  }
  private lostUser(key: string, via: C.Via): C.UserMsg {
    const id = 'u' + this.uid();
    this.maybe.add(id);
    const u: C.UserMsg = { id, text: '', at: this.clock.now(), key, via, state: 'unknown', turnId: null, commandId: null, reason: '' };
    // Its turn request carried files a reload did not keep: retyped text alone must never go under its key. (A first
    // message whose create went unanswered sent no turn yet, so its key carried nothing.)
    if (via === 'turn' && ((this.rec?.wf && key === this.rec.k2) || this.rec?.kwf?.includes(key))) u.lostFiles = true;
    return u;
  }
  /** The turn the stored key k2 admitted, read BY KEY through the journal (a repeatable read that settles, retires and stores nothing). A page without a
   *  journal cannot classify a read by key: it adopts nothing (`miss`, the row stays). */
  private keyedTurn(rec: AskRecord): Promise<KeyedTurn> {
    const jr = this.jr;
    if (!jr) return Promise.resolve({ k: 'miss' });
    if (!rec.s) return Promise.resolve({ k: 'bad' });
    const held = this.rec, k2 = rec.k2;
    return jr.j.peekTurn(this.io, jr.handle, rec.s, rec.r, k2).then((v): KeyedTurn => {
      if (this.rec !== held || held?.k2 !== k2) return { k: 'stale' };
      const id = v.t === 'settled' && L.isObj(v.body) && L.seg(v.body.turn_id) ? v.body.turn_id : null;
      if (id) return { k: 'hit', id, state: L.isObj(v.body) && typeof v.body.state === 'string' ? v.body.state : '' };
      return (v.t === 'unknown' && v.why === 'miss') || v.t === 'notAdmitted' ? { k: 'miss' } : { k: 'bad' };
    }, (): KeyedTurn => ({ k: 'bad' }));
  }
  /** The agent says, by the stored turn key (never by its turn list), whether that key started a turn. `row`: the text-less "may have
   *  gone through" row a failed read left (Check status reads again). */
  private adoptTurn(g: number, row?: string): void {
    const rec = this.rec as AskRecord;
    // The row is busy while the key is read; every end of the read puts it back to what it was (unknown, with its reason) unless the
    // read settles it. A row of ANOTHER key than the record's is never the one this hit is about.
    const was = row ? this.conv.users[row] : undefined;
    const back = (reason?: string) => { if (row && this.conv.users[row]) this.conv = C.patchUser(this.conv, row, { state: 'unknown', reason: reason ?? was?.reason ?? '' }); };
    if (row) { this.conv = C.patchUser(this.conv, row, { state: 'sending', reason: '' }); this.publish(); }
    // An opening or recovery that ends here reads this session's mode too, for the chip (a read never turns On here).
    if (this.autoSid !== rec.s) this.readAuto();
    const held = this.rec, k2 = rec.k2;                          // the identity the read is about, kept to the end
    const moved = () => this.rec !== held || held?.k2 !== k2;
    // An opening names no row, and the conversation outlives it: the key may have its row here already, the message itself or the
    // text-less one an earlier opening left ("Try again" opens once more). That one is used, never a second one beside it.
    const standing = () => Object.values(this.conv.users).find((u) => u.key === k2);
    const say = (reason: string) => {
      const u = standing();
      if (!u) this.conv = C.addUser(this.conv, { ...this.lostUser(k2, 'turn'), reason });
      else if (u.state === 'unknown') this.conv = C.patchUser(this.conv, u.id, { reason });
    };
    void this.keyedTurn(rec).then((t0) => {
      if (!this.live(g)) return;
      // The record or its key moved while the read was out, or between the read's check and this callback: the answer is about another
      // key. Nothing is adopted; the row stays unresolved.
      if (t0.k === 'stale' || moved()) { back(); return this.publish(); }
      if (t0.k === 'bad') {
        // A read that failed answers nothing: the stored phase stays, and a row says the check did not work.
        if (row) back('ask.checkFailed');
        else say('ask.checkFailed');
        this.set('ready', {});
        return this.recon('open');
      }
      // No turn under the key: the message has not started. The row stays (typed again it goes under the same key,
      // or the person dismisses it); the conversation is never called completed for it.
      if (t0.k === 'miss') {
        // With a journal a turn key is in flight only while its ENTRY is (rec.w joins it): a chat whose phase says "sending" but holds no
        // entry has nothing to recover (the key was fenced or never left), so it shows no row, whatever the stored phase says. The
        // text-less row a failed read left before (above) goes with that answer.
        const left = standing();
        if (row) back('ask.notStarted');
        else if (!this.jr || rec.w) say('ask.notStarted');
        else if (left && left.state === 'unknown' && !left.text) this.removeRow(left.id);
        this.set('ready', {});
        return this.recon('open');
      }
      const adopt = () => {
        // Only the turn this key admitted is adopted; the text-less row that stood for it goes (an earlier opening's too), a row of
        // another key stays unresolved.
        const left = standing();
        const stood = row ?? (left?.state === 'unknown' ? left.id : undefined);
        if (stood && this.conv.users[stood]?.key === rec.k2) {
          this.conv = C.patchUser(this.conv, stood, { state: 'sent', turnId: t0.id });
          this.removeRow(stood);
        }
        else back();
        const tid = t0.id;
        const end = this.owner.receipts.get(tid);
        if (end) {
          rec.t = tid; rec.ph = end.state; this.save();
          this.set('ready', {});
          this.invalidateHistory(); this.historyLater();
          return;
        }
        rec.t = tid; rec.ph = 'working'; this.save();
        this.conv = C.addTurn(this.conv, { turnId: tid, now: this.clock.now() });
        // Admitted before the transcript above was read: it may be in it already, as a record's turn may (adopted). That read
        // was not cut at the last boundary, so what it holds of the turn is read again when the turn ends.
        this.restoring = tid;
        this.conn.reconnecting = true;
        this.set('ready', {});
        this.resync(false);
        this.recon('open');
      };
      // The key's ENTRY is still stored (its request is proven by this hit): the journal settles it by that key, the one consumer that removes
      // an entry on proof. Adoption alone would leave a proven request pending. The journal's answer decides nothing more here: the hit did.
      if (rec.w && this.jr) {
        void this.jr.j.check(this.io, this.jr.handle, k2).then((c) => c, () => null).then((c) => {
          if (!this.live(g) || moved()) { back(); return this.publish(); }
          // Adopt only after the journal PROVED the request and settled its entry (or holds the settlement owed). A failed or unknown check
          // leaves the entry, the pending key and the row as they were: nothing is called done that is not.
          if (!c || c.v.t !== 'settled' || (c.settled !== 'done' && c.settled !== 'owed')) { back('ask.checkFailed'); this.set('ready', {}); return this.recon('open'); }
          delete rec.w; delete rec.wf;
          adopt();
        });
        return;
      }
      adopt();
    });
  }

  // ---- sending ----
  /** Whether Send can work now (the conversation is ready and the computer and its agent are up). */
  canSend(): boolean {
    const k = this.bandNow?.k;
    // A new turn could end the saved approval before its new identity has even been read.
    if (this.cardVisit?.state === 'restoring' && this.cardVisit.status === 'waiting') return false;
    // A helper's card holds no message back: the agent takes the main chat's next turn beside it.
    if (this.owner.deleted || this.conv.unnamedBusy || ((this.owner.busy || this.book.list.some((x) => !x.helper)) && this.messageRoute() === 'turn') || !this.journalReady() || (this.pinSid && !this.rec?.s)) return false;
    return this.phaseNow === 'ready' && k !== 'stopped' && k !== 'starting' && k !== 'unreachable' && k !== 'provisioning';
  }
  private skipCard(seen?: C.UserMsg['skipQuestion'], mine?: string): G.SGate | null {
    // Never a helper's question: a message goes to the main agent, which did not ask it.
    if (this.freshOwed || !this.followUps || this.dormant || this.book.list.length !== 1 || this.book.list[0]!.helper) return null;
    if (!L.capOn(this.version, 'decline_gate_id') || noScopedDecline.get(this.jr?.j ?? this)?.has(this.slot.computer)) return null;
    if (this.delivery !== 'next_step' && !(this.delivery === 'turn_end' && this.claude === true)) return null;
    return this.cardFor('question', seen, mine);
  }
  private messageRoute(): C.Via {
    if (this.freshOwed) return 'create';
    // A lead gate can arrive before /state names the running turn.
    return this.followUps && this.book.list.some((x) => !x.helper) ? 'command' : C.routeFor(this.conv);
  }
  /** Why a send with "Auto-approve this reply" cannot go now (a strings key), or null. It goes only as a fresh turn on the open
   *  chat with a journal, so its key and its policy are born together and nothing ever asks that key again without it: never as
   *  the first message (create), a follow-up while a turn runs, or the journal-less retype of a lost key. */
  autoTurnBlock(): string | null {
    if (!this.jr) return 'ask.autoTurnUnavailable';
    if (this.messageRoute() !== 'turn') return 'ask.autoTurnLater';
    return null;
  }
  /** Sends a typed message (Enter). Returns false when nothing was sent (not ready, a send still unsettled, or held
   *  as a possible duplicate of a waiting follow-up: `anyway` is the person's Send anyway). `policy`: the person picked
   *  "Auto-approve this reply" for this one message (never kept for the next). */
  send(text: string, anyway = false, carry?: Carry, policy?: 'auto_approve', decline?: C.UserMsg['skipQuestion']): boolean {
    if (!this.canSend()) return false;
    if (policy && this.autoTurnBlock()) return false;
    // A message in place of an answer lets the agent move on. A decline from a card
    // belongs only to that question, and never consumes the composer's draft files.
    const question = this.skipCard(decline)?.gate;
    const pageAt = aboutIds(text).length ? aboutTime() : undefined;
    const via = this.messageRoute();
    if (decline && !question) return false;
    if (decline) carry = {};
    // Images ride a turn only (a follow-up carries text), and the message with its files must fit (attach.ts).
    if (this.attBlock(text, carry, via)) return false;
    // A page's prefill owes a new conversation: it is made first, never the open one appended to.
    // Under All realms that one may first have to go to its realm, or ask for it.
    if (this.freshOwed) { if (this.unsettled() || !this.loaded) return false; this.freshNow(); if (!this.canSend()) return false; }
    // Only a lost first message or turn takes the retyped text (one of each at most); unsettled follow-ups never do.
    // With a journal nothing is ever asked again under a key that may have left: the retyped text goes as a new message.
    const lost = this.jr || question ? undefined : this.conv.loose.map((id) => this.conv.users[id]).find((x) => x && x.state === 'unknown' && !x.text && x.via !== 'command' && !x.lostFiles);
    if (lost) {
      // A first message or turn a reload lost: the retyped text goes under its key, so it can never run twice (the
      // agent answers the stored receipt, or idempotency_key_reused when the earlier text differed: keyTaken).
      if (L.checkText(text)) return false;
      this.conv = C.patchUser(this.conv, lost.id, { text, pageAt, at: this.clock.now(), state: 'sending', reason: '' });
      this.publish();
      if (lost.via === 'create' && !this.rec?.s) this.postCreate(lost.id);
      else this.turnOut(lost.id);
      return true;
    }
    if (L.checkText(text) || !C.canSendMore(this.conv)) return false;
    // The same text as a follow-up still waiting, or a waiting follow-up a reload left without its text: ask before a
    // second copy goes (the person may think the first one was lost).
    const waiting = Object.values(this.conv.users).filter((x) => x.via === 'command' && (x.state === 'queued' || x.state === 'unknown' || x.state === 'sending'));
    // The words alone: what is open or selected beside them may have changed since.
    const words = askOwnWords(text);
    const same = waiting.some((x) => askOwnWords(x.text) === words);
    const blind = waiting.filter((x) => !x.text && !this.dupSeen.has(x.id));
    if (!decline && !anyway && (same || blind.length)) {
      this.dupNow = { text, earlier: !same };
      this.publish();
      return false;
    }
    if (anyway) for (const x of blind) this.dupSeen.add(x.id);
    if (!decline) this.dupNow = null;
    if (via === 'command' && !this.followUps) return false;
    const key = this.key(via === 'command' ? 'command' : 'turn');
    if (!key) return false;
    if (policy && via !== 'turn') return false;
    const u: C.UserMsg = { id: 'u' + this.uid(), text, ...(pageAt === undefined ? {} : { pageAt }), at: this.clock.now(), key, via, state: 'sending', turnId: null, commandId: null, reason: '', ...(carry ? carried(carry) : this.takeAtt()), ...(policy ? { auto: true as const } : {}) };
    if (question) u.skipQuestion = { id: question.id, generation: question.generation };
    if (decline) u.decline = true;
    if (via === 'create' && this.nextOpts) u.ownChoices = true;
    if (via === 'command' && this.delivery === 'turn_end') u.turnEnd = true;
    this.conv = C.addUser(this.conv, u);
    this.publish();
    // A start's explicit choices go with its row: its create may wait for a sign-in, and a retry of the same row keeps them.
    if (via === 'create' && this.nextOpts) this.rowOpts.set(u.id, this.nextOpts);
    if (via === 'create') this.signInThenCreate(u.id);
    else if (u.skipQuestion) this.declineOut(u.id, u.skipQuestion);
    else this.routeOut(u.id);
    return true;
  }

  private signHoldKey(): string { return `${this.slot.account}\u0000${this.slot.computer}`; }
  // Only a ready read proves the sign-in went: readiness is 'ready' only for this engine's account (another account
  // reads 'otherAccount'), and the engine reads only its own computer's agent. Signed out, unreadable or unsure keeps it.
  private liftSignHold(rd: L.Readiness | null, since: number): void {
    const key = this.signHoldKey();
    const at = signHeld.get(key);
    if (rd?.state === 'ready' && at !== undefined && at <= since) signHeld.delete(key);
  }
  private signInThenCreate(uid: string): void {
    // A new attempt has no key until its record is made: row ids start again in a new conversation, and a refused create's key
    // under the same id would be watched in its place while the sign-in runs.
    this.rowKey.delete(uid);
    this.signInFirst(uid, () => this.create(uid));
  }
  /** A message in place of an answer to a waiting question: signed in first like any other (signInFirst), then the question is claimed. */
  private declineOut(uid: string, ref: NonNullable<C.UserMsg['skipQuestion']>): void {
    this.signInFirst(uid, () => { if (this.conv.users[uid]?.state === 'sending') this.claimDecline(uid, ref); });
  }
  /** The rows that wait for the agent's sign-in, or until it is known that their page is still open; each leaves here before anything
   *  of it is sent. */
  private signing = new Set<string>();
  /** The keys of rows that this engine let go while they waited there (reset): nothing of them was ever sent. True: the row stands in
   *  its chat. */
  private unsent = new Map<string, boolean>();
  /** The row waits for the agent's sign-in, which may ask the person for a code: nothing of it has left yet. */
  waitsForSignIn(uid: string): boolean { return this.signing.has(uid) && this.conv.users[uid]?.state === 'sending'; }
  /** The chat was left, or this engine ended, while the message under `key` still waited for the sign-in: it certainly was not sent. */
  leftUnsent(key: string): boolean { return this.unsent.has(key); }
  /** The same, and the message stands in its chat with Send again: the box it was written in lets go of it. */
  leftInChat(key: string): boolean { return this.unsent.get(key) === true; }
  /** A row that waited for the sign-in was not sent, and says why. */
  private signStopped(uid: string, reason: string): void {
    this.signing.delete(uid);
    this.conv = C.patchUser(this.conv, uid, { state: 'notSent', reason });
    this.publish();
  }
  /** What the status said before the agent refused a message for its login (loginStopped); null when the status itself said so. */
  private rdBefore: L.Readiness | null = null;
  /** `send` sends the row `uid`. An agent read as signed out, or that refused a message as signed out, is signed in first, the same
   *  for a new chat and an open one; nothing of the row leaves before that is proven. */
  private signInFirst(uid: string, send: () => void): void {
    if (this.rd?.state !== 'login') return send();
    const g = this.gen;
    this.signing.add(uid);
    const go = () => { this.signing.delete(uid); send(); };
    // An earlier sign-in may have gone through: only the agent's status is read again, never a second sign-in.
    if (signHeld.has(this.signHoldKey())) return this.afterSignIn(g, uid, go);
    // It could not be made from here, and the words said where: it may be done by now, so the status is read before it is tried again.
    if (this.signNotHere) { this.signNotHere = false; return this.afterSignIn(g, uid, go, () => this.signNow(g, uid, go)); }
    this.signNow(g, uid, go);
  }
  /** The last sign-in ended with "not from the Hub" (L.signInNotHere). */
  private signNotHere = false;
  private signNow(g: number, uid: string, go: () => void): void {
    // Core's sign-in resolves, never rejects; a throw or rejection is a bug, read like a lost answer.
    const held = this.signHoldKey();
    void Promise.resolve().then(() => this.io.signIn()).then((r) => r, () => ({ kind: 'unknown' }) as const).then((r) => {
      // Dropped because the Hub shows another computer (a chat on the AI page or the Board may be on one). Core keeps those that may
      // have reached the agent as unsure; without that nothing was sent, so nothing is held and the person can choose the computer.
      const v = r.kind === 'stale' && !this.io.signInState().unsure ? { prove: false, hold: false, key: 'ask.signMoved' } as const : L.signInView(r);
      // Recorded whatever became of this engine meanwhile (New conversation, a realm change, a replacement engine): the hold
      // is the account's and computer's, not this flow's. Only the reads and the message below need the flow still live.
      if (v.hold) signHeld.set(held, ++signSeq);
      if (!this.live(g)) return;
      if (v.prove) return this.afterSignIn(g, uid, go);
      // The Hub can't sign this agent in, and the words say where that is done. Once it is, the next message must go: the status is
      // read first then, or, where it said "signed in" all along, the message asks the agent itself. Not where it is signed in to
      // another account: a message must not go there, so what it said before is forgotten and the status is read first.
      if (r.kind === 'notAllowed' && r.reason === 'otherAccount') this.rdBefore = null;
      if (L.signInNotHere(r)) { if (this.rdBefore) this.rd = this.rdBefore; else this.signNotHere = true; }
      this.signStopped(uid, v.key);
    });
  }
  // The agent's own status after the sign-in. Not ready is never "could not": the sign-in may still finish. `notYet`: what a status
  // that is not ready leads to instead, where no sign-in of ours came before.
  private afterSignIn(g: number, uid: string, go: () => void, notYet?: () => void): void {
    const since = signSeq;
    void settle(this.io.authStatus()).then((r) => {
      if (!this.live(g)) return;
      const rd = r.ok ? L.readiness(this.version, r.b, this.slot.account) : null;
      // Another account's: a plain sign-in never replaces it, so none starts (it could ask for a code each time), and the next try reads
      // the status first again.
      if (rd?.state === 'otherAccount') { this.rdBefore = null; this.signNotHere = true; return this.signStopped(uid, 'ask.otherAccount'); }
      if (!rd || rd.state !== 'ready') return notYet ? notYet() : this.signStopped(uid, 'ask.signUnknown');
      this.liftSignHold(rd, since);
      this.rd = rd;
      this.rdBefore = null;
      // The realm check refused or timed out: the agent is signed in, but the message was not sent.
      const notSent = () => { if (this.live(g)) this.signStopped(uid, this.conv.users[uid]?.via === 'create' ? 'ask.notOpened' : 'ask.failed'); };
      this.canAct(g, (k) => {
        if (k === 'ok') return go();
        notSent();
      }, notSent);
    });
  }
  /** The row's reason when the agent refused a message for its own Hoody login (kit agentLogin); null for any other refusal. Nothing
   *  ran. Gone, or nobody knows (an older agent): what was read of it before is out of date, and sending again signs it in first
   *  (signInFirst). Hoody could not be asked about it: sending again asks again, and no sign-in starts. Nor with an access key, which
   *  can sign no agent in. */
  private loginStopped(e: unknown): LoginWords | null {
    const says = agentLogin(e);
    if (!says) return null;
    if (says === 'away') return 'ask.hoodyAway';
    // Only where the agent is known to be signed out: an agent that can't say may be signed in, and answer the next message.
    if (this.io.signInState().shared) return says === 'signedOut' ? 'ask.signShared' : 'ask.signSharedUnsure';
    const was = this.rd;
    if (was?.state === 'ready') this.rdBefore = was;
    this.rd = { state: 'login', renew: true, pinned: was && 'pinned' in was ? was.pinned : null };
    return says === 'signedOut' ? 'ask.agentOut' : 'ask.agentUnsure';
  }

  private create(uid: string): void {
    // Read by the row's number, which another chat's start may have had since: only a start's row has choices of its own.
    const own = this.conv.users[uid]?.ownChoices;
    const given = own ? this.rowOpts.get(uid) : undefined;
    if (given) return this.createReady(uid, given);
    // Its choices are gone: never a chat without them.
    if (own) {
      this.conv = C.patchUser(this.conv, uid, { state: 'notSent', reason: 'ask.otherChat', otherChat: true });
      return this.publish();
    }
    this.dockOpts((o) => {
      if (!this.conv.users[uid]) return;
      if (o) return this.createReady(uid, o);
      this.conv = C.patchUser(this.conv, uid, { state: 'notSent', reason: 'ask.defaultUnread' });
      this.publish();
    });
  }
  /** A create on the person's own plan leaves only once that plan was made sure of (planReady); any other goes at once. */
  private createReady(uid: string, opts: L.CreateOpts): void {
    const member = planOfOpts(opts);
    if (!member) return this.createWith(uid, opts);
    const g = this.gen;
    void this.planReady(member, this.realm).then((how) => {
      if (!this.live(g) || this.conv.users[uid]?.state !== 'sending') return;
      if (how === 'go') return this.createWith(uid, opts);
      // Nothing left: the row says who must sign in, and it can be sent again.
      this.conv = C.patchUser(this.conv, uid, { state: 'notSent', reason: `ask.planOut.${member}` });
      this.publish();
    });
  }
  /** The person sends to their own plan (Claude's, Google's): may it answer in this realm? One read, and the switch only where
   *  the answer says that it is signed in and off. It never signs in. 'out': the computer says that nobody is signed in.
   *  What could not be read or told is 'go': the agent decides, and "not known" stops nobody. */
  private async planReady(member: plan.PlanMember, realm: string): Promise<'go' | 'out'> {
    const from = this.clock.now();
    const r = await settle(this.io.planAgents(realm));
    const now = r.ok ? plan.planOf({ ok: true, body: r.b }, member) : null;
    if (!now || plan.planAnswers(now) !== false || now.state === 'unavailable' || now.state === 'agent_update') return 'go';
    // Signed in here a moment ago: an answer that does not know of it yet keeps no message back.
    if (now.state !== 'signed_in' && now.state !== 'sign_in_unknown') return this.io.planDone(member, realm, from) ? 'go' : 'out';
    if (!now.enabled) await settle(this.io.planOn(member, realm));
    return 'go';
  }
  /** The dock's own create options: never follow_realm_backend. On an agent that has a realm default, it is read
   *  right before the create and sent explicitly; null when that answer cannot be read (the caller never falls back to a native start). */
  private dockOpts(then: (o: L.CreateOpts | null) => void): void {
    // The model the person chose last is the answer; the computer's default is asked only while they chose none that runs there.
    const picked = pickedModel(this.slot.account, this.slot.computer);
    if (picked !== null) return then(this.optsOf(picked, pickedLevel(this.slot.account, picked, this.slot.computer)));
    if (!L.capOn(this.version, 'acp_default')) return then({ helperGates: true });
    const g = this.gen;
    void settle(this.io.acpDefault(this.realm)).then((r) => {
      if (!this.live(g)) return;
      // The one decoder of the field (core agent.delegatedOf), as Settings and New chat read it.
      const d = r.ok ? agent.delegatedOf(r.b) : null;
      if (d === 'claude') return then({ claude: { model: '' }, ...this.dockLevel(plan.planSpec(d, '')), helperGates: true });
      if (d === 'antigravity') return then({ antigravity: { model: '', ...this.agyLevel(plan.planSpec(d, '')) }, helperGates: true });
      then(d === '' ? { helperGates: true } : null);
    });
  }
  /** A new conversation on this AI: an ordinary model, or a plan's (then its own agent runs it). */
  private optsOf(picked: string, level: string): L.CreateOpts {
    const p = plan.planModelOf(picked), model = p && p.model === '' ? '' : picked;
    if (p && p.member !== 'claude') return { antigravity: { model, ...this.agyLevel(picked, level) }, helperGates: true };
    return { ...(p ? { claude: { model } } : { model }), ...this.dockLevel(picked, level), helperGates: true };
  }
  /** The level the person picked for that model (in the panel, or with a start), as a create says it: nothing for an agent that
   *  would drop it. */
  private dockLevel(spec: string, picked: string = pickedLevel(this.slot.account, spec)): Pick<L.CreateOpts, 'effort'> {
    const level = agent.EFFORTS.find((e) => e === picked);
    return level && L.capOn(this.version, providers.CAPS.sessionEffort) ? { effort: level } : {};
  }
  private agyLevel(spec: string, picked: string = pickedLevel(this.slot.account, spec)): { effort?: agent.AgyEffort } {
    const level = agent.AGY_EFFORTS.find((e) => e === picked);
    return level ? { effort: level } : {};
  }
  /** A row that reached a send path it cannot leave from (an assumption its callers keep was broken, or a key could not be
   *  minted) never stays Sending… with nothing to land it: Not sent when its key never left, unknown
   *  when an earlier send of the same key may have. Only a row still `sending` moves. */
  private strand(uid: string, mayHaveLeft: boolean): void {
    if (this.conv.users[uid]?.state !== 'sending') return;
    this.conv = C.patchUser(this.conv, uid, mayHaveLeft ? { state: 'unknown', reason: '' } : { state: 'notSent', reason: 'ask.startNotSent' });
    this.publish();
  }
  /** Whether a send under `key` may have left: the record (this page's, or the stored one every tab writes) still holds it as
   *  the pending turn key (k2 with w), a displaced unsettled turn key (kw) or an unsettled follow-up key (k3). With no record
   *  at all nothing proves the key fresh, so it may have. With a journal, Not sent needs proof:
   *  the key was minted by this page's journal and never admitted (journal unspent), and the entries, read for this engine's
   *  account, hold nothing of it. An unreadable journal, another account's, or a key this page did not mint reads unknown: a
   *  missing entry proves nothing (settled entries are removed, malformed ones skipped) and the stored record's evidence is
   *  empty when the entries cannot be read. */
  private keyMayHaveLeft(rec: AskRecord | null, key: string): boolean {
    if (!rec) return true;
    if (this.jr) return !this.jr.j.unspent(key) || this.jr.j.holdsKey(this.jr.handle, rec.r, key, this.slot.account) !== false;
    const holds = (r: AskRecord | undefined) => !!r && ((r.k2 === key && !!r.w) || !!r.kw?.includes(key) || !!r.k3?.includes(key));
    return holds(rec) || holds(this.storedOf(rec));
  }
  private createWith(uid: string, opts: L.CreateOpts): void {
    const u = this.conv.users[uid];
    if (!u) return;
    const k1 = this.key('create');
    if (!k1) return this.strand(uid, false);
    this.createOpts.set(k1, opts);
    this.rowKey.set(uid, k1);
    this.rec = {
      p: this.slot.project, c: this.slot.computer, r: this.realm, s: null, t: null, k1, k2: u.key, rc: 'custom', n: null,
      at: 0, i: null, q: 0, ph: 'opening', l: 'en',
    };
    if (hasAtt(u)) this.rec.wf = true;
    // A chat that starts Off owes it from here until the session says Off: when the answer to the create or that first Off is lost, an
    // On that shows meanwhile does not stay, and sending again puts Off first.
    if (!this.wantAuto) this.owe();
    // The chat record is the recovery metadata of a create whose answer may be lost: no create leaves unless the journal kept it
    // first. A record that could not be kept is a request that was not sent (it can be tried again).
    if (!this.jr) { this.save({ front: true }); return this.postCreate(uid); }
    const g = this.gen, rec = this.rec;
    void this.saveKept({ front: true }).then((kept) => {
      if (!this.live(g) || this.rec !== rec) return;
      if (!kept) {
        this.conv = C.patchUser({ ...this.conv, sid: null }, uid, { state: 'notSent', reason: 'ask.notRemembered' });
        void this.dropRec(rec); this.rec = null;
        return this.publish();
      }
      this.postCreate(uid);
    });
  }

  private postCreate(uid: string): void {
    const g = this.gen, rec = this.rec as AskRecord;
    const opts = this.createOpts.get(rec.k1);
    if (!opts && !this.jr) {
      // A journal-less replay after a reload (the options were in memory only): the dock's own options again. A start's choices are
      // journaled and never replayed. Other bytes under the same key are refused by the agent (idempotency_key_reused), never run
      // twice; a realm default that cannot be read now leaves the row unknown (the key may have left before), never Not sent.
      return this.dockOpts((o) => {
        if (this.rec !== rec || !this.conv.users[uid]) return;
        if (!o) { this.conv = C.patchUser(this.conv, uid, { state: 'unknown', reason: '' }); return this.publish(); }
        this.createOpts.set(rec.k1, o);
        this.postCreate(uid);
      });
    }
    const body = opts ? L.createBody(rec.r, rec.c, opts) : null;
    if (!body) {
      // A first create whose options build no body: nothing leaves, and the record goes (it can be sent again).
      this.conv = C.patchUser({ ...this.conv, sid: null }, uid, { state: 'notSent', reason: 'ask.startNotSent' });
      void this.dropRec(rec); this.rec = null;
      return this.publish();
    }
    const arm = () => { this.conv = C.patchUser(this.conv, uid, { state: 'sending' }); this.publish(); };
    const k1 = rec.k1;
    let sent: Promise<unknown>;
    // What the reply must show is fixed at the send: a reply that comes after the engine ended or reset is judged by the same terms.
    const want = this.startedWant(rec), acct = this.slot.account;
    const out: SendOut = {};
    if (this.jr) sent = this.sendJ({ route: 'create', r: rec.r, key: k1 }, (t) => this.io.create(body, k1, rec.r, tix(...t, approvalModeOf(body) !== 'default' ? this.leaseHandle(rec.r)?.mintTicket(leaseRoutes.create, k1) : null)), arm, (b) => { const m = L.checkStarted(b, want); return m === 'MISSING' ? false : m === 'MISMATCH' ? 'refuse' : true; }, out);
    else { arm(); sent = this.io.create(body, k1, rec.r); }
    sent.then((res) => {
      const bad = L.checkStarted(res, want);
      if (bad === 'MISMATCH') {
        // The session exists (the reply names it) but is bound elsewhere, so nothing is sent to it and no record may route a turn to it:
        // the chat's record goes at BOTH of its addresses (a journaled settlement may already have moved it to the session, or owe the
        // move), the create address first so a late handoff finds nothing to move. Whether or not this engine is still the one asking:
        // the record is the account's, and a reload would reopen it.
        const sid = L.isObj(res) && L.seg(res.session_id) ? res.session_id : null;
        if (this.live(g)) {
          this.rec = null;
          this.conv = C.patchUser({ ...this.conv, sid: null }, uid, { state: 'refused', reason: 'ask.bindingFailed' });
          this.publish();
        }
        this.dropBound(rec, sid, acct);
        return;
      }
      if (!this.live(g)) return;
      if (bad === 'MISSING') {
        // The reply does not carry the evidence that this is the binding asked for: nothing is proven, so the create stays unknown.
        // A journaled create never gets here (its `accepts` keeps the verdict unknown, so nothing was settled or moved); this is the
        // journal-less engine, whose Check status repeats the create under the same key.
        this.maybe.add(uid);
        rec.ph = 'unknown'; this.save();
        this.conv = C.patchUser(this.conv, uid, { state: 'unknown' });
        return this.publish();
      }
      // The reply settled the create: the journal moved the chat record to the session (or owes the move). Nothing is taken from the
      // reply but the proof that the session is live: the first message goes through the gate, which reads the durable record.
      if (this.jr) return this.firstTurn(uid, 'owed', { sid: (res as { session_id: string }).session_id });
      rec.s = (res as { session_id: string }).session_id;
      this.conv = { ...this.conv, sid: rec.s };
      const u = this.conv.users[uid];
      // A reload lost the text: the turn list says what the stored turn key did; the placeholder row goes with it.
      if (!u || !u.text) { rec.ph = 'sending'; this.save(); return this.adoptTurn(g, u ? uid : undefined); }
      rec.ph = 'sending';
      this.save();
      // A create repeated by Check status is not a first try: the chat may have been changed since the answer was lost.
      this.armAuto(uid, () => this.dispatch(uid), undefined, !this.maybe.has(uid));
    }, (e0: unknown) => {
      // A cancel that found the call claimed (the engine ended or reset): the call's own settlement arrives later, and a reply proving
      // another binding still takes its record away (the journal moved it to the session when it settled).
      if (out.late) void out.late.then((l) => {
        const body = l.v.t === 'settled' ? l.v.body : null;
        if (L.checkStarted(body, want) === 'MISMATCH') this.dropBound(rec, l.v.sid ?? (L.isObj(body) && L.seg(body.session_id) ? body.session_id : null), acct);
      }, () => { /* an unsettled call proves nothing; its entry stays for Check again */ });
      if (!this.live(g)) return;
      if (e0 instanceof NotSentErr) {
        // Never asked: no chat was made, so its record goes with the refusal (a reload brings no row back).
        this.conv = C.patchUser({ ...this.conv, sid: null }, uid, { state: 'notSent', reason: this.notSentReason(e0) });
        void this.dropRec(rec); this.rec = null;
        return this.publish();
      }
      // With a journal the verdict decides (journal/proof.ts): only an allow-listed refusal is definite.
      const e = e0 instanceof SentErr ? e0.e : e0;
      const unsure = e0 instanceof SentErr && e0.v.t === 'unknown';
      const v = L.errorView(e);
      if (v.drop) return;
      const code = codeOf(e);
      if (unsure || (!this.jr && (v.unknown || (this.maybe.has(uid) && code !== 'idempotency_key_reused' && code !== 'creation_interrupted')))) {
        // Lost, or a replay refused while the first send may have made the session: still unknown.
        this.maybe.add(uid);
        rec.ph = 'unknown'; this.save(); this.conv = C.patchUser(this.conv, uid, { state: 'unknown' }); return this.publish();
      }
      this.refusedCreate(uid, e, v);
    });
  }
  /** What a create reply must show: the captured realm, container and the owner the readiness reported. */
  private startedWant(rec: AskRecord): { realm: string; container: string; owner: string } {
    return { realm: rec.r, container: rec.c, owner: this.rd && this.rd.state === 'ready' ? this.rd.owner : '' };
  }
  /** Removes the record of a create whose session is bound elsewhere, at the create address and then at the session's, until both
   *  removals are durable (a removal the store refused is tried again, 12 times at most with doubling waits up to 30 s, about five minutes; after that the record may remain). Independent
   *  of the engine's life: the record is the account's, not this page's. */
  private dropBound(rec: AskRecord, sid: string | null, acct: string = this.slot.account, left = 12): void {
    const at: AskRecord[] = [{ ...rec, s: null }];
    if (sid) at.push({ ...rec, s: sid });
    void (async () => {
      let ok = true;
      // The account that asked: a removal made after the person switched accounts must not report success for the shown one.
      for (const r of at) {
        try { ok = (await this.dropRec(r, false, acct)) && ok; } catch { ok = false; }
      }
      if (!ok && left > 1) this.clock.set(() => this.dropBound(rec, sid, acct, left - 1), Math.min(1000 * 2 ** (12 - left), 30000));
    })();
  }
  // A definite create refusal (the old refused()): a key the agent will not replay is final; creation_interrupted
  // with no session recorded never sent its turn, so "Not sent" and a fresh try are safe; idempotency_key_reused
  // may stand on a session an earlier send opened, so the record is kept and nothing is re-sent.
  private refusedCreate(uid: string, e: unknown, v: L.ErrorView): void {
    const rec = this.rec as AskRecord, code = codeOf(e);
    if (code === 'idempotency_key_reused') {
      this.conv = C.patchUser(this.conv, uid, { state: 'refused', reason: 'ask.keyReused' });
      return this.publish();
    }
    const dropped = this.dropRec(rec);
    this.rec = null;
    const opts = this.createOpts.get(rec.k1), member = v.key === 'claude' && opts ? planOfOpts(opts) : null;
    const land = (reason: string, level?: C.UserMsg['level']) => {
      this.conv = C.patchUser({ ...this.conv, sid: null }, uid, { state: 'notSent', reason, ...(level ? { level } : {}) });
      this.publish();
    };
    const stopped = this.loginStopped(e);
    if (stopped) return land(stopped);
    // A thinking level the model does not have: the choice goes back to the model's own setting, so Send again goes through, and the row
    // says which levels it has.
    const takes = agent.refusedLevel(code, L.isObj(e) && L.isObj(e.details) ? e.details : null);
    if (takes !== undefined) {
      const own = this.rowOpts.get(uid);
      if (own) this.rowOpts.set(uid, withoutLevel(own));
      else dropLevel(this.slot.account, this.slot.computer);
      return land('ask.failed', takes ? { efforts: takes } : {});
    }
    if (!member || !opts) return land(v.key === 'claude' ? 'ask.claudeUnavailable' : code === 'creation_interrupted' ? 'ask.notOpened' : provenKey(v));
    // `delegated_agent_unavailable`: the agent proves that nothing was made, because the plan is not on here. It is switched on
    // and the create goes once more under a new key; a second refusal of the same Send is the row's outcome, never a third send.
    if (this.readied.has(uid)) return land(`ask.planOff.${member}`);
    this.readied.add(uid);
    const g = this.gen;
    void dropped.catch(() => false).then(() => this.planReady(member, rec.r)).then((how) => {
      if (!this.live(g) || this.rec || this.conv.users[uid]?.state !== 'sending') return;
      if (how === 'out') return land(`ask.planOut.${member}`);
      this.createWith(uid, opts);
    });
  }

  private dispatch(uid: string): void {
    const g = this.gen, u = this.conv.users[uid];
    if (!u) return;
    const rec = this.rec;
    // A turn needs the session: a row routed here without one leaves nothing now.
    if (!rec?.s) return this.strand(uid, this.keyMayHaveLeft(rec, u.key));
    // A message classified as the chat's first leaves only from the gate's locked section.
    if (this.jr && this.intents.get(uid) === 'first' && this.inGate !== uid) return;
    this.intents.delete(uid);
    const b = L.turnBody(u.text, u.files, u.imgs);
    if (!b) return this.strand(uid, this.keyMayHaveLeft(rec, u.key));
    // The turn key is stored with w before the call (never the text): a lost answer and a reload find it again. A
    // new key moves an unsettled one to kw; with K3_MAX of them unsettled the message waits (none is ever dropped).
    if (rec.k2 !== u.key) {
      const mine = this.storedOf(rec);
      const open = new Set([...(mine?.kw ?? []), ...(rec.kw ?? []), ...(mine?.w ? [mine.k2] : []), ...(rec.w ? [rec.k2] : [])]);
      open.delete(u.key);
      if (open.size >= L.K3_MAX) { this.conv = C.patchUser(this.conv, uid, { state: 'notSent', reason: 'ask.tooManyQueued' }); return this.publish(); }
    }
    // wf: this key's request carries files, which a reload cannot bring back (see lostUser).
    if (rec.k2 !== u.key || !rec.w || !!rec.wf !== hasAtt(u)) {
      rec.k2 = u.key; rec.w = true;
      if (hasAtt(u)) rec.wf = true; else delete rec.wf;
      this.save();
    }
    // The turn exists from now on (its frames may arrive before its receipt: they wait in its buffer).
    const arm = () => {
      if (!this.conv.turns.some((t) => t.users.includes(uid))) this.conv = C.addTurn(this.conv, { user: uid, now: this.clock.now() });
      this.conv = C.patchUser(this.conv, uid, { state: 'sending' });
      this.publish();
      if (!this.es) this.openStream(this.cursor());
    };
    const sid = rec.s, key = u.key;
    // The row's policy rides every request under its key (C.UserMsg.auto).
    const policy = u.auto ? 'auto_approve' as const : undefined;
    let sent: Promise<unknown>;
    if (this.jr) sent = this.sendJ({ route: 'turn', r: rec.r, sid, c: rec.k1, key, files: hasAtt(u) },
      (t) => this.postMessage(u, () => this.io.turn(sid, b.text, key, rec.r, b.attachments, policy, t)), arm);
    else { arm(); sent = this.postMessage(u, () => this.io.turn(sid, b.text, key, rec.r, b.attachments, policy)); }
    sent.then((res) => {
      if (!this.live(g)) return;
      if (!L.isObj(res) || !L.seg(res.turn_id)) { this.unknownTurn(uid); return; }
      this.accepted(uid, res);
    }, (e0: unknown) => {
      if (!this.live(g)) return;
      if (e0 instanceof NotSentErr) {
        // A Check may repeat a send whose first answer was lost: that one is never called unsent.
        if (this.maybe.has(uid)) return this.unknownTurn(uid);
        if (!this.pageHolds(u)) this.unTurn(uid);
        this.conv = C.patchUser(this.conv, uid, { state: 'notSent', reason: this.notSentReason(e0, u) });
        this.unlist(uid);
        return this.publish();
      }
      const e = e0 instanceof SentErr ? e0.e : e0;
      const unsure = e0 instanceof SentErr && e0.v.t === 'unknown';
      const v = L.errorView(e);
      if (v.drop) return;
      if (unsure) return this.unknownTurn(uid);
      if (!this.jr && codeOf(e) === 'idempotency_key_reused') {
        // The key started a turn with other text earlier (keyTaken). The pending turn key stays stored: a reload
        // keeps the row until the person dismisses it.
        this.unTurn(uid);
        return this.keyTaken(uid);
      }
      // A replay refused definitely may still stand on a turn the first send started: it stays unknown.
      if (!this.jr && (v.unknown || this.maybe.has(uid))) return this.unknownTurn(uid);
      this.unTurn(uid);
      const had = this.settleKw(this.conv.users[uid]?.key);
      if (rec.w && rec.k2 === this.conv.users[uid]?.key) { delete rec.w; this.save(); } else if (had) this.save();
      if (codeOf(e) === 'turn_in_flight' || codeOf(e) === 'gate_parked') {
        // The session is busy (another client's turn): this message waits for nothing; the person sends it again.
        const waits = v.key === 'ask.busyWaits';
        this.conv = C.patchUser(this.conv, uid, { state: 'notSent', reason: waits ? 'ask.busyWaits' : 'ask.busy' });
        this.set(this.phaseNow, { band: { k: 'busy', ...(waits ? { waits } : {}) } });
        // The words ask for an answer, so what waits for it is read now if this page does not show it yet.
        if (waits) this.recon('gate');
        this.later(() => { if (this.bandNow?.k === 'busy') this.set(this.phaseNow, { band: null }); }, 10000);
        return;
      }
      // A message with files the agent refused outright (400): the files are the likely cause; Edit takes it back.
      const reason = this.loginStopped(e) ?? (u?.auto && codeOf(e) === 'approval_policy_active' ? 'ask.autoTurnStrict' : u && hasAtt(u) && L.isObj(e) && e.status === 400 ? 'ask.attRefused' : provenKey(v));
      this.conv = C.patchUser(this.conv, uid, { state: 'notSent', reason });
      this.publish();
    });
  }
  /** A displaced turn key (kw) this page settled leaves the record (and stays gone across other tabs' saves). */
  private settleKw(key: string | undefined): boolean {
    const rec = this.rec;
    if (!key || !rec) return false;
    this.goneKw.add(key); this.settledHere.add(key);
    if (!rec.kw?.includes(key)) return false;
    const kw = rec.kw.filter((k) => k !== key);
    if (kw.length) rec.kw = kw; else delete rec.kw;
    return true;
  }
  private unknownTurn(uid: string): void {
    const rec = this.rec as AskRecord;
    this.maybe.add(uid);
    const u = this.conv.users[uid];
    if (!u || !rec.dk?.includes(u.key)) { rec.ph = 'unknown'; this.save(); }
    this.conv = C.patchUser(this.conv, uid, { state: 'unknown' });
    this.publish();
  }
  /** A turn that was never admitted: its block goes and its message is loose again. */
  private unTurn(uid: string): void {
    const t = C.current(this.conv);
    if (t && !t.s.turnId && t.users[0] === uid) this.conv = { ...this.conv, turns: this.conv.turns.slice(0, -1), loose: [...this.conv.loose.filter((x) => x !== uid), uid] };
  }
  private accepted(uid: string, res: Record<string, unknown>): void {
    const rec = this.rec as AskRecord;
    rec.t = res.turn_id as string;
    rec.ph = 'working';
    // w belongs to the stored turn key: a late receipt for an earlier key (another tab sent a newer one since)
    // leaves the newer key pending.
    const key = this.conv.users[uid]?.key;
    if (rec.k2 === key) delete rec.w;
    this.settleKw(key);
    // The receipt answers the row's own request key, the one its turn was admitted under (never rec.k2, which another tab may have moved).
    this.save(key ? { admit: key } : {});
    const id = rec.t;
    const current = C.current(this.conv);
    if (id && this.owner.join(uid, id, 'new_turn')) {
      if (C.current(this.conv)?.s.turnId === id && C.running(C.current(this.conv))) {
        this.conn.reconnecting = true;
        this.resync(false);
      }
      this.invalidateHistory();
      this.historyLater();
      this.publish();
      return;
    }
    if (id && !current?.users.includes(uid)) {
      this.owner.admit(uid, id, this.clock.now());
      this.invalidateHistory();
      this.recoverReceipt(id);
      this.historyLater();
      this.publish();
      return;
    }
    this.conv = C.onTurn(this.conv, { type: 'turn', turnId: res.turn_id });
    this.conv = C.patchUser(this.conv, uid, { state: 'sent', turnId: res.turn_id as string });
    if (!this.es && !this.conn.reconnecting) this.openStream(this.cursor() ?? L.streamCursor(res.stream_url, rec.s));
    // A duplicate receipt (Check status, a retype) is the original answer: the turn may have ended meanwhile, its end
    // frame arriving while the block named no turn yet, so it is read back once.
    const dup = res.duplicate === true || this.maybe.has(uid);
    // Its frames may never have reached this page either: once it ends, its reply is read from the transcript.
    if (dup) this.invalidateHistory();
    if (dup || (typeof res.state === 'string' && L.isTerminalState(res.state))) this.receipt();
    this.publish();
  }

  /** A decline is one command, with one key for both the message and the
   *  question claim. Its journal entry carries the gate through a reload. */
  private claimDecline(uid: string, ref: NonNullable<C.UserMsg['skipQuestion']>): void {
    const u = this.conv.users[uid]!;
    const missed = () => {
      if (u.decline) {
        this.conv = C.patchUser(this.conv, uid, { state: 'notSent', reason: 'ask.questionChanged' });
        this.publish();
      } else {
        this.conv = C.patchUser(this.conv, uid, { skipQuestion: undefined });
        this.routeOut(uid);
      }
    };
    const claim = () => this.claim('question', ref.id, ref, u.key, () => {
      const card = this.skipCard(ref);
      if (!card) return missed();
      this.attempts.set(card.key, { origin: this.origin(card), rid: u.key, status: 'sending', kind: 'declined', tool: '', text: card.gate.question ?? '', own: true, tok: ++this.tokN });
      this.saveAttempts();
      this.command(uid, !!this.jr);
    }, missed);
    // Without a journal a reload cannot distinguish an attempt that was
    // preparing its mode from a submitted one. Claim just before dispatch.
    if (this.jr) claim();
    else this.withMode(uid, claim);
  }

  /** Keep the card pending through queueing. A definite refusal releases it,
   *  and a lost receipt stays checkable under the command's own key. */
  private syncDeclines(): void {
    const refused = this.declineRefused;
    if (refused && (this.attempts.has(refused.id) || !this.book.list.some((x) =>
      x.key === refused.id && x.gate.generation === refused.generation))) this.declineRefused = undefined;
    let dirty = false;
    for (const [id, a] of this.attempts) {
      if (a.kind !== 'declined') continue;
      const row = this.declineRow(id);
      const card = this.book.list.find((x) => x.key === id && (!a.origin?.incarnation || a.origin.incarnation === this.book.inc) &&
        (a.origin === undefined || x.gate.generation === a.origin.generation));
      if (!a.own && (!card || !row) && !this.goneRid.has(a.rid)) continue;
      if (!card && row && (row.state === 'sending' || row.state === 'unknown' || row.state === 'queued')) continue;
      if (card && row && card.gate.generation === row.skipQuestion?.generation && (row.state === 'sending' || row.state === 'queued' || row.state === 'unknown')) {
        a.status = row.state === 'unknown' ? 'unknown' : 'sending';
        continue;
      }
      if (card && row?.skipQuestion?.id === id && row.skipQuestion.generation === card.gate.generation &&
          (row.state === 'refused' || row.state === 'superseded')) this.declineRefused = row.skipQuestion;
      this.attempts.delete(id);
      // A committed decline can arrive before the gate disappears. A stale
      // card in another tab must remain held until it sees the next state.
      const refused = row?.state === 'refused' || row?.state === 'superseded' || row?.state === 'notSent';
      this.settleRid(id, a.rid, !!card && refused);
      if (card && !refused) {
        this.restoreAttempt(id, '', true);
        this.recon('decision');
      }
      dirty = true;
    }
    if (dirty) this.saveAttempts();
  }

  // A follow-up waits behind approvals. Only a message sent in place of a single
  // actionable question may decline it. Check again after preparation and journal admission.
  private command(uid: string, prepare = false): void {
    const g = this.gen, u = this.conv.users[uid];
    if (!u) return;
    const rec = this.rec;
    if (!rec?.s || !u.text) return this.strand(uid, this.keyMayHaveLeft(rec, u.key));
    if (u.imgs?.length) {
      this.conv = C.patchUser(this.conv, uid, { state: 'notSent', reason: 'ask.attImgLater' });
      return this.publish();
    }
    if (this.jr && this.intents.get(uid) === 'first' && this.inGate !== uid) return;
    this.intents.delete(uid);
    // The key is stored before the call (never the text): a lost answer and a reload keep it (k3).
    // Each unsettled follow-up keeps its own key (a second one queued behind the first never replaces it); past
    // K3_MAX unsettled ones, the next waits.
    const k3 = rec.k3 ?? [];
    if (!k3.includes(u.key)) {
      // The follow-ups every tab of this chat holds unsettled count, not only this page's (their entries are the journal's).
      const open = new Set([...(this.jr ? this.storedOf(rec)?.k3 ?? [] : []), ...k3]);
      if (open.size >= L.K3_MAX) { this.conv = C.patchUser(this.conv, uid, { state: 'notSent', reason: 'ask.tooManyQueued' }); return this.publish(); }
      rec.k3 = [...k3, u.key]; this.save();
    }
    const arm = () => { this.conv = C.patchUser(this.conv, uid, { state: 'sending' }); this.publish(); };
    const sid = rec.s, key = u.key, text = A.messageText(u.text, u.files);
    const q = u.skipQuestion;
    let stale = false;
    const post = (call: () => Promise<unknown>) => {
      const over = (): Promise<unknown> | null => {
        if (!q || this.skipCard(q, key)) return null;
        stale = true;
        return Promise.reject(new NotSentErr('cancelled'));
      };
      const dispatch = () => {
        if (!this.live(g) || this.conv.users[uid]?.key !== key) return Promise.reject(new NotSentErr('cancelled'));
        // Asked again at the call: the question may be answered while the message waits for its page.
        return over() ?? this.postMessage(u, () => over() ?? call());
      };
      return prepare
        ? new Promise<unknown>((resolve, reject) => this.withMode(uid, () => resolve(dispatch()), () => reject(new NotSentErr('cancelled'))))
        : dispatch();
    };
    // Admit the claim synchronously before the mode read can yield to another tab.
    let sent: Promise<unknown>;
    if (this.jr) {
      sent = this.sendJ({ route: 'command', cmd: 'message', r: rec.r, sid, c: rec.k1, key, ...(q ? { gate: q.id, gen: q.generation, explicit: !!u.decline, turn: this.attempts.get(q.id)?.origin?.turn, inc: this.book.inc } : {}) },
        (tickets) => post(() => this.io.command(sid, text, key, rec.r, tickets, q ? 'deny' : 'wait', q?.id)), arm);
    } else {
      arm();
      sent = post(() => this.io.command(sid, text, key, rec.r, undefined, q ? 'deny' : 'wait', q?.id));
    }
    // Only a revoked admission or a definite field refusal can take this
    // path. The ordinary message gets one fresh key, with no gate attached.
    const waitInstead = (): boolean => {
      if (u.decline || this.maybe.has(uid) || this.conv.users[uid]?.key !== key) return false;
      const next = this.key('command');
      if (!next) return false;
      // The question may still stand (another card came beside it): this message no longer answers it, so it can be answered again.
      if (q && this.attempts.get(q.id)?.rid === key) {
        this.attempts.delete(q.id);
        this.settleRid(q.id, key, this.book.list.some((x) => x.key === q.id && x.gate.generation === q.generation));
        this.saveAttempts();
      }
      this.dropK3(key);
      this.conv = C.patchUser(this.conv, uid, { key: next, replaces: key, skipQuestion: undefined });
      this.publish();
      this.routeOut(uid);
      return true;
    };
    sent.then((res) => {
      if (!this.live(g)) return;
      this.commandReceipt(uid, res);
    }, (e0: unknown) => {
      if (!this.live(g)) return;
      if (e0 instanceof NotSentErr) {
        // The door revoked an unused ticket. Only ordinary text gets a fresh
        // wait admission. Never retry a call that could have left the browser.
        const changed = q && (stale || e0.why === 'decided');
        // A non-journal Check may be repeating a command whose first reply was lost.
        // Never give that command another key or label it definitely unsent.
        if (this.maybe.has(uid)) {
          this.conv = C.patchUser(this.conv, uid, { state: 'unknown', reason: 'ask.cannotTell' });
          return this.publish();
        }
        if (changed && waitInstead()) return;
        const reason = changed && u.decline ? 'ask.questionChanged' : this.conv.users[uid]?.reason || this.notSentReason(e0, u);
        this.conv = C.patchUser(this.conv, uid, { state: 'notSent', reason });
        this.unlist(uid);
        return this.publish();
      }
      const e = e0 instanceof SentErr ? e0.e : e0;
      const unsure = e0 instanceof SentErr && e0.v.t === 'unknown';
      const v = L.errorView(e);
      if (v.drop) return;
      const code = codeOf(e);
      if (!this.jr && code === 'idempotency_key_reused') {
        // The key admitted other text earlier (keyTaken); the key stays stored until the row is dismissed.
        return this.keyTaken(uid);
      }
      if (unsure || (!this.jr && (v.unknown || this.maybe.has(uid)))) { this.maybe.add(uid); this.conv = C.patchUser(this.conv, uid, { state: 'unknown' }); return this.publish(); }
      const st = L.isObj(e) ? e.status : undefined;
      if (q && st === 400 && code === 'bad_request' && !v.unknown && L.isObj(e)) {
        const details = e.details ?? (L.isObj(e.data) ? e.data.details : undefined);
        if (L.isObj(details) && details.field === 'decline_gate_id') {
          const page = this.jr?.j ?? this;
          const computers = noScopedDecline.get(page) ?? new Set<string>();
          noScopedDecline.set(page, computers.add(this.slot.computer));
          if (waitInstead()) return;
          this.dropK3(key);
          this.conv = C.patchUser(this.conv, uid, { state: 'notSent', reason: 'ask.refused' });
          return this.publish();
        }
      }
      this.dropK3(u.key);
      if (st === 404 && code !== 'not_found') this.followUps = false;   // an agent without the route: wait for the reply, or Stop
      this.conv = C.patchUser(this.conv, uid, { state: 'notSent', reason: st === 404 && code !== 'not_found' ? 'ask.followUnsupported' : code === 'session_closed' ? 'ask.gone' : this.loginStopped(e) ?? 'ask.failed' });
      this.publish();
    });
  }
  /** idempotency_key_reused: the key was admitted earlier with other content (a message whose text this page lost),
   *  so this text did not go under it, and nothing here can prove whether it reached the agent some other way (an
   *  identical text in the conversation may be anyone's). The row stays "may have gone through" with Dismiss, never
   *  sent and never Send again, and its key stays stored, so a reload shows the row again until it is dismissed
   *  (a turn key: the reload reads the turn list first, as for any pending turn). */
  private keyTaken(uid: string): void {
    this.maybe.add(uid);
    this.conv = C.patchUser(this.conv, uid, { state: 'unknown', reason: 'ask.cannotTell' });
    this.publish();
  }
  /** A send whose entry was never kept (so it never left): its key leaves this page's lists too, nothing stays counted. */
  private unlist(uid: string): void {
    const rec = this.rec, u = this.conv.users[uid];
    if (!rec || !u || u.state !== 'notSent') return;
    this.settledHere.add(u.key);
    if (rec.w && rec.k2 === u.key) { delete rec.w; delete rec.wf; }
    if (rec.k3?.includes(u.key)) { const k3 = rec.k3.filter((k) => k !== u.key); if (k3.length) rec.k3 = k3; else delete rec.k3; }
    this.save();
  }
  private noteCommandId(key: string, id: string): void {
    const rec = this.rec;
    if (!rec || !rec.k3?.includes(key) || rec.c3?.[key] === id) return;
    rec.c3 = { ...rec.c3, [key]: id };
    this.save();
  }
  private dropK3(key: string): void {
    const rec = this.rec;
    if (!rec || !rec.k3?.includes(key)) return;
    this.goneK3.add(key); this.settledHere.add(key);
    const k3 = rec.k3.filter((k) => k !== key);
    if (k3.length) rec.k3 = k3; else delete rec.k3;
    if (rec.c3 && key in rec.c3) { const c3 = { ...rec.c3 }; delete c3[key]; if (Object.keys(c3).length) rec.c3 = c3; else delete rec.c3; }
    this.save();
  }
  private commandReceipt(uid: string, res: unknown): void {
    if (!L.isObj(res) || !L.seg(res.command_id)) { this.maybe.add(uid); this.conv = C.patchUser(this.conv, uid, { state: 'unknown' }); return this.publish(); }
    const state = String(res.state || '');
    // Queued is not an outcome yet (nor a state this page does not know): the key stays stored until the agent
    // commits, supersedes, refuses or fails it, so a reload before then still shows the row (read back by its id).
    if (state === 'committed' || state === 'superseded' || state === 'refused' || state === 'failed') this.dropK3(this.conv.users[uid]?.key ?? '');
    this.conv = C.patchUser(this.conv, uid, { commandId: res.command_id });
    if (state === 'committed') this.commandCommitted(uid, String(res.how || ''), L.seg(res.turn_id) ? res.turn_id : '');
    else if (state === 'queued') {
      this.conv = C.patchUser(this.conv, uid, { state: 'queued' });
      this.noteCommandId(this.conv.users[uid]?.key ?? '', res.command_id);
      this.takeEarly(res.command_id);
    }
    else if (state === 'superseded' || state === 'refused' || state === 'failed') this.conv = C.patchUser(this.conv, uid, { state: state === 'superseded' ? 'superseded' : 'refused', reason: res.reason === 'hook' ? 'ask.refusedHook' : 'ask.failed' });
    else { this.maybe.add(uid); this.conv = C.patchUser(this.conv, uid, { state: 'unknown' }); }   // a state this page does not know: not an outcome
    this.publish();
  }
  /** A command frame that arrived before any row held its command id (stored by command id) is applied once a row
   *  learns that id: at its POST receipt, and at a Check that reads it back queued. It goes through commandEvent, so the journal
   *  observes it too. */
  private takeEarly(cid: string): void {
    const cf = this.owner.commands.get(cid);
    if (!cf) return;
    this.commandEvent(cf);
  }
  /** `framed`: told by its event.command_committed frame (live or replayed: the stream's order places it); else by the request's
   *  receipt, a late placement. */
  private commandCommitted(uid: string, how: string, turnId: string, framed = false): void {
    const u = this.conv.users[uid];
    if (!u || u.state === 'sent') return;
    this.invalidateHistory();
    if (u.commandId) this.owner.merge({ kind: 'command', receipt: true, value: { kind: 'committed', ids: [u.commandId], how, turnId, state: 'committed', reason: '' } });
    // A passive destination can accept replay while receipt recovery runs.
    if (turnId && this.owner.identified.get(turnId)?.background) this.recoverReceipt(turnId);
    if (!turnId || !this.owner.join(uid, turnId, how, !framed)) {
      this.conv = C.patchUser(this.conv, uid, { state: 'sent', turnId: turnId || null });
      if (turnId) this.recoverReceipt(turnId);
    }
    this.historyLater();
    if (turnId && (C.current(this.conv)?.s.turnId !== turnId || C.current(this.conv)?.background)) this.recon('commit');
  }

  /** Check status for a message whose outcome is unknown: the same call, the same key, the same text. */
  check(uid: string, alive?: () => boolean): void {
    const u = this.conv.users[uid];
    if (!u) return;
    // With a journal this page never asks again under a key: what happened is read back by the ids its own reply gave.
    // `alive` (New chat's start): once it reads false, the read retires nothing and its answer is not acted on.
    if (this.jr) return (u.state === 'unknown' || u.state === 'queued') ? this.checkJ(uid, alive) : undefined;
    // A queued follow-up is read back by its command id (a GET, never a send).
    if (u.state === 'queued' && u.via === 'command' && u.commandId && this.rec?.s) return this.checkCommand(uid);
    if (u.state !== 'unknown') return;
    // A pinned answer is a decision. Without a journal only its command
    // receipt or a fresh gate read can resolve it. Never repeat the POST.
    if (u.via === 'command' && u.skipQuestion) {
      if (u.commandId) this.checkCommand(uid);
      else this.recon('check');
      return;
    }
    // The agent keeps a settled follow-up's key 24 h, then reads it as new: an older row is never sent again, it is
    // left to the conversation and to Dismiss (12 h keeps well inside that window).
    if (u.via === 'command' && this.clock.now() - u.at > FOLLOW_CHECK_MS) {
      this.conv = C.patchUser(this.conv, uid, { reason: 'ask.tooOld' });
      return this.publish();
    }
    if (u.via === 'create' && !(this.rec && this.rec.s)) {
      if (!this.rec) return;
      if (!u.text) { this.conv = C.patchUser(this.conv, uid, { state: 'sending' }); this.publish(); return this.postCreate(uid); }
      return this.postCreate(uid);
    }
    if (!u.text) {
      // No read can tie these keys to a turn (a newer turn may be anyone's): they stay for Dismiss.
      if (u.reason === 'ask.otherTab' || (u.via === 'turn' && u.reason === 'ask.cannotTell')) return;
      // Text-less after a reload: a turn is read back from the agent's list; a follow-up by its command id, if any.
      if (u.via === 'turn' && this.rec?.w) {
        // A pending turn key: the conversation is read again from the agent (its turn list first).
        const rec = this.rec;
        this.reset();
        this.conn = { lost: false, reconnecting: false };
        return this.reopen(this.gen, rec);
      }
      if (u.via !== 'command' && this.rec?.s) return this.adoptTurn(this.gen, uid);
      if (u.via === 'command' && u.commandId && this.rec?.s) return this.checkCommand(uid);
      return;
    }
    this.turnOut(uid);
  }
  /** A text-less follow-up row (a reload) read back by its command id: the receipt settles it, never a resend. */
  /** A journaled row recovered by its KEY (the journal's check): the agent is asked what became of the key, never sent it again.
   *  A first message whose create is unsettled is recovered under the create key (k1): its own turn key (k2) never left. A first-message
   *  row never reads on its own authority: the gate (firstTurn) reads the durable record, and only a turn entry of the chat is read by key. */
  private readonly checkingJ = new Set<string>();
  /** First-message gate runs in flight, by row (one run per row). */
  private readonly gating = new Set<string>();
  /** Rows whose Send arrived while their gate was still clearing (firstTurn): each runs once the gate lets go. */
  private readonly regate = new Set<string>();
  /** The attempt's intent, fixed from a synchronous read before the first await. Only `first` is ever enforced. */
  private readonly intents = new Map<string, 'first' | 'later'>();
  /** The row whose first message is being dispatched from the gate's locked section (the only caller allowed to dispatch a `first` row). */
  private inGate: string | null = null;
  /** Rows whose dismissal waits for the store. */
  private readonly dismissing = new Set<string>();
  /** First-message rows whose key THIS page admitted (a POST of its own is on its way): the R5 it reads is its own. */
  private readonly admitted = new Set<string>();
  private checkJ(uid: string, alive?: () => boolean): void {
    const jr = this.jr, g = this.gen, u = this.conv.users[uid], rec = this.rec;
    if (!jr || !u) return;
    // One check per row at a time: a second answer could arrive after the first one's continuation and run that continuation again.
    if (this.checkingJ.has(uid) || this.gating.has(uid)) return;
    let key: string | undefined = u.via === 'create' && !rec?.s ? rec?.k1 : u.key;
    let create = u.via === 'create' && !rec?.s;
    if (rec && this.isFirstRow(u)) {
      const st = jr.j.firstState(jr.handle, rec.r, rec.k1, u.key);
      if (st.id === 'R2') {
        // The create is not handed off: it is read by its key (an entry present: the read may retire it; gone: a read only).
        create = true; key = rec.k1;
      } else if (st.id === 'R5') {
        // A turn entry of the chat exists: the turn is read by THAT entry's key (another tab's replacement may hold it), after the
        // record is adopted. The row itself is then judged by its own key (reconcile), never by another key's answer.
        this.adoptRec(st);
        const e = this.scanSure()?.find((x) => x.kind === 'turn' && x.r === st.rec.r && (x.c === st.rec.k1 || x.s === st.sid));
        if (!e) return this.firstTurn(uid, 'owed');
        key = e.k;
        create = false;
      } else if (st.id === 'R1') {
        // No record: only a turn entry of the chat can be read by its key; without one nothing is read.
        const e = this.scanSure()?.find((x) => x.kind === 'turn' && x.r === rec.r && x.c === rec.k1);
        if (!e) { this.conv = C.patchUser(this.conv, uid, { reason: 'ask.chatMissing' }); return this.publish(); }
        key = e.k; create = false;
      } else if (st.id === 'R7' && st.rec.k2 !== u.key && !notAdmitted(st.rec, u.key) && this.scanSure()?.some((x) => x.kind === 'turn' && x.k === u.key)) {
        // The record's pair (t, k2) names another key and says nothing proven about this row's: its OWN request entry is still stored, so
        // it is read by its key as any journaled turn. The pair, not the turn alone, decides which road a first-message row takes.
        this.adoptRec(st);
        key = u.key; create = false;
      } else {
        // R0, R3, R4, R6, R7: the gate decides (R4 may send, once, from the tab that holds the text).
        return this.firstTurn(uid, 'owed');
      }
    }
    if (!key) return;
    const entryHere = create && !!this.scanSure()?.some((e) => e.k === key);
    this.checkingJ.add(uid);
    this.conv = C.patchUser(this.conv, uid, { reason: '' });
    this.publish();
    // A follow-up the agent admitted (it gave the row a command id) is only read: a miss is a receipt it no longer keeps, never retired.
    const admitted = !create && key === u.key && u.via === 'command' && !!u.commandId;
    const missing = !create && rec?.s && !this.scanSure()?.some(e => e.k === key);
    const read = missing && rec?.s ? jr.j.readCaptured(this.io, { acct: this.slot.account, ct: this.slot.computer, h: jr.handle,
      s: rec.s, r: rec.r, k: key, command: u.via === 'command', id: u.commandId }, alive) : create && !entryHere && rec ? jr.j.checkCreate(this.io, jr.handle, rec.r, rec.k1, alive) : jr.j.check(this.io, jr.handle, key, alive, admitted);
    void read.finally(() => { this.checkingJ.delete(uid); }).then(({ v }) => {
      const now = this.conv.users[uid]?.state;
      if (!this.live(g) || (alive && !alive()) || (now !== 'unknown' && now !== 'queued')) return;
      if (v.t === 'unknown') {
        this.conv = C.patchUser(this.conv, uid, { reason: unknownReason(v.why) });
        return this.publish();
      }
      // Another key's answer (a replacement first message) settles that key; this row is judged again by its own.
      if (key !== u.key && v.route === 'turn') { this.adoptEntries(); return this.firstTurn(uid, 'owed'); }
      if (v.t === 'notAdmitted') return this.notAdmittedRow(uid, v.route);
      if (v.route === 'create') return this.firstTurn(uid, 'owed');
      const b = v.body;
      if (!L.isObj(b)) return;
      if (v.route === 'turn') { this.maybe.delete(uid); this.accepted(uid, { ...b, duplicate: true }); return; }
      const st = String(b.state || '');
      if (L.seg(b.command_id)) {
        this.conv = C.patchUser(this.conv, uid, { commandId: b.command_id });
        this.noteCommandId(key as string, b.command_id);
      }
      if (st === 'queued') {
        const cid = L.seg(b.command_id) ? b.command_id : null;
        this.conv = C.patchUser(this.conv, uid, { state: 'queued', reason: '', commandId: cid, ...(this.wd404.delete(uid) ? { wd: 'off' as const } : {}) });
        // A frame that settled this command before the read named its id is kept by command id: it settles the row here, as at a receipt.
        if (cid) this.takeEarly(cid);
        return this.publish();
      }
      if (st === 'superseded' && b.reason === 'withdrawn') { this.withdrawnProven(uid); return this.publish(); }
      this.dropK3(u.key);
      if (st === 'committed') { this.maybe.delete(uid); this.commandCommitted(uid, String(b.how || ''), L.seg(b.turn_id) ? b.turn_id : ''); }
      else this.textlessSettled(uid, st);
      this.publish();
    });
  }
  /** A retire fenced the row's key and nothing was admitted with it (or a read found it already fenced): "Not sent; nothing ran". The
   *  journal has settled the entry (a first turn's key is fenced in the record first: settle.ts `once`); here the row says so, and a
   *  create's record goes (no chat was made). */
  private notAdmittedRow(uid: string, route: string): void {
    const u = this.conv.users[uid], rec = this.rec;
    this.maybe.delete(uid);
    if (route === 'create') {
      this.conv = C.patchUser({ ...this.conv, sid: null }, uid, { state: 'notSent', reason: 'ask.createNotMade' });
      if (rec) { void this.dropRec(rec); this.rec = null; }
      return this.publish();
    }
    if (rec && u) {
      if (rec.w && rec.k2 === u.key) { delete rec.w; delete rec.wf; }
      this.settleKw(u.key);
      this.dropK3(u.key);
      this.save();
    }
    this.unTurn(uid);
    this.conv = C.patchUser(this.conv, uid, { state: 'notSent', reason: u?.text ? 'ask.notSentRead' : 'ask.notSentReadGone' });
    this.publish();
  }

  // ---- fork (ask/fork.ts is the pure side) ----
  // A fork is a keyed create that branches from this (pinned, live) chat. It has its own journaled record (`fk`) and no first message:
  // the create leaves only when the journal kept that record, and the person is told "opened" only once the create is SETTLED (the
  // reply names this fork and the journal moved its record to the new session). A lost answer stays unknown and KEEPS its record: the
  // record is what blocks the target, on every page, until a Check (ask/forkRecovery.ts) proves what became of it. A press and a Check
  // of one target exclude each other with the target lock T (journal/locks.ts), which is only ever tried.
  /** The parent's turn boundaries now (a read, never a send), or null when they could not be read. */
  async turnPins(): Promise<readonly number[] | null> {
    const answer = await this.readCuts();
    return answer === 'changed' ? null : answer;
  }
  async validateTrim(turn: number, version: object): Promise<boolean> {
    const rec = this.rec, owner = this.owner, g = this.gen;
    const valid = () => this.live(g) && this.phaseNow === 'ready' && this.owner === owner &&
      this.conv.saved?.version === version && owner.actionable && !this.book.list.length &&
      !this.dormant && !this.suspended && currentAccount() === this.slot.account;
    if (!rec?.s || !Number.isInteger(turn) || turn < 0 || !valid()) return false;
    const cuts = await this.readCuts();
    if (!cuts || cuts === 'changed' || turn + 1 >= cuts.length || !valid()) return false;
    const issue = owner.request;
    const state = await settle(this.io.state(rec.s, rec.r));
    if (!valid() || owner.request !== issue || !state.ok || !owner.accepts(state.b) || !L.isObj(state.b)) return false;
    const b = state.b;
    return b.session_id === rec.s && b.live === true && b.state === 'idle' && !b.current_turn_id &&
      !b.pending_gate && Array.isArray(b.queued_turn_ids) && !b.queued_turn_ids.length &&
      !!owner.incarnation && b.incarnation === owner.incarnation && b.seq === owner.sequence;
  }
  private async readCuts(): Promise<readonly number[] | 'changed' | null> {
    const rec = this.rec, sid = rec?.s, g = this.gen;
    if (!this.jr || !rec || !sid) return null;
    const owner = this.owner, saved = owner.view.saved;
    this.invalidateHistory();
    const stamp = this.issue(rec);
    owner.automatic = stamp;
    const result = await this.readHistory(owner, stamp, sid, rec.r, g);
    if (owner.automatic === stamp) owner.automatic = null;
    if (!this.live(g) || this.owner !== owner || !owner.current(stamp)) return null;
    if (!result.ok || !this.install(stamp, rec, result.b)) {
      this.retryHistory(owner);
      this.publish();
      return null;
    }
    this.publish();
    if (owner.owed) this.historyLater();
    // A shorter read can leave the displayed record intact. Fork and
    // Trim still have no target if the fresh record has no closed turn.
    if (!owner.view.saved?.body.turns_total || (L.isObj(result.b) && result.b.turns_total === 0)) return [];
    if (!owner.actionable || !saved || owner.view.saved.version !== saved.version) return 'changed';
    return saved.cuts;
  }
  /** The parent as the daemon holds it now (GET /state `live`): 'live' only for `live: true`, 'asleep' only for `live: false` (a dormant
   *  chat, which a fork reopens first), 'unknown' for a read that failed or says neither (a fork then stops: nothing is claimed or sent). */
  private parentState(sid: string, r: string): Promise<'live' | 'asleep' | 'unknown'> {
    return Promise.resolve().then(() => this.io.state(sid, r)).then(
      (b) => (L.isObj(b) && b.live === true && b.state === 'idle' && !b.current_turn_id ? 'live' : L.isObj(b) && b.live === false ? 'asleep' : 'unknown'),
      () => 'unknown' as const,
    );
  }
  /** Whether this chat runs on another agent's plan (Claude Code or Antigravity). One read; a failed one says no. */
  async onOtherPlan(): Promise<boolean> {
    const rec = this.rec;
    if (!rec?.s) return false;
    const r = await settle(this.io.delegated(rec.s, rec.r));
    return r.ok && r.b === true;
  }
  /** Forks this chat. `spec`: "from here" (the 0-based turn and the boundary the page read for it); null: the whole chat. One flight per
   *  (chat, turn): a press while one is unsettled joins it. `on`: 'llm' continues the whole chat on a Hoody model, a target of its own. */
  fork(want: F.ForkSpec | null, on?: 'llm'): Promise<F.ForkOutcome> {
    const jr = this.jr, rec = this.rec, parent = rec?.s ?? null;
    const refuse = (key: string, reason: F.ForkReason): Promise<F.ForkOutcome> => Promise.resolve({ k: 'refused', key, reason });
    if (!jr || !rec || !parent || !this.journalReady()) return refuse('ask.notRemembered', 'notRemembered');
    // A dormant parent (a chat the list shows that the computer no longer holds live) is reopened by the press itself (runFork).
    if (this.phaseNow !== 'ready') return refuse('ask.forkNotOpen', 'notOpen');
    if (!this.owner.view.saved?.body.turns_total) return refuse('ask.forkNoTurn', 'notOpen');
    // The boundary the page read for the turn is the one on the turn it shows (conv.ts TurnBlock.pin); a turn the page shows no boundary
    // for (one that finished live, before its history was read) cannot be forked from, and says it changed.
    let spec: { turn: number; pin: number } | null = null;
    if (want) {
      const pin = want.pin ?? this.conv.saved?.cuts[want.turn];
      if (pin === undefined) return refuse('ask.forkChanged', 'changed');
      spec = { turn: want.turn, pin };
    }
    const fid = forkTarget(jr.handle, rec.r, parent, spec ? spec.turn : null, on);
    // A press while one of this page's presses is unsettled joins it (UX only: the target lock and the record are the safety).
    let flights = forkFlights.get(jr.j);
    if (!flights) forkFlights.set(jr.j, (flights = new Map()));
    const flying = flights.get(fid);
    if (flying) return flying;
    if (!this.owner.actionable) return refuse('ask.forkChanged', 'changed');
    const mine = flights;
    const run: Promise<F.ForkOutcome> = this.runFork(jr, rec, parent, spec, on).finally(() => { if (mine.get(fid) === run) mine.delete(fid); });
    mine.set(fid, run);
    return run;
  }
  private async runFork(jr: { j: Journal; handle: string }, rec: AskRecord, parent: string, spec: { turn: number; pin: number } | null, on?: 'llm'): Promise<F.ForkOutcome> {
    const signature = this.conv.saved?.version;
    const g = this.gen, idx = spec ? spec.turn : null, whole = idx === null;
    const fk = { s: parent, i: idx, ...(on ? { on } : {}) };
    const refuse = (key: string, reason: F.ForkReason): F.ForkOutcome => ({ k: 'refused', key, reason });
    const lose = (k1: string, reason: F.ForkReason): F.ForkOutcome => ({ k: 'unknown', k1, key: F.reasonKey(reason, whole), reason });
    // The account this press runs in: every write below is refused if the shown account is another (a record already written stays in its own).
    const acct = currentAccount() ?? '';
    if (!acct || acct !== this.slot.account) return refuse('ask.notRemembered', 'notRemembered');
    const scope = { acct, h: jr.handle, r: rec.r };
    // After every wait: the engine still live and the press's account still the one shown (an account switch during a read reopens,
    // claims and sends nothing in either account).
    const moved = (): F.ForkOutcome | null => (!this.live(g) ? refuse('ask.forkNotOpen', 'notOpen') : currentAccount() !== acct ? refuse('ask.forkAccountMoved', 'account') : null);
    // An agent that does not name the copy onto a Hoody model refuses it: said before anything is reopened, claimed or sent. It is asked
    // once more here, since it may have been updated while this page was open.
    if (on && !L.capOn(this.version, F.ON_HOODY_CAP)) {
      const v = await settle(this.io.version());
      const mv = moved();
      if (mv) return mv;
      if (!v.ok) return refuse('ask.forkStateUnread', 'notRead');
      if (!L.capOn(v.b, F.ON_HOODY_CAP)) return refuse('ask.forkAgentOld', 'refused');
    }
    const [bounds, state0] = await Promise.all([this.readCuts(), this.parentState(parent, rec.r)]);
    const m0 = moved();
    if (m0) return m0;
    if (Array.isArray(bounds) && !bounds.length) return refuse('ask.forkNoTurn', 'notOpen');
    if (bounds === 'changed' || this.conv.saved?.version !== signature) return refuse('ask.forkChanged', 'changed');
    if (bounds === null) return refuse('ask.forkNotRead', 'notRead');
    const pv = F.pinView(bounds, spec);
    if (pv === 'nothing') return refuse('ask.forkNoTurn', 'notOpen');
    // A pin that no longer matches is refused before any reopen: a fork already known to fail reopens nothing.
    if (pv === 'changed') return refuse('ask.forkChanged', 'changed');
    // A parent whose state could not be read is neither proven live nor proven asleep: nothing is reopened, claimed or sent.
    if (state0 === 'unknown') return refuse('ask.forkStateUnread', 'notRead');
    if (state0 === 'asleep') {
      // The parent is not live on the computer (a listed chat it put to sleep): reopen it first, as a person's Send does (attachSession), and
      // read again. Nothing is claimed or sent before it answers live; a reopen that fails says so, and nothing was made.
      const a = await this.attachSession(parent);
      const m1 = moved();
      if (m1) return m1;
      if (a !== 'ok') return refuse(a === 'helperGates' ? 'ask.forkReopenGates' : 'ask.forkReopenFailed', 'notOpen');
      // After a reopen only an explicit live answer goes on: a read that fails or says nothing does not confirm it (the chat may be open
      // again; it stays so, as after a person's Send).
      const state1 = await this.parentState(parent, rec.r);
      const m2 = moved();
      if (m2) return m2;
      if (state1 !== 'live') return refuse('ask.forkReopenUnconfirmed', 'notOpen');
    }
    const body = F.forkBody(rec.r, rec.c, parent, idx, on);
    if (!body) return refuse('ask.notRemembered', 'notRemembered');
    // T: this target, tried once. Another holder (a Check, or a press in another tab) means this press does not go on: it says what is
    // pending, or that the target is busy.
    let hold: ForkHold | null;
    try { hold = await holdIfFree(forkLockName(acct, jr.handle, rec.r, fk)); } catch { return refuse('ask.notRemembered', 'notRemembered'); }
    if (!hold) {
      const at = jr.j.lookupTarget(jr.handle, rec.r, fk, acct);
      return at.t === 'found' ? lose(at.rec.k1, 'pending') : refuse(F.reasonKey('busy', whole), 'busy');
    }
    // T is released here, unless a claimed create outlives the send: then a detached continuation releases it (see `late` below).
    let late: Promise<Late> | null = null;
    let marking: Promise<void> | null = null;
    let k1 = '';
    const out: SendOut = {};
    try {
      // The late grant: the engine ended or the account moved while T was being granted.
      if (!this.live(g)) return refuse('ask.forkNotOpen', 'notOpen');
      if (currentAccount() !== acct) return refuse('ask.notRemembered', 'notRemembered');
      // The record is kept BEFORE the request leaves, by ONE claim in the journal's record update: an unresolved fork of the same target
      // that another tab (or an earlier press) holds is joined, and the capacity refuses; a record that was not kept is a request that
      // was not sent. The keys are minted by the claim, once it owns the fork: a joiner or a refused press mints none.
      const tpl: Omit<AskRecord, 'k1' | 'k2'> = {
        p: this.slot.project, c: rec.c, r: rec.r, s: null, t: null, rc: 'custom', n: null,
        at: this.clock.now(), i: null, q: 0, ph: 'completed', l: 'en', fk,
      };
      const mint = (): { k1: string; k2: string } | null => {
        const a = this.key('create'), b = this.key('turn');
        return a && b ? { k1: a, k2: b } : null;
      };
      let claim = await jr.j.claimFork(jr.handle, tpl, mint, acct);
      // At the marker bound, the reply-pending marks whose press has ended (a closed page, a clear the store refused) are drained first
      // (forkRecovery.ts drainReplyPending; one of this very target under the T this press holds), and the claim is asked once more.
      if (claim.t === 'marks' && (await drainReplyPending(jr.j, acct, hold))) claim = await jr.j.claimFork(jr.handle, tpl, mint, acct);
      if (claim.t === 'join') return lose(claim.rec.k1, 'pending');
      if (claim.t === 'full') return refuse('ask.forkFull', 'full');
      if (claim.t === 'marks') return refuse('ask.forkMarksFull', 'refused');
      if (claim.t === 'lost') return refuse('ask.notRemembered', 'notRemembered');
      k1 = claim.k1;
      markMaking(jr.j, k1, true);
      // The engine ended while the claim waited: nothing was sent and no entry exists, so this claim is ours to release. A record that
      // cannot be removed now is an orphan a Check (or the next claim of the target) recovers.
      if (!this.live(g)) { await this.release(jr, rec.r, k1, acct); return refuse('ask.forkNotOpen', 'notOpen'); }
      // A wake or reattach can change the observation generation. Ask for
      // the cuts after the final state response and check the original view.
      const validate = async () => await this.parentState(parent, rec.r) === 'live' && !moved()
        && !!(await this.turnPins())?.length && this.conv.saved?.version === signature;
      let valid = await validate();
      // A replay boundary can arrive in the same tick as the wake response.
      // Recheck once for that newer demand, with the same captured signature.
      if (this.owner.owed && this.conv.saved?.version === signature && !moved()) valid = await validate();
      if (!valid || moved() || !this.owner.actionable) {
        await this.release(jr, rec.r, k1, acct);
        return refuse('ask.forkChanged', 'changed');
      }
      const owner = this.rd && this.rd.state === 'ready' ? this.rd.owner : '';
      const want = { realm: rec.r, container: rec.c, owner, parent, idx };
      try {
        // The reply is judged by the journal's own verdict (`accepts`): one that is not this fork is unknown, so it settles nothing and
        // never moves the record to a session this fork did not make. The entry is written (and read back) before this runs; the claim is
        // read again under the record lock right before the request is posted: a claim freed meanwhile (records.ts claimFork frees a
        // claim that has no entry) is never posted - nothing is claimed, the door revokes the entry, and the press is a not-sent.
        await this.sendJ(
          { route: 'create', r: rec.r, key: k1 },
          async (t) => {
            if (!(await jr.j.forkHeld(jr.handle, rec.r, k1, acct))) throw new NotSentErr('notKept');
            return this.io.create(body, k1, rec.r, tix(...t));
          },
          undefined,
          // A reply that PROVES another binding (checkStarted MISMATCH: another computer, realm or owner) is refused, as a chat's create is:
          // the journal's settlement drops the record, never moves it to that session, and leaves the key's "bound elsewhere" marker in the
          // same update (records.ts refuseCreate), on which every Check refuses: the by-key receipt a Check reads carries no binding.
          (b) => (forkBoundElsewhere(b, want) ? 'refuse' : !F.checkForked(b, want)),
          out,
        );
      } catch (e0) {
        late = out.late ?? null;
        if (e0 instanceof NotSentErr) {
          // Never asked: no chat was made, so its record goes with the refusal. A record that cannot be removed does not change the
          // refusal (the claim has no entry: the next claim of the target frees it, or a Check).
          await this.release(jr, rec.r, k1, acct);
          const key = this.notSentReason(e0);
          return refuse(key, F.refusalReason(key));
        }
        // Decided by the journal's verdict first, never by the words of the error.
        const v = e0 instanceof SentErr ? e0.v : null;
        if (v && v.t === 'notAdmitted') {
          await this.release(jr, rec.r, k1, acct);
          if (v.why === 'retired') return refuse(F.reasonKey('none', whole), 'none');
          const key = F.forkRefusal(e0 instanceof SentErr ? e0.e : e0).key;
          return refuse(key, F.refusalReason(key));
        }
        // Unknown (a lost answer, a 404, a doubt, an unexpected throw): the record stays, and a Check recovers it.
        return lose(k1, 'lost');
      }
      const v = out.v;
      // Bound elsewhere: nothing of this fork may route a turn to that session. Refused whether or not the settlement was kept. One that
      // was not (owed) keeps the record as it was, so this press keeps T until the marker is written (holdUntilMarked): while T is held no
      // Check of any tab opens it (forkRecovery.ts).
      if (v && v.t === 'settled' && v.why === 'refused') {
        if (out.settled !== 'done' && v.sid) marking = this.holdUntilMarked(jr, rec.r, k1, v.sid, acct);
        return refuse('ask.forkElsewhere', 'refused');
      }
      // Settled: certified only when the journal's settlement is kept (done) AND the record is read back at the new session.
      const sid = v && v.t === 'settled' && v.sid !== undefined ? v.sid : null;
      const at = sid ? jr.j.lookupK1(jr.handle, rec.r, k1, acct) : null;
      if (sid && out.settled === 'done' && at && at.t === 'found' && at.rec.s === sid && at.rec.k1 === k1 && F.sameForkOrigin(at.rec.fk, tpl.fk)) return { k: 'opened', sid, k1 };
      return lose(k1, 'handoff');
    } finally {
      if (k1) markMaking(jr.j, k1, false);
      // A claimed create that outlived the send (the engine ended while it was in flight) keeps T until its own reply is classified and
      // settled: a late typed refusal drops the record here, under T, and nothing else moves after T is released. Every path then clears
      // the claim's reply-pending mark (records.ts `rp`): this press's reply can no longer make a marker.
      const pendingLate = late ?? out.late ?? null;
      if (pendingLate) void this.afterLate(jr, scope, k1, pendingLate, hold);
      else if (marking) void marking.finally(() => this.releaseT(jr, scope, k1, hold));
      else void this.releaseT(jr, scope, k1, hold);
    }
  }
  /** The tail of a send whose create was in flight when the engine ended: waits for the call's own settlement, drops the record when the
   *  agent definitely refused it (the proof is the verdict), and only then releases T. A reply that proved another binding whose
   *  settlement is owed keeps T until the marker is written, as on the press's own path (holdUntilMarked). Never rejects. */
  private async afterLate(jr: { j: Journal; handle: string }, scope: { acct: string; h: string; r: string }, k1: string, late: Promise<Late>, hold: ForkHold): Promise<void> {
    try {
      const l = await late;
      if (l.v.t === 'notAdmitted') await this.release(jr, scope.r, k1, scope.acct);
      else if (l.v.t === 'settled' && l.v.why === 'refused' && l.settled !== 'done' && l.v.sid) await this.holdUntilMarked(jr, scope.r, k1, l.v.sid, scope.acct);
    } catch { /* an unknown settlement keeps the record */ }
    finally { await this.releaseT(jr, scope, k1, hold); }
  }
  /** The end of a press's T: T is released at once (its holding time is unchanged), then its claim's reply-pending mark is cleared (k1: a
   *  claim was made); the hold is the proof that this press held the fork's T until its own reply was settled. A mark that cannot be
   *  cleared stays (the fork keeps counting toward MARKS_MAX until a Check that takes T clears it, or the record goes). Never rejects. */
  private async releaseT(jr: { j: Journal; handle: string }, scope: { acct: string; r: string }, k1: string, hold: ForkHold): Promise<void> {
    try { hold.release(); } catch { /* released */ }
    try { if (k1) await jr.j.clearReplyPending(hold, jr.handle, scope.r, k1, scope.acct); } catch { /* the mark stays */ }
  }
  /** Writes the "bound elsewhere" marker of a refused fork whose settlement is owed, until it is kept: at once, then after doubling waits up
   *  to 30 s, for as long as the page lives (fail closed: T stays held meanwhile). Independent of the engine's life. Never rejects. */
  private holdUntilMarked(jr: { j: Journal; handle: string }, realm: string, k1: string, sid: string, acct: string): Promise<void> {
    return new Promise<void>((done) => {
      const attempt = (n: number): void => {
        void (async () => {
          let ok = false;
          try {
            const lk = jr.j.lookupK1(jr.handle, realm, k1, acct);
            ok = (lk.t === 'found' && !!lk.rec.xb) || (currentAccount() === acct && (await jr.j.markElsewhere(jr.handle, realm, k1, sid)));
          } catch { ok = false; }
          if (ok) done();
          else this.clock.set(() => attempt(n + 1), Math.min(1000 * 2 ** Math.min(n, 5), 30000));
        })();
      };
      attempt(0);
    });
  }
  /** Removes this press's claim from the document. A document that refuses is asked twice more; false when the claim still stays. */
  private async release(jr: { j: Journal; handle: string }, realm: string, k1: string, acct: string): Promise<boolean> {
    for (let i = 0; i < 3; i++) if (await jr.j.drop(jr.handle, realm, null, k1, acct)) return true;
    return false;
  }
  /** The recovery of this chat's computer and realm (ask/forkRecovery.ts), or null when the chat is not journaled. */
  private forkRecovery(): ForkRecovery | null {
    const jr = this.jr, rec = this.rec, g = this.gen;
    if (!jr || !rec || !this.journalReady()) return null;
    return new ForkRecovery({ io: this.io, j: jr.j, handle: jr.handle, realm: rec.r, acct: this.slot.account, alive: () => this.live(g) });
  }
  /** Checks the pending fork of create key k1 (never sends it). */
  checkFork(k1: string): Promise<F.ForkOutcome> {
    const fr = this.forkRecovery();
    // Every Check answer is stamped by checkAnswer (the host's forkNow guard reads it), this one included.
    return fr ? fr.check(k1) : Promise.resolve(checkAnswer({ k: 'refused', key: 'ask.notRemembered', reason: 'notRemembered' }, this.slot.account, k1));
  }
  /** Hides the row of a pending fork (display only). */
  hideFork(k1: string): Promise<boolean> { return this.forkRecovery()?.hide(k1) ?? Promise.resolve(false); }
  /** The unconfirmed forks of this chat's computer and realm, or null when they cannot be read now. */
  forkRows(): ForkRow[] | null { return this.forkRecovery()?.pending() ?? null; }
  /** Where the fork `sid` lives, for a host that opens it: the computer's handle, the realm and the session. */
  chatRefOf(sid: string): { computer: string; realm: string; sid: string } | null {
    const jr = this.jr;
    return jr && L.seg(sid) ? { computer: jr.handle, realm: this.realm, sid } : null;
  }
  // ---- the first message: ONE gate ----
  /** Whether the row is the chat's first message, still unsettled: the create row, or the row holding the key the chat owes. */
  private isFirstRow(u: C.UserMsg): boolean {
    const rec = this.rec;
    if (!this.jr || !rec || u.via === 'command') return false;
    // The identity is the ROW's: a row seen as the chat's first message stays one when this page learns another tab's
    // turn (rec.t), until it settles; the gate then judges it against the durable record. Only a row met while no turn was known is one.
    if (this.firstRows.has(u.id)) return true;
    return !rec.t && (u.via === 'create' || (!!u.key && u.key === rec.k2));
  }
  /** The rows that were the chat's first message while no turn was known (see isFirstRow); pruned with the rows. */
  private readonly firstRows = new Set<string>();
  private markFirstRows(): void {
    const rec = this.rec;
    if (!this.jr || !rec) return;
    for (const id of this.firstRows) if (!this.conv.users[id]) this.firstRows.delete(id);
    if (rec.t) return;
    for (const u of Object.values(this.conv.users)) if (!this.firstRows.has(u.id) && this.isFirstRow(u)) this.firstRows.add(u.id);
  }
  /** The engine takes the durable record as its own (display and preparation only; it authorizes nothing). */
  private adoptRec(st: { rec: JRec }): void {
    const { h: _h, ...r } = st.rec;
    this.rec = { ...r };
    this.ptr = { k1: r.k1, k2: r.k2, t: r.t };
    if (r.s) this.conv = { ...this.conv, sid: r.s };
  }
  /** The rows of the dock say what the gate found, when it sent nothing. Text is always kept. */
  private show(uid: string, st: FirstState, mode: 'owed' | 'supersede'): void {
    const u = this.conv.users[uid];
    if (!u) return;
    const text = !!u.text;
    const set = (patch: Partial<C.UserMsg>): void => { this.conv = C.patchUser(this.conv, uid, patch); this.publish(); };
    if (st.id !== 'R0' && st.id !== 'R1') this.adoptRec(st);
    // Proven never sent (the record's na): no doubt is left, so the row is no longer one that "may have gone through".
    const taken = (): void => { this.maybe.delete(uid); set({ state: 'notSent', reason: 'ask.takenElsewhere' }); };
    switch (st.id) {
      case 'R0': return set({ state: 'unknown', reason: 'ask.checkFailed' });
      case 'R1': return set({ state: 'unknown', reason: 'ask.chatMissing' });
      case 'R2': return set({ state: 'unknown', reason: 'ask.createSaving' });
      case 'R3': return set(text ? { state: 'notSent', reason: 'ask.createUnopenable' } : { state: 'refused', reason: 'ask.createUnopenable' });
      case 'R4':
        set({ state: 'unknown', reason: 'ask.firstElsewhere' });
        // The chat exists on the agent: its state is read (a read, never a send), so the page shows it and follows the turn when it starts.
        if (this.phaseNow === 'ready') { this.readAuto(); this.recon('first'); }
        return;
      case 'R5':
        if (mode === 'supersede') return set({ state: 'notSent', reason: 'ask.takenElsewhere' });
        return u.state === 'sending' && this.admitted.has(uid) ? undefined : set({ state: 'unknown', reason: 'ask.otherTab' });
      case 'R6':
        // Not sent only on evidence (the claim that moved this key was read under the lock with no turn and no entry): a key the person
        // merely stopped tracking may have been admitted, and says nothing.
        if (text) return notAdmitted(st.rec, u.key) ? taken() : set({ state: 'unknown', reason: 'ask.otherTab' });
        return this.removeRow(uid);
      case 'R7':
        // The row's OWN key PROVEN never to have reached the agent (na: a claim or fence that ran while no turn of it existed) is judged
        // before any turn is attributed to it, whatever k2 and t the record carries now. The person's dismissal (dk) is
        // no such proof. A row without text has nothing to lose: it follows the turn.
        if (text && notAdmitted(st.rec, u.key)) return taken();
        if (mode === 'owed' && st.rec.k2 === u.key) return this.adoptTurn(this.gen, uid);
        if (!text) return this.adoptTurn(this.gen, uid);
        // A message this page typed in the gate never left (supersede). An owed row not fenced says nothing more: a later k2 proves
        // nothing about it.
        if (mode === 'supersede') return set({ state: 'notSent', reason: 'ask.takenElsewhere' });
        return set({ state: 'unknown', reason: 'ask.otherTab' });
    }
  }
  /** A handed-off first message: Not sent from here, text kept, and offered back to the composer (the panel takes it at once). */
  private handOff(uid: string): void {
    this.maybe.delete(uid);
    this.conv = C.patchUser(this.conv, uid, { state: 'notSent', reason: 'ask.handedOff' });
    this.publish();
  }
  /** Rows whose text goes back to the composer as a draft (the panel calls takeBack for each): a handed-off first message, and one
   *  another tab took over (its text never left, so the person decides). Not one whose files the draft has no room for: it keeps its Edit. */
  restorable(): string[] {
    return Object.values(this.conv.users).filter((u) => (u.reason === 'ask.handedOff' || u.reason === 'ask.takenElsewhere' || u.reason === 'ask.queuedNext.pageEnded') && !!u.text && this.canTakeBack(u) && !this.withDraft(u).refused.length).map((u) => u.id);
  }
  /** A message of this page the agent turned away, its words not back at the box yet (rowActions canComeBack). */
  private comesBack(u: C.UserMsg): boolean { return !u.back && !!u.key && !!u.text && C.wentAway(this.conv, u); }
  /** Those messages, oldest first. `fits`: the draft has room for the files. The panel puts them into its box while nothing stands there. */
  turnedAway(): { id: string; text: string; fits: boolean }[] {
    return Object.values(this.conv.users).filter((u) => this.comesBack(u)).map((u) => ({ id: u.id, text: u.text, fits: !this.withDraft(u).refused.length }));
  }
  /** The one predicate for a row whose text can come back to the composer: Not sent, no doubt left (not a row that may have gone through),
   *  in a chat that exists, or, where none does yet, a first message that waits for its plan (its create never left) or one with files
   *  (carried here from the chat that refused them: Edit is its only way on, also while another first message is on its way). Not a
   *  page's start with choices of its own: sent from the box its words would go without them. restorable() and takeBack() both read it. */
  private canTakeBack(u: C.UserMsg): boolean {
    if (u.state !== 'notSent' || this.maybe.has(u.id)) return false;
    if (this.rec?.s) return true;
    if (hasAtt(u)) return !this.rec || this.rowKey.get(u.id) !== this.rec.k1;
    return !this.rec && !u.ownChoices && u.reason.startsWith('ask.planOut.');
  }
  private removeRow(uid: string): void {
    const users = { ...this.conv.users };
    delete users[uid];
    this.maybe.delete(uid);
    this.conv = { ...this.conv, users, loose: this.conv.loose.filter((x) => x !== uid) };
    this.publish();
  }
  /** The first message of a chat that has (or is getting) a session. `owed`: the row's own key, which never left. `supersede`: a retyped
   *  message under a fresh key, which takes the first message over. `proof`: this call's own fresh create reply. */
  private firstTurn(uid: string, mode: 'owed' | 'supersede', proof?: { sid: string }): void {
    if (!this.jr || !this.conv.users[uid] || !this.rec) return;
    // A person's Send while this row's gate is still clearing (its exit already published the row Not sent, so a subscriber may
    // resend from that publish, before the gate lets go): it runs once the gate clears, never dropped with the row left sending.
    if (this.gating.has(uid)) { if (mode === 'supersede') this.regate.add(uid); return; }
    this.gating.add(uid);
    this.intents.set(uid, 'first');
    const g = this.gen;
    // Publishes when the gate clears: quiet() waits on `gating`, and the final row state was published while it still held the uid.
    // Returns whether a Send waited for it (that Send's row is then `sending` under its own fresh key, not this gate's).
    const done = (): boolean => {
      if (g !== this.gen) return false;
      this.gating.delete(uid); this.intents.delete(uid);
      const again = this.regate.delete(uid);
      this.publish();
      return again;
    };
    // The waiting Send goes as resend() would have sent it, if its row still waits to go.
    const resume = (again: boolean): void => { if (again && this.live(g) && this.conv.users[uid]?.state === 'sending') this.routeOut(uid); };
    this.runFirst(uid, mode, proof, g).then(() => resume(done()), () => {
      done();
      // Fail closed: nothing is known of what the gate did, so the row says so (a Send that waited for it included: it is not
      // run after a gate that failed this way).
      if (this.live(g) && this.conv.users[uid]?.state === 'sending') { this.conv = C.patchUser(this.conv, uid, { state: 'unknown', reason: 'ask.checkFailed' }); this.publish(); }
    });
  }
  private async runFirst(uid: string, mode: 'owed' | 'supersede', proof: { sid: string } | undefined, g: number): Promise<void> {
    const jr = this.jr as { j: Journal; handle: string };
    const u0 = this.conv.users[uid], rec0 = this.rec;
    if (!u0 || !rec0) return;
    const K = u0.key, k1 = rec0.k1, realm = rec0.r, acct = this.slot.account;
    const row = (): C.UserMsg | undefined => this.conv.users[uid];
    const read = (): FirstState => jr.j.firstState(jr.handle, realm, k1, K);
    const goes = (st: FirstState): st is Extract<FirstState, { sid: string }> => st.id === 'R4' || (mode === 'supersede' && st.id === 'R6');
    // 1. what the store says; the record is adopted for display and preparation (it authorizes nothing)
    const st1 = read();
    if (!goes(st1)) return this.show(uid, st1, mode);
    this.adoptRec(st1);
    const S = st1.sid;
    // A row without its text (a reload) never reaches the network: it says the message may still be sent from another tab.
    if (!u0.text) return this.show(uid, st1, mode);
    // The cut: a first message that reached R4 by a handoff (anything but this call's own create reply) is never
    // sent by the page. Its text goes back to the composer as a draft; the person presses Send (a supersede under a fresh key).
    if (mode === 'owed' && proof?.sid !== S) return this.handOff(uid);
    // 2. the session is live: this call's own create reply proves it (owed); a person's Send (supersede) attaches first
    this.conv = C.patchUser(this.conv, uid, { state: 'sending', reason: '' });
    this.publish();
    if (proof?.sid !== S) {
      const live = await this.attachSession(S);
      if (!this.live(g) || !row()) return;
      if (live !== 'ok') { this.conv = C.patchUser(this.conv, uid, { state: 'notSent', reason: wakeReason(live) }); return this.publish(); }
    }
    // 3. the session's approval mode, before the lock (nothing that awaits the network runs inside it but the admit)
    if (!(await this.prepAuto(uid, mode))) return;
    if (!this.live(g) || !row()) return;
    // 4. the chat lock: one first message of one chat at a time, across tabs
    const hold = await holdChatLock(acct, jr.handle, realm, k1, { ms: LOCK_WAIT_MS, set: (fn, ms) => this.clock.set(fn, ms), clear: (id) => this.clock.clear(id) });
    if (!hold.ok) {
      // Nothing left: a person's Send (supersede) is Not sent (Send again); the own create reply's row stays unknown + Check.
      if (this.live(g) && row()) { this.conv = C.patchUser(this.conv, uid, { state: mode === 'supersede' ? 'notSent' : 'unknown', reason: 'ask.lockUnavailable' }); this.publish(); }
      return;
    }
    try {
      if (!this.live(g) || !row()) return;
      const st = read();                                          // THE authorizing read
      if (!goes(st)) return this.show(uid, st, mode);
      if (mode === 'supersede') {
        const c = await jr.j.claimFirst(jr.handle, realm, S, k1, K);
        if (!this.live(g) || !row()) return;
        if (c !== 'ok') { this.conv = C.patchUser(this.conv, uid, { state: 'notSent', reason: c === 'taken' ? 'ask.takenElsewhere' : 'ask.notRemembered' }); return this.publish(); }
      }
      const fin = mode === 'supersede' ? read() : st;
      if (fin.id !== 'R4') return this.show(uid, fin, mode);
      this.adoptRec(fin);
      (this.rec as AskRecord).ph = 'sending';
      this.inGate = uid;
      try { this.dispatch(uid); if (row()?.state === 'sending') this.admitted.add(uid); } finally { this.inGate = null; }
    } finally { hold.release(); }
  }
  /** The session's approval mode before the first message: true when the message may go (armAuto says the row itself when it may not). */
  private prepAuto(uid: string, mode: 'owed' | 'supersede'): Promise<boolean> {
    return new Promise<boolean>((res) => {
      const ok = (): void => res(true), no = (): void => res(false);
      if (mode === 'owed') return this.armAuto(uid, ok, no, true);
      if (!this.auto.cap || this.wantAuto) return ok();
      const sid = this.rec?.s ?? null, off = this.auto.on === false;
      this.readAuto((known) => {
        if (this.modeStands(known, sid, off)) return ok();
        this.armAuto(uid, ok, no);
      }, true, true);
    });
  }
  /** Attaches a recovered (allocated, or not proven live) session by id: 'ok' when it answered, 'helperGates' on 400
   *  helper_gates_unavailable, the words of loginStopped when the agent refused it for its own Hoody login (the next message signs it in
   *  first), else 'failed'. The lease ticket the attach route requires comes from the handle. */
  private attachSession(sid: string): Promise<Woken> {
    const rec = this.rec;
    if (!rec) return Promise.resolve('failed');
    // Every reopen resends helper_gates (they are never saved). A session started without them answers 400 helper_gates_unavailable:
    // a refusal (the reopen did not happen), never retried without them (there is no fallback for an older session).
    const body = L.createBody(rec.r, rec.c, { helperGates: true }), ticket = this.leaseHandle(rec.r)?.mintTicket(leaseRoutes.attach, null);
    if (!body || !ticket) return Promise.resolve('failed');
    // An attach asserts an approval policy and never sets one: the reopen asserts none, so the chat keeps its own (a Strict chat would
    // refuse a `default` assertion, approval_policy_unsatisfiable).
    const { approval: _asserted, ...reopen } = body;
    const g = this.gen;
    return settle(this.io.attach({ ...reopen, attach: sid }, rec.r, tix(ticket))).then((r) => {
      if (r.ok) return 'ok';
      const login = this.live(g) ? this.loginStopped(r.e) : null;
      if (login) return login;
      const code = codeOf(r.e);
      // 404 not_found: the computer no longer has this chat (a chat never written to is discarded once it sleeps; an id it cannot see
      // answers the same).
      return code === 'helper_gates_unavailable' ? 'helperGates' : code === 'not_found' && L.isObj(r.e) && r.e.status === 404 ? 'gone' : 'failed';
    });
  }
  private checkCommand(uid: string): void {
    if (this.jr) return this.checkJ(uid);
    const g = this.gen, rec = this.rec as AskRecord, u = this.conv.users[uid];
    if (!u || !u.commandId || !rec.s || this.cmdChecks.has(uid)) return;
    this.cmdChecks.add(uid);
    this.conv = C.patchUser(this.conv, uid, { reason: '' });
    this.publish();
    void settle(this.io.commandGet(rec.s, u.commandId, rec.r)).then((r) => {
      if (g === this.gen) this.cmdChecks.delete(uid);
      const now = this.conv.users[uid]?.state;
      if (!this.live(g) || (now !== 'unknown' && now !== 'queued')) return;
      const b = r.ok && L.isObj(r.b) && r.b.command_id === u.commandId ? r.b : null;
      const st = b ? String(b.state || '') : '';
      if (st === 'queued') { this.conv = C.patchUser(this.conv, uid, { state: 'queued', reason: '', ...(this.wd404.delete(uid) ? { wd: 'off' as const } : {}) }); return this.publish(); }
      if (st === 'superseded' && b && b.reason === 'withdrawn') { this.withdrawnProven(uid); return this.publish(); }
      if (st !== 'committed' && st !== 'superseded' && st !== 'refused' && st !== 'failed') {
        // No answer, or a state this page does not know: nothing is settled.
        this.conv = C.patchUser(this.conv, uid, { reason: 'ask.checkFailed' });
        return this.publish();
      }
      this.dropK3(u.key);
      // Committed: into the running turn, a turn already shown, or a new turn, which is adopted (its stream and
      // questions show at once, with or without the text).
      if (st === 'committed' && b) { this.maybe.delete(uid); this.commandCommitted(uid, String(b.how || ''), L.seg(b.turn_id) ? b.turn_id : ''); }
      else this.textlessSettled(uid, st);
      this.publish();
    });
  }
  private textlessSettled(uid: string, state: string): void {
    this.maybe.delete(uid);
    this.conv = C.patchUser(this.conv, uid, state === 'committed' ? { state: 'sent', reason: '' } : { state: state === 'superseded' ? 'superseded' : 'refused', reason: 'ask.failed' });
  }
  /** The person removes a row the page cannot settle by itself: a follow-up that is queued or text-less, a turn a
   *  reload left without its text, one sent too long ago to check, or one a reused key left undecidable. Its key
   *  goes; nothing is sent. */
  dismiss(uid: string): void { this.dismissRow(uid, false); }
  /** Edit or Remove on a queued follow-up: the agent is asked, once per press, to take it back (POST …/withdraw, by its command id). Only
   *  `withdrawn` removes the row (and, for Edit, returns its text for the composer); `taken` and `ended` keep it and say what is true; a
   *  definite refusal keeps it queued; a lost answer is unknown: the row stays, offers no second press, and Check status reads the
   *  receipt (withdrawnProven). Nothing is ever sent again under the row's key. */
  async withdraw(uid: string, then: 'remove' | 'edit'): Promise<WithdrawOutcome> {
    const u = this.conv.users[uid], rec = this.rec;
    // Edit brings back the text only: a row with files is removed, never edited (its files would be lost on the way back).
    if (!u || !canWithdraw(u) || !rec?.s || (then === 'edit' && (!u.text || fileCount(u) > 0))) return { k: 'refused', code: 'not_withdrawable' };
    const g = this.gen, cmd = u.commandId as string;
    this.wdIntent.set(uid, then);
    this.conv = C.patchUser(this.conv, uid, { wd: 'sending', reason: '' });
    this.publish();
    let r: Settled;
    try { r = await settle(this.io.withdraw(rec.s, cmd, rec.r)); } catch (e) { r = { ok: false, e }; }
    if (!this.live(g)) return { k: 'unknown' };
    const now = this.conv.users[uid];
    if (r.ok) {
      const b = L.isObj(r.b) ? r.b : null;
      const c0 = b && L.isObj(b.command) && b.command.command_id === cmd ? b.command : null;
      // The receipt must agree with the outcome, as the agent decides it (withdrawCommand): withdrawn only with superseded/withdrawn;
      // taken with committed, or queued while a delivery holds it; ended with any other settled state. Anything else is no answer (unknown).
      const st0 = c0 ? String(c0.state || '') : '';
      const wdn = st0 === 'superseded' && c0?.reason === 'withdrawn';
      const out0 = c0 ? b?.outcome : null;
      const agrees = out0 === 'withdrawn' ? wdn
        : out0 === 'taken' ? st0 === 'committed' || st0 === 'queued'
        : out0 === 'ended' ? !wdn && (st0 === 'superseded' || st0 === 'refused' || st0 === 'failed')
        : false;
      const c = agrees ? c0 : null;
      const out = agrees ? out0 : null;
      if (out === 'withdrawn') {
        this.wdIntent.delete(uid);
        if (!now) return { k: 'withdrawn' };
        const text = now.text;
        this.dropWithdrawn(uid);
        return then === 'edit' && text && !this.conv.users[uid] ? { k: 'withdrawn', text } : { k: 'withdrawn' };
      }
      if (c && (out === 'taken' || out === 'ended')) {
        this.wdIntent.delete(uid);
        if (!now) return { k: out };
        const st = String(c.state || '');
        if (out === 'taken') {
          // Already on its way (or in the conversation): nothing was taken back. A committed receipt settles the row as sent now.
          this.conv = C.patchUser(this.conv, uid, { wd: 'taken' });
          if (st === 'committed' && now.state === 'queued') { this.dropK3(now.key); this.maybe.delete(uid); this.commandCommitted(uid, String(c.how || ''), L.seg(c.turn_id) ? c.turn_id : ''); }
          this.publish();
          return { k: 'taken' };
        }
        // It had ended without reaching the chat (a stop came first, a hook refused it): the receipt's own outcome, as a read would show it.
        this.dropK3(now.key);
        this.maybe.delete(uid);
        if (now.state === 'queued' || now.state === 'unknown') {
          this.conv = C.patchUser(this.conv, uid, st === 'superseded'
            ? { state: 'superseded', reason: '', wd: undefined }
            : { state: 'refused', reason: c.reason === 'hook' ? 'ask.refusedHook' : 'ask.failed', wd: undefined });
        }
        this.publish();
        return { k: 'ended' };
      }
    } else {
      const e = L.isObj(r.e) ? r.e : null;
      const code = codeOf(r.e);
      const status = e && typeof e.status === 'number' ? e.status : 0;
      // Definite: refused before anything was applied (notApplied), never sent (not_sent, stale), or any 4xx. Everything else may
      // have been applied (a lost answer, a 5xx, withdraw_unconfirmed): unknown.
      const definite = !!e && e.kind !== 'pending' && e.pending !== true
        && (e.notApplied === true || e.kind === 'not_sent' || e.kind === 'stale' || (status >= 400 && status < 500));
      if (definite) {
        this.wdIntent.delete(uid);
        if (!now) return { k: 'refused', code: code || 'failed' };
        if (status === 404 && now.state === 'queued') { this.wd404.add(uid); this.conv = C.patchUser(this.conv, uid, { wd: 'unknown', reason: '' }); }
        else if (status === 404 || code === 'command_not_withdrawable') this.conv = C.patchUser(this.conv, uid, { wd: 'off', reason: '' });
        else if (code === 'session_closed') this.conv = C.patchUser(this.conv, uid, { wd: 'closed', reason: '' });
        else this.conv = C.patchUser(this.conv, uid, { wd: undefined, reason: 'ask.withdrawFailed' });
        this.publish();
        // A 404 is an agent without the route OR a command (or chat) it no longer has: the row is read back (Check status, a read),
        // so its own receipt says which; an old agent's still reads queued and the row stays as it always was.
        if (status === 404 && this.conv.users[uid]?.state === 'queued') this.check(uid);
        return { k: 'refused', code: code || (status === 404 ? 'not_found' : 'failed') };
      }
    }
    if (now && now.state === 'queued') { this.conv = C.patchUser(this.conv, uid, { wd: 'unknown', reason: '' }); this.publish(); }
    return { k: 'unknown' };
  }
  /** A receipt or an event says the message was withdrawn (state superseded, reason withdrawn). While this page's own press is still out,
   *  its answer decides (it carries Edit's text). After a Remove the row goes; otherwise it stays as Taken back, with its text for Edit
   *  (never Send again: its key keeps answering the withdrawn receipt). */
  private withdrawnProven(uid: string): void {
    const u = this.conv.users[uid];
    if (!u || u.state === 'sent' || u.wd === 'sending') return;
    this.maybe.delete(uid);
    const intent = this.wdIntent.get(uid);
    this.wdIntent.delete(uid);
    if (intent === 'remove') return this.dropWithdrawn(uid);
    this.dropK3(u.key);
    this.conv = C.patchUser(this.conv, uid, { state: 'notSent', reason: 'ask.withdrawn', wd: undefined });
  }
  /** A withdrawn row goes the way a dismissed one does (its key and journal entry with it). If the journal keeps the entry, the row stays
   *  as Taken back instead: it is never left looking queued. */
  private dropWithdrawn(uid: string): void {
    const u = this.conv.users[uid];
    if (!u) return;
    if (u.state !== 'queued' && u.state !== 'unknown') this.conv = C.patchUser(this.conv, uid, { state: 'queued' });
    this.dismissNow(uid, false);
    if (this.conv.users[uid]) { this.conv = C.patchUser(this.conv, uid, { state: 'notSent', reason: 'ask.withdrawn', wd: undefined }); this.publish(); }
  }
  /** `gone`: the store no longer holds the row's entry (it was dismissed or settled in another tab), so the row goes whatever its
   *  reason; the person's own dismissal is limited to the rows below (every unsettled row of a journaled engine). */
  private dismissRow(uid: string, gone: boolean): void {
    const u = this.conv.users[uid];
    if (!u || (u.state !== 'unknown' && u.state !== 'queued' && !(u.state === 'notSent' && !u.text && this.jr))) return;
    // Dismiss the owed first message under the chat lock before another tab can send it.
    // The row goes only when the store kept that.
    const rec0 = this.rec;
    if (this.jr && !gone && rec0?.s && !rec0.t && this.isFirstRow(u)) {
      if (this.dismissing.has(uid)) return;
      this.dismissing.add(uid);
      void this.dismissFirst(uid).finally(() => { this.dismissing.delete(uid); });
      return;
    }
    this.dismissNow(uid, gone);
  }
  /** The person dismisses a first message row of a chat that has a session: R4 is claimed null (the key can never be sent) under the chat lock. */
  private async dismissFirst(uid: string): Promise<void> {
    const jr = this.jr as { j: Journal; handle: string };
    const g = this.gen, u = this.conv.users[uid], rec = this.rec;
    if (!u || !rec || !rec.s) return;
    const hold = await holdChatLock(this.slot.account, jr.handle, rec.r, rec.k1, { ms: LOCK_WAIT_MS, set: (fn, ms) => this.clock.set(fn, ms), clear: (id) => this.clock.clear(id) });
    if (!hold.ok) {
      if (this.live(g) && this.conv.users[uid]) { this.conv = C.patchUser(this.conv, uid, { reason: 'ask.lockUnavailable' }); this.publish(); }
      return;
    }
    try {
      if (!this.live(g) || !this.conv.users[uid]) return;
      const st = jr.j.firstState(jr.handle, rec.r, rec.k1, u.key);
      if (st.id === 'R4') {
        const c = await jr.j.claimFirst(jr.handle, rec.r, st.sid, rec.k1, null);
        if (!this.live(g) || !this.conv.users[uid]) return;
        if (c === 'taken') { this.firstTurn(uid, 'owed'); return; }
        if (c !== 'ok') { this.conv = C.patchUser(this.conv, uid, { reason: 'ask.notRemembered' }); return this.publish(); }
      } else if (st.id === 'R0') { this.conv = C.patchUser(this.conv, uid, { reason: 'ask.checkFailed' }); return this.publish(); }
      this.dismissNow(uid, false, st.id === 'R4');
    } finally { hold.release(); }
  }
  private dismissNow(uid: string, gone: boolean, claimed = false): void {
    const u = this.conv.users[uid];
    if (!u) return;
    const rec = this.rec;
    const drops = !!rec && this.dropsRecord(u);
    // The person's own dismissal is the proof (journal/proof.ts); a row whose entry the store no longer holds needs none. When the
    // dismissal also drops the chat record, the record goes first and the entries only after the store kept that (a refused drop leaves
    // the row and its entry).
    if (this.jr && !gone && !drops && !this.dismissEntries(u)) return;
    const may = gone || !!this.jr || u.reason === 'ask.cannotTell' || u.reason === 'ask.tooOld' || u.reason === 'ask.notStarted' || (u.via === 'turn' && !u.text) || (u.via === 'command' && (!u.text || u.state === 'queued'));
    if (!may) return;
    if (drops && rec && this.jr && !gone) {
      const g = this.gen;
      void this.dropRec(rec, claimed).then((kept) => {
        if (!this.live(g) || this.rec !== rec || !this.conv.users[uid]) return;
        if (!kept || !this.dismissEntries(u, true)) { this.conv = C.patchUser(this.conv, uid, { reason: 'ask.notRemembered' }); return this.publish(); }
        this.dropK3(u.key);
        this.leaveFirst(uid);
      });
      return;
    }
    if (this.rec && u.key) this.rec.dk = [...(this.rec.dk ?? []).filter((k) => k !== u.key), u.key].slice(-L.K3_MAX);
    this.dropK3(u.key);
    if (rec && u.via !== 'command') {
      if (rec.w && rec.k2 === u.key) delete rec.w;
      this.settleKw(u.key);
      if (drops) {
        // A first message that never started a turn the page knows of: nothing of this conversation is left to keep,
        // so its record goes (no reload brings the row back) and the dock starts a new conversation.
        void this.dropRec(rec, claimed);
        return this.leaveFirst(uid);
      }
      // The stored phase described the dismissed message: it goes back to the last known turn's own outcome, so a
      // reload never reads that turn as running again.
      const t = C.current(this.conv);
      if (C.isLivePhase(rec.ph) && t && !C.running(t) && t.s.terminal) rec.ph = t.s.terminal.state;
      this.save();
    }
    this.removeRow(uid);
  }
  /** A dismissed first message `uid` whose record went: the dock starts a new conversation. Messages beside it that were not sent go along
   *  (the person dismissed this one only); a pinned dock keeps its conversation, and only the row goes. */
  private leaveFirst(uid: string): void {
    if (this.pinSid) return this.removeRow(uid);
    if (!this.unsentFirsts().some((u) => u.id !== uid)) return this.newConversation(true);
    this.removeRow(uid);
    this.freshNow();
  }
  /** Whether dismissing this row drops the chat record: a first message that never started a turn the page knows of. */
  private dropsRecord(u: C.UserMsg): boolean {
    const rec = this.rec;
    if (!rec || u.via === 'command') return false;
    return !rec.t && !this.conv.saved?.body.messages.length && !this.conv.turns.length && !(rec.k3 ?? []).filter((k) => k !== u.key).length;
  }
  /** The person's dismissal of the entries behind a row (its key, and a create's chat key). False when this page still holds the key. */
  private dismissEntries(u: C.UserMsg, dropped = false): boolean {
    const jr = this.jr;
    if (!jr) return true;
    const keys = [u.key, ...(u.via === 'create' && this.rec && !this.rec.s ? [this.rec.k1] : [])];
    for (const k of keys) if (k && !jr.j.dismiss(jr.handle, k, dismissal(), dropped)) return false;
    return true;
  }
  /** A message refused definitely ("Not sent · Send again"): the same key and text (a key the agent never
   *  admitted is safe to reuse, and reusing it can never run it twice). */
  resend(uid: string): void {
    const u = this.conv.users[uid];
    if (!u || u.decline || u.otherChat || u.state !== 'notSent' || !u.text || !this.canSend()) return;
    const rest = { ...this.conv, loose: this.conv.loose.filter((x) => x !== uid) };
    if (!C.canSendMore(rest)) return;
    this.readied.delete(uid);
    this.conv = C.patchUser({ ...rest, loose: [...rest.loose, uid] }, uid, { state: 'sending', reason: '', skipQuestion: undefined, replaces: undefined, turnEnd: undefined, afterTurn: C.current(this.conv)?.s.turnId ?? null });
    this.publish();
    if (u.via === 'create' && !this.rec?.s) {
      // Its key was tried in a chat it was refused in, before it was carried here: a tried key is never used again.
      if (this.jr && !this.jr.j.unspent(u.key)) {
        const key = this.key('turn');
        if (!key) return this.strand(uid, false);
        this.conv = C.patchUser(this.conv, uid, { key });
      }
      return this.signInThenCreate(uid);
    }
    // A first message whose session exists routes like any other: a follow-up while a turn runs, a turn otherwise
    // (under its own key, as before). Moving to or from the follow-up route takes a fresh key: the old one was never
    // admitted anywhere (a definite refusal), and a turn key reused as the follow-up key would equal k2, which the
    // store refuses as k3 (a reload would lose it).
    const to: C.Via = this.messageRoute() === 'command' && this.followUps ? 'command' : u.via === 'command' && this.followUps ? 'command' : 'turn';
    // An auto-approve message goes as a turn or not at all (a follow-up cannot carry the policy): it waits, Not sent.
    if (to === 'command' && u.auto) { this.conv = C.patchUser(this.conv, uid, { state: 'notSent', reason: 'ask.autoTurnLater' }); return this.publish(); }
    // Images never take the follow-up route: the message waits (Not sent, its images kept) until the agent is done.
    if (to === 'command' && u.imgs?.length) { this.conv = C.patchUser(this.conv, uid, { state: 'notSent', reason: 'ask.attImgLater' }); return this.publish(); }
    // With a journal a key is never asked under twice, and a key that was tried is never reused (a definite refusal or a failed entry
    // write consumed it): the row goes under a new one.
    if (this.jr || (to !== u.via && (to === 'command' || u.via === 'command'))) {
      const key = this.key(to === 'command' ? 'command' : 'turn');
      if (!key) { this.conv = C.patchUser(this.conv, uid, { state: 'notSent' }); return this.publish(); }
      this.conv = C.patchUser(this.conv, uid, { via: to, key });
      // The new key is published at once: a caller waiting on this request reads exactly this key, not the one that was refused.
      this.publish();
    }
    const q = to === 'command' ? this.skipCard()?.gate : null;
    const skipQuestion = q && { id: q.id, generation: q.generation };
    if (to === 'command') this.conv = C.patchUser(this.conv, uid, { skipQuestion: skipQuestion || undefined, turnEnd: this.delivery === 'turn_end' ? true : undefined });
    if (skipQuestion) this.declineOut(uid, skipQuestion);
    else this.routeOut(uid);
  }
  /** Every message of a journaled engine to an existing session is classified HERE, from a synchronous read, before any await: the
   *  chat's first message (the record has no known turn) goes straight to the gate, which prepares inside it and lets the locked read
   *  decide; only a message classified later (a known turn) takes the ordinary preparation. Unreadable, missing and create states show. */
  private routeOut(uid: string): void {
    if (this.rd?.state === 'login') return this.signInFirst(uid, () => { if (this.conv.users[uid]?.state === 'sending') this.routeOut(uid); });
    const jr = this.jr, u = this.conv.users[uid], rec = this.rec;
    if (!jr || !u || !rec || !rec.s || rec.t || u.via === 'command') { this.intents.set(uid, 'later'); return this.turnOut(uid); }
    const st = jr.j.firstState(jr.handle, rec.r, rec.k1, u.key);
    if (st.id === 'R7') { this.adoptRec(st); this.intents.set(uid, 'later'); return this.turnOut(uid); }
    if (st.id === 'R4' || st.id === 'R5' || st.id === 'R6') return this.firstTurn(uid, 'supersede');
    // A pinned chat this browser never stored (made on another device, or its record evicted) has no first message owed here: no tab
    // holds a create or a record of it (the view would have read it), and its own record was made with a create key derived from the
    // session (pinKey). Its message is a later turn: journaled and admitted at the door like any other, and its receipt stores the record
    // with the turn (a session record is stored only with a known turn). A record of it stored meanwhile under the same key is R4-R7
    // above. One stored meanwhile under ANOTHER create key (another tab's create of this session, its move landing after this open)
    // still reads R1 here (firstState looks by create key), and the message goes as a later turn all the same: that is right, because
    // the turn's settlement (records.ts turnKept) writes it onto the record AT THE SESSION, whatever its create key, so that record
    // then holds a known turn and its owed first message is never sent after it (accept/pinned.no-record.test.ts pins this).
    if (st.id === 'R1' && this.pinSid !== null && rec.s === this.pinSid && rec.k1 === this.unstoredPin) { this.intents.set(uid, 'later'); return this.turnOut(uid); }
    this.show(uid, st, 'supersede');
  }

  // ---- the stream ----
  private cursor(): L.Cursor | null {
    const t = C.current(this.conv);
    return t && t.s.inc ? { since: t.s.seq, incarnation: t.s.inc } : null;
  }
  private openStream(cz: L.Cursor | null): void {
    this.closeStream();
    if (this.suspended || !this.rec?.s) return;
    // Every path that wants the stream comes here: without the watch for one, the state is read instead (none while off).
    if (this.level() !== 'stream') {
      if (this.level() === 'state') this.readLater('state');
      return;
    }
    this.cgen++;
    const g = this.gen, rec = this.rec;
    const stream = this.cgen;
    let backlog = true, skipped = false;
    const h: StreamHandlers = {
      open: () => { if (!this.live(g) || this.cgen !== stream) return; if (this.broke) { this.invalidateHistory(); this.historyLater(); } this.budgetWait = false; this.esOpen = true; this.broke = false; this.armQuiet(); if (this.conn.reconnecting || this.conn.lost) { this.conn = { lost: false, reconnecting: false }; this.publish(); } },
      frame: (name, raw) => {
        if (!this.live(g)) return;
        this.armQuiet();
        let d: unknown = null;
        try { d = raw ? JSON.parse(raw) : null; } catch { d = null; }
        if (stream !== this.cgen) return;
        if (name === 'lagged') skipped = true;
        if (name === 'replay_boundary') {
          backlog = false;
          if (!skipped && L.isObj(d) && (!cz || cz.incarnation === d.incarnation))
            this.owner.covered(d.incarnation, (cz?.since ?? 0) + 1, d.max_seq);
        }
        this.onFrame(name, d, backlog);
      },
      error: (why) => { if (!this.live(g) || this.cgen !== stream) return; if (why === 'budget' || why === 'locks') this.overBudget(); else this.streamLost(); },
    };
    this.es = this.io.stream(rec.s as string, cz, rec.r, h, this.wRank);
    if (this.es) this.esRank = this.wRank;
    else this.streamLost();
  }
  private onFrame(name: string, d: unknown, historical = false): void {
    d = this.owner.envelope(d);
    let accepted = false;
    if (L.isObj(d) && L.isObj(d.event) && 'event.' + name === d.event.type) {
      if (!this.discover(d, historical) && (name !== 'yolo_mode' || !this.owner.accepts(d))) return;
      accepted = true;
      if (L.seg(d.turn_id) && (this.owner.receipts.has(d.turn_id) || this.owner.identified.get(d.turn_id)?.background) &&
          (name === 'confirm_request' || name === 'user_question')) return this.owner.didMore(d.turn_id);
      this.bookFrame(d);
    }
    // A changed usage-limit reading needs no paint of its own: rate_limit and replay frames reach afterChange below, which paints
    // (or publishes) on every path.
    if (this.rec?.s) this.rateLimitFrame(this.rec.s, name, d);
    // A review a person asked for is the session's, never a turn's: it is kept here whatever turn the frame names.
    if (accepted && name === 'auto_review' && this.rec?.s && this.requestedReviewFrame(this.rec.s, d, historical ? null : this.clock.now())) this.paint();
    const id = L.isObj(d) && L.seg(d.turn_id) ? d.turn_id : undefined;
    const cf = C.commandFrame(name, d);
    if (cf) {
      // The turn reducer sees every frame: a follow-up's commitment is a request boundary there. A historical one (a backlog's) keeps
      // that mark, so it never accepts text this page wrote after it came.
      this.owner.merge({ kind: 'turn', id, action: { type: 'frame', name, data: d, now: this.clock.now(), ...(historical ? { backlog: true as const } : {}) } });
      this.commandEvent(cf);
      this.paint();
      return;
    }
    if (historical && id && id !== this.stateTurn && !this.owner.identified.has(id)) return;
    if (accepted && !historical && id) this.watched = id;
    const before = id && !historical ? this.owner.identified.get(id) : undefined;
    this.owner.merge({ kind: 'turn', id, action: { type: 'frame', name, data: d, now: this.clock.now(), ...(historical ? { backlog: true as const } : {}) } });
    // A restored approval can continue the same turn. Replaying its old output is not a continuation.
    if (id && before?.slept && !this.book.list.some(x => !x.helper && x.gate.kind === 'confirm')) {
      const after = this.owner.identified.get(id)?.s;
      if (after && (after.stepsTotal > before.s.stepsTotal || after.replyLen > before.s.replyLen)) this.owner.clearSleep(id);
    }
    // A stream_done's counts are kept now: the paint that publishes them comes later, and a reopen before it would drop them.
    this.foldUsage();
    if (name === 'end') this.cgen++;
    if (name === 'yolo_mode') this.autoFrame(d);
    if (name === 'replay_boundary') { this.invalidateHistory(); this.historyLater(); this.reconcileReviews(); }
    // Output of the running turn is missing here, and the stream goes on: the state says which gates wait now. The text is read from
    // the saved transcript when the turn ends, as after every turn.
    if (accepted && name === 'replay_gap' && !historical) this.recon('gap');
    if (name === 'lagged') {
      this.reconcileReviews();
      this.markBlind();
      this.historyLater();
      // The stream skipped events: the session's state says which gates are parked now.
      this.recon('gap');
      if (!(L.isObj(d) && d.code === 'replay_gap')) { this.streamLost(); return; }
    }
    this.afterChange();
  }
  /** event.command_committed / event.command_settled, live or from a replay: the follow-ups it names settle. */
  private commandEvent(cf: NonNullable<ReturnType<typeof C.commandFrame>>): void {
    this.owner.merge({ kind: 'command', value: cf });
    // The journal settles a request only through the command id THIS page holds for it.
    if (this.jr && this.rec?.s) this.jr.j.observe(this.io, { type: 'command', r: this.rec.r, sid: this.rec.s, kind: cf.kind, ids: cf.ids, state: cf.state, reason: cf.reason, turnId: cf.turnId, how: cf.how });
    for (const id of cf.ids) {
      const uid = Object.values(this.conv.users).find((u) => u.commandId === id)?.id;
      if (!uid) continue;
      if (cf.kind === 'settled' && cf.state !== 'superseded' && cf.state !== 'refused' && cf.state !== 'failed') {
        // A settled state this page does not know is not an outcome: the row stays unknown and keeps its key.
        if (this.conv.users[uid]?.state !== 'sent') { this.maybe.add(uid); this.conv = C.patchUser(this.conv, uid, { state: 'unknown' }); }
        continue;
      }
      if (cf.kind === 'settled' && cf.state === 'superseded' && cf.reason === 'withdrawn') { this.withdrawnProven(uid); continue; }
      this.dropK3(this.conv.users[uid]?.key ?? '');
      if (cf.kind === 'committed') { this.maybe.delete(uid); this.commandCommitted(uid, cf.how, cf.turnId, true); continue; }
      if (!this.conv.users[uid]?.text) { this.textlessSettled(uid, cf.state); continue; }
      if (this.conv.users[uid]?.state !== 'sent') this.conv = C.patchUser(this.conv, uid, { state: cf.state === 'superseded' ? 'superseded' : 'refused', reason: cf.reason === 'hook' ? 'ask.refusedHook' : 'ask.failed' });
    }
  }
  /** A usage-limit reading in one frame of session `sid`, live or replayed: event.rate_limit's state, or event.replay's
   *  rate_limit when present (absent says nothing, never "cleared"). Kept only when it supersedes the one held for that session
   *  (another epoch, or a greater rev in the same one), so a replay read after a newer frame never puts the older reading back; a reading held for
   *  another session counts as none. True when the reading changed. */
  private rateLimitFrame(sid: string, name: string, d: unknown): boolean {
    if (name !== 'rate_limit' && name !== 'replay') return false;
    const data = L.isObj(d) && L.isObj(d.event) && L.isObj(d.event.data) ? d.event.data : null;
    if (!data) return false;
    const raw = name === 'rate_limit' ? data.state : data.rate_limit;
    if (raw === undefined) return false;
    const r = parseRateLimit(raw);
    if (!r || !rateLimitSupersedes(this.rl?.sid === sid ? this.rl.r : null, r)) return false;
    this.rl = { sid, r };
    return true;
  }
  /** The requested review the conversation shows: the open session's, while it runs or until a turn starts after its report. */
  private shownRq(): { requestedReview: RequestedReview } | null {
    const q = this.rec?.s ? rqOf(this.owner, this.rec.s) : undefined;
    if (!q || (q.r.state === 'done' && q.turns !== undefined && this.conv.turns.length > q.turns)) return null;
    return { requestedReview: { review: q.r, since: q.since, ...(q.stop ? { stop: q.stop } : {}), ...(q.lost && q.r.state !== 'done' ? { lost: true as const } : {}) } };
  }
  private putRq(q: Rq): void {
    const old = rqOf(this.owner, q.sid);
    const turns = old?.r.turnId === q.r.turnId && old.turns !== undefined ? old.turns : this.rec?.s === q.sid ? this.conv.turns.length : undefined;
    if (this.owner.sid !== q.sid) return;
    this.owner.requested = { ...q, ...(turns !== undefined ? { turns } : {}) };
  }
  /** An event.auto_review envelope of session `sid` (live, backlog or replayed) for a review a person asked for. `now`: when a live
   *  frame came (null for one that happened earlier: then the review's start is not dated). True when what is shown changed. */
  private requestedReviewFrame(sid: string, env: unknown, now: number | null): boolean {
    if (!L.isObj(env) || !L.isObj(env.event) || env.event.type !== 'event.auto_review' || typeof env.seq !== 'number' || !Number.isSafeInteger(env.seq)) return false;
    let r = agent.parseAutoReview(env.event.data);
    if (!r || !r.requested) return false;
    const inc = typeof env.incarnation === 'string' ? env.incarnation : '';
    const held = rqOf(this.owner, sid) ?? null;
    if (held) {
      const later = inc !== held.inc || env.seq > held.seq;
      if (held.r.turnId === r.turnId ? !agent.reviewSupersedes(held.r, r) : !later) return false;
      // One review is one task: a frame naming the same review under another task contradicts it and changes nothing.
      if (held.r.turnId === r.turnId && held.r.taskId && r.taskId && held.r.taskId !== r.taskId) return false;
    }
    const same = held?.r.turnId === r.turnId;
    // A review's task, once known, stays its own: a later frame that leaves it out does not unbind it.
    if (same && held!.r.taskId && !r.taskId) r = { ...r, taskId: held!.r.taskId };
    // A Stop of this review stays as it was (its answer is its own); the review's report ends any wait for it.
    const stop = same && held?.stop && r.state !== 'done' ? held.stop : undefined;
    // Its running time is dated only from its first step seen live, never from a later one or a replayed one.
    const since = same ? held!.since : r.state === 'reviewing' && r.round <= 1 && now !== null ? now : null;
    this.putRq({ sid, inc, seq: env.seq, r, since, ...(stop ? { stop } : {}) });
    if (r.state === 'done' && !(same && held!.r.state === 'done')) this.owner.reviewsDone++;
    // Its findings went to the agent as a new turn: that turn's echo is the review machinery's message, not the person's.
    // The fix turn it names binds that turn's echo exactly (whenever the report comes, live or replayed); without a name, only a
    // report seen live arms the guess (one from a replay or a backlog came before echoes this page already placed).
    if (r.state === 'done' && this.rec?.s === sid) this.attributeFix(this.owner, sid, r, now !== null && !(same && held!.r.state === 'done'));
    return true;
  }
  /** Who wrote the fix turn's opening message, from a requested review's report (seen live, replayed, read back or listed): the turn
   *  it names (fix_turn_id) is bound exactly; without a name, a fix turn that already started since this page saw the review gets
   *  the note on its echoed opener (kept shown); and only a report seen live, first, arms the guess for the next untagged echo. */
  private attributeFix(store: ConversationStore, sid: string, r: agent.AutoReview, arm: boolean): void {
    if (r.state !== 'done') return;
    if (r.fixTurnId) { store.bindReviewFix(r.fixTurnId); return; }
    if (!r.fixSent) return;
    const q = rqOf(store, sid);
    const noted = q?.turns !== undefined && store.noteMaybeFix(q.turns);
    if (arm && !noted) store.reviewFixNext = true;
  }
  /** Stops the review a person asked for that task `taskId` records: the cancel of that task, sent once. `done`: forwarded (the
   *  agent's 200 says only that; the review's report says how it ended). `unknown`: the answer was lost (it may have gone through), and
   *  only checkRequestedReview reads it back. Refused when that review is not the one shown running, or a Stop of it is out. */
  async stopRequestedReview(taskId: string): Promise<SendOutcome> {
    const rec = this.rec, store = this.owner, held = rec?.s ? rqOf(store, rec.s) : undefined;
    if (!rec?.s || !held || held.r.taskId !== taskId || held.r.state === 'done' || held.stop === 'sending' || held.stop === 'sent' || held.stop === 'unknown')
      return { k: 'refused', code: 'not_running' };
    const sid = held.sid, turnId = held.r.turnId;
    // Keyed by its session and review, not by what this engine shows now: an answer that comes after the chat was switched (the
    // switch made the Stop unknown) still says how this one went.
    const mark = (stop: ReviewStop) => {
      const q = rqOf(store, sid);
      if (q && q.r.turnId === turnId && q.r.state !== 'done') store.requested = { ...q, stop };
    };
    mark('sending');
    this.publish();
    let r: Settled;
    try { r = await settle(this.io.cancelTask(sid, taskId, rec.r)); } catch (e) { r = { ok: false, e }; }
    // The agent's acknowledgement is {status: "ok"}: anything else proves nothing was forwarded, nor that it was not.
    if (r.ok && agent.cancelForwarded(r.b)) { mark('sent'); this.publish(); return { k: 'done' }; }
    if (r.ok) { mark('unknown'); this.publish(); return { k: 'unknown' }; }
    if (lostAnswer(r.e)) { mark('unknown'); this.publish(); return { k: 'unknown' }; }
    mark('refused');
    this.publish();
    const code = L.isObj(r.e) && typeof r.e.code === 'string' ? r.e.code : '';
    return { k: 'refused', code };
  }
  /** The session's review reports, newest first (a read): refused with what refused it, or with null when the answer is not the
   *  contract's (it is never shown in part). */
  async readReviewReports(): Promise<{ ok: true; reports: readonly agent.ReviewReport[] } | { ok: false; error: unknown } | { ok: 'wait' }> {
    const rec = this.rec;
    if (!rec?.s) return { ok: 'wait' };
    const sid = rec.s;
    let r: Settled;
    try { r = await settle(this.io.reviewReports(sid, rec.r)); } catch (e) { r = { ok: false, e }; }
    if (!r.ok) return { ok: false, error: r.e };
    const reports = agent.parseAutoReviewReports(r.b, sid);
    // The list holds the report of the requested review still shown running: that settles it in the conversation too.
    const q = rqOf(this.owner, sid);
    const mine = q && q.r.state !== 'done' ? reports?.find((x) => x.turnId === q.r.turnId && (!x.taskId || !q.r.taskId || x.taskId === q.r.taskId)) : undefined;
    if (mine && q && this.rec?.s === sid) {
      this.owner.reviewsDone++;
      this.putRq({ sid, inc: q.inc, seq: q.seq, r: mine, since: q.since });
      this.attributeFix(this.owner, sid, mine, false);
      this.publish();
    }
    return reports ? { ok: true, reports } : { ok: false, error: null };
  }
  /** The session is dormant (no daemon runs it now, no stream follows it): a requested review still shown running is read back once,
   *  and if no report of it can be read, it is shown as no longer running, its end unknown (Check again reads it again). */
  private async settleDormantReview(): Promise<void> {
    const rec = this.rec, store = this.owner, sid = rec?.s, g = this.gen;
    const q = sid ? rqOf(store, sid) : undefined;
    if (!sid || !q || q.r.state === 'done' || q.lost) return;
    const turnId = q.r.turnId, taskId = q.r.taskId;
    await this.checkRequestedReview();
    // Only for the review this check was about, in the same opening of the same chat, still dormant: a review started after the
    // chat woke (another one, or this engine's next opening) is never marked by an old check.
    const now = rqOf(store, sid);
    if (!now || now.r.state === 'done' || now.r.turnId !== turnId || now.r.taskId !== taskId) return;
    if (!this.live(g) || this.owner !== store || this.rec?.s !== sid || !this.dormant) return;
    store.requested = { ...now, lost: true };
    this.publish();
  }
  /** Reads back how the review a person asked for came to be, after a Stop whose answer was lost: its report, by its turn id. Only
   *  reads; a report there ends the wait, none leaves the Stop as unknown. */
  async checkRequestedReview(): Promise<void> {
    const rec = this.rec, store = this.owner, held = rec?.s ? rqOf(store, rec.s) : undefined;
    if (!rec?.s || !held) return;
    const sid = rec.s, turnId = held.r.turnId, taskId = held.r.taskId;
    let r: Settled;
    try { r = await settle(this.io.reviewReports(sid, rec.r, turnId)); } catch (e) { r = { ok: false, e }; }
    if (!r.ok) return;
    // The report of this review: its id, and its task when both name one (a restored report may name none).
    const report = agent.parseAutoReviewReports(r.b, sid)?.find((x) => x.turnId === turnId && (!x.taskId || !taskId || x.taskId === taskId));
    const q = rqOf(store, sid);
    if (!report || !q || q.r.turnId !== turnId || store !== this.owner) return;
    if (q.r.state !== 'done') store.reviewsDone++;
    this.putRq({ sid, inc: q.inc, seq: q.seq, r: report, since: q.since });
    this.attributeFix(store, sid, report, false);
    this.publish();
  }
  /** Every gate frame, whatever turn it names: the session's book of parked gates. */
  private bookFrame(env: unknown): void {
    const o = G.onEnvelope(this.book, env);
    this.book = o.book;
    // A gate-resolution frame proves its gate closed (never whose decision applied): the journal settles the decisions on it.
    if (this.jr && this.rec?.s && L.isObj(env) && L.isObj(env.event) && env.event.type === 'event.gate_resolved') {
      for (const x of o.resolved) this.jr.j.observe(this.io, { type: 'gate', r: this.rec.r, sid: this.rec.s, gate: { id: x.g.gate.id, generation: x.g.gate.generation, kind: x.g.gate.kind }, data: env.event.data });
    }
    for (const x of o.resolved) {
      const a = this.cardAttempt(x.g);
      // A resolution while this page's answer is on its way: the answer says whose the decision was (the frame's
      // request id is the gateway's own, never the one this page sent).
      if (a && a.status === 'sending') continue;
      if (a) {
        this.attempts.delete(x.g.key); this.settleRid(x.g.key, a.rid); this.saveAttempts();
        if (x.requestId && x.requestId === a.rid) { this.prove(a.rid, 'applied'); if (a.origin) this.owner.merge({ kind: 'decision', origin: a.origin, request: a.rid, gate: x.g.key, decision: { kind: a.kind, tool: a.tool, text: a.text, ...a.said } }); }
      }
    }
    // A workflow or another turn can change command delivery between state reads.
    if (o.changed && L.isObj(env) && L.isObj(env.event) && env.event.type === 'event.user_question') {
      this.delivery = undefined;
      this.recon('question');
    }
    if (o.newInc || o.unreadable || o.recheck) this.recon(o.newInc ? 'incarnation' : o.unreadable ? 'unreadable' : 'turnEnd');
    if (o.changed) this.paint();
  }
  private persistAt = 0;
  private afterChange(): void {
    const t = C.current(this.conv), rec = this.rec;
    if (!t || !rec) return this.paint();
    const s = t.s, ph0 = L.phase(s);
    // Waiting is the session's own word: a lead gate in the book while the turn runs.
    const ph = C.isLivePhase(ph0) && (ph0 === 'working' || ph0 === 'waiting') ? (this.book.list.some((x) => !x.helper) ? 'waiting' : 'working') : ph0;
    if (C.isLivePhase(ph) && (rec.ph !== ph || this.clock.now() - this.persistAt > 5000)) {
      rec.ph = ph as AskRecord['ph']; rec.i = s.inc; rec.q = s.seq;
      this.persistAt = this.clock.now();
      this.save();
    }
    if (s.terminal) return this.paint();
    if (s.ended) { this.receipt(); return this.paint(); }
    if (s.resync) { this.paint(); return this.resync(true); }
    if (s.done || s.discarded) { if (s.turnId) this.owner.awaiting.add(s.turnId); this.receipt(); }
    this.paint();
  }
  /** The budget gave the stream no slot (or another tab holds the locks): not a lost connection. The state is read every STATE_MS,
   *  and each read asks for a slot again (observe), so the stream comes back once one is free (degraded). */
  private overBudget(): void {
    this.closeStream();
    this.cgen++;
    this.again = false;
    if (!this.budgetWait) this.markBlind();
    this.budgetWait = true;
    this.historyLater();
    // A resync that read the receipt, the state and the replay and then asked for the stream: the chat is current, not reconnecting.
    if (!this.syncing && this.conn.reconnecting && !this.conn.lost) this.conn = { lost: false, reconnecting: false };
    this.publish();
    this.readLater('budget');
  }
  private streamLost(): void {
    const delivered = this.esOpen;
    if (delivered) this.broke = true;
    this.closeStream();
    this.cgen++;
    this.budgetWait = false;
    if (delivered) this.markBlind();
    this.historyLater();
    // A resync's reads still out keep `syncing` until they answer (their answers are dropped: the stream generation
    // moved), so no second resync stacks its reads on them.
    this.again = false;
    // The panel keeps watching the session: the stream is opened again after a read of its state, with backoff.
    this.retry('stream');
    if (!C.running(C.current(this.conv))) { this.conn = { lost: false, reconnecting: false }; return this.publish(); }
    this.conn = { lost: true, reconnecting: true };
    this.publish();
  }
  /** Check status for a lost connection: the receipt, the state and the replay once, then the stream again. */
  checkNow(): void {
    this.reloadHistory(false);
    if (this.syncing || this.reading === this.gen || !this.rec) return;
    this.conn = { lost: false, reconnecting: true };
    this.publish();
    this.resync(false, true);
  }
  /** `explicit`: a read the person's Stop asked for (its refusal's catch-up and its polls); all others obey the read gate. */
  private receipt(explicit = false): void {
    const g = this.gen, rec = this.rec, t = C.current(this.conv);
    if (!rec || !rec.s || !t || !t.s.turnId || (this.reading === g && this.readingTurn === t.s.turnId)) return;
    if (!explicit && this.autoOff()) { this.markBlind(); return; }
    const tid = t.s.turnId;
    this.reading = g; this.readingTurn = tid;
    void settle(this.io.receipt(rec.s, tid, rec.r)).then((r) => {
      if (this.reading === g && this.readingTurn === tid) { this.reading = 0; this.readingTurn = ''; }
      if (!this.live(g)) return;
      // The receipt is of the turn it asked about: once another turn is the chat's current one, its 404, its retries and its paint
      // say nothing about that one.
      if (C.current(this.conv)?.s.turnId !== tid) return;
      if (r.ok && this.owner.accepts(r.b)) { this.owner.merge({ kind: 'turn', id: tid, action: { type: 'receipt', body: r.b }, now: this.clock.now() }); if (C.current(this.conv)?.s.terminal) return this.finish(); }
      else if (!r.ok && L.isObj(r.e) && r.e.status === 404) {
        // A 404 receipt while anything sent is unsettled proves nothing (as a state read's, recon): the session is read again.
        this.invalidateHistory();
        this.retry('hidden');
      }
      const s = C.current(this.conv)?.s;
      if (s && s.ended && !s.terminal) return this.streamLost();
      this.paint();
      if (s && (s.done || s.discarded) && !s.terminal) {
        this.owner.awaiting.add(tid);
        this.rpolls++;
        this.later(() => { if (C.current(this.conv)?.s.turnId !== tid || this.autoOff()) return; if (this.rpolls > RECEIPT_POLLS) { this.rpolls = 0; this.conn = { lost: true, reconnecting: true }; this.publish(); } else this.receipt(); }, RECEIPT_POLL_MS);
      }
    });
  }
  /** `explicit`: the person's Check (checkNow); every other resync is automatic and obeys the read gate (rule a). */
  private resync(keep: boolean, explicit = false): void {
    const g = this.gen, rec = this.rec, t0 = C.current(this.conv);
    if (!rec || !rec.s || !t0) return;
    const wasRunning = C.running(t0);
    if (keep && (!this.es || this.conn.lost)) return;
    if (this.syncing && keep) { this.again = true; return; }
    // A fresh resync interrupts delivery: its replay is the recovery of the frames between, and a replay that fails leaves the
    // running turn's history owed (rule c, below).
    if (!keep) { this.closeStream(); this.cgen++; this.again = false; }
    if (!keep && !explicit && this.autoOff()) { this.publish(); return; }
    // Another resync's reads are out: their answers are dropped (the stream generation moved), and this one runs
    // once they come back, so a flapping stream never stacks reads.
    if (this.syncing && !keep) { this.syncOwed = true; this.syncOwedExplicit ||= explicit; this.publish(); return; }
    const tok = ++this.syncN;
    this.syncing = tok;
    const cg = this.cgen, ep = t0.s.epoch, rv = t0.s.gateRev, sid = rec.s, bep = this.book.epoch, issued = this.tokN;
    this.publish();
    void Promise.all([
      t0.s.turnId ? settle(this.io.receipt(sid, t0.s.turnId, rec.r)) : Promise.resolve(null),
      settle(this.leaseRead(rec, () => this.io.state(sid, rec.r))),
      settle(this.io.replay(sid, rec.r)),
    ]).then(([rc, st, rp]) => {
      if (this.syncing === tok) this.syncing = 0;
      if (!this.live(g)) return;
      if (this.syncOwed) { const ex = this.syncOwedExplicit; this.syncOwed = false; this.syncOwedExplicit = false; if (!this.suspended) return this.resync(false, ex); }
      if (cg !== this.cgen) return this.publish();
      // A 404 receipt while anything sent is unsettled proves nothing (as a state read's, recon): it counts as a failed read, and the
      // session is read again.
      // The receipt asked about the turn that was current when this resync began: a 404 for that turn says nothing about a newer one
      // that became current while the reads were out.
      const hidden = !!rc && !rc.ok && L.isObj(rc.e) && rc.e.status === 404 && C.current(this.conv)?.s.turnId === t0.s.turnId;
      if (hidden) this.invalidateHistory();
      if (hidden) this.retry('hidden');
      const stb = st.ok && this.owner.accepts(st.b) ? st.b : null;
      // Disclose missing coverage even if the turn ended during the read.
      if (!rp.ok && wasRunning) this.markBlind();
      const tid = t0.s.turnId;
      const replay = rp.ok && L.isObj(rp.b) && this.owner.accepts(rp.b) && Array.isArray(rp.b.events) ?
        { ...rp.b, events: (rp.b.events as unknown[]).filter(e => this.owner.accepts(e)) } : null;
      const original = tid ? this.owner.identified.get(tid) : C.current(this.conv);
      if (original && original.s.epoch !== ep) { this.recon('epoch'); this.resync(keep); return; }
      const keepState = original?.s.gateRev === rv;
      // The replay's accepted event.auto_review envelopes: a requested review's are kept after the reply is applied.
      const reviewed: unknown[] = [];
      const turnSince = L.isObj(stb) && typeof stb.turn_since === 'number' ? stb.turn_since : undefined;
      // The replay reaches the turn's reducer first, whole, against where this page stood before any replayed event moved it: it
      // places an event it missed at its own place (one the store's ordinary pass below drops as old, its seq passed), before the stretch
      // counts as covered, and a replayed end frame finds a stretch it lost already known (a cancel it ends stays unchecked until a read
      // settles it). Only the events at or below the cursor go here (the ones the store's pass drops as old); newer ones go through that
      // ordered pass, where a command splits its destination at its frame before the text after it.
      const cursor = original?.s.seq ?? 0, curInc = original?.s.inc, rinc = rp.ok && L.isObj(rp.b) ? rp.b.incarnation : undefined;
      const old = replay ? replay.events.filter((e) => L.isObj(e) && typeof e.seq === 'number' && e.seq <= cursor && (!curInc || (e.incarnation ?? rinc) === curInc)) : [];
      if (replay && original) this.owner.merge({ kind: 'turn', id: tid ?? undefined, now: this.clock.now(), action: {
        type: 'reply', epoch: original.s.epoch, rev: original.s.gateRev, replay: { ...replay, events: old }, turnSince,
      } });
      if (replay) {
        // One ordered pass. A command splits its destination at the frame,
        // before any subsequent reply, including when replay replaces SSE.
        for (const raw of replay.events) {
          const env = this.owner.envelope(raw);
          if (!this.discover(env, true) || !L.isObj(env) || !L.isObj(env.event) ||
              typeof env.event.type !== 'string' || !env.event.type.startsWith('event.')) continue;
          const name = env.event.type.slice(6);
          if (name === 'auto_review') reviewed.push(env);
          const command = C.commandFrame(name, env);
          if (command) this.commandEvent(command);
          if (!L.seg(env.turn_id) || (env.turn_id !== tid && !this.owner.identified.has(env.turn_id) &&
              !(L.isObj(stb) && stb.current_turn_id === env.turn_id))) continue;
          // Replayed: it happened before now, so `now` dates nothing (a review's running time).
          this.owner.merge({ kind: 'turn', id: env.turn_id, action: { type: 'frame', name, data: env, now: this.clock.now(), backlog: true } });
        }
        this.invalidateHistory();
      }
      const liveTurn = tid ? this.owner.identified.get(tid) : C.current(this.conv);
      if (liveTurn) this.owner.merge({ kind: 'turn', id: tid ?? undefined, now: this.clock.now(), action: {
        type: 'reply', epoch: liveTurn.s.epoch, rev: keepState ? liveTurn.s.gateRev : rv,
        receipt: rc?.ok && this.owner.accepts(rc.b) ? rc.b : null, replay: replay && { ...replay, events: [] }, state: stb, turnSince,
      } });
      this.historyLater();
      if (this.restoring === tid && !C.current(this.conv)?.s.replyDropped) {
        this.restoring = null;
        this.invalidateHistory();
      }
      // Keep the replay's counts before a command moves to the next turn or replaces a reopen placeholder.
      this.foldUsage();

      // The replayed frames and the snapshot decide the cards: the stream reopened after them starts past both, so a
      // gate only the replay saw (it parked between the two reads) is booked from its frame.
      if (replay && this.rec?.s === sid && bep === this.book.epoch) for (const env of replay.events) {
        if (L.isObj(env) && L.seg(env.turn_id) && (this.owner.receipts.has(env.turn_id) || this.owner.identified.get(env.turn_id)?.background)) continue;
        this.bookFrame(env);
      }
      if (stb && this.rec?.s === sid && !this.applyState(stb, bep, issued, false, true)) this.recon('epoch');
      const s = C.current(this.conv)?.s;
      if (!s) return this.publish();
      if (s.replyDropped) { this.again = false; this.publish(); return this.resync(keep); }
      // Usage-limit readings from the replay only once the reducer took the reply: a reply of an incarnation the stream has
      // left (replyDropped) would put that incarnation's reading back, and another rate-limit epoch always supersedes.
      if (replay && this.rec?.s === sid) for (const env of replay.events) {
        const type = L.isObj(env) && L.isObj(env.event) && typeof env.event.type === 'string' ? env.event.type : '';
        if (type.startsWith('event.')) this.rateLimitFrame(sid, type.slice(6), env);
      }
      if (this.rec?.s === sid) for (const env of reviewed) this.requestedReviewFrame(sid, env, null);
      if (s.stateLeftOut) this.again = true;
      if (replay && rp.ok && L.isObj(rp.b) && this.level() === 'stream') this.owner.covered(rp.b.incarnation, rp.b.min_seq, rp.b.max_seq);
      if (s.terminal) return this.finish();
      if (!(st.ok && rp.ok)) { this.conn = { lost: true, reconnecting: true }; this.again = false; return this.publish(); }
      this.conn = { lost: false, reconnecting: keep ? this.conn.reconnecting : true };
      const rb = rp.b;
      const max = L.isObj(rb) && typeof rb.max_seq === 'number' && rb.max_seq >= 0 && (!s.inc || rb.incarnation === s.inc) ? rb.max_seq : 0;
      this.conv = C.onTurn(this.conv, { type: 'resynced' });
      this.publish();
      if (s.done || s.discarded) { if (s.turnId) this.owner.awaiting.add(s.turnId); this.receipt(); }
      const again = this.again;
      this.again = false;
      if (!keep) { const s2 = C.current(this.conv)?.s; this.openStream(s2 && s2.inc ? { since: Math.max(s2.seq, max), incarnation: s2.inc } : null); }
      // No stream by the watch: the reads just made are the recovery.
      if (!keep && !this.es && this.level() !== 'stream' && this.conn.reconnecting && !this.conn.lost) { this.conn = { lost: false, reconnecting: false }; this.publish(); }
      if (again) this.resync(true);
    });
  }

  // ---- gates ----
  /** The card a click was drawn for (id + generation), the main agent's or a helper's, or without one the main agent's first: one the
   *  book holds now, answerable here, and with no decision of this page out or unknown on it. A helper's is only ever named. */
  private cardFor(kind: Gate['kind'], seen?: { id: string; generation: number }, mine?: string): G.SGate | null {
    const x = seen ? this.book.list.find((g) => g.gate.id === seen.id && g.gate.generation === seen.generation) : this.book.list.find((g) => !g.helper && !g.addressing);
    if (!x || x.addressing || x.gate.invalid || x.gate.blocked || x.gate.kind !== kind || this.claiming.has(x.key)) return null;
    const attempt = this.cardAttempt(x);
    if (mine ? attempt?.rid !== mine : attempt || this.journalFull()) return null;
    return x;
  }
  /** Claims a gate for one decision across tabs: under the store lock, another tab's stored attempt is taken in
   *  and the card checked again; only then is this attempt stored (before it is sent) and sent. */
  private claim(kind: Gate['kind'], key: string, seen: { id: string; generation: number } | undefined, rid: string, go: () => void, missed?: () => void): void {
    const run = () => {
      this.importDa();
      const x = this.cardFor(kind, seen);
      // Nothing was sent for this call: its own request id says so (a caller waiting on it is answered, never by another call).
      if (!x || x.key !== key) { if (missed) return missed(); this.prove(rid, 'notTaken'); this.publish(); return; }
      go();
    };
    const lock = this.store.lock;
    if (!lock) return run();
    const g = this.gen;
    this.claiming.add(key); this.claimRids.add(rid);
    this.publish();
    // The id stays waiting until run() has attempted or proved it, so a caller never sees it neither waiting nor settled.
    const done = () => { if (g !== this.gen) return; this.claiming.delete(key); try { if (this.live(g)) run(); } finally { this.claimRids.delete(rid); } };
    // A request refused before its callback ran falls back to running unlocked; a callback that ran and threw also rejects the request,
    // and is never run again (its attempt may be stored and sent: a second run would find it and prove this request notTaken).
    let entered = false;
    void lock(() => { entered = true; done(); }).catch(() => { if (!entered) done(); });
  }
  /** Allow once / Allow for this session / Deny (with an optional reason, sent with Deny). `seen`: the gate the
   *  clicked card was drawn for; another gate (replaced before the repaint) is not decided. Returns THIS call's request id
   *  (its attempt and decisionProof are judged by it), or null when the engine took nothing. */
  decide(choice: L.Choice, reason?: string, seen?: { id: string; generation: number }): string | null {
    const x = this.cardFor('confirm', seen);
    if (!x) return null;
    const rid = this.requestId('confirm');
    const b = L.confirmBody(x.gate, choice, rid, choice === 'deny' ? reason : undefined);
    if (!b || !rid) return null;
    this.claim('confirm', x.key, seen, rid, () => {
      this.notKept = null; this.decisionElsewhere = null;
      this.attempts.set(x.key, { origin: this.origin(x), rid, status: 'sending', kind: choice, tool: x.gate.tool ?? '', text: choice === 'deny' && reason ? reason : gateLine(x.gate), ...(choice === 'deny' && reason ? { said: { typed: true as const } } : {}), own: true, tok: ++this.tokN });
      this.saveAttempts();
      this.publish();
      this.postDecision('confirm', x.key, b, rid, x.gate);
    });
    return rid;
  }
  /** The answer to a question gate: one string, one per question id, or one of its choices. Returns this call's request id, or null
   *  (as decide). */
  answer(value: L.AnswerValue, seen?: { id: string; generation: number }): string | null {
    const x = this.cardFor('question', seen);
    if (!x) return null;
    const b = L.answerBody(x.gate, value), rid = this.requestId('answer');
    if (!b || !rid) return null;
    this.answersRefused.delete(x.key);
    this.claim('question', x.key, seen, rid, () => {
      this.notKept = null; this.decisionElsewhere = null;
      const q = answeredLine(x.gate, value);
      this.attempts.set(x.key, { origin: this.origin(x), rid, status: 'sending', kind: 'answered', tool: '', text: q.text, said: q.said, own: true, tok: ++this.tokN });
      this.saveAttempts();
      this.publish();
      this.postDecision('answer', x.key, b, rid, x.gate);
    });
    return rid;
  }
  private postDecision(kind: 'confirm' | 'answer', key: string, b: L.ConfirmBody | L.AnswerBody, rid: string, gate: Gate): void {
    const g = this.gen, rec = this.rec as AskRecord, sid = rec.s as string;
    const out: SendOut = {};
    let p: Promise<unknown>;
    if (this.jr) p = this.sendJ({ route: kind, r: rec.r, sid, c: rec.k1, key: rid, gate: gate.id, gen: gate.generation, turn: this.attempts.get(key)?.origin?.turn, inc: this.book.inc }, (t) => {
      // The lease ticket and its generation exist only while this page displays the lease as held; else the decision carries the journal's alone.
      const d = this.leaseHandle(rec.r)?.decide(kind === 'confirm' ? leaseRoutes.confirm : leaseRoutes.answer) ?? null;
      return kind === 'confirm'
        ? this.io.confirm(sid, d && d.lease_generation !== undefined ? { ...(b as L.ConfirmBody), lease_generation: d.lease_generation } : (b as L.ConfirmBody), rec.r, tix(...t, d?.ticket))
        : this.io.answer(sid, b as L.AnswerBody, rec.r, tix(...t, d?.ticket));
    }, undefined, undefined, out);
    else p = kind === 'confirm' ? this.io.confirm(sid, b as L.ConfirmBody, rec.r) : this.io.answer(sid, b as L.AnswerBody, rec.r);
    const mine = () => this.attempts.get(key)?.rid === rid;
    p.then((res) => {
      if (!this.live(g) || !mine()) return;
      void res;
      // A 200 is this decision applied, even when the stream already closed the card without naming it.
      this.prove(rid, 'applied');
      this.settledDecision(key, true, gate);
      // A 409 naming our own request also settles it, but the next gate may already be waiting.
      if (out.v?.why === 'own') this.recon('decision');
    }, (e0: unknown) => {
      if (!this.live(g) || !mine()) return;
      if (e0 instanceof NotSentErr) return this.refuseUnkept(key, rid, e0, gate.generation);
      const e = e0 instanceof SentErr ? e0.e : e0;
      const unsure = e0 instanceof SentErr && e0.v.t === 'unknown';
      const code = codeOf(e), ex = L.isObj(e) ? e : {};
      const det = L.isObj(ex.data) && L.isObj(ex.data.details) ? ex.data.details : L.isObj(ex.details) ? ex.details : {};
      // This request named as the one resolved settles the card; a 404 saying so proves nothing (below), like any other 404.
      if (!this.jr && code === 'gate_already_resolved' && det.request_id === rid && !L.decisionProvesNothing(ex.status)) {
        if (ex.status === 409) this.prove(rid, 'applied');
        this.settledDecision(key, true, gate);
        if (ex.status === 409) this.recon('decision');
        return;
      }
      if (this.jr ? unsure : (lostAnswer(e) || code === 'gate_decision_pending' || L.decisionProvesNothing(ex.status))) {
        // Unknown (a lost answer, a decision still pending, or a 404, which proves nothing: L.decisionProvesNothing): read back from the
        // session (its gate list and the stream), never sent again on its own. A gate
        // the book already let go of (its end came while the answer was out) settles it: the gate is over. (With a
        // journal a gate that merely left the book proves nothing: the decision stays unknown.)
        if (!this.jr && !this.book.list.some((x) => x.key === key)) return this.settledDecision(key, false, gate);
        (this.attempts.get(key) as { status: string }).status = 'unknown';
        this.publish();
        this.recon('decision');
        return;
      }
      // A definite refusal: not applied. A gate named gone or changed goes at once (never shown as approved);
      // anything else leaves the card answerable. gate_already_answered without details is another answer still
      // being applied (it may fail and leave the question parked): the card stays. Either way the session is read
      // again.
      const a = this.attempts.get(key);
      const gone = L.GATE_GONE_CODES.includes(code) && !(code === 'gate_already_answered' && !Object.keys(det).length);
      this.attempts.delete(key); if (a) this.settleRid(key, a.rid, !gone); this.saveAttempts();
      // A question's refusal names no request, only the question: the agent took another answer to it, and not this one.
      const answered = ex.status === 409 && code === 'gate_already_answered' && det.gate_id === gate.id && det.generation === gate.generation;
      this.prove(rid, answered || (ex.status === 409 && code === 'gate_already_resolved' && det.outcome === 'answered' && typeof det.request_id === 'string' && det.request_id !== '' && det.request_id !== rid) ? 'elsewhere' : 'refused');
      if (gone && typeof ex.status === 'number' && ex.status >= 400 && ex.status < 500) {
        if (!a?.origin?.incarnation || a.origin.incarnation === this.book.inc) this.book = G.close(this.book, key, gate); this.appliedTok = ++this.tokN;
        // Another decision was applied first (another tab, client or person: the agent recorded the gate answered and
        // this request is not the one it took): one line says so, never a silent close. Which way it went is theirs.
        // A question's line says that this answer was not used (the one taken can be the same person's earlier one) and names the
        // question, never the answer typed here.
        if ((answered || (code === 'gate_already_resolved' && det.outcome === 'answered' && det.request_id !== rid)) && a?.origin) this.owner.merge({ kind: 'decision', origin: a.origin, request: rid, gate: key,
          decision: gate.kind === 'question' ? { kind: 'notUsed', tool: '', text: answeredLine(gate, '').text } : { kind: 'elsewhere', tool: gate.tool ?? '', text: gateLine(gate) } });
      }
      // A refused answer is said on its card, with the agent's reason. A 409 is about the gate, not the answer: the card and the
      // session read again say what became of it.
      if (kind === 'answer' && !gone && ex.status !== 409) this.answersRefused.set(key, { gen: gate.generation, why: L.isObj(ex.data) && typeof ex.data.message === 'string' ? ex.data.message : '' });
      this.publish();
      this.recon('decision');
    });
  }
  /** The decision did not leave (its entry was not kept, or another tab's decision holds the gate): no attempt, no entry. */
  /** The refusal is shown only while the very card it was for (same key AND generation) is still listed. */
  private listed(x: { key: string; gen: number } | null, gates: readonly CardView[]): boolean {
    return x !== null && gates.some((c) => c.key === x.key && c.gate.generation === x.gen);
  }
  private refuseUnkept(key: string, rid: string, e: NotSentErr, gen: number): void {
    this.attempts.delete(key);
    this.goneRid.add(rid);
    if (e.why === 'decided') this.importDa();
    else if (e.why === 'elsewhere') { this.decisionElsewhere = { key, gen }; this.prove(rid, 'chatElsewhere'); }
    else if (e.why !== 'cancelled') { this.notKept = { key, gen }; this.prove(rid, 'notKept'); }
    this.publish();
    if (e.why === 'decided') this.recon('decision');
  }
  /** The person dismisses a decision no read could settle (journaled engines): its entry goes and the card is answerable again.
   *  Nothing is sent. The unknown-outcome rule: a warned Stop tracking frees the attempt shown, never "whichever is unknown now": `key` is the gate
   *  the person pressed it on and `tok` the attempt canDismiss(key) handed the card when it drew it (the card asks the kit Stop
   *  question first). A gate key holds one attempt at a time, and another attempt there (a newer one, or the same key after a
   *  publish) has another tok: nothing is freed then (false). An attempt imported from another tab (own false) is freed the same
   *  way, only through this warned path; the journal refuses only while this page holds its own admission for the request. */
  dismissDecision(key: string, tok: number): boolean {
    if (!this.jr || !key) return false;
    const a = this.attempts.get(key);
    if (!a || this.canDismiss(key) !== tok) return false;
    const row = this.declineRow(key);
    if (row) {
      this.dismiss(row.id);
      if (this.conv.users[row.id]) return false;
    } else if (a.rid && !this.jr.j.dismiss(this.jr.handle, a.rid, dismissal())) return false;
    this.attempts.delete(key);
    this.settleRid(key, a.rid, true);
    this.saveAttempts();
    this.publish();
    this.recon('decision');
    return true;
  }
  /** The attempt dismissDecision(key, tok) would free now (its tok), or false: a journaled engine holding an unknown attempt for
   *  that gate key (the first one, when no key). */
  canDismiss(key?: string): number | false {
    if (!this.jr) return false;
    const card = key && this.book.list.find((x) => x.key === key);
    if (card && !this.cardAttempt(card)) return false;
    for (const [k, a] of this.attempts) if (a.status === 'unknown' && (key === undefined || k === key)) return a.tok;
    return false;
  }
  private origin(card: G.SGate): Origin {
    return { turn: card.turn, generation: card.gate.generation, incarnation: this.book.inc };
  }
  private settledDecision(key: string, applied: boolean, gate: Gate): void {
    const a = this.attempts.get(key);
    this.attempts.delete(key); if (a) this.settleRid(key, a.rid);
    if (applied) {
      // Applied: the gate is over. A snapshot read before this answer may still hold it: it is read again.
      if (!a?.origin?.incarnation || a.origin.incarnation === this.book.inc) this.book = G.close(this.book, key, gate);
      this.appliedTok = ++this.tokN;
      if (a?.origin) this.owner.merge({ kind: 'decision', origin: a.origin, request: a.rid, gate: key, decision: { kind: a.kind, tool: a.tool, text: a.text, ...a.said } });
    }
    this.saveAttempts();
    this.afterChange();
  }
  /** Check status for a decision whose answer was lost: reads only; the gate is never decided twice meanwhile. */
  checkDecision(): void { if ([...this.attempts.values()].some((a) => a.status === 'unknown')) this.recon('check'); }

  // ---- stop ----
  /** The turn whose Stop this engine sent and still follows (its answer, then the reads after it). */
  private stopOut: string | null = null;
  stop(): void {
    const t = C.current(this.conv), rec = this.rec;
    // A Stop still unresolved for this turn (on its way, or its answer lost) is never sent a second time.
    if (!t || !rec || !rec.s || !C.running(t) || t.s.stopping || t.s.stopUnsure) return;
    const b = L.cancelBody(t.s.turnId);
    if (!b) return;
    const g = this.gen, tid = b.turn_id;
    this.conv = C.onTurn(this.conv, { type: 'stop' });
    this.stopOut = tid;
    this.publish();
    void settle(this.io.cancel(rec.s, tid, rec.r)).then((r) => {
      if (!this.live(g)) return;
      if (r.ok && this.owner.clearSleep(tid)) this.publish();
      // The answer belongs to the turn the Stop named: by now that turn may have ended and another begun in the same chat (a
      // follow-up, another tab's), and that one's Stop state is its own.
      if (!r.ok && !lostAnswer(r.e)) {
        // Refused: the turn runs on as before (Stop shows again); one receipt read catches a turn that just ended.
        if (this.stopOut === tid) this.stopOut = null;
        this.conv = C.onTurn(this.conv, { type: 'stopRefused', turnId: tid });
        this.publish();
        if (C.current(this.conv)?.s.turnId === tid) this.receipt(true);
        return;
      }
      let k = 0;
      const poll = () => {
        const s = C.current(this.conv)?.s;
        if (!s || s.turnId !== tid || s.terminal) return;
        if (++k > STOP_POLLS) {
          // The cancellation's answer was lost and the turn never showed it ended: whether the Stop took is not known. The
          // turn keeps Stop held and is no longer said to be stopping; Check again reads its receipt (checkOutcome).
          this.conv = C.onTurn(this.conv, { type: 'stopUnsure', turnId: tid });
          this.publish();
          return;
        }
        this.receipt(true);
        this.later(poll, STOP_POLL_MS);
      };
      poll();
    });
  }

  // ---- outcomes ----
  private finish(): void {
    const t = C.current(this.conv), rec = this.rec;
    if (!t || !rec || !t.s.terminal) return this.publish();
    if (!rec.w && t.s.turnId === rec.t && rec.ph !== t.s.terminal.state) { rec.ph = t.s.terminal.state; this.save(); }
    this.conn = { lost: false, reconnecting: false };
    this.restoring = null;
    this.historyLater();
    this.publish();
    this.recon('end');
    // The turn ended while its own review was shown running (its last frames were lost: a restart, a gap): its report is read
    // back once; without one the strip says its end could not be read, never that it still runs.
    const own = t.s.review;
    if (own && !own.requested && own.state !== 'done' && rec.s && t.s.turnId && !this.reconciled.has(t.s.turnId)) {
      this.reconciled.add(t.s.turnId);
      if (this.reconciled.size > 64) this.reconciled.delete(this.reconciled.values().next().value as string);
      void this.reviewReportOf(rec.s, rec.r, t.s.turnId, own);
    }
  }
  private reconciled = new Set<string>();
  /** The stream was re-attached or skipped events: a review still shown running may have ended unseen. The turn's own is read back
   *  once (as at its turn's end); a requested one is read again (a Stop of it may be waiting on its report). Reads only. */
  private reconcileReviews(): void {
    const rec = this.rec, t = C.current(this.conv);
    const own = t?.s.review;
    if (rec?.s && t?.s.turnId && own && !own.requested && own.state !== 'done' && !this.reconciled.has(t.s.turnId)) {
      this.reconciled.add(t.s.turnId);
      void this.reviewReportOf(rec.s, rec.r, t.s.turnId, own);
    }
    const q = rec?.s ? rqOf(this.owner, rec.s) : undefined;
    if (q && q.r.state !== 'done') void this.checkRequestedReview();
  }
  /** One read of the report of `turnId`'s own review, `asked` being the review as shown when it was asked for. A failed read may be
   *  asked again at the next end; a report of another task, or one read after the review's own report came, is never applied. */
  private async reviewReportOf(sid: string, realm: string, turnId: string, asked: agent.AutoReview): Promise<void> {
    let r: Settled;
    try { r = await settle(this.io.reviewReports(sid, realm, turnId)); } catch (e) { r = { ok: false, e }; }
    if (!r.ok) { this.reconciled.delete(turnId); return; }
    if (this.rec?.s !== sid) return;
    const report = agent.parseAutoReviewReports(r.b, sid)?.find((x) => x.turnId === turnId && !x.requested && (!asked.taskId || !x.taskId || x.taskId === asked.taskId));
    // No report yet (the review still runs, or the agent kept none): a later end or re-attach may read again.
    if (!report) { this.reconciled.delete(turnId); return; }
    const now = this.owner.identified.get(turnId) ?? C.current(this.conv);
    if (!now || now.s.turnId !== turnId || now.s.review !== asked) return;
    this.owner.merge({ kind: 'turn', id: turnId, action: { type: 'reviewReport', report } });
    this.owner.reviewsDone++;
    this.publish();
  }
  /** This conversation's record as the store holds it now (another tab may have moved it). */
  private storedOf(rec: AskRecord): AskRecord | undefined {
    // With a journal the stored record is the journal's (the one place every tab and engine of the chat writes), with the
    // request evidence its entries hold; the dock's own store is read only for a chat the journal does not hold yet.
    if (this.jr) {
      const { j, handle } = this.jr;
      const found = (rec.s ? j.find(handle, rec.r, rec.s) : null) ?? j.findCreate(handle, rec.r, rec.k1);
      if (found) return found;
      const old = C.convsFor(this.store.read(this.slot.account), this.slot.account, { p: rec.p, c: rec.c, r: rec.r }).find((x) => x.k1 === rec.k1);
      return old ? j.attach(handle, old) ?? stripEvidence(old) : undefined;
    }
    return C.convsFor(this.store.read(this.slot.account), this.slot.account, { p: rec.p, c: rec.c, r: rec.r }).find((x) => x.k1 === rec.k1);
  }
  /** Check again on a last turn whose outcome could not be told: the conversation is read again the same way. On a Stop whose answer
   *  was lost (stopUnsure): the running turn's receipt is read once more (it may have ended since). Either way nothing is sent. */
  checkOutcome(): void {
    const t = C.current(this.conv);
    const checkingStop = t && C.running(t) && t.s.stopUnsure;
    if (checkingStop) this.receipt(true);
    if (!checkingStop || this.conv.shorter || this.conv.rewritePending) { this.readLedger(); this.reloadHistory(false); }
  }
  private issue(rec: AskRecord): ReadStamp {
    const ref = rec.s && this.jr ? { computer: this.jr.handle, realm: rec.r, sid: rec.s } : null;
    return this.owner.stamp(ref ? reservePublication(this.slot.account, ref) : undefined);
  }
  private async readHistory(store: ConversationStore, stamp: ReadStamp, sid: string, realm: string, g: number): Promise<Settled> {
    if (stamp.publication) {
      if (this.phaseNow === 'checking') {
        // Opening never waits on storage. If the order isn't known before
        // dispatch, publish only from a subsequent, ordered observation.
        const ticket = stamp.publication;
        await Promise.resolve();
        if (!ticket.ordered) {
          stamp.publication = undefined;
          void ticket.order.then(order => {
            if (!order || !this.live(g) || store !== this.owner || !store.current(stamp)) return;
            this.invalidateHistory();
            this.historyLater();
          });
        }
      } else if (!await stamp.publication.order) stamp.publication = undefined;
    }
    if (!this.live(g) || store !== this.owner || !store.current(stamp)) return { ok: false, e: null };
    // An automatic read of a record this page holds asks for what stands behind its turns: a small answer from the same saved file,
    // with its revision (the session's state may name an older one while the file is being replaced). The same one: the record held is
    // installed as if it had come again. Another one, none, no answer, or an event that moved the record meanwhile: all of it is read.
    const held = stamp.explicit || this.phaseNow !== 'ready' || store.view.shorter || store.view.rewritePending || store.view.trimUnknown || !store.view.saved
      ? undefined : readAs.get(store.view.saved.body);
    if (held) {
      const rest = await settle(this.io.transcript(sid, realm, Number(held.turns_total)));
      if (!this.live(g) || store !== this.owner || !store.current(stamp) || this.suspended || this.autoOff()) return { ok: false, e: null };
      if (rest.ok && L.isObj(rest.b) && rest.b.session_id === sid && revisionOf(rest.b.history) === revisionOf(held.history) &&
          store.view.saved && readAs.get(store.view.saved.body) === held) return { ok: true, b: held };
    }
    return settle(this.io.transcript(sid, realm));
  }
  private install(stamp: ReadStamp, rec: AskRecord, body: unknown): boolean {
    if (!rec.s || !this.owner.current(stamp) || !this.owner.accepts(body)) return false;
    const t = transcript(body, rec.s);
    if (!t) return false;
    const proven = provenTurns(body, t), ids = turnIds(body, t);
    const previous = this.conv.saved, note = this.conv.updated;
    let saved = previous && (previous.body.messages === t.messages && String(previous.body.turn_boundaries) === String(t.turn_boundaries) || JSON.stringify(previous.body) === JSON.stringify(t)) ? previous : savedOf(t, rec.at, proven, ids);
    // The same messages keep their record (and its version); a proof, or turn ids, that changed are carried over to it.
    const was = saved.proven ?? new Set<string>();
    const proofMoved = was.size !== proven.size || [...proven].some(id => !was.has(id));
    const idsMoved = ids.length > 0 && JSON.stringify(saved.ids ?? []) !== JSON.stringify(ids);
    if (saved === previous && (proofMoved || idsMoved)) saved = { ...saved, proven, ...(ids.length ? { ids } : {}) };
    if (!this.owner.install(stamp, saved)) return false;
    if (L.isObj(body) && revisionOf(body.history)) readAs.set(saved.body, { ...body, messages: saved.body.messages });
    else readAs.delete(saved.body);
    const store = this.owner, updated = this.conv.updated;
    if (updated && updated !== note) this.later(() => {
      if (store.clearUpdate(updated) && this.owner === store) this.publish();
    }, 4000);
    if (stamp.publication && !this.conv.shorter) publishTranscript(stamp.publication, this.conv.rewritePending ? null : saved.body);
    if (this.bandNow?.k === 'unreachable' && this.cardVisit?.state !== 'failed') this.bandNow = null;
    void this.readSavedReviews(store, rec.s, rec.r, ids);
    return true;
  }
  /** The reviews of saved turns: the record has no word of them, the agent keeps their newest reports beside it. Read once for each
   *  opened chat, and only when it holds a turn this visit did not see. A failed read shows nothing. Only a lost answer is asked
   *  for again, with the next record: an agent that refuses, or whose answer can't be read here, says the same every time. */
  private async readSavedReviews(store: ConversationStore, sid: string, realm: string, ids: readonly string[]): Promise<void> {
    if (store.reviewsRead || this.suspended || this.autoOff() || !ids.some((id) => id && !store.identified.has(id))) return;
    store.reviewsRead = true;
    let r: Settled;
    try { r = await settle(this.io.reviewReports(sid, realm)); } catch (e) { r = { ok: false, e }; }
    if (!r.ok) { store.reviewsRead = !lostAnswer(r.e); return; }
    const reports = agent.parseAutoReviewReports(r.b, sid);
    if (!reports) return;
    void this.readAskedReview(store, sid, realm, ids, reports);
    const own = new Map(reports.filter((x) => !x.requested).map((x) => [x.turnId, x] as const));
    if (!own.size || store.deleted) return;
    store.view = { ...store.view, savedReviews: own };
    if (this.owner === store) this.publish();
  }
  /** The review a person asked for last stands below the chat's last turn again, when it was asked for after that turn began: a turn
   *  begun later retires it, as in a visit that saw both. The turn's receipt says when it began; without a readable time nothing is
   *  drawn (Details > Reviews lists every report). The record names closed turns only: a turn here that it does not name (one that
   *  still runs) is newer than all of them. What the stream said of a requested review meanwhile stays. */
  private async readAskedReview(store: ConversationStore, sid: string, realm: string, ids: readonly string[], reports: readonly agent.ReviewReport[]): Promise<void> {
    const last = ids[ids.length - 1];
    const asked = reports.filter((x) => x.requested).reduce<agent.ReviewReport | null>((a, x) => (a && a.endedAt >= x.endedAt ? a : x), null);
    const moved = () => this.owner !== store || store.deleted || !!rqOf(store, sid) || this.conv.saved?.ids?.at(-1) !== last ||
      this.conv.turns.some((t) => !t.s.turnId || !ids.includes(t.s.turnId));
    if (!asked || !last || moved()) return;
    const r = await settle(this.io.receipt(sid, last, realm));
    const body = r.ok ? r.b : null;
    if (!L.isObj(body) || body.turn_id !== last || typeof body.accepted_at !== 'string') return;
    const began = Date.parse(body.accepted_at);
    if (!(asked.endedAt - asked.spent.wallMs > began)) return;
    if (moved()) return;
    this.putRq({ sid, inc: '', seq: 0, r: asked, since: null });
    this.publish();
  }
  trimmed(last: number, version?: object): void {
    if (this.owner.trim(version, last)) {
      this.publish();
      this.historyLater();
    }
  }
  private historyLater(): void {
    if (this.owner.owed && !this.recoveryTimer) this.reloadHistory();
  }
  private retryHistory(store: ConversationStore): void {
    if (this.suspended || this.autoOff() || this.recoveryTimer || !store.owed || store.deleted) return;
    this.recoveryTimer = this.later(() => {
      this.recoveryTimer = null;
      this.historyLater();
    }, Math.min(60000, 1000 * 2 ** Math.min(store.failures++, 6)));
  }
  private reloadHistory(auto = true): void {
    const rec = this.rec, g = this.gen, store = this.owner;
    if (!rec?.s || store.deleted || this.phaseNow !== 'ready') return;
    if (auto && (this.suspended || this.autoOff() || store.automatic)) return;
    if (!auto) this.invalidateHistory();
    if (this.recoveryTimer) this.cancel(this.recoveryTimer);
    this.recoveryTimer = null;
    const stamp = this.issue(rec);
    stamp.explicit = !auto;
    store.automatic = stamp;
    void this.readHistory(store, stamp, rec.s, rec.r, g).then(t => {
      if (store.automatic === stamp) store.automatic = null;
      if (!this.live(g) || store !== this.owner || stamp.binding !== store.binding || rec.s !== this.rec?.s) return;
      if (!store.current(stamp)) { this.historyLater(); return; }
      const pending = store.required > stamp.required;
      const ok = t.ok && this.install(stamp, rec, t.b);
      if (ok && !store.owed) store.failures = 0;
      if (!ok && !store.owed) this.invalidateHistory();
      this.publish();
      if (ok && pending) this.historyLater();
      else this.retryHistory(store);
    });
  }

  private discover(env: unknown, historical: boolean): boolean {
    const version = this.owner.required;
    const incarnation = this.owner.incarnation;
    if (!this.owner.merge({ kind: 'frame', env, historical })) return false;
    if (!historical && (this.conv.rewritePending || this.conv.trimUnknown) && L.isObj(env) && L.isObj(env.event) &&
        ['event.clear', 'event.trim_result', 'event.compacted'].includes(String(env.event.type))) {
      if (this.recoveryTimer) this.cancel(this.recoveryTimer);
      this.recoveryTimer = null;
      this.publish();
    }
    if (L.isObj(env) && L.isObj(env.event)) {
      const type = env.event.type;
      // The record moves with these: the next read is the whole one.
      if (!historical && this.conv.saved && /^event\.(agent_done|turn_discarded|clear|trim_result|compacted)$/.test(String(type))) readAs.delete(this.conv.saved.body);
      if ((type === 'event.clear' || this.conv.rewritePending && (type === 'event.trim_result' || type === 'event.compacted')) && !historical && this.rec?.s && this.jr) {
        const ticket = reservePublication(this.slot.account, { computer: this.jr.handle, realm: this.rec.r, sid: this.rec.s });
        if (ticket) publishTranscript(ticket, null);
      }
      if (L.seg(env.turn_id) && env.turn_id !== C.current(this.conv)?.s.turnId &&
          (!historical || this.owner.identified.has(env.turn_id)) &&
          (type === 'event.agent_done' || type === 'event.turn_discarded')) this.recoverReceipt(env.turn_id);
    }
    if (!historical && incarnation && this.owner.incarnation !== incarnation) this.resync(true);
    if (this.owner.required !== version) {
      this.historyLater();
      if (!historical) this.recon('foreign');
    }
    return true;
  }
  private pollTicks = 0;
  private pollLater(): void {
    if (this.pollTimer || this.autoOff() || this.suspended) return;
    this.pollTimer = this.later(() => {
      this.pollTimer = null;
      if (!this.rec?.s || this.autoOff() || this.suspended) return;
      if (this.esOpen && !this.broke && !C.current(this.conv)?.blind && ++this.pollTicks < 4) {
        this.pollLater();
        return;
      }
      this.pollTicks = 0;
      this.invalidateHistory();
      this.historyLater();
      this.readLedger();
      if (!this.es && !this.rcTimer) this.recon('watch');
      this.pollLater();
    }, DORMANT_MS);
  }
  private readLedger(sleeping = this.dormant): void {
    const rec = this.rec, g = this.gen;
    if (!rec?.s || this.polling || this.autoOff() || this.suspended) return;
    this.polling = true;
    void settle(this.io.turns(rec.s, rec.r, 32)).then(r => {
      if (!this.live(g)) return;
      this.polling = false;
      if (r.ok && L.isObj(r.b) && this.owner.accepts(r.b) && Array.isArray(r.b.turns)) {
        const rows = r.b.turns as unknown[];
        if (this.owner.observeRefusals(rows)) this.publish();
        for (const id of this.owner.observeLedger(rows, sleeping)) {
          const row = rows.find(x => L.isObj(x) && x.turn_id === id);
          if (L.isObj(row) && row.outcome === row.state && typeof row.effects_may_have_occurred === 'boolean' &&
              (row.error_code === undefined || typeof row.error_code === 'string') && this.owner.merge({
                kind: 'receipt', id, body: row, now: this.clock.now(),
              })) {
            if (C.current(this.conv)?.s.turnId === id && !C.current(this.conv)?.background) this.finish();
            else { this.historyLater(); this.publish(); }
          } else this.recoverReceipt(id);
        }
      }
      for (const id of this.owner.awaiting) this.recoverReceipt(id);
    });
  }
  private recovering = new Set<string>();
  private recoverReceipt(id: string): void {
    const rec = this.rec, g = this.gen, store = this.owner;
    if (!rec?.s || store.receipts.has(id) || this.recovering.has(id)) return;
    store.awaiting.add(id);
    if (this.autoOff() || this.suspended) return;
    this.recovering.add(id);
    const binding = store.binding;
    void settle(this.io.receipt(rec.s, id, rec.r)).then(r => {
      if (!this.live(g) || store !== this.owner || binding !== store.binding) return;
      this.recovering.delete(id);
      if (!r.ok || !store.merge({ kind: 'receipt', id, body: r.b, now: this.clock.now() })) return;
      if (C.current(this.conv)?.s.turnId === id) return this.finish();
      this.historyLater();
      this.publish();
    });
  }

  // ---- Approve automatically: the session's own YOLO mode (the old auto-approve, unchanged) ----
  /** `guard`: the read a message, or a write of the switch, makes for itself: nobody has seen its answer on the chip. An On in it is kept
   *  only when the chip did not say Off before. */
  private readAuto(done?: (known: boolean) => void, openHandle = true, guard = false): void {
    const g = this.gen, rec = this.rec, seq = this.autoSeq, n = ++this.readN;
    if (!this.auto.cap || !rec || !rec.s) { done?.(false); return; }
    const aSid = rec.s;
    this.readPending++;
    // One read counts as out until it answers or READ_MS passes, whichever is first; an answer after that is still applied.
    let out = true, told = false;
    const finish = (known: boolean): void => { if (!told) { told = true; done?.(known); } };
    const release = (): void => { if (out) { out = false; this.cancel(budget); if (g === this.gen && this.readPending > 0) this.readPending--; } };
    const budget = this.later(() => {
      if (!out || !this.live(g)) return;
      out = false;
      if (this.readPending > 0) this.readPending--;
      if (this.strictMode === null && this.readPending === 0) this.modeLost = true;
      // A switch nothing has told yet stays unknown, with its note (and Check again), as an answer that told nothing (a write out
      // tells its own end).
      if (this.auto.on === null && !this.auto.err && !this.auto.busy) { this.auto.err = 'ask.autoUnknown'; this.auto.errE = undefined; }
      this.publish();
      finish(false);
    }, READ_MS);
    void settle(this.leaseRead(rec, () => this.io.approval(aSid, rec.r))).then((r) => {
      release();
      if (!this.live(g)) return;
      // Before the latest Off/On request, or a newer read: it learns nothing. If it was the last read out and the mode is still not
      // known (a newer answer the parser refused while this one was out), the card says so at once: no read or budget is left to.
      if (seq !== this.autoSeq || n < this.readApplied) {
        if (this.strictMode === null && this.readPending === 0 && !this.modeLost) { this.modeLost = true; this.publish(); }
        else this.reconcileApproverHandle();
        finish(false); return;
      }
      // The one parser (agent.approvalOf): only an answer it accepts with mode 'default' relaxes the chat. An
      // answer it refuses (no or another mode, locked not a boolean, YOLO armed under Strict) is unknown: the mode goes back to not
      // read (Strict, activation()), the card says so with a Check again, and the chip is never On. A failed read learns nothing:
      // the last answer stands, and none yet counts Strict. A read dropped by an Off/On request or a yolo frame learns nothing
      // (autoFrame asks again). A reopen's read also opens the handle (not Strict: it mints tickets); whether it is told Strict is
      // reconcileApproverHandle's.
      const ap = r.ok ? agent.approvalOf({ ok: true, body: r.b }) : null;
      // Every answer sets the approval state (an unknown one too), so an older read answering after it is dropped above.
      if (r.ok) this.readApplied = n;
      if (ap) { this.strictMode = ap.strict; this.modeLost = false; }
      else if (r.ok) { this.strictMode = null; if (this.readPending === 0) this.modeLost = true; }
      else if (this.strictMode === null && this.readPending === 0) this.modeLost = true;
      if (openHandle && ap) this.leaseHandle(rec.r);
      const yolo = ap ? ap.yolo : null;
      const known = yolo !== null;
      if (known) {
        this.auto.on = yolo; this.autoSid = rec.s; if (this.auto.err === 'ask.autoUnknown') this.auto.err = '';
        if (!this.auto.on) this.wantAuto = false;
        if (!yolo) this.offTold();
        this.onStays = yolo && this.mayStay() && !(guard && this.modeSeen === false);
        // An On found by a guard and not kept is about to be put Off: until that is answered the chip's Off stands as the last one told.
        if (!yolo || !guard || this.onStays) this.modeSeen = yolo;
      }
      // An unparsable answer leaves the switch unknown, and an answer without yolo never keeps the chip On; a failed read keeps
      // what was last heard. noDetails: the mode could not be read back, so there is no rejection to show.
      else {
        if (r.ok && (!ap || this.auto.on === true)) { this.auto.on = null; this.onStays = false; }
        if (this.auto.on === null) { this.auto.err = 'ask.autoUnknown'; this.auto.errE = undefined; }
      }
      this.publish();
      finish(known);
    });
  }
  private autoFrame(d: unknown): void {
    const ev = L.isObj(d) && L.isObj(d.event) && L.isObj(d.event.data) ? d.event.data : null;
    if (!ev || typeof ev.enabled !== 'boolean' || this.auto.busy) return;
    // The session's own event is newer than any read still out: those are ignored (autoSeq), so an older Off answer
    // never lets a message go after the session went On.
    this.autoSeq++;
    // A read still out is dropped by that bump (its yolo answer would be older than this frame): ask again, so the mode it was
    // bringing is not left unread.
    if (this.readPending > 0) this.readAuto(undefined, false);
    this.auto.on = ev.enabled; this.auto.err = ''; this.auto.errE = undefined; this.autoSid = this.rec?.s ?? null;
    // An On another client set is on the chip from now on and stays there, but is never taken as the person's choice (wantAuto); an Off
    // ends both.
    if (!ev.enabled) { this.wantAuto = false; this.offTold(); }
    this.onStays = ev.enabled && this.mayStay();
    this.modeSeen = ev.enabled;
    // Shown at once (the frame's own paint comes later): the page's approvals chip reads the chat again when this changes.
    this.publish();
  }
  /** The switch chip. Before the conversation's session exists it only sets what the first send arms. */
  /**
   * True when a write went out. `outcome` is told how THAT write ended, never another one (the send path writes too):
   * 'answered' when the session answered it (whatever it named) or refused it, 'unknown' when its answer was lost and a read
   * did not show it, or the conversation moved on (reset(): new, opened, the same one opened again, ended) before it ended.
   * Exactly once per write; a late answer after that tells nothing.
   */
  setAuto(want: boolean, outcome?: (o: 'answered' | 'unknown') => void): boolean {
    if (!this.auto.cap || this.auto.busy) return false;
    this.autoAside = null;   // the person's own choice replaces what the start set aside
    this.wantAuto = this.autoPick = want;
    // Noted at the press, before the wake and the write.
    if (want) this.offTold(); else this.owe();
    this.offEarly = !want && !this.rec && !this.loaded && !this.freshOwed;
    this.onStays = false;
    if (!this.rec || !this.rec.s) { this.auto.on = want; this.auto.err = ''; this.auto.errE = undefined; this.publish(); return false; }
    if (this.dormant) {
      // The switch is a live-chat write: a chat asleep on the computer is woken first. A wake that fails sent nothing (a definite answer).
      const a = this.auto;
      a.busy = true; a.err = ''; a.errE = undefined; a.note = '';
      this.publish();
      this.wakeNow(this.rec.s, (r) => {
        a.busy = false;
        if (r === 'ok') return this.putAuto(want, false, undefined, outcome);
        if (want && a.on !== true) this.wantAuto = false;
        a.err = want ? 'ask.autoFailOn' : 'ask.autoFailOff';
        this.publish();
        outcome?.('answered');
      });
      return true;
    }
    this.putAuto(want, false, undefined, outcome);
    return true;
  }
  private putAuto(want: boolean, first: boolean, next?: () => void, told?: (o: 'answered' | 'unknown') => void): void {
    const g = this.gen, rec = this.rec as AskRecord, a = this.auto;
    // This write's own end, once: its answer, or reset() (whichever is first); a later one is dropped.
    let outcome: ((o: 'answered' | 'unknown') => void) | undefined;
    if (told) {
      const once = (o: 'answered' | 'unknown'): void => { if (!this.autoWrites.delete(once)) return; told(o); };
      this.autoWrites.add(once);
      outcome = once;
    }
    this.autoSeq++;
    this.onStays = false;
    a.busy = true; a.err = ''; a.errE = undefined; a.note = '';
    this.publish();
    const settled = (o: 'answered' | 'unknown') => {
      a.busy = false;
      // An On the session did not take is no On here: a refused or unconfirmed On never lets a later send skip the guard.
      if (want && a.on !== true) this.wantAuto = false;
      if (a.on === want) { a.err = ''; a.errE = undefined; a.note = want ? 'ask.autoOnDone' : 'ask.autoOffDone'; this.later(() => { a.note = ''; this.publish(); }, 6000); }
      // noDetails: the answer named another mode than the wish; no call was refused.
      else if (!a.err) a.err = first ? 'ask.autoStartFail' : want ? 'ask.autoFailOn' : 'ask.autoFailOff';
      this.publish();
      next?.();
      outcome?.(o);
    };
    void settle(this.io.yolo(rec.s as string, want, rec.r)).then((r) => {
      if (!this.live(g)) { outcome?.('unknown'); return; }
      if (r.ok && L.isObj(r.b) && typeof r.b.yolo === 'boolean') {
        a.on = this.modeSeen = r.b.yolo; this.autoSid = rec.s;
        if (!a.on) this.offTold();
        // A session this engine just made has not had its approval MODE read (only an opened one is): until it is, the chat counts as Strict
        // and a gate in its first turn cannot be decided (the active source needs a held approver lease for a Strict chat). Read it now.
        // The read only tells an OPEN handle (a Strict create opened one with its ticket): a default chat opens none for it.
        if (this.strictMode === null) this.readAuto(undefined, false, true);
        return settled('answered');
      }
      const e = r.ok ? null : r.e;
      // Refused for the agent's own Hoody login (a 503): an answer, not a lost one. Nothing was switched.
      if (!r.ok && (agentLogin(e) || !lostAnswer(e))) {
        const c = codeOf(e);
        // Locked: the computer's policy set it. Active: this chat asks every time, which its approvals menu (AI page) changes.
        a.err = c === 'approval_policy_locked' ? 'ask.autoLocked' : c === 'approval_policy_active' ? 'ask.autoStrict' : first ? 'ask.autoStartFail' : want ? 'ask.autoFailOn' : 'ask.autoFailOff';
        a.errE = e;   // the note's Details and Copy details for support
        return settled('answered');
      }
      // The answer was lost: only a read tells the current mode; without one it is unknown, never the old value.
      this.readAuto((known) => { if (!known) a.on = null; const shown = known && a.on === want; if (!shown) { a.err = 'ask.autoUnknown'; a.errE = undefined; } settled(shown ? 'answered' : 'unknown'); }, true, true);   // noDetails: a lost answer has no rejection
    });
  }
  // Before the first message: as the chip says (off unless switched on); the message waits for the answer, so its
  // first action already runs in the chosen mode. Arming that fails never stops the send (the agent asks before
  // each action); an Off the session does not confirm does: the message is not sent while it may approve alone.
  // `fresh`: a new chat's first try. Any other message had the mode read just before.
  private armAuto(uid: string, next: () => void, fail?: () => void, fresh = false): void {
    if (!this.auto.cap) return next();
    // What the chip showed before the session existed is a wish: only the session's answer counts from here.
    this.auto.on = null;
    // Started with "ask every time": that was chosen for this chat, so its start asks for no On. Its approvals are read, as after any
    // start. Only in place of an On: where Off is wanted it is put first, as for every chat.
    if (this.wantAuto && this.rowOpts.get(uid)?.strict) {
      this.wantAuto = false;
      this.readAuto(undefined, false, true);
      return next();
    }
    if (this.wantAuto) return this.putAuto(true, true, next);
    // An Off owed since before the chat had a session is owed under the session's name too: another panel knows the chat by that only.
    if (this.owesOff()) this.owe();
    this.putAuto(false, false, () => {
      if (this.auto.on === false) return next();
      // Started with "ask every time" and the agent keeps that setting: nothing is approved alone there, so the message goes. Only
      // in a new chat: a later one may have been changed since, and its read did not say Off.
      const kept = codeOf(this.auto.errE), asks = fresh && this.hasOwnChoices(uid) && this.rowOpts.get(uid)?.strict && this.strictMode !== false && this.auto.on === null;
      if (asks && (kept === 'approval_policy_active' || kept === 'approval_policy_locked')) {
        this.auto.err = ''; this.auto.errE = undefined;
        this.readAuto(undefined, false, true);
        return next();
      }
      // A message that may already have reached the agent stays "may have gone through", never "Not sent". Refused for the agent's own
      // Hoody login: said as for a message, and the next send signs it in first.
      this.conv = C.patchUser(this.conv, uid, this.maybe.has(uid) ? { state: 'unknown', reason: 'ask.autoOffUnchecked' } : { state: 'notSent', reason: this.loginStopped(this.auto.errE) ?? 'ask.autoOffFailed' });
      this.publish();
      fail?.();
    });
  }
  /** Every message out on an existing session (Send, a retype, Check status, Send again) goes through here: a turn,
   *  or a follow-up, which starts a turn too when the session went idle first. Switched Off, nothing goes until a
   *  read of this session's mode taken now says Off (another client may have switched it On; a cached Off or a read
   *  from before the last toggle never counts); otherwise Off is put first, and the message waits for it. */
  private turnOut(uid: string): void {
    // The computer put the chat to sleep (GET /state live:false): its turn and follow-up routes serve live chats only, so the message
    // wakes it first (wakeThen) and goes once it is awake.
    if (this.dormant && this.rec?.s) return this.wakeThen(uid);
    this.withMode(uid, () => this.conv.users[uid]?.via === 'command' ? this.command(uid) : this.dispatch(uid));
  }
  /** The open chat's names in offOwed: its session, and its own key from before it had one. */
  private offKeys(): string[] {
    const rec = this.rec;
    return rec ? [rec.s, rec.k1].filter((x) => !!x).map((x) => JSON.stringify([this.slot.account, this.slot.computer, rec.r, x])) : [];
  }
  private owe(): void { for (const k of this.offKeys()) offOwed.add(k); }
  private owesOff(): boolean { return this.offKeys().some((k) => offOwed.has(k)); }
  /** Whether an On the session tells may stay in this chat (onStays). Only with an agent that lists `timer_look`: the name says nothing about
   *  it, but the agent's card for each purchase came in the same build. An older one, which a running computer keeps until its next
   *  restart, buys without asking while the switch is On, so there (and while the list is not read) a message puts Off first, as ever. */
  private mayStay(): boolean { return L.capOn(this.version, 'timer_look') && !this.owesOff(); }
  private offTold(): void { for (const k of this.offKeys()) offOwed.delete(k); }
  /** After the read a message made: whether it goes as the chat stands, with nothing written. The session said Off; or it is On and that is
   *  what the chip shows and keeps (a read that failed leaves the last answer standing, readAuto). Anything else puts Off first (armAuto).
   *  `off`: the chip said Off when the message was sent; an On that arrives while it reads is not what the person saw. */
  private modeStands(known: boolean, sid: string | null, off: boolean): boolean {
    return !!sid && this.autoSid === sid && (this.auto.on === false ? known : this.auto.on === true && this.onStays && !off);
  }
  private withMode(uid: string, go: () => void, fail?: () => void): void {
    if (!this.auto.cap || this.wantAuto) return go();
    const sid = this.rec?.s ?? null, off = this.auto.on === false;
    this.readAuto((known) => {
      if (this.modeStands(known, sid, off)) return go();
      this.armAuto(uid, go, fail);
    }, true, true);
  }
  /** The one wake in flight for this engine's chat: every message sent while it is out waits for the same answer. */
  private waking: { sid: string; p: Promise<Woken>; opening: boolean } | null = null;
  /** Wakes the sleeping chat (POST /sessions with `attach`), then sends the message as turnOut would. Nothing of the message leaves
   *  before the wake answers ok, so a refused or unanswered wake is a message that definitely did not go: Not sent, with the reason,
   *  and Send again wakes again. A row whose own outcome is already in doubt (a retry under a key that may have left) keeps it. */
  private wakeThen(uid: string): void {
    const sid = this.rec?.s as string;
    const visit = this.cardVisit;
    if (visit?.read) {
      const g = this.gen;
      void visit.read.then(() => {
        if (this.live(g) && this.rec?.s === sid && this.conv.users[uid]) this.wakeThen(uid);
      });
      return;
    }
    // Another client may have woken the chat and exposed the gate while the row was out.
    const waiting = visit?.status === 'waiting' || (!this.dormant && this.book.list.some(x => !x.helper));
    const then = (a: Woken) => {
      const u = this.conv.users[uid];
      if (!u) return;
      if (a === 'ok' && !waiting && this.cardVisit?.status !== 'waiting') return this.turnOut(uid);
      if (u.state !== 'sending' || this.maybe.has(uid)) { this.conv = C.patchUser(this.conv, uid, { reason: 'ask.checkFailed' }); return this.publish(); }
      this.conv = C.patchUser(this.conv, uid, { state: 'notSent', reason: a === 'ok' ? 'ask.busyWaits' : wakeReason(a) });
      this.publish();
    };
    if (!this.dormant) return then('ok');
    if (visit?.status && visit.state !== 'restoring') return this.wakeCard(sid, visit, then);
    this.wakeNow(sid, then);
  }
  private withinReadLimit<T>(p: Promise<T>, fallback: T): Promise<T> {
    let timer: unknown;
    const timeout = new Promise<T>(resolve => { timer = this.later(() => resolve(fallback), READ_MS); });
    return Promise.race([p, timeout]).finally(() => this.cancel(timer));
  }
  /** Wakes `sid` (joining a wake already out) and calls `then` with its answer while this engine still shows that chat. An ok wake
   *  clears `dormant` first: the stream and the reads follow the chat again (the dormant re-read is not needed any more). */
  private wakeNow(sid: string, then: (a: Woken) => void, opening = false): void {
    const g = this.gen;
    if (!this.waking || this.waking.sid !== sid) {
      const mine = { sid, opening, p: this.attachSession(sid) };
      if (opening) mine.p = this.withinReadLimit(mine.p, 'failed');
      this.waking = mine;
      void mine.p.finally(() => { if (this.waking === mine) this.waking = null; });
    }
    void this.waking.p.then((a) => {
      if (!this.live(g) || this.rec?.s !== sid) return;
      if (a === 'ok' && this.dormant) {
        this.dormant = false;
        if (this.rcTimer) { this.cancel(this.rcTimer); this.rcTimer = null; }
        this.publish();
      }
      // 404 not_found: the computer no longer has the chat (a chat never written to is discarded once it sleeps). It is not asleep any
      // more (no message wakes it); the chat is read again, and a read that says the same ends it as gone (recon: never while a decision
      // is in doubt).
      if (a === 'gone' && this.dormant) this.dormant = false;
      then(a);
      if (a === 'gone') this.recon('wakeGone');
    });
  }
  /** What the chip shows before any session exists. */
  autoBefore(): boolean { return this.wantAuto; }
  /** What a page's start made now would put its new conversation in before the first message: true Approve automatically On, false Off;
   *  null when the agent here has no such switch (nothing is put), undefined while the agent's version is not read. The wish a start
   *  set aside counts (the next start gets it back: endAside). Reads only: it changes nothing a start does. */
  autoAtStart(): boolean | null | undefined { return this.version === null ? undefined : this.auto.cap ? this.nextWish() : null; }
  private nextWish(): boolean { return this.autoAside ?? this.autoPick ?? AUTO_DEFAULT; }
  /** What the chip shows: before a session exists, the person's choice; once it exists, the session's mode as last
   *  read or heard, null while that is not known (never the choice standing in for it). */
  autoShown(): boolean | null { return this.rec?.s ? this.auto.on : this.auto.on ?? this.wantAuto; }

  // ---- conversations ----
  /** New conversation: the current one stays in Recent (and keeps running on the agent). */
  // ---- images and text files ----
  /** Files are about to be read for this draft: Send waits until they arrive (attach with this token). */
  beginRead(): number {
    const k = ++this.readSeq;
    this.attReads.add(k);
    this.publish();
    return k;
  }
  /** How many more images and text files the draft takes (a read stops preparing files past this). */
  attRoom(): { imgs: number; texts: number } {
    const imgs = this.att.items.filter((x) => x.kind === 'image').length;
    return { imgs: Math.max(0, A.IMG_MAX - imgs), texts: Math.max(0, A.TXT_MAX - (this.att.items.length - imgs)) };
  }
  /** Files read by attachio.readFiles: each one that fits is added in order; each one that does not gets its line.
   *  With a token whose draft went meanwhile, nothing is added and the thumbnails are let go. */
  attach(list: readonly A.Prepared[], typed: string, token?: number): void {
    const letGo = () => { for (const p of list) if (p.ok && p.att.kind === 'image') this.revokeUrl(p.att.url); };
    if (token !== undefined && !this.attReads.delete(token)) return letGo();
    if (this.phaseNow === 'ended') return letGo();
    const refused: A.Refusal[] = [];
    const ok: A.Att[] = [];
    for (const p of list) {
      if (p.ok) ok.push(p.att);
      else refused.push(p.why);
    }
    const r = A.admit(this.att.items, ok, typed);
    for (const a of ok) if (a.kind === 'image' && !r.list.includes(a)) this.revokeUrl(a.url);
    this.att = { items: r.list, refused: [...refused, ...r.refused], dropped: '' };
    this.publish();
  }
  unattach(id: string): void {
    const a = this.att.items.find((x) => x.id === id);
    if (!a) return;
    if (a.kind === 'image') this.letGoDraftUrl(a.url);
    this.att = { ...this.att, items: this.att.items.filter((x) => x !== a), refused: [] };
    this.publish();
  }
  clearAttNotes(): void {
    if (!this.att.refused.length && !this.att.dropped) return;
    this.att = { ...this.att, refused: [], dropped: '' };
    this.publish();
  }
  /** Why Send cannot go now with `typed` and its files (the draft's, or `carry`'s for a Retry): a strings key, or null. */
  attBlock(typed: string, carry?: Carry, via = this.messageRoute()): string | null {
    // A message a reload lost carried files that are gone: nothing may go under its key, and a new message could run
    // the same work twice. It is checked or dismissed first.
    if (this.conv.loose.some((id) => { const x = this.conv.users[id]; return !!x && x.state === 'unknown' && !!x.lostFiles; })) return 'ask.lostFiles';
    if (!carry && this.attReads.size) return 'ask.attReading';
    const items = carry ? [...(carry.imgs ?? []), ...(carry.files ?? [])] : this.att.items;
    if (!items.length) return null;
    // A message a reload lost takes the retyped text under its key: other files under that key would be refused as a
    // conflict, and the text must never go without its files, so the person sends the files with a new message.
    const lost = this.conv.loose.some((id) => { const x = this.conv.users[id]; return !!x && x.state === 'unknown' && !x.text && x.via !== 'command'; });
    if (lost) return 'ask.attLostFirst';
    return A.sendBlock(typed, items, via === 'command' && !this.followUps ? 'turn' : via);
  }
  stopTrackingTrim(attempt: object): void {
    this.owner.stopTrackingTrim(attempt);
    this.publish();
  }
  private retryCheck?: { gen: number; uid: string };
  private retryAttempt?: object;

  /** Retry the failed prompt with its own text and files after checking its admission row. */
  async retryMsg(uid: string, ask?: (confirm: () => Promise<boolean>) => void, held = () => true): Promise<boolean> {
    const rec = this.rec, store = this.owner, gen = this.gen, binding = store.binding;
    const sid = rec?.s, id = this.conv.users[uid]?.turnId;
    if (!rec || !sid || !id || this.retryCheck?.gen === gen) return false;
    const current = () => this.live(gen) && this.owner === store && store.binding === binding &&
      !store.deleted && this.rec?.s === sid && this.rec.r === rec.r && held();
    const eligible = () => {
      const last = retryOutcome(C.blocks(this.conv, this.clock.now()));
      return this.phaseNow === 'ready' && !this.suspended && !this.owner.busy && !this.book.list.length && this.messageRoute() === 'turn' &&
        !this.conv.loose.some(key => C.unresolved(this.conv.users[key])) &&
        last && retryFor(last, true) === uid && !retryWaits(last, this.clock.now());
    };
    if (!current() || !eligible()) return false;
    const attempt = this.retryAttempt = {};
    const incarnation = store.incarnation;
    const run = async (confirmed: boolean): Promise<boolean> => {
      if (!current() || this.retryAttempt !== attempt || store.incarnation !== incarnation ||
          !eligible() || this.retryCheck?.gen === gen) return false;
      const checking = this.retryCheck = { gen, uid };
      this.publish();
      let timer: unknown;
      try {
        const answers = await Promise.race([
          Promise.all([
            settle(Promise.resolve().then(() => this.io.turns(sid, rec.r, 32))),
            settle(Promise.resolve().then(() => this.leaseRead(rec, () => this.io.state(sid, rec.r)))),
          ]),
          new Promise<undefined>(resolve => { timer = this.clock.set(() => resolve(undefined), READ_MS); }),
        ]);
        if (!current()) return false;
        const [turns, state] = answers ?? [];
        const activity = state?.ok && store.accepts(state.b) ? retryState(state.b, sid) : undefined;
        const rows = turns?.ok && store.accepts(turns.b) ? retryRows(turns.b, sid) : undefined;
        const at = rows?.findIndex(r => r.id === id) ?? -1;
        const original = at < 0 ? undefined : rows?.[at];
        const unchanged = store.incarnation === incarnation;
        const legacy = turns && !turns.ok && noTurnsRoute(turns.e);
        let pageEnded = false;
        if (unchanged && eligible() && activity === 'idle') {
          if (legacy && !confirmed && ask) {
            let used = false;
            ask(() => {
              if (used) return Promise.resolve(false);
              used = true;
              return run(true);
            });
            return false;
          }
          if (at === 0 && original?.failed || legacy && confirmed) {
            const user = this.conv.users[uid]!;
            const turn = store.identified.get(id);
            const text = turn && C.retryText(this.conv, turn);
            if (!text) return false;
            // Joined messages name their things in the text: each must still count since its own message took it along.
            const from = [user, ...turn.users.map((x) => this.conv.users[x])].filter((x) => x !== undefined && x.text !== '' && text.includes(x.text));
            pageEnded = !from.every((x) => !x || this.pageHolds(x));
            if (!pageEnded) return this.send(text, false, { imgs: user.imgs, files: user.files });
          }
        }
        store.refuseRetry(id, pageEnded ? 'ask.queuedNext.pageEnded' : activity === 'busy' ? 'ask.retryBusy' :
          at > 0 || original && !original.failed || !eligible() ? 'ask.retrySuperseded' : 'ask.retryUnavailable');
        store.merge({ kind: 'require' });
        this.historyLater();
        if (at > 0) for (const row of rows!.slice(0, at)) this.recoverReceipt(row.id);
        return false;
      } finally {
        if (timer !== undefined) this.clock.clear(timer);
        if (this.retryCheck === checking) {
          this.retryCheck = undefined;
          if (this.live(gen)) this.publish();
        }
      }
    };
    return run(false);
  }
  /** A start's row keeps the choices it was made with: the panel's pick does not change where it goes. The row's own mark counts too, as
   *  in create(): its number may be another chat's row's by now. */
  hasOwnChoices(uid: string): boolean { return !!this.conv.users[uid]?.ownChoices && this.rowOpts.has(uid); }
  /** The draft's files with this row's added, and those that have no room there. */
  private withDraft(u: C.UserMsg): ReturnType<typeof A.admit> { return A.admit(this.att.items, [...(u.imgs ?? []), ...(u.files ?? [])], ''); }
  /** A message the agent definitely did not take (Not sent) goes back to the draft to be fixed: its files join the
   *  draft's and its text is returned for the composer. Never one whose outcome is unknown. */
  takeBack(uid: string): string | null {
    const u = this.conv.users[uid];
    const away = !!u && this.comesBack(u);
    if (!u || !(away || this.canTakeBack(u))) return null;
    const r = this.withDraft(u);
    // All or nothing: a file the draft would refuse keeps the row and the draft as they are (the person is never left without it), and the
    // box says which file had no room.
    if (r.refused.length > 0) {
      this.att = { ...this.att, refused: r.refused };
      this.publish();
      return null;
    }
    // A Retry shares its original message's image (same URL): while another message still shows it, the sent side
    // keeps the URL, and the draft letting it go leaves it alone.
    for (const i of u.imgs ?? []) {
      const shown = away || Object.values(this.conv.users).some((x) => x.id !== uid && !!x.imgs?.some((y) => y.url === i.url));
      if (!shown) this.urls.delete(i.url);
      else if (r.list.includes(i)) this.owner.draftImages.add(i.url);
      if (!r.list.includes(i)) this.letGoDraftUrl(i.url);
    }
    this.att = { items: r.list, refused: r.refused, dropped: u.reason === 'ask.queuedNext.pageEnded' ? u.reason : '' };
    // Its row stays, with the turn's end that says why: only the way back goes, so the words come once.
    if (away) { this.conv = C.patchUser(this.conv, uid, { back: true }); this.publish(); return u.text; }
    const users = { ...this.conv.users };
    delete users[uid];
    this.conv = { ...this.conv, users, loose: this.conv.loose.filter((x) => x !== uid), turns: this.conv.turns.filter((t) => !t.users.includes(uid)) };
    this.publish();
    return u.text;
  }
  /** The draft's attachments move to the message being sent (its thumbnails keep their URLs until the conversation goes). */
  private takeAtt(): Pick<C.UserMsg, 'imgs' | 'files'> {
    const imgs = this.att.items.filter((x): x is A.Img => x.kind === 'image');
    const files = this.att.items.filter((x): x is A.TextFile => x.kind === 'text');
    for (const i of imgs) if (i.url) {
      this.owner.draftImages.delete(i.url);
      this.urls.set(i.url, this.revokeUrl);
    }
    this.att = { items: [], refused: [], dropped: '' };
    return { ...(imgs.length ? { imgs } : {}), ...(files.length ? { files } : {}) };
  }
  /** A draft image goes: its thumbnail is let go unless a sent message still shows it. */
  private letGoDraftUrl(url: string): void {
    if (!this.urls.has(url)) this.revokeUrl(url);
    else if (this.owner.draftImages.delete(url)) this.owner.releaseImages();
  }
  /** The draft's files go (said with `say`, when it had any), and files still being read for it will be let go. */
  private dropDraft(say: string): void {
    // Files still being read count: they were picked for this draft, and the person is told they went.
    const had = this.att.items.length > 0 || this.attReads.size > 0;
    this.attReads.clear();
    for (const a of this.att.items) if (a.kind === 'image') this.letGoDraftUrl(a.url);
    // A note already standing stays when there is nothing new to drop.
    this.att = { items: [], refused: [], dropped: had ? say : this.att.dropped };
  }

  /** `keepDraft`: a new conversation the engine makes itself (a page's text, a dismissed first message) keeps the
   *  draft's files, which go with the next send; the person's New conversation drops them, with a note. */
  newConversation(keepDraft = false): void {
    if (this.pinSid) return;
    // The person's New waits for a first message still on its way (newWaits; the header says so); the engine's own resets
    // come only once settled.
    if (!keepDraft && this.newWaits()) return;
    // Before the stored conversation is picked up, a reset would abandon the start (nothing would pick it up again):
    // the new conversation is owed instead and made once it is. The person's draft files go now, all the same, and
    // files still being read are let go (the owed reset keeps only what is attached after this).
    if (!this.loaded) {
      if (!keepDraft) { this.dropDraft('ask.attDropped'); this.publish(); }
      this.freshOwed = true; this.pumpStart(); return;
    }
    if (!keepDraft) this.dropDraft('ask.attDropped');
    this.reset();
    this.rec = null;
    this.conv = C.emptyConv();
    this.conn = { lost: false, reconnecting: false };
    this.freshSession();
    this.wantAuto = AUTO_DEFAULT;
    this.autoPick = null;
    this.onStays = false;
    this.modeSeen = null;
    this.auto = { ...this.auto, on: null, busy: false, err: '', errE: undefined, note: '' };
    this.autoSid = null;
    if (this.wide()) return this.newHere(this.gen);
    // "This chat is gone or not reachable" is of the chat left here: the agent itself answered, so the new one starts without it.
    this.set('ready', { blocked: null, ...(this.chatGone() ? { band: null } : {}) });
  }
  /** The agent answered, but not for the conversation open here (404: deleted elsewhere, or hidden from this account). */
  private chatGone(): boolean { return this.bandNow?.k === 'unreachable' && this.bandNow.chat === true; }
  // ---- text a page brought: always a NEW conversation; the one open before stays in Recent, untouched ----
  // Both wait on the engine, which outlives the panel: until the stored conversation is picked up (so it is not
  // restored over the new one) and until nothing of the open one is in flight (a reset would drop a send or a
  // decision still on its way, and its text with it). pumpStart runs at every publish.
  /** Whether a conversation is open here (a session, or a message on its way to one). */
  hasConversation(): boolean { return !!this.rec || Object.keys(this.conv.users).length > 0; }
  private said = false;
  /** This browser keeps a copy of this chat's messages (source.ts), so a 404 of its saved history alone is not "gone": the session is
   *  asked. A new Bot's chat, where nobody has said anything yet, has no copy and stays as it is until somebody does. */
  knownSaid(): void {
    if (this.said) return;
    this.said = true;
    if (this.phaseNow === 'blocked' && this.blockedNow?.key === 'ask.goneOrUnreachable' && !this.inFlight()) this.open();
  }
  /** Something of the open conversation still on its way, or a first message whose create cannot be proven either way. */
  private unsettled(): boolean { return this.inFlight() || this.holdsUnknownCreate(); }
  /** Whether the person's New conversation waits: a first message whose create may be on its way (no session known yet)
   *  would be reset away with its outcome. With a session known the conversation keeps its turn: it stays in Recent,
   *  and a reference holder is moved to its pinned engine at the switch. Not a message that waits for the agent's sign-in: nothing
   *  of it was sent, so it would go with the reset without a word. */
  newWaits(): boolean { return (this.inFlight() && !this.rec?.s) || [...this.signing].some((uid) => this.waitsForSignIn(uid)); }
  /** A send, an Approve automatically switch or a decision of the open conversation still on its way. */
  inFlight(): boolean {
    return this.auto.busy || this.claiming.size > 0 || Object.values(this.conv.users).some((u) => u.state === 'sending')
      || [...this.attempts.values()].some((a) => a.status === 'sending');
  }
  /** A first message whose create the page cannot prove either way (its answer was lost; no session is known): its row and its Check live
   *  only here (the journal keeps the key, no session carries it), so a new conversation made over it would take both from view.
   *  An unknown turn or command row belongs to a session that stays in Recent, and is not held. */
  holdsUnknownCreate(): boolean {
    return !this.rec?.s && Object.values(this.conv.users).some((u) => u.state === 'unknown' && u.via === 'create' && !this.stoppedCreate(this.rowKey.get(u.id) ?? this.rec?.k1 ?? ''));
  }
  /** Create keys whose Check the person stopped tracking on a start surface: a new conversation is then their own choice, and the journal
   *  keeps the key untouched (nothing is read or retired). */
  private readonly untracked = new Set<string>();
  /** Whether the person stopped tracking the start under `k1`: on this page, or in this browser before (the journal remembers it). */
  stoppedCreate(k1: string): boolean {
    return this.untracked.has(k1) || (!!k1 && !!this.jr && currentAccount() === this.slot.account && this.jr.j.stoppedCreates().has(k1));
  }
  /** The person stopped tracking the first message made under `k1`: it no longer holds a new conversation back, also after a page load. */
  releaseCreate(k1: string): void {
    if (this.untracked.has(k1)) return;
    this.untracked.add(k1);
    if (this.jr && currentAccount() === this.slot.account) this.jr.j.stopCreate(k1);
    this.publish();
  }
  // ---- handing the open conversation to its reference ----
  /** Asked by the registry: whether another engine (the one pinned to a reference) holds this session. This engine never
   *  takes such a session up (its stored front record, a Recent row): one conversation is one engine, one stream, one lease. */
  held: ((realm: string, sid: string) => boolean) | null = null;
  /** The session this engine holds (a pinned engine: the one it is pinned to), or null while none is known (none yet, or a
   *  first message on its way to making one). */
  session(): string | null { return this.rec?.s || this.pinSid || null; }
  /** Whether the conversation can change hands now: the session is known, the engine has read it, and nothing of this engine
   *  is still on its way or unknown: no row sending, unknown or queued, no decision attempt, no send holding the
   *  stream, no start or new conversation owed, no switch being decided; and no words or files only this engine holds (a
   *  message not sent, refused or superseded that can be edited or retried, the draft's files). Anything else waits: a hand-off then
   *  would drop evidence or content only this engine holds. `closing`: only the panel closes and the engine keeps everything, so a
   *  message that stands here for good (otherChat: it belongs to a chat of its own) is nothing to wait for. */
  quiet(closing = false): boolean {
    if (this.phaseNow === 'checking' || this.phaseNow === 'ended' || !this.loaded || !this.session()) return false;
    if (this.unsettled() || this.holds.size > 0 || this.pend || this.freshOwed || this.gating.size > 0 || this.dismissing.size > 0) return false;
    if (this.attempts.size > 0) return false;
    // A Stop the person pressed is read to its end (its receipt polls): the engine's own work, so `off` never gates it.
    if (C.current(this.conv)?.s.stopping) return false;
    // Words and files only this engine holds stay with it: a message the person can still edit or retry (not sent, refused),
    // and the draft's files (attached, or still being read). A hand-off would drop them with the New-conversation note.
    if (this.att.items.length > 0 || this.attReads.size > 0) return false;
    // So does one the agent turned away, until its words are back at the box.
    return !Object.values(this.conv.users).some((u) => u.state === 'sending' || u.state === 'unknown' || u.state === 'queued' || this.comesBack(u)
      || (!(closing && u.otherChat) && (u.state === 'notSent' || u.state === 'refused' || u.state === 'superseded') && (u.text !== '' || (u.imgs?.length ?? 0) > 0 || (u.files?.length ?? 0) > 0)));
  }
  /** Lets the open conversation go to its reference: only the dock's engine, only at a quiet point. It ends its stream and
   *  its lease and starts blank; the conversation stays in Recent and keeps running on the agent. The draft's files go with a
   *  note (as New conversation). Whether it let go. */
  letGo(): boolean {
    if (this.pinSid || !this.quiet()) return false;
    this.newConversation();
    return true;
  }
  /** A prefill (Schedules): the next message goes to a new conversation; send() refuses until it is made. */
  wantFresh(): void {
    if (this.pinSid) return;
    this.freshOwed = true;
    this.pumpStart();
    // Held behind an unknown first message: nothing else publishes, and Send's snapshot (freshHeld) must say so now.
    if (this.holdsUnknownCreate()) this.publish();
  }
  /** Whether a new conversation is owed and not made yet. */
  owesFresh(): boolean { return this.freshOwed; }
  /** An untouched prefill taken back: the new conversation only it asked for is no longer owed. One already
   *  made stays (it is the conversation shown). */
  releaseFresh(): void {
    const was = this.freshOwed;
    this.freshOwed = false;
    if (was && this.holdsUnknownCreate()) this.publish();   // the snapshot's freshHeld goes with it
  }
  /** A start (Home's quick ask): the text is sent as the first message of a new conversation once it can be, and
   *  `tell` hears how it went (unknown first, possibly sent later). One at a time: a second one while the first is
   *  still unsent is refused at once ('notSent'). `pick`: the AI chosen on the page that starts it, for this conversation only. */
  queueStart(text: string, tell: StartTell, opts?: L.CreateOpts, askFirst?: boolean, pick?: { spec: string; level: string }, carry?: Carry, realm?: string): void {
    if (this.pinSid) { tell('notSent', null); return; }
    if (this.pend && !this.pend.uid) { tell('notSent', null); return; }
    // An earlier start still watched: its watch ends here, as far as it is known (it may have gone through).
    if (this.pend) this.endStart('unknown');
    this.pend = { text: text.trim(), tell, uid: null, told: null, ...(opts ? { opts } : {}), ...(askFirst ? { askFirst: true as const } : {}), ...(pick ? { pick } : {}), ...(carry ? { carry } : {}), ...(realm ? { realm } : {}) };
    this.pumpStart();
  }
  // ---- a start's key, read by the start provider (ask/active.ts starter) ----
  /** The row of the start this engine is sending (its first message), or null: none queued, or not sent yet. */
  startRow(): string | null { return this.pend?.uid ?? null; }
  /** The computer's handle this engine files its journal under (a chat reference names the computer by it). */
  handle(): string { return this.jr?.handle ?? ''; }
  /** The create key of first-message row `uid`, once its record was made (before that nothing can have left); else null. */
  createKeyOf(uid: string): string | null { return this.rowKey.get(uid) ?? null; }
  /** The session the create under key `k1` made, when this engine holds that chat and its session is proven; else null. */
  sessionOfKey(k1: string): string | null { return this.rec && this.rec.k1 === k1 ? this.rec.s || null : null; }
  /** A first-message row's state and reason as shown now, or null when this engine no longer shows the row. */
  rowState(uid: string): { state: C.UserMsg['state']; reason: string | null; level?: C.UserMsg['level'] } | null {
    const u = this.conv.users[uid];
    return u ? { state: u.state, reason: u.reason || null, ...(u.level ? { level: u.level } : {}) } : null;
  }
  /** Whether the journal still holds a request under key `k` on this computer: true, false, or null when it cannot be read or another
   *  account is shown. */
  keyHeld(k: string): boolean | null {
    if (!this.jr) return null;
    const sc = this.jr.j.scan(this.jr.handle);
    // Only this engine's own account can say: the journal shows another account's box while that account is shown.
    return sc.s === 'ok' && sc.acct === this.slot.account && currentAccount() === this.slot.account ? sc.entries.some((x) => x.k === k) : null;
  }
  /** The newest chat create of this slot that the journal still holds with no session proven: a start that may have gone through
   *  (a reload while it was in flight, a create the dock made). Its entry is a create of this computer and realm; its record, found by
   *  create key wherever it is now, names no session, no fork (a fork's create belongs to its target) and this project, or there is none.
   *  Keys in `skip` (the caller is done with them) are passed over, so an older create behind them is still found. Null without a
   *  journal, while another account is shown, or when the journal or its records cannot be read. The engine's own front record is not
   *  asked: the dock may show another conversation while a start's create is known only to the journal. */
  unprovenCreate(skip?: ReadonlySet<string>): string | null {
    if (!this.jr || currentAccount() !== this.slot.account) return null;
    const sc = this.jr.j.scan(this.jr.handle);
    if (sc.s !== 'ok' || sc.acct !== this.slot.account) return null;
    let best: { k: string; at: number } | null = null;
    // One the person stopped tracking is not shown again, on any later page; an older one behind it still is.
    const stopped = this.jr.j.stoppedCreates();
    for (const x of sc.entries) {
      if (x.kind !== 'create' || x.s !== null || x.r !== this.slot.realm || x.ct !== this.slot.computer || skip?.has(x.k) || stopped.has(x.k)) continue;
      // A record that moved to its proven session is found too; records that cannot be read say nothing about project or fork.
      const at = this.jr.j.lookupK1(this.jr.handle, x.r, x.k, this.slot.account);
      if (at.t === 'unreadable') return null;
      if (at.t === 'found' && (at.rec.s || at.rec.fk || at.rec.p !== this.slot.project)) continue;
      if (!best || x.at > best.at) best = { k: x.k, at: x.at };
    }
    return best ? best.k : null;
  }
  /** A create key this engine no longer shows, recovered by key. While the journal holds its entry: the journal's check (a read, then
   *  a retire only after a miss, under the send lock). Once the entry is gone: a read by key only (checkCreate; a fenced key is still
   *  proved notAdmitted). Never sends it again. A settled create names its session; anything not proven is `unknown`. */
  async checkKey(k: string, alive?: () => boolean): Promise<{ t: Verdict['t']; sid?: string }> {
    // Never read in another account's name: while another account is shown nothing can be proved about this engine's key.
    if (!this.jr || currentAccount() !== this.slot.account) return { t: 'unknown' };
    const held = this.keyHeld(k);
    if (held === null) return { t: 'unknown' };
    try {
      const c = held ? await this.jr.j.check(this.io, this.jr.handle, k, alive) : await this.jr.j.checkCreate(this.io, this.jr.handle, this.slot.realm, k, alive);
      return c.v.t === 'settled' && c.v.sid ? { t: 'settled', sid: c.v.sid } : { t: c.v.t };
    } catch { return { t: 'unknown' }; }
  }
  /** The conversation an askFirst start set the wish aside for is over (or never began): the wish comes back. */
  private endAside(): void {
    if (this.autoAside === null) return;
    this.wantAuto = this.autoAside;
    this.autoAside = null;
  }
  /** First messages that were not sent: their words and files stand only in their rows here. One whose create may exist is not among them. */
  private unsentFirsts(): C.UserMsg[] {
    return Object.values(this.conv.users).filter((u) => u.state === 'notSent' && u.via === 'create' && !this.maybe.has(u.id) && (!!u.text || !!u.imgs?.length || !!u.files?.length));
  }
  /** A start pressed again, now row `uid`: its earlier rows that were not sent go, since `uid` holds the same words. One with files stays. */
  private dropSameUnsent(uid: string): void {
    const text = this.conv.users[uid]?.text;
    for (const u of this.unsentFirsts()) if (u.id !== uid && u.text === text && !u.imgs?.length && !u.files?.length) this.removeRow(u.id);
  }
  private freshNow(): void {
    this.freshOwed = false;
    // The person's own Approve automatically choice carries over, else a new conversation starts with the default; the first send arms
    // it through the normal guard. How the chat open until now stands (opened again, or put On or Off by another client) is not carried.
    const want = this.nextWish(), pick = this.autoPick;
    this.endAside();
    // A page's start with choices of its own (Strict, a folder, an agent) is not carried: sent again it would go as a message of the
    // other chat, without them. Where no chat was made, its page keeps the text and offers the start again. Where one was made, the page
    // was told so and let its draft go: the row stays in that chat, with Send again. The mark is on the row (rowOpts goes by its number,
    // which the next chat uses again), so it holds when the chat is opened from Recent.
    if (!this.rec?.s) for (const u of this.unsentFirsts()) if (u.ownChoices) this.removeRow(u.id);
    const unsent = this.unsentFirsts().filter((u) => !u.ownChoices);
    // A conversation that never began already is the new one: a page's text goes below the message that was not sent. Not where a row of
    // unknown outcome stands in it that the person stopped tracking: that row would hold every send, so a new one is made.
    if (!this.hasConversation() || (unsent.length && !this.rec && C.canSendMore(this.conv))) {
      this.wantAuto = want;
      // It stands in the realm of the message that was not sent; a start that names another one takes it there first.
      if (this.pend?.realm && this.wide() && this.newRealm === this.pend.realm && this.realm !== this.newRealm) this.newHere(this.gen);
      return;
    }
    // A first message that was not sent goes along to the new conversation, its pictures too: Recent brings back only what was sent.
    const pics = unsent.flatMap((u) => u.imgs ?? []).map((i) => [i.url, this.urls.get(i.url)] as const);
    for (const [url] of pics) this.urls.delete(url);
    for (const u of unsent) this.removeRow(u.id);
    const ids = this.owner.ids;
    this.newConversation(true);
    // A new conversation counts its rows from the start: the next row must not get the number of one that came along.
    if (unsent.length) this.owner.ids = Math.max(this.owner.ids, ids);
    for (const [url, revoke] of pics) if (revoke) this.urls.set(url, revoke);
    for (const u of unsent) this.conv = C.addUser(this.conv, u);
    if (unsent.length) this.publish();
    this.wantAuto = want;
    this.autoPick = pick;
  }
  private endStart(o: StartOutcome): void {
    const p = this.pend;
    this.pend = null;
    if (p && p.told !== o) { try { p.tell(o, p.uid); } catch { /* the page's own */ } }
    this.startTold();
  }
  private readonly onStartTold = new Set<() => void>();
  private startTold(): void { for (const f of [...this.onStartTold]) { try { f(); } catch { /* a listener's own */ } } }
  /** A start is on its way and its page has not heard yet how it went: the next one waits until then (`afterStart`). */
  startOut(): boolean { return this.pend !== null && this.pend.told === null; }
  /** Called when a start's page hears how it went; returns the unsubscribe. */
  afterStart(fn: () => void): () => void { this.onStartTold.add(fn); return () => { this.onStartTold.delete(fn); }; }
  /** A start names a realm that the computer was not in, or its agent's login did not reach, when the panel was opened: both may have
   *  changed since, so they are read once more for that start before it is refused. true while that read is out. */
  private realmsAgain(): boolean {
    const p = this.pend, ph = this.phaseNow;
    if (!p?.realm || p.uid || ph === 'ended' || ph === 'checking' || !this.wide()) return false;
    if (p.again !== undefined) return p.again;
    const rd = this.rd, limited = rd?.state === 'ready' && rd.restricted && !rd.loginRealms?.includes(p.realm);
    if (!this.computerRealms || (this.computerRealms.includes(p.realm) && !limited)) return false;
    p.again = true;
    const g = this.gen;
    const read = Promise.all([settle(this.io.computer(this.slot.computer)), limited ? settle(this.io.authStatus()) : null]);
    void this.withinReadLimit<Awaited<typeof read> | null>(read, null).then((got) => {
      p.again = false;
      if (this.pend !== p) return;
      const [r, s] = got ?? [null, null];
      const row = r?.ok && L.isObj(r.b) ? (L.isObj(r.b.data) ? r.b.data : r.b) : null;
      if (this.live(g) && row && Array.isArray(row.realm_ids)) this.computerRealms = (row.realm_ids as unknown[]).filter((x): x is string => typeof x === 'string');
      const now = s?.ok ? L.readiness(this.version, s.b, this.slot.account) : null;
      // Another sign-in meanwhile is not looked at here: only what this one reaches.
      if (this.live(g) && now?.state === 'ready' && this.rd === rd) {
        this.rd = now;
        // Chosen under the old limit: it is weighed again.
        if (this.realmPick === p.realm) this.realmPick = null;
      }
      this.pumpStart();
    });
    return true;
  }
  private pumpStart(): void {
    if (this.pumping || (!this.pend && !this.freshOwed)) return;
    this.pumping = true;
    try {
      // The realm chosen where the start was made, as soon as the computer's realms are known: also the way out of "pick a realm".
      if (this.pend?.realm && !this.pend.uid) this.pickRealm(this.pend.realm, true);
      if (this.realmsAgain()) return;
      const ph = this.phaseNow, k = this.bandNow?.k;
      if (ph === 'ended') return this.endStart(this.pend?.uid ? 'unknown' : 'notSent');
      // A stored chat the agent no longer has holds nothing back: the agent is there, and a new conversation needs only the agent.
      const gone = (ph === 'blocked' && this.blockedNow?.key === 'ask.gone') || (ph === 'ready' && this.loaded && this.chatGone());
      // A new conversation is made only once the stored one is picked up (else it would come back over it) and
      // nothing of the open one is still on its way; a failed or stopped start keeps it owed (Try again, Start).
      const settled = ((ph === 'ready' && this.loaded && k !== 'unreachable' && k !== 'stopped') || gone) && !this.unsettled();
      // Never under a start being watched: its conversation is the one shown, and resetting it would lose it from
      // view (and its outcome with it). A prefill owed after that start is made once the start is settled.
      if (this.freshOwed && settled && !this.pend?.uid) this.freshNow();
      const p = this.pend;
      if (!p) return;
      if (!p.uid) {
        // The computer is stopped, or the agent did not answer (polling a start ran out too): nothing goes now.
        if (ph === 'blocked' && !gone) return this.endStart('notSent');
        if (!gone && (k === 'unreachable' || k === 'stopped') && !this.startingNow) return this.endStart('notSent');
        // Nothing goes over a first message that may exist (its Check lives only in this conversation): the start ends not sent, its text kept.
        if (this.holdsUnknownCreate()) return this.endStart('notSent');
        if (!settled) return;   // checking, starting, provisioning, or something of the open one still in flight
        if (L.checkText(p.text)) return this.endStart('notSent');
        // The chat that is gone is left first: while it stands here, nothing can be sent.
        if (gone) this.freshNow();
        if (!this.canSend()) return this.endStart('notSent');
        this.freshNow();
        // Under All realms the new one goes to its realm first: the start goes on once it is there.
        if ((this.phaseNow as Snapshot['phase']) === 'checking') return;
        // Never in another realm than the one it was asked for (the agent's login may not reach that one).
        if (p.realm && this.wide() && this.realm !== p.realm) return this.endStart('notSent');
        if (p.askFirst) { this.autoAside = this.wantAuto; this.wantAuto = false; }
        // A start's explicit choices are what its create is made with; send() reaches create() synchronously or not at all.
        this.nextOpts = p.opts ?? (p.pick ? this.optsOf(p.pick.spec, p.pick.level) : null);
        // Its own carry, empty when it named no files: never the dock's draft files (the draft is the place's, not the start's).
        const went = this.send(p.text, false, p.carry ?? {});
        this.nextOpts = null;
        if (!went) { this.endAside(); return this.endStart('notSent'); }
        // The row just added is the last one: a first message that was not sent may stand above it.
        p.uid = Object.keys(this.conv.users).pop() ?? null;
        if (!p.uid) return this.endStart('unknown');
        this.dropSameUnsent(p.uid);
        return;
      }
      const st = this.conv.users[p.uid]?.state;
      if (st === 'sending') return;
      if (st === 'sent' || st === 'queued') return this.endStart('sent');
      // A refusal that cannot prove nothing ran (a reused key after a lost create) stays unknown.
      if (st === 'refused' && this.maybe.has(p.uid)) return this.endStart('unknown');
      if (st === 'notSent' || st === 'refused' || st === 'superseded') return this.endStart('notSent');
      if (st === 'unknown') { if (p.told !== 'unknown') { p.told = 'unknown'; try { p.tell('unknown', p.uid); } catch { /* the page's own */ } this.startTold(); } return; }
      // No longer shown here (another conversation opened): it may have gone through.
      return this.endStart('unknown');
    } finally {
      this.pumping = false;
    }
  }
  /** Recent: this computer's conversations (references from the store, titles from the agent). `from`: the rows to show instead of a fresh
   *  store read (Clear's verification, which displays what it read through the dock's overlay). Every call takes a fresh read generation:
   *  only the newest read's titles are published. */
  loadRecent(from?: readonly AskRecord[]): void {
    const g = this.gen;
    const rg = ++this.recentGen;
    const recs = from ?? C.convsFor(this.store.read(this.slot.account), this.slot.account, this.recentScope());
    const cur = this.rec?.k1, wide = this.wide();
    // Each realm answers for its own chats; a row says its realm only where the list holds more than one.
    const realms = wide ? [...new Set(recs.map((r) => r.r))] : [this.realm];
    const several = realms.length > 1;
    let rows: RecentRow[] = recs.map((r) => ({ k1: r.k1, title: '', at: r.at, ph: C.recentPhase(r), current: r.k1 === cur, ...(several ? { realm: r.r } : {}) }));
    this.recent = rows;
    this.recentUnread = [];
    this.publish();
    if (!this.realm) return;
    for (const realm of realms) void settle(this.io.sessions(realm)).then((r) => {
      if (!this.live(g) || this.recentGen !== rg) return;
      if (wide && !r.ok && this.rd?.state === 'ready') this.recentUnread = [...this.recentUnread, realm];
      const items = r.ok && L.isObj(r.b) && Array.isArray(r.b.items) ? (r.b.items as unknown[]).filter(L.isObj) : [];
      const by = new Map(items.map((x) => [String(x.id), x]));
      rows = rows.map((was, i) => {
        const rec = recs[i]!;
        if (wide && rec.r !== realm) return was;
        const row = rec.s ? by.get(rec.s) : undefined;
        const first = row && typeof row.first_message === 'string' ? row.first_message : '';
        const last = row && typeof row.last_request_at === 'string' ? Date.parse(row.last_request_at) : NaN;
        return { ...was, title: first ? C.titleOf(first) : '', at: Number.isFinite(last) ? last : rec.at };
      });
      this.recent = rows;
      this.publish();
    });
  }
  /** Opens a stored conversation here. False when it did not: this engine is pinned, the conversation is unknown, another
   *  engine holds it (it is open at its reference; this engine never holds a second copy), or a first message is still on its
   *  way (newWaits: its row would go with the reset, and the message with it). */
  openConversation(k1: string): boolean {
    if (this.pinSid || this.newWaits()) return false;
    const rec = C.convsFor(this.store.read(this.slot.account), this.slot.account, this.recentScope()).find((r) => r.k1 === k1);
    if (!rec) return false;
    if (rec.s && this.held?.(rec.r, rec.s)) return false;
    // The person picked a conversation: a new one a page's prefill owed is no longer wanted.
    this.freshOwed = false;
    const seq = ++this.selSeq;
    // The save that moves it to the front may answer later (the dock lock): the selection never depends on it. Its completion acts only
    // for the pick and generation it was sent in, and re-reads Recent from the store (the overlay, or the stored order if it was refused).
    const moveFront = (): void => {
      const g = this.gen;
      const done = (): void => { if (this.selSeq === seq && this.gen === g && this.phaseNow !== 'ended') this.loadRecent(); };
      void Promise.resolve(this.storeOp({ k: 'put', rec, front: true })).then(done, done);
    };
    // Still loading: it is the slot's current one now, and loading picks it up (a reset here would abandon it).
    if (!this.loaded) { if (this.wide()) this.realm = rec.r; if (rec.s) this.bind(rec.s); this.want = { k1, seq }; moveFront(); this.publish(); return true; }
    this.reset();
    this.freshSession();
    this.conn = { lost: false, reconnecting: false };
    // Another session: what the chip knew belonged to the one before, and so did an On choice; this one's mode is
    // read again.
    this.auto = { ...this.auto, on: null, busy: false, err: '', errE: undefined, note: '' };
    this.autoSid = null;
    this.wantAuto = false;
    moveFront();
    if (this.wide() && this.entered !== rec.r) {
      // A chat of another realm: nothing of the one before stands here while the agent is asked about that realm.
      this.rec = null;
      this.conv = C.emptyConv();
      this.set('checking', { blocked: null, ...(this.chatGone() || this.enterFailed ? { band: null } : {}) });
      const g = this.gen;
      this.enter(g, rec.r, () => this.reopen(g, rec));
      return true;
    }
    this.reopen(this.gen, rec);
    return true;
  }

  // ---- Clear list (recentClear.ts) ----
  /** Whether Clear can be offered here: a journaled dock engine over the shared dock store, in a browser that can take the dock lock. */
  clearSupport(): 'ok' | 'noLocks' | 'no' {
    if (!this.jr || this.pinSid || !this.store.apply) return 'no';
    return dockLockAvailable() ? 'ok' : 'noLocks';
  }
  /** Which of the registry's engines hold a session (all of this account and computer, dock or pinned, lent or not). */
  inUse: ((sid: string) => boolean) | null = null;
  /** Told by the registry after a Clear (any result): the engines of the account retry their owed dock saves. */
  onClearDone: (() => void) | null = null;
  private clearEnv(): ClearEnv | null {
    const jr = this.jr;
    if (!jr || this.pinSid || !this.inUse) return null;
    return { account: this.slot.account, handle: jr.handle, slot: this.recentScope(), current: this.rec?.k1, j: jr.j, read: () => this.store.read(this.slot.account), inUse: this.inUse };
  }
  /** How many references pass checks 0-5 right now (no server read): 0 disables Clear up front with its reason; -1: Clear is not available. */
  clearCandidatesNow(): number {
    const env = this.clearEnv();
    return env && this.clearSupport() === 'ok' ? clearCandidates(env).length : -1;
  }
  /** Whether a plan still belongs to what is shown: the same engine generation, account and slot. A plan that does not is dropped. */
  planLive(plan: ClearPlan): boolean {
    return this.gen === plan.gen && this.phaseNow !== 'ended' && this.slot.account === plan.account && currentAccount() === plan.account;
  }
  /** The plan: checks 0-5 on a fresh store read, then a read of each survivor's own state (check 6). Null: Clear is not available or the
   *  plan was dropped while it read (the account, slot or generation moved). Zero keys: nothing can be cleared now. */
  async planClear(): Promise<ClearPlan | null> {
    const env = this.clearEnv();
    if (!env || this.clearSupport() !== 'ok') return null;
    const g = this.gen;
    const same = (): boolean => this.gen === g && this.phaseNow !== 'ended' && currentAccount() === env.account && this.io.alive();
    const keys = await idleKeys(this.io, clearCandidates(env), same);
    if (!same()) return null;
    return { account: env.account, slot: env.slot, gen: g, keys };
  }
  /** Confirm: check 6 again for the plan's keys, then ONE removal under the dock lock from the fresh stored list. Every uncertain outcome
   *  is read back once (verifyClear), never assumed. Publishes Recent from a fresh read afterwards. */
  async clearRecent(plan: ClearPlan, live: () => boolean = () => true): Promise<ClearOutcome> {
    const env = this.clearEnv();
    const g = plan.gen;
    // `live` is the panel's: false once the popover that asked has closed (the plan is dropped and nothing more is written).
    const same = (): boolean => live() && this.gen === g && this.phaseNow !== 'ended' && currentAccount() === plan.account && this.slot.account === plan.account && this.io.alive();
    if (!env || !same() || this.clearSupport() !== 'ok') return { t: 'stale' };
    const keys = await idleKeys(this.io, plan.keys, same);
    if (!same()) return { t: 'stale' };
    if (!keys.length) return { t: 'same' };
    let out: ClearOutcome;
    try {
      // Under the dock lock the plan is judged once more: a lock that was held while the engine reset or ended, or the popover closed,
      // must not let the old plan write.
      const r = await env.j.dockRemove(plan.account, keys, (rec) => same() && stillClearable(env, rec));
      if (r.t === 'ok') out = { t: 'done', removed: r.removed.length };
      else if (r.t === 'failed') out = this.verifyKeys(plan.account, keys);
      else if (r.t === 'account_changed') out = { t: 'account' };
      else if (r.t === 'same' && !same()) out = { t: 'stale' };
      else out = { t: r.t };
    } catch { out = this.verifyKeys(plan.account, keys); }
    if (out.t === 'done' || out.t === 'same') { this.loadRecent(); }
    try { this.onClearDone?.(); } catch { /* the registry's own */ }
    return out;
  }
  /** Check again after an unconfirmed write: the same verification read, never a write. */
  verifyClear(plan: ClearPlan): ClearOutcome {
    if (this.gen !== plan.gen || this.phaseNow === 'ended' || this.slot.account !== plan.account) return { t: 'stale' };
    return this.verifyKeys(plan.account, plan.keys);
  }
  private verifyKeys(account: string, keys: readonly ClearKey[]): ClearOutcome {
    const jr = this.jr;
    if (!jr) return { t: 'unconfirmed', keys };
    const { out, base } = judgeVerification(account, keys, legacyRead());
    if (base) this.loadRecent(C.convsFor(jr.j.dockRead(account, base), account, this.recentScope()));
    return out;
  }

  // ---- for tests and the panel ----
  get realmUsed(): string { return this.realm; }
  /** The person's plans on this computer in this conversation's realm, and which of them new chats run on here, as the computer says
   *  now (the panel's model list). Reads only. */
  async plans(): Promise<PlansNow> {
    const realm = this.realm || this.slot.realm;
    const from = this.clock.now();
    const [a, d, g] = await Promise.all([settle(this.io.planAgents(realm)), L.capOn(this.version, 'acp_default') ? settle(this.io.acpDefault(realm)) : null, settle(this.io.agents(realm))]);
    const acp = a.ok ? { ok: true as const, body: a.b } : null;
    const def = d?.ok ? agent.delegatedOf(d.b) : null;
    const member = def === 'claude' || def === 'antigravity' ? def : null;
    // A default that was asked for and not answered may be a plan: then no model is named.
    const own = member || (d && !d.ok) || !g.ok ? null : ownModelOf(g.b);
    return { claude: plan.claudeOf(acp, null), agy: plan.agyOf(acp, null), def: member, own, from };
  }
  get record(): AskRecord | null { return this.rec ? { ...this.rec } : null; }
  /** Every unsettled row of a journaled engine can be checked (a read by its key); one without a journal only by an id it holds. */
  get journaled(): boolean { return this.jr !== null; }
}

/** What an answered question's decided line adds after its question: the listed option sent, or `typed` (the person's own words,
 *  never kept), and how many further questions the card asked. */
type Said = Pick<C.Decided, 'answer' | 'typed' | 'more'>;
/** The decided line of an answered question: its question's first line and what was answered. An answer that is one of the
 *  question's listed options or choices is named; anything else was typed by the person and is never kept here (it may hold a
 *  secret), the words sent beside a choice included. */
export function answeredLine(g: Gate, value: L.AnswerValue): { text: string; said: Said } {
  const qs = g.questions?.length ? g.questions : [{ id: '', question: g.question ?? '', options: g.choices?.map((c) => c.title) ?? g.options ?? [] }];
  const q = qs[0] as { id: string; question: string; options: string[] };
  const of: Record<string, string | undefined> = typeof value === 'string' ? {} : value;
  const at = g.choices ? 'choice' : q.id;
  const v = typeof value === 'string' ? value : Object.prototype.hasOwnProperty.call(of, at) ? of[at] : undefined;
  const said: Said = typeof v === 'string' && q.options.includes(v) ? { answer: v } : { typed: true };
  if (qs.length > 1) said.more = qs.length - 1;
  return { text: (q.question.split('\n').find((x) => x.trim()) ?? '').trim(), said };
}

/** One line for a decided card: the command, the path, or the tool. */
export function gateLine(g: Gate): string {
  const p = L.isObj(g.params) ? g.params : {};
  if (typeof p.command === 'string') return p.command.split('\n')[0] as string;
  for (const k of ['path', 'file_path']) if (typeof p[k] === 'string') return p[k] as string;
  return g.tool ?? '';
}
