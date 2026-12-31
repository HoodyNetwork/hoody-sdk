// Bot-to-Bot permissions as the Bots page shows them: pure functions over what the SDK helper (peers.sdk.ts) reads, and
// the peer mark of a log row. No React, no I/O. The words live in parts/Peers.strings.en.json; this file names keys.
import type { AgentLogin } from '@core';
import type { BotPeerErrorCode, BotPeerStep, BotPeerView } from './peers.sdk';

/** Which way a permission goes, seen from the Bot whose page is open: `out` this Bot may ask the other, `in` the other may
 *  ask this Bot. */
export type PeerDirection = 'out' | 'in';

/** What a row says about a permission. `waiting_hosts`: switched on, Hoody's servers are still taking the change.
 *  `messaging_off`: one of the two Bots has messaging off, so the permission rests until it is on again.
 *  `working`: this page is setting it up right now (rowsWithWork). */
export type PeerRowState = 'working' | 'active' | 'paused' | 'half_finished' | 'waiting_hosts' | 'messaging_off' | 'unusable' | 'bot_gone' | 'unknown';

/** The plain reason a row gives with its state (a key of `peers.reason.*`). */
export type PeerReason =
  | 'pausedOwner'
  | 'pausedSystem'
  | 'pausedRealm'
  | 'pausedAccount'
  | 'onHold'
  | 'keyGone'
  | 'keyOff'
  | 'address'
  | 'refused'
  | 'unreachable'
  | 'agentUpdate'
  | 'otherGone'
  | 'thisGone'
  | 'thisOff'
  | 'otherOff';

export type PeerAction = 'pause' | 'resume' | 'finish' | 'remove';

/** One Bot of a pair as the page acts on it: its page key (`<computer>~<realm>~<id>`), its uid and its full fingerprint. */
export interface PeerSide {
  key: string;
  computerId: string;
  realm: string;
  botId: string;
  uid: string;
  fingerprint: string;
}

export interface PeerRow {
  /** The pair's id (`bp_` + 24 hex): never shown whole. */
  id: string;
  direction: PeerDirection;
  /** The other Bot as the page names it: its name, else its id. Outside text: scrubbed where drawn. */
  otherName: string;
  otherComputerId: string;
  otherBotId: string;
  /** The other Bot's realm and uid: a Bot is told apart by these, never by its computer and id alone. */
  otherRealm: string;
  otherUid: string;
  /** The other Bot's key fingerprint in the grouped display form ('' when it cannot be shown). */
  otherFingerprint: string;
  /** Both Bots as the pair records them (a change refreshes both pages, and is locked by the pair id). */
  asker: PeerSide;
  answerer: PeerSide;
  /** The pair's current key id (Finish makes another), null when it has none. */
  keyId: string | null;
  state: PeerRowState;
  reason: PeerReason | null;
  sessions?: BotPeerView['sessions'];
  /** A half-finished pair: the step it stopped at. One being set up: the step under way. */
  step: PeerStep | null;
  /** Switched on, and the answering Bot's link does not work yet (rowsWithLinkWaits). */
  link?: LinkWait;
  actions: readonly PeerAction[];
}

/** Why a pair is paused, as the page words it: by the owner, a computer that left the Bot's realm, the account on hold, or
 *  (every other system reason) a computer no longer with the account. */
export function pausedReason(reason: string | null): PeerReason {
  switch (reason) {
    case 'owner':
    case null:
      return 'pausedOwner';
    case 'realm_removed':
      return 'pausedRealm';
    case 'account_banned':
      return 'pausedAccount';
    default:
      return 'pausedSystem';
  }
}

/** The fixed order the actions show in. */
const ACTION_ORDER: readonly PeerAction[] = ['finish', 'resume', 'pause', 'remove'];

/** A refusal code a contact is marked unusable with → the reason a person can act on. */
export function unusableReason(code: string | null): PeerReason {
  switch (code) {
    case 'key_disabled':
      return 'keyOff';
    case 'ip_not_allowed':
      return 'address';
    case 'key_invalid':
    case 'bot_not_found':
      return 'keyGone';
    default:
      return 'refused';
  }
}

/**
 * Where a pair that is not fully working stopped, read from the pair and both Bots' contacts: no answerer contact yet
 * (or one holding another key) → step 4, the same for the asker → step 5, both written but the pair still pending →
 * step 6, the pair on and a contact still pending → step 8. An active pair waits for propagation and the enabled key
 * before the contacts can be turned on.
 */
export function stoppedStep(v: BotPeerView): BotPeerStep {
  const a = v.asker.contact;
  const b = v.answerer.contact;
  const unset = (c: string): boolean => c === 'missing' || c === 'stale_key';
  if (v.pair.state === 'pending') {
    if (unset(b)) return 'install_answerer';
    if (unset(a)) return 'install_asker';
    return 'activate_pair';
  }
  if (v.pair.state === 'active' && (v.hosts === 'pending' || v.hosts === 'failed' || v.pair.peer_key?.published === 'no')) return 'wait_hosts';
  if (unset(b)) return 'install_answerer';
  if (unset(a)) return 'install_asker';
  return 'activate_contacts';
}

/** The last attempt this page ran on a pair, when it ended half-finished: it names the step better than a read can. */
export type LastAttempt = { step: BotPeerStep } | null;

const sideOf = (s: BotPeerView['asker']): PeerSide => ({ key: `${s.bot.computerId}~${s.bot.realm}~${s.bot.botId}`, computerId: s.bot.computerId, realm: s.bot.realm, botId: s.bot.botId, uid: s.bot.botUid, fingerprint: s.fingerprint });

/**
 * One row per pair this Bot asks or answers in, from the helper's merged view. `uid`: this Bot's uid (the side it is).
 * `names`: the page's own Bot names by uid (the list it already reads), used when the agent's answer named none.
 * `last`: the last half-finished attempt per pair id. A status the page does not know reads "Can't tell", never Active.
 */
export function peerRows(views: readonly BotPeerView[], uid: string, names: ReadonlyMap<string, string> = new Map(), last: ReadonlyMap<string, LastAttempt> = new Map()): PeerRow[] {
  const out: PeerRow[] = [];
  for (const v of views) {
    if (v.pair.state === 'removed' || v.status === 'removed') continue;
    const asks = v.asker.bot.botUid === uid;
    const answers = v.answerer.bot.botUid === uid;
    if (!asks && !answers) continue;
    const self = asks ? v.asker : v.answerer;
    const other = asks ? v.answerer : v.asker;
    const name = (other.name ?? '').trim() || names.get(other.bot.botUid) || other.bot.botId;
    const actions = ACTION_ORDER.filter((a) => v.actions.includes(a));
    const base = {
      id: v.pair.id,
      direction: (asks ? 'out' : 'in') as PeerDirection,
      otherName: name,
      otherComputerId: other.bot.computerId,
      otherBotId: other.bot.botId,
      otherRealm: other.bot.realm,
      otherUid: other.bot.botUid,
      otherFingerprint: other.fingerprintDisplay,
      asker: sideOf(v.asker),
      answerer: sideOf(v.answerer),
      keyId: v.pair.peer_key?.id ?? null,
      actions,
    };
    const tried = last.get(v.pair.id) ?? null;
    switch (v.status) {
      case 'bot_gone':
        out.push({ ...base, state: 'bot_gone', reason: self.contact === 'bot_gone' ? 'thisGone' : 'otherGone', step: null });
        break;
      case 'paused':
        out.push({ ...base, state: 'paused', reason: pausedReason(v.pair.paused_reason), step: null });
        break;
      case 'messaging_off':
        out.push({ ...base, state: 'messaging_off', reason: self.contact === 'messaging_off' ? 'thisOff' : 'otherOff', step: null });
        break;
      case 'half_finished': {
        const unusable = [v.asker, v.answerer].find((s) => s.contact === 'unusable');
        if (unusable && v.pair.state === 'active') {
          out.push({ ...base, state: 'unusable', reason: unusableReason(unusable.unusableCode), step: null });
          break;
        }
        const step = tried?.step ?? stoppedStep(v);
        out.push({ ...base, state: step === 'wait_hosts' ? 'waiting_hosts' : 'half_finished', reason: null, step });
        break;
      }
      case 'active':
        // Switched on, with its key held off by Hoody for now (Bot-to-Bot messaging off on this Hoody, or the asking
        // computer or Bot on hold): it turns back on by itself.
        out.push({ ...base, ...(v.sessions && { sessions: v.sessions }), state: 'active', reason: v.pair.peer_key?.published === 'disabled' ? 'onHold' : null, step: null });
        break;
      default: {
        const sides = [v.asker.contact, v.answerer.contact];
        out.push({ ...base, state: 'unknown', reason: sides.includes('agent_update_needed') ? 'agentUpdate' : 'unreachable', step: null });
      }
    }
  }
  // Asking first, then being asked; within each, by the other Bot's name (a stable order for a re-read).
  return out.sort((x, y) => (x.direction === y.direction ? x.otherName.localeCompare(y.otherName) || x.id.localeCompare(y.id) : x.direction === 'out' ? -1 : 1));
}

/** The tone of a row's state pill. */
export const PEER_TONE: Readonly<Record<PeerRowState, 'ok' | 'neutral' | 'warn' | 'danger'>> = {
  working: 'neutral',
  active: 'ok',
  paused: 'neutral',
  half_finished: 'warn',
  waiting_hosts: 'neutral',
  messaging_off: 'neutral',
  unusable: 'danger',
  bot_gone: 'warn',
  unknown: 'neutral',
};

/** The helper's error codes the page has words for (`peers.err.<code>`); any other is REQUEST_FAILED. */
const KNOWN_ERRORS: ReadonlySet<string> = new Set<BotPeerErrorCode>([
  'AGENT_UPDATE_NEEDED',
  'AGENT_UNREACHABLE',
  'MESSAGING_OFF',
  'MESSAGING_UNAVAILABLE',
  'BOT_NOT_FOUND',
  'BOT_CHANGED',
  'CONTACT_NOT_FOUND',
  'SAME_COMPUTER',
  'SAME_BOT',
  'PAIR_EXISTS',
  'PAIR_NOT_FOUND',
  'PAIR_STATE',
  'KEY_CHANGED',
  'OWNER_ONLY',
  'BOT_URL_UNUSABLE',
  'BOT_FROZEN',
  'COMPUTER_NOT_FOUND',
  'COMPUTER_UNUSABLE',
  'BEING_DELETED',
  'REALM_INVALID',
  'PEER_LIMIT',
  'LINK_LIMIT',
  'PAIR_THROTTLED',
  'ACK_MISMATCH',
  'PEER_CONFLICT',
  'FEATURE_OFF',
  'VERIFICATION_REQUIRED',
  'SIGN_IN_AGAIN',
  'RATE_LIMITED',
  'NOT_ALLOWED',
  'ACCOUNT_RESTRICTED',
  'EMAIL_NOT_VERIFIED',
  'BOT_BUSY',
  'UNSAFE_CLIENT',
  'IDENTITY_CHANGED',
  'INVALID_INPUT',
  'REQUEST_FAILED',
]);

/** A thrown value as the helper's error, read field by field: anything else is a request that failed for an unknown reason. */
export interface PeerFailure {
  code: BotPeerErrorCode;
  /** HTTP status (0 = no answer); undefined for a local check. */
  status: number | undefined;
  /** The helper's reason for a code with more than one cause (BotPeerError.reason: MESSAGING_UNAVAILABLE's `fusion`,
   *  `no_computer_id`, …; PEER_CONFLICT's `other_pair`, `pair_mismatch`, `full`; NOT_ALLOWED's `bot_peers`, `bot_urls`,
   *  `agent`; …), else undefined. */
  reason: string | undefined;
  /** The server's code, for the error's Details (never its text). */
  remoteCode: string | undefined;
  /** The request may have taken effect (no answer, a gateway error, an answer that could not be read). */
  effectUnknown: boolean;
  renewalUnanswered: boolean;
}

export function peerFailureOf(e: unknown): PeerFailure {
  const o = e && typeof e === 'object' ? (e as Record<string, unknown>) : {};
  const named = o.name === 'BotPeerError' && typeof o.code === 'string' && KNOWN_ERRORS.has(o.code);
  const status = typeof o.status === 'number' && Number.isInteger(o.status) ? o.status : named ? undefined : 0;
  const auth = o.httpAuth as { renewalUnanswered?: unknown } | null | undefined;
  return {
    code: named ? (o.code as BotPeerErrorCode) : 'REQUEST_FAILED',
    status,
    reason: typeof o.reason === 'string' && /^[a-z_]{1,32}$/.test(o.reason) ? o.reason : undefined,
    remoteCode: typeof o.remoteCode === 'string' && /^[A-Za-z0-9_]{1,64}$/.test(o.remoteCode) ? o.remoteCode : undefined,
    // Anything that is not the helper's own error is a request whose answer was not read.
    effectUnknown: o.effectUnknown === true || !named,
    renewalUnanswered: auth?.renewalUnanswered === true,
  };
}

/** A change whose answer never came (or could not be read): it may have gone through. A refusal and a local check did not. */
export const mayHaveGoneThrough = (f: PeerFailure): boolean => f.effectUnknown || f.status === 0;

/** MESSAGING_UNAVAILABLE's reason as the page words it (`peers.msg.unavailable.<x>`). */
export function unavailableReason(reason: string | undefined): 'fusion' | 'noComputer' | 'ownerUnknown' | 'unsupportedBuild' | 'computerMismatch' | 'other' {
  switch (reason) {
    case 'fusion':
      return 'fusion';
    case 'no_computer_id':
      return 'noComputer';
    case 'owner_unknown':
      return 'ownerUnknown';
    case 'unsupported_build':
      return 'unsupportedBuild';
    case 'computer_mismatch':
      return 'computerMismatch';
    default:
      return 'other';
  }
}

/** The refusal reason the page gives a pairing whose agent answered `owner_unknown` and whose own status says it is not
 *  signed in: waiting changes nothing there, a sign-in does (`peers.err.unavailableSignedOut`). */
export const SIGNED_OUT_REASON = 'agent_signed_out';

/** Messaging as an agent answers it that does not know its owner: refused so, or read as off with that reason. */
export const ownerUnknown = (m: { unavailable: string | null } | null, f: PeerFailure | null): boolean =>
  m?.unavailable === 'owner_unknown' || (f?.code === 'MESSAGING_UNAVAILABLE' && f.reason === 'owner_unknown');

/**
 * What stands between a Bot and messaging while its agent does not know its owner, from the agent's own sign-in status:
 * `signIn` it is not signed in, and this session can sign it in; `shared` it is not, and this session (an access key)
 * cannot; `account` it is signed in to another account; `getting` it is signed in and still looks its owner up, which
 * ends by itself; `unread` its status could not be read, so nothing more is claimed.
 */
export type OwnerGate = 'signIn' | 'shared' | 'account' | 'getting' | 'unread';
export function ownerGate(login: AgentLogin | null, offered: boolean): OwnerGate {
  switch (login) {
    case 'login':
      return offered ? 'signIn' : 'shared';
    case 'account':
      return 'account';
    case 'ready':
    case 'identity':
      return 'getting';
    default:
      return 'unread';
  }
}

/** A step of a pairing as the page shows it: the helper's own, then the page's `wait_address` (the answering Bot's link,
 *  made during pairing when it had none, answers only once its address works everywhere). */
export type PeerStep = BotPeerStep | 'wait_address';

/** How far that address is: still being made ready, still not after the page's time limit, or it could not be set up. */
export type LinkWait = 'pending' | 'late' | 'failed';

/** The rows with the pairs that wait for their link (`waits`, by pair id): on, but not working yet. */
export const rowsWithLinkWaits = (rows: readonly PeerRow[], waits: ReadonlyMap<string, LinkWait>): PeerRow[] =>
  rows.map((r) => {
    const link = r.state === 'active' ? waits.get(r.id) : undefined;
    return link === undefined ? r : { ...r, state: link === 'failed' ? 'unusable' : 'waiting_hosts', link };
  });

/** The rows with the pairs this page is setting up (`work`, by pair id: the step under way, null between two): a list read
 *  meanwhile calls such a pair half-finished, which it is not. */
export const rowsWithWork = (rows: readonly PeerRow[], work: ReadonlyMap<string, PeerStep | null>): PeerRow[] =>
  rows.map((r) => {
    const step = work.get(r.id);
    return step === undefined ? r : { ...r, state: 'working', reason: null, step, link: undefined };
  });

/** The steps a pairing shows, in order. Finish checks both Bots first, then makes a fresh key (reissue_key) in place of
 *  create_pair. */
export const ALLOW_STEPS: readonly BotPeerStep[] = ['check_agents', 'check_messaging', 'create_pair', 'install_answerer', 'install_asker', 'activate_pair', 'wait_hosts', 'wait_key', 'activate_contacts'];
export const FINISH_STEPS: readonly BotPeerStep[] = ['check_agents', 'check_messaging', 'reissue_key', 'install_answerer', 'install_asker', 'activate_pair', 'wait_hosts', 'wait_key', 'activate_contacts'];
export const RESUME_STEPS: readonly BotPeerStep[] = ['activate_pair', 'wait_hosts', 'wait_key', 'activate_contacts'];

/** One Bot the owner may pick as the other side, and why it cannot be picked (null = it can). */
export interface PeerChoice {
  key: string;
  uid: string;
  name: string;
  computerId: string;
  why: 'sameComputer' | 'locked' | 'already' | 'busy' | null;
}

/**
 * The Bots the owner may pick for a new permission from this Bot (`self`), in the direction given: every other Bot of the
 * list, a Bot on the same computer refused (two different computers are required), one another agent program serves
 * refused, one already paired in this direction refused (told apart by its uid, else by computer, realm and id), and one
 * with an allow already under way for the same two Bots (`busy(key)`) refused.
 */
export function peerChoices(
  self: { key: string; computerId: string; uid: string },
  bots: ReadonlyArray<{ key: string; uid: string; name: string; computerId: string; locked: boolean }>,
  rows: readonly PeerRow[],
  direction: PeerDirection,
  busy: (key: string) => boolean = () => false,
): PeerChoice[] {
  const mine = rows.filter((r) => r.direction === direction);
  const pairedUids = new Set(mine.map((r) => r.otherUid).filter((u) => u !== ''));
  const pairedKeys = new Set(mine.map((r) => `${r.otherComputerId}~${r.otherRealm}~${r.otherBotId}`));
  return bots
    .filter((b) => b.key !== self.key && (b.uid === '' || b.uid !== self.uid))
    .map((b) => {
      const already = (b.uid !== '' && pairedUids.has(b.uid)) || pairedKeys.has(b.key);
      const why: PeerChoice['why'] = b.computerId === self.computerId ? 'sameComputer' : b.locked ? 'locked' : already ? 'already' : busy(b.key) ? 'busy' : null;
      return { key: b.key, uid: b.uid, name: b.name, computerId: b.computerId, why };
    })
    .sort((x, y) => (x.why === null) === (y.why === null) ? x.name.localeCompare(y.name) || x.key.localeCompare(y.key) : x.why === null ? -1 : 1);
}

// ── The log: a row of a Bot-to-Bot exchange ───────────────────────────────────────────

/** A log row's peer mark as the agent writes it (`peer: {dir, pair_id, message_id, name?}`): the row belongs to an exchange
 *  with another Bot. `dir` is `in` when another Bot asked this one, `out` when this Bot asked another. A mark that does not
 *  check out keeps `dir: null` and no name: the row is still drawn as a Bot exchange, never as a person's message. */
export interface PeerMark {
  dir: 'in' | 'out' | null;
  /** `bp_` + 24 hex; '' on a mark that did not check out. */
  pairId: string;
  /** `pm_` + 24 hex; '' on a mark that did not check out. */
  messageId: string;
  /** The other Bot's name as this Bot knows it (outside text: scrubbed where drawn); null when the mark names none. */
  name: string | null;
}

const PAIR_ID = /^bp_[0-9a-f]{24}$/;
const MESSAGE_ID = /^pm_[0-9a-f]{24}$/;
/** The longest name a mark carries (the agent cuts it to 40 characters). */
const NAME_MAX = 40;
const CONTROL = /[\u0000-\u001f\u007f-\u009f\u2028\u2029]/;
const BAD_MARK: PeerMark = Object.freeze({ dir: null, pairId: '', messageId: '', name: null });

/** The row's `peer` field, checked field by field. Absent (or null) is no mark: the row renders as before. Anything else that
 *  is not a whole mark (a name present but not one line of 1 to 40 characters included) fails closed, as a Bot exchange of
 *  unknown direction with no name. */
export function peerMarkOf(v: unknown): PeerMark | null {
  if (v === undefined || v === null) return null;
  if (typeof v !== 'object' || Array.isArray(v)) return BAD_MARK;
  const o = v as Record<string, unknown>;
  if (o.dir !== 'in' && o.dir !== 'out') return BAD_MARK;
  if (typeof o.pair_id !== 'string' || !PAIR_ID.test(o.pair_id)) return BAD_MARK;
  if (typeof o.message_id !== 'string' || !MESSAGE_ID.test(o.message_id)) return BAD_MARK;
  let name: string | null = null;
  if (o.name !== undefined) {
    if (typeof o.name !== 'string' || CONTROL.test(o.name)) return BAD_MARK;
    const n = o.name.trim();
    if (n === '' || [...n].length > NAME_MAX) return BAD_MARK;
    name = n;
  }
  return { dir: o.dir, pairId: o.pair_id, messageId: o.message_id, name };
}

/**
 * Which words label a peer row (a key of `peers.log.*`). The mark says which Bot asked, so the label says that: a question
 * another Bot asked, this Bot's answer to it (the agent marks that turn's rows `in`), or an exchange this Bot started. With
 * the other Bot's name the label names it ("Question from <name>", "Answer to <name>", "Asked <name>"); without one it stays
 * neutral. A mark that did not check out is a Bot exchange, nothing more.
 */
export function peerRowLabel(kind: 'user' | 'bot' | 'runtime', m: PeerMark): 'askedIn' | 'askedOut' | 'answerIn' | 'exchange' | 'askedInNamed' | 'askedOutNamed' | 'answerInNamed' {
  if (m.dir === null) return 'exchange';
  const named = m.name !== null;
  if (m.dir === 'in') return kind === 'bot' ? (named ? 'answerInNamed' : 'answerIn') : named ? 'askedInNamed' : 'askedIn';
  return named ? 'askedOutNamed' : 'askedOut';
}
