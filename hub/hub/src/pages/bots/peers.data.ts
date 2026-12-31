// Bot-to-Bot permissions: the Hub's transport for the helper (peers.sdk.ts), the section's reads, and its attempts.
//
// The helper owns the pairing sequence and every rule of it; this file only carries its requests over the Hub's own
// routes (api(): one declared route per call, the account's 2FA prompt, the realm and computer the call names) and keeps
// what the section shows. A change whose answer never came is reported to the helper as "no answer" (status 0), so the
// section says it may have gone through and offers Check again for the pair and Bots it named.
//
// Two-factor: every guarded call the helper makes (create, new key, switch on, resume) is one api() call, and api()
// asks the Hub's own prompt for a fresh code when the account answers OTP_REQUIRED, once per call (a refused code asks
// again). A Cancel there reaches the helper as the code it did not get: the run stops at that step (half-finished once the
// pair exists) and the section says so, with Finish setup.
//
// Locks: a change holds its pair (pause, resume, Finish, remove), its two Bots in order (allow) or its Bot (messaging) while
// it runs and while its outcome is unknown, on every Bot's page of this Hub session. When it settles, both Bots' reads are
// taken again; a read that started before a change is never shown as its result.
//
// Two waits are the page's own, not the helper's. Messaging on a computer whose agent is not signed in: the press signs it
// in and waits until the agent knows its owner (peers.signin.ts), then turns messaging on. A permission that is set up: it
// is done once the answering Bot's link works, which the Hoody API says in the link's address state (`linking` until then).
import { alive, api, capture, defineRoute, notifyPending, onAuthPurge, onTeardown, scrubMint, signInOffered, versionRoute, type AgentLogin, type Ctx, type Route, type Target } from '@core';
import { useEffect, useRef, useSyncExternalStore } from 'react';
import { ROUTES, computerTarget, linkAddressOf, rereadAfterPeerChange, restartTarget, type AddressState } from './data';
import { parseBotKey } from './logic';
import { emit, reads, storeVersion, subscribe, type PeerRead } from './peers.store';
import { SIGNED_OUT_REASON, mayHaveGoneThrough, ownerGate, ownerUnknown, peerFailureOf, stoppedStep, type LastAttempt, type LinkWait, type OwnerGate, type PeerFailure, type PeerSide, type PeerStep } from './peers.logic';
import { readAgentLogin, untilOwnerKnown, type PeerSignIn } from './peers.signin';
import {
  allowBotPeer,
  cleanupBotPeerContacts,
  confirmBotPeerRemoval,
  finishBotPeer,
  getBotMessaging,
  getBotPeer,
  listBotPeers,
  pauseBotPeer,
  readBotPeerAnswererLinkOff,
  removeBotPeer,
  resumeBotPeer,
  setBotMessaging,
  type BotMessagingState,
  type BotPeerCleanupReceipt,
  type BotPeerConfirmed,
  type BotPeerHostsState,
  type BotPeerHttp,
  type BotPeerHttpCall,
  type BotPeerNextAction,
  type BotPeerPairingResult,
  type BotPeerProgress,
  type BotPeerRemoveResult,
  type BotPeerStep,
  type BotPeerTransport,
  type BotPeerView,
  type BotRef,
} from './peers.sdk';

// ── routes: the requests the helper makes, declared once ─────────────────────────────────

/** Refusals the Hoody API makes before applying anything: Bot-to-Bot (or Bots) switched off on this Hoody (503). */
const API_OFF = ['BOT_PEERS_DISABLED', 'BOTS_DISABLED'] as const;
/** The agent's refusal codes a contact write keeps (its rejection is rebuilt from safe fields: the body holds a key). */
const CONTACT_CODES = [
  'not_found',
  'bot_changed',
  'bad_request',
  'payload_too_large',
  'peer_conflict',
  'messaging_disabled',
  'messaging_unavailable',
  'realm_scope_unsupported',
  'invalid_realm',
  'realm_blocked',
  'forbidden',
  'rate_limited',
  'bot_owned_elsewhere',
  'store_failed',
  'internal_error',
  'service_unavailable',
  'restriction_unknown',
  'hoody_auth_expired',
  'REFRESH_UNAVAILABLE',
] as const;
/** The codes a create or new-key refusal keeps (its answer holds a key, so anything unlisted is dropped): every code the
 *  two routes publish (the pair's own, its computers and Bot URLs, the switches, the write budgets, and the account's
 *  permission, two-factor and sign-in refusals), and the sign-in guard's CREDENTIALS_CHANGED. */
const PAIR_CODES = [
  'BOT_PEERS_DISABLED',
  'BOTS_DISABLED',
  'BOT_PEER_NOT_FOUND',
  'BOT_PEER_OWNER_ONLY',
  'BOT_PEER_SAME_COMPUTER',
  'BOT_PEER_EXISTS',
  'BOT_PEER_STATE',
  'BOT_PEER_ACK_MISMATCH',
  'BOT_PEER_BOT_URL_UNUSABLE',
  'BOT_PEER_COMPUTER_UNUSABLE',
  'BOT_URL_FROZEN',
  'SUBSERVER_DORMANT',
  'ACCOUNT_DELETION_IN_PROGRESS',
  'PROJECT_DELETION_IN_PROGRESS',
  'SERVER_DELETION_IN_PROGRESS',
  'COMPUTER_NOT_FOUND',
  'BOT_REALM_INVALID',
  'BOT_PEER_LIMIT',
  'SERVER_BOT_URL_LIMIT',
  'BOT_LABEL_THROTTLED',
  'BOT_LABEL_GENERATION_FAILED',
  'BOT_PEER_THROTTLED',
  'BOT_FIELD_INVALID',
  'RATE_LIMIT_EXCEEDED',
  'WRITE_SLOWDOWN',
  'INSUFFICIENT_PERMISSIONS',
  'ACCOUNT_BANNED',
  'EMAIL_NOT_VERIFIED',
  'OTP_REQUIRED',
  'INVALID_OTP_CODE',
  'TWOFACTOR_RATE_LIMIT',
  'MISSING_TOKEN',
  'INVALID_TOKEN',
  'TOKEN_EXPIRED',
  'INVALID_CREDENTIALS',
  'AUTH_TOKEN_LINEAGE_REVOKED',
  'CREDENTIALS_CHANGED',
  'REFRESH_UNAVAILABLE',
] as const;

/** The one refusal reason the secret pair routes keep (create, a new key): the answering Bot URL is turned off. */
const LINK_OFF_REASON = { BOT_PEER_BOT_URL_UNUSABLE: ['bot_url_off'] } as const;

export const PEER_ROUTES = {
  // Hoody API
  pairs: defineRoute({ method: 'GET', path: '/bot-peers', scope: 'realm', query: ['bot_uid', 'computer_id', 'cursor', 'limit'] }),
  pair: defineRoute({ method: 'GET', path: '/bot-peers/:id', scope: 'realm' }),
  // BOT_LABEL_GENERATION_FAILED: no Bot URL name could be made for the answering Bot, so nothing was created (a 5xx).
  create: defineRoute({ method: 'POST', path: '/bot-peers', scope: 'realm', body: ['asker', 'answerer', 'otp_code'], secret: true, codes: PAIR_CODES, reasonOn: LINK_OFF_REASON, refuses: [...API_OFF, 'BOT_LABEL_GENERATION_FAILED'] }),
  activate: defineRoute({ method: 'POST', path: '/bot-peers/:id/activate', scope: 'realm', body: ['asker_ack', 'answerer_ack', 'otp_code'], refuses: API_OFF }),
  pause: defineRoute({ method: 'POST', path: '/bot-peers/:id/pause', scope: 'realm', refuses: API_OFF }),
  resume: defineRoute({ method: 'POST', path: '/bot-peers/:id/resume', scope: 'realm', body: ['otp_code'], refuses: API_OFF }),
  reissue: defineRoute({ method: 'POST', path: '/bot-peers/:id/key', scope: 'realm', body: ['otp_code'], secret: true, codes: PAIR_CODES, reasonOn: LINK_OFF_REASON, refuses: API_OFF }),
  remove: defineRoute({ method: 'DELETE', path: '/bot-peers/:id', scope: 'realm', refuses: API_OFF }),
  // The agent of a Bot's computer
  messaging: defineRoute({ method: 'GET', path: '/bots/:id/messaging', scope: 'agent', realm: 'bot', query: ['expect_uid'] }),
  messagingSet: defineRoute({ method: 'PUT', path: '/bots/:id/messaging', scope: 'agent', realm: 'bot', query: ['expect_uid'], body: ['enabled'], keepDetails: true }),
  contacts: defineRoute({ method: 'GET', path: '/bots/:id/peers', scope: 'agent', realm: 'bot', query: ['expect_uid'] }),
  contact: defineRoute({ method: 'GET', path: '/bots/:id/peers/:pid', scope: 'agent', realm: 'bot', query: ['expect_uid'] }),
  contactPut: defineRoute({ method: 'PUT', path: '/bots/:id/peers/:pid', scope: 'agent', realm: 'bot', query: ['expect_uid', 'expect_key_id'], body: ['direction', 'peer', 'link'], secret: ['link'], codes: CONTACT_CODES }),
  contactActivate: defineRoute({ method: 'POST', path: '/bots/:id/peers/:pid/activate', scope: 'agent', realm: 'bot', query: ['expect_uid', 'expect_key_id'], keepDetails: true }),
  contactDelete: defineRoute({ method: 'DELETE', path: '/bots/:id/peers/:pid', scope: 'agent', realm: 'bot', query: ['expect_uid'] }),
} as const;

type Table = ReadonlyArray<{ method: string; re: RegExp; route: Route; names: readonly string[]; secretAnswer?: true; abortFetch?: true }>;

const SEG = '([^/]+)';
const API_TABLE: Table = [
  { method: 'GET', re: /^\/bot-urls\/(bu_[a-f0-9]{24})$/, route: ROUTES.urlGet, names: ['id'], abortFetch: true },
  { method: 'GET', re: /^\/bot-peers$/, route: PEER_ROUTES.pairs, names: [] },
  { method: 'POST', re: /^\/bot-peers$/, route: PEER_ROUTES.create, names: [], secretAnswer: true },
  { method: 'GET', re: new RegExp(`^/bot-peers/${SEG}$`), route: PEER_ROUTES.pair, names: ['id'], abortFetch: true },
  { method: 'DELETE', re: new RegExp(`^/bot-peers/${SEG}$`), route: PEER_ROUTES.remove, names: ['id'] },
  { method: 'POST', re: new RegExp(`^/bot-peers/${SEG}/activate$`), route: PEER_ROUTES.activate, names: ['id'] },
  { method: 'POST', re: new RegExp(`^/bot-peers/${SEG}/pause$`), route: PEER_ROUTES.pause, names: ['id'] },
  { method: 'POST', re: new RegExp(`^/bot-peers/${SEG}/resume$`), route: PEER_ROUTES.resume, names: ['id'] },
  { method: 'POST', re: new RegExp(`^/bot-peers/${SEG}/key$`), route: PEER_ROUTES.reissue, names: ['id'], secretAnswer: true },
];
const AGENT_TABLE: Table = [
  { method: 'GET', re: /^\/version$/, route: versionRoute as Route, names: [] },
  { method: 'GET', re: new RegExp(`^/bots/${SEG}$`), route: ROUTES.get as Route, names: ['id'] },
  { method: 'POST', re: new RegExp(`^/bots/${SEG}/reset$`), route: ROUTES.reset as Route, names: ['id'] },
  { method: 'GET', re: new RegExp(`^/bots/${SEG}/messaging$`), route: PEER_ROUTES.messaging, names: ['id'] },
  { method: 'PUT', re: new RegExp(`^/bots/${SEG}/messaging$`), route: PEER_ROUTES.messagingSet, names: ['id'] },
  { method: 'GET', re: new RegExp(`^/bots/${SEG}/peers$`), route: PEER_ROUTES.contacts, names: ['id'] },
  { method: 'GET', re: new RegExp(`^/bots/${SEG}/peers/${SEG}$`), route: PEER_ROUTES.contact, names: ['id', 'pid'] },
  { method: 'PUT', re: new RegExp(`^/bots/${SEG}/peers/${SEG}$`), route: PEER_ROUTES.contactPut, names: ['id', 'pid'] },
  { method: 'DELETE', re: new RegExp(`^/bots/${SEG}/peers/${SEG}$`), route: PEER_ROUTES.contactDelete, names: ['id', 'pid'] },
  { method: 'POST', re: new RegExp(`^/bots/${SEG}/peers/${SEG}/activate$`), route: PEER_ROUTES.contactActivate, names: ['id', 'pid'] },
];

/** A request the Hub has no declared route for: refused unsent, as a definite refusal (never "may have gone through"). */
const unrouted = (): never => {
  throw Object.assign(new Error('no declared route'), { status: 400, code: 'ROUTE_NOT_DECLARED' });
};

function decode(seg: string): string {
  try {
    return decodeURIComponent(seg);
  } catch {
    return unrouted();
  }
}

function match(table: Table, call: BotPeerHttpCall, prefix: string) {
  if (!call.path.startsWith(prefix)) return unrouted();
  const rest = call.path.slice(prefix.length);
  for (const row of table) {
    if (row.method !== call.method) continue;
    const m = row.re.exec(rest);
    if (!m) continue;
    const params: Record<string, string> = {};
    row.names.forEach((n, i) => (params[n] = decode(m[i + 1] ?? '')));
    return { row, params };
  }
  return unrouted();
}

/** Refusals api() makes before sending because this session may not make the call: a definite refusal, never an answer. */
const SESSION_REFUSALS: readonly string[] = ['TOKEN_LACKS', 'TOKEN_SESSION_REFUSED', 'FRAMED_ACTION_REFUSED'];

/**
 * The Hub's answer to the helper's error contract: a refusal keeps its status and code; a change whose answer never came
 * (api() pending, not a refusal made before applying) is status 0, "no answer", so it is never read as refused; a call
 * refused unsent carries a definite refusal. A temporary renewal failure keeps its retry advice; a cancelled 2FA prompt
 * is the code the step needed and did not get.
 */
export function asHelperError(e: unknown, leg: 'api' | 'agent' = 'api', method: BotPeerHttpCall['method'] = 'GET'): Error {
  const o = (e && typeof e === 'object' ? e : {}) as { status?: unknown; code?: unknown; kind?: unknown; notSent?: unknown; transient?: unknown; notApplied?: unknown; cancelled?: unknown; details?: unknown; data?: unknown };
  const code = typeof o.code === 'string' ? o.code : '';
  const details = o.details && typeof o.details === 'object' ? { details: o.details } : {};
  // Which Bot a Hoody API refusal names (data.field `asker.…`/`answerer.…`, in the body's data or its own data): only
  // that, so the helper can say which Bot to check. A secret route's refusal has no data left to read.
  const field = sideField(o.data);
  const reason = dataReason(o.data);
  const data = field !== undefined || reason !== undefined ? { data: { ...(field !== undefined ? { field } : {}), ...(reason !== undefined ? { reason } : {}) } } : {};
  if (o.cancelled === true) return Object.assign(new Error('verification cancelled'), { status: 403, code: 'OTP_REQUIRED' });
  if (o.kind === 'pending' && o.notApplied !== true) return Object.assign(new Error('no answer'), { status: 0, code });
  if (o.kind === 'not_sent' || o.notSent === true) {
    if (code === 'REFRESH_UNAVAILABLE' || code === 'API_MAINTENANCE' || o.transient === true) {
      return Object.assign(new Error('renewal unavailable'), leg === 'api'
        ? { status: 401, code, httpAuth: { renewalUnanswered: true } }
        : { status: 503, code, notSent: true });
    }
    return Object.assign(new Error('not sent'), { status: SESSION_REFUSALS.includes(code) ? 403 : 400, code });
  }
  const status = typeof o.status === 'number' && Number.isInteger(o.status) ? o.status : 0;
  // The agent's own Hoody login ended (409): it no longer knows its owner. Said in the words the helper has for that, so the
  // page asks the agent's sign-in status before it calls it signed out (signedOutReason below).
  if (leg === 'agent' && status === 409 && code === 'hoody_auth_expired') {
    return Object.assign(new Error('refused'), { status, code: 'messaging_unavailable', details: { reason: 'owner_unknown' } });
  }
  return Object.assign(new Error('refused'), { status, code, ...(method !== 'GET' && o.notApplied === true ? { notSent: true } : {}), ...details, ...data });
}

/** The `data.reason` values of a Hoody API refusal the helper reads (the answering Bot URL turned off), and no other. */
const DATA_REASONS: readonly string[] = ['bot_url_off'];
function dataReason(d: unknown): string | undefined {
  if (!d || typeof d !== 'object') return undefined;
  const own = (d as { reason?: unknown }).reason;
  const inner = (d as { data?: unknown }).data;
  const nested = inner && typeof inner === 'object' ? (inner as { reason?: unknown }).reason : undefined;
  for (const r of [own, nested]) if (typeof r === 'string' && DATA_REASONS.includes(r)) return r;
  return undefined;
}

const SIDE_FIELD = /^(asker|answerer)\.[a-z_]{1,32}$/;
function sideField(d: unknown): string | undefined {
  if (!d || typeof d !== 'object') return undefined;
  const own = (d as { field?: unknown }).field;
  const inner = (d as { data?: unknown }).data;
  const nested = inner && typeof inner === 'object' ? (inner as { field?: unknown }).field : undefined;
  for (const f of [own, nested]) if (typeof f === 'string' && SIDE_FIELD.test(f)) return f;
  return undefined;
}

const headerRealm = (call: BotPeerHttpCall): string | undefined => {
  const h = call.headers ?? {};
  for (const [k, v] of Object.entries(h)) if (k.toLowerCase() === 'x-hoody-realm' && typeof v === 'string' && v !== '') return v;
  return undefined;
};

/** A create or new-key answer: the pair copied out, and the key's secret taken once for the helper (it hands it to the
 *  asking Bot and drops it). Every copy of the secret in the answer api() keeps is wiped, at any depth. */
function takeSecretAnswer(raw: unknown): unknown {
  const d = raw && typeof raw === 'object' ? (raw as Record<string, unknown>).data : undefined;
  const rec = d && typeof d === 'object' ? (d as Record<string, unknown>) : null;
  const kept = rec ? { pair: rec.pair && typeof rec.pair === 'object' ? structuredClone(rec.pair) : rec.pair, secret: rec.secret } : d;
  scrubMint({ secret: rec && typeof rec.secret === 'string' ? rec.secret : null, mint: raw });
  return kept;
}

/** The computer's address; the samples' atlas has it from restartTarget (their computers answer brings none). */
const addressOf = (computerId: string): Target => {
  const known = computerTarget(computerId);
  return known.container.server_name ? known : restartTarget(computerId) ?? known;
};

/** One leg of the transport: hoody-api (`scope: realm`) or one computer's agent. */
function leg(kind: 'api' | 'agent', computerId: string | null, ctx: Ctx): BotPeerHttp {
  return {
    async request(call) {
      const { row, params } = kind === 'api' ? match(API_TABLE, call, '/api/v1') : match(AGENT_TABLE, call, '/api/v1/agent');
      const realm = headerRealm(call);
      const input = {
        ctx,
        params,
        ...(call.query ? { query: call.query } : {}),
        ...(call.body ? { body: call.body as never } : {}),
        ...(kind === 'agent' && computerId ? { target: addressOf(computerId) } : {}),
        ...(kind === 'agent' && realm && row.route !== (versionRoute as Route) ? { realm } : {}),
        ...(call.signal ? { signal: call.signal } : {}),
        ...(row.abortFetch ? { abortFetch: row.abortFetch } : {}),
        ...(call.method !== 'GET' ? { recovers: true } : {}),
      };
      let kept: unknown;
      const scrub = row.secretAnswer
        ? (raw: unknown) => {
            kept = takeSecretAnswer(raw);
          }
        : undefined;
      let raw: unknown;
      try {
        raw = await api(row.route, scrub ? { ...input, scrub } : input);
      } catch (e) {
        // An answer read before its context died is dropped with it: the helper never sees it.
        kept = undefined;
        throw asHelperError(e, kind, call.method);
      }
      if (kind === 'agent') return { data: raw ?? null };
      const env = raw && typeof raw === 'object' ? (raw as Record<string, unknown>) : {};
      const data = scrub ? kept : env.data;
      kept = undefined;
      return { data, ...(env.propagation !== undefined ? { propagation: env.propagation } : {}) };
    },
  };
}

/** The transport for one press or one read: bound to the context it was made in (account, realm, generation). A computer
 *  the page cannot route to (no server: stopped, deleted, out of this realm) is refused at the lookup, as unreachable. */
export function hubPeerTransport(ctx: Ctx = capture()): BotPeerTransport {
  return {
    api: leg('api', null, ctx),
    agent: (computerId) => {
      if (!addressOf(computerId).container.server_name) throw Object.assign(new Error('no route to this computer'), { status: 503, code: 'NO_AGENT_URL', notSent: true });
      return leg('agent', computerId, ctx);
    },
  };
}

// ── what the section shows ───────────────────────────────────────────────────────────

/** A Bot key (`<computer>~<realm>~<id>`) as the helper names a Bot. */
export function botRefOf(key: string): BotRef | null {
  const p = parseBotKey(key);
  return p ? { computerId: p.computerId, botId: p.id, realm: p.realm } : null;
}

/** The page key of a Bot the helper names. */
export const keyOfRef = (b: { computerId: string; realm?: string | undefined; botId: string }): string => `${b.computerId}~${b.realm || 'global'}~${b.botId}`;

export type { PeerRead } from './peers.store';

const EMPTY: PeerRead = Object.freeze({ messaging: null, messagingError: null, agentLogin: null, views: null, listError: null, loading: true, at: 0 });

/** The page's own waits, in ms. */
const TIMES = {
  /** Turning messaging on, after a sign-in: how often the Bot's messaging is read, and for how long at most. */
  readyPollMs: 3_000,
  readyWaitMs: 120_000,
  /** How often a Bot whose agent does not know its owner yet is read again while shown. */
  quickReadMs: 10_000,
  /** How often a change still on its way to Hoody's servers is read again while shown. */
  checkMs: 10_000,
  /** A link that is not ready after `linkWaitMs` is said to take longer than usual, and read every `linkSlowMs`. */
  linkWaitMs: 480_000,
  linkSlowMs: 30_000,
};
let times = { ...TIMES };
/** Sets some of the waits (tests); without a value, all are back as shipped. */
export function setPeerTimesForTests(p: Partial<typeof TIMES> = {}): void {
  times = { ...TIMES, ...p };
}
/** How many times a Bot is read at the quicker pace before the section's usual one is enough. */
const QUICK_READS = 30;

// A cached read can outlive its section. Only a mounted section can show the outcome there.
// The mount count lives here beside its users; the read store is in peers.store.ts.
const mountedReads = new Map<string, number>();

/** How often an open section reads again. */
export const PEER_REFETCH_MS = 30_000;

/** Each Bot's change count: moved when a change on it starts and when it settles. A read that started at another count
 *  is not stored (the read after the change is). */
const epochs = new Map<string, number>();
const epochOf = (key: string): number => epochs.get(key) ?? 0;
const bump = (keys: readonly string[]): void => {
  for (const k of keys) epochs.set(k, epochOf(k) + 1);
};
let readSeq = 0;
const staleRows = new Map<string, Map<string, number>>();
const staleRestart = new Map<string, number>();

/** A restart or messaging change settled after the currently displayed messaging read started. */
export const peerRestartReadPending = (key: string): boolean => staleRestart.has(key);

function markPeerRowStale(key: string, pairId: string): void {
  const stale = staleRows.get(key) ?? new Map<string, number>();
  stale.set(pairId, readSeq);
  staleRows.set(key, stale);
}

/** A row still shows a pair as it was before a change settled. */
export function peerRowReadPending(key: string, pairId: string): boolean {
  return staleRows.get(key)?.has(pairId) === true;
}
const inflight = new Map<string, { p: Promise<void>; seq: number; epoch: number; fresh: boolean }>();
/** Per Bot, the first read seq whose answer may still show: a read started before a fresh check of the pair (an older,
 *  slow list) never lands over what that check read after it (fencePeerReads). */
const fencedBelow = new Map<string, number>();

/** Reads messaging and the pairs of one Bot. A read already running since the last change on this Bot is joined; `fresh`
 *  (after a change, Check again) always starts its own. */
export function refreshPeers(key: string, fresh = false): Promise<void> {
  const running = inflight.get(key);
  if (running && !fresh && running.epoch === epochOf(key)) return running.p;
  const bot = botRefOf(key);
  if (!bot) return Promise.resolve();
  const ctx = capture();
  const t = hubPeerTransport(ctx);
  const seq = ++readSeq;
  const epoch = epochOf(key);
  const before = reads.get(key);
  reads.set(key, { ...(before ?? { ...EMPTY, seq: 0, ctx: null }), loading: true });
  emit();
  const p = (async () => {
    const [m, l] = await Promise.allSettled([getBotMessaging(t, bot), listBotPeers(t, { bot })]);
    // An agent that does not know its owner may only need its sign-in: its own status tells the two apart.
    const agentLogin = await loginIfOwnerUnknown(ctx, bot.computerId, m.status === 'fulfilled' ? m.value : null, m.status === 'rejected' ? peerFailureOf(m.reason) : null);
    const now = reads.get(key);
    if (!alive(ctx) || epoch !== epochOf(key) || (now && now.seq > seq && now.at > 0) || seq < (fencedBelow.get(key) ?? 0)) {
      if (now && inflight.get(key)?.seq === seq) {
        reads.set(key, { ...now, loading: false });
        emit();
      }
      return;
    }
    const restartSeq = staleRestart.get(key);
    if (restartSeq !== undefined && seq > restartSeq) staleRestart.delete(key);
    const stale = staleRows.get(key);
    if (stale && l.status === 'fulfilled') {
      for (const [id, beforeSeq] of stale) if (seq > beforeSeq) stale.delete(id);
      if (stale.size === 0) staleRows.delete(key);
    }
    if (l.status === 'fulfilled') {
      for (const view of l.value) {
        if (view.status === 'active' || view.pair.state === 'removed') halfEnds.delete(view.pair.id);
      }
      retireRepairedResumeNotices(key, l.value);
      for (const a of attemptsOf(key)) {
        if (a.end === 'linking' && a.pairId && l.value.find((v) => v.pair.id === a.pairId)?.pair.state !== 'active') retireLinkWaits(a.pairId);
      }
    }
    reads.set(key, {
      messaging: m.status === 'fulfilled' ? m.value : null,
      messagingError: m.status === 'rejected' ? peerFailureOf(m.reason) : null,
      agentLogin,
      views: l.status === 'fulfilled' ? l.value : null,
      listError: l.status === 'rejected' ? peerFailureOf(l.reason) : null,
      loading: false,
      at: Date.now(),
      seq,
      ctx,
    });
    emit();
  })().finally(() => {
    if (inflight.get(key)?.seq === seq) inflight.delete(key);
  });
  inflight.set(key, { p, seq, epoch, fresh });
  return p;
}

/** Link changes can remove incoming pairs on this link and outgoing pairs of the Bot it served. */
export function refreshPeersAfterLinkChange(linkId: string, botKey: string): void {
  const keys = new Set(botKey ? [botKey] : []);
  const views = [...reads.values()].flatMap((read) => read.ctx && alive(read.ctx) ? read.views ?? [] : []);
  for (const v of views) {
    if (v.pair.answerer.bot_url_id === linkId) keys.add(keyOfRef(v.answerer.bot));
  }
  // Find both ends of the affected pairs, including outgoing pairs on other links.
  const served = new Set(keys);
  for (const v of views) {
    const asker = keyOfRef(v.asker.bot);
    const answerer = keyOfRef(v.answerer.bot);
    if (v.pair.answerer.bot_url_id === linkId || served.has(asker)) {
      keys.add(asker);
      keys.add(answerer);
    }
  }
  // A running list can contain affected pairs that its last answer did not show.
  for (const key of inflight.keys()) keys.add(key);
  const affected = [...keys];
  bump(affected);
  for (const key of affected) {
    if (!reads.has(key)) continue;
    for (const a of attemptsOf(key)) if (a.kind === 'resume' && a.pairId) markPeerRowStale(key, a.pairId);
    void refreshPeers(key, true);
  }
}

/** A read that says this Bot cannot take part here at all (its agent needs an update, the Bots feature is off, the page
 *  cannot name it): reading again every half minute would only say it again. */
const settledOff = (r: PeerRead | undefined): boolean =>
  !!r && (r.messagingError?.code === 'AGENT_UPDATE_NEEDED' || r.messagingError?.code === 'INVALID_INPUT' || r.listError?.code === 'FEATURE_OFF');

/** Runs `step` every `ms` until the returned function is called: the one repeating timer of this file. */
function every(ms: number, step: () => void): () => void {
  const id = setInterval(step, ms);
  return () => clearInterval(id);
}

/** The section's read of one Bot, read on mount and every PEER_REFETCH_MS while shown; a read of another context (an
 *  account or realm that is gone) is not shown. */
export function usePeers(key: string): PeerRead & { refetch: () => Promise<void> } {
  const entry = useSyncExternalStore(subscribe, () => reads.get(key));
  useEffect(() => {
    mountedReads.set(key, (mountedReads.get(key) ?? 0) + 1);
    void refreshPeers(key);
    const stop = every(PEER_REFETCH_MS, () => {
      if (!settledOff(reads.get(key))) void refreshPeers(key);
    });
    return () => {
      stop();
      const count = mountedReads.get(key) ?? 0;
      if (count > 1) mountedReads.set(key, count - 1);
      else mountedReads.delete(key);
    };
  }, [key]);
  const read: PeerRead = entry && (entry.ctx === null || alive(entry.ctx)) ? entry : EMPTY;
  return { ...read, refetch: () => refreshPeers(key, true) };
}

/** Whether a Bot's link answers a permission that is on (peers.store.ts, the page's last read of that Bot). */
export { linkCarriesPairs, useLinkCarriesPairs } from './peers.store';

/** The agent's sign-in status, read only when messaging says that the agent does not know its owner. */
const loginIfOwnerUnknown = (ctx: Ctx, computerId: string, m: BotMessagingState | null, f: PeerFailure | null): Promise<AgentLogin | null> =>
  ownerUnknown(m, f) ? readAgentLogin(ctx, computerId) : Promise.resolve(null);

/** What stands between a Bot and messaging while its agent does not know its owner; null when it does (or messaging was not
 *  read). */
export const ownerGateOf = (r: Pick<PeerRead, 'messaging' | 'messagingError' | 'agentLogin'>): OwnerGate | null =>
  ownerUnknown(r.messaging, r.messagingError) ? ownerGate(r.agentLogin, signInOffered(capture())) : null;

/** Whether the Hub shows this computer now (the sign-in works only there: peers.signin.ts). */
export const hubShows = (computerId: string): boolean => capture().target?.container.id === computerId;

export interface OtherMessaging {
  state: BotMessagingState | null;
  error: PeerFailure | null;
  /** As PeerRead.agentLogin. */
  agentLogin: AgentLogin | null;
}

/** The other Bot's messaging, read when it is picked in the allow flow. */
export async function readOtherMessaging(key: string): Promise<OtherMessaging> {
  const bot = botRefOf(key);
  if (!bot) return { state: null, error: peerFailureOf(null), agentLogin: null };
  const ctx = capture();
  let state: BotMessagingState | null = null;
  let error: PeerFailure | null = null;
  try {
    state = await getBotMessaging(hubPeerTransport(ctx), bot);
  } catch (e) {
    error = peerFailureOf(e);
  }
  return { state, error, agentLogin: await loginIfOwnerUnknown(ctx, bot.computerId, state, error) };
}

/** Runs `read` every `quickReadMs` while `on` (a Bot whose agent does not know its owner yet), QUICK_READS times at most. */
export function useQuickReads(on: boolean, read: () => void): void {
  const latest = useRef(read);
  latest.current = read;
  useEffect(() => {
    if (!on) return;
    let left = QUICK_READS;
    const stop = every(times.quickReadMs, () => {
      latest.current();
      left -= 1;
      if (left === 0) stop();
    });
    return stop;
  }, [on]);
}

// ── attempts: kept outside the render, shown on every page of a Bot they touch ──────────

export type PeerAttemptKind = 'allow' | 'finish' | 'resume' | 'pause' | 'remove' | 'messagingOn' | 'messagingOff' | 'restart';

/**
 * How an attempt ended. `done`: applied, on every server where that matters (a remove also counts as applied once the
 * asking Bot's own copy of the permission is gone: it holds the only key). `applying`: the account change is made, and
 * Hoody's servers have not all confirmed it yet (pause, remove). `waiting`: a permission switched on, Hoody's servers still
 * taking it. `linking`: a permission that is set up, whose answering link does not work yet (`linkWait`). `half`: a
 * permission that exists and is not fully set up (Finish setup, Remove). `stopped`: refused before anything changed.
 * `failed`: refused, or a fresh read showed it did not apply. `unknown`: it may have gone through.
 */
export type PeerEnd = 'done' | 'applying' | 'waiting' | 'linking' | 'half' | 'stopped' | 'failed' | 'unknown';

/** Contact cleanup after a remove, per Bot: its contact is gone, still there (Retry cleanup takes it again), or not tried
 *  yet (a remove whose answer was lost: Check again tries it). `receipt` names only the sides still to clean. */
export interface PeerCleanup {
  receipt: BotPeerCleanupReceipt;
  asker: 'done' | 'left' | 'none';
  answerer: 'done' | 'left' | 'none';
}

/** Messaging on: the setting and the conversation restart are two outcomes. */
export interface PeerMessagingOutcome {
  setting: 'done' | 'failed' | 'unknown';
  restart: 'done' | 'needed' | 'failed' | 'unknown' | 'none';
}

export interface PeerAttempt {
  id: number;
  kind: PeerAttemptKind;
  /** The Bot whose page started it, and every Bot it touches (each of their pages shows it and reads again after it). */
  origin: string;
  bots: readonly string[];
  /** What it holds while it runs or its outcome is unknown: its pair (pairLock), its two Bots in order (allowLock) or its Bot (botLock). */
  lock: string;
  pairId: string | null;
  /** The two Bots as the owner saw them when pressing (uid and full fingerprint when known). */
  asker: PeerSide | null;
  answerer: PeerSide | null;
  /** The Bots' names as shown when it started (outside text). */
  askerName: string;
  answererName: string;
  /** Finish: the key the pair had at the press (a fresh read with another key proves the new one was made). */
  keyBefore: string | null;
  /** Messaging and restart: the Bot uid the confirmation was shown for (the restart is sent only to that Bot). */
  expectUid: string | null;
  running: boolean;
  /** The steps that finished, and the step under way. */
  done: PeerStep[];
  current: PeerStep | null;
  end: PeerEnd | null;
  /** Where a pairing stopped, which Bot it concerned, and what may be done next (the helper's own list). */
  step: BotPeerStep | null;
  side: 'asker' | 'answerer' | null;
  next: readonly BotPeerNextAction[];
  failure: PeerFailure | null;
  /** Where the change stands on Hoody's servers (pause, resume, remove, a finished pairing). */
  hosts: BotPeerHostsState | null;
  cleanup: PeerCleanup | null;
  /** The answering Bot's link (its Bot URL): a finished pairing waits for its address, and a remove is read from it. */
  linkId: string | null;
  /** The generation a remove's answer named, so Check again can read when every server has it (the pair itself is no longer
   *  read). */
  removeGeneration: number | null;
  /** A pairing that waits for that link: how far the address is, since when it waits and when it was last read (ms). */
  linkWait: LinkWait | null;
  linkSince: number | null;
  linkAt: number;
  /** Messaging on, while the agent did not know its owner: where the sign-in and the wait stand, or why it stopped there. */
  signIn: PeerSignIn | null;
  /** This press signed the agent in: that holds, whatever becomes of the messaging after it. */
  signedIn: boolean;
  /** A pairing stopped by an old copy of an earlier pair of the same Bots (no longer on the account): what "Remove the old
   *  copy" cleans; `oldCopyGone` once it did. */
  oldCopy: PeerCleanup | null;
  oldCopyGone: boolean;
  /** A finished pairing: whether each Bot can message without a conversation restart. */
  sessions: { asker: boolean; answerer: boolean } | null;
  /** A finished pairing whose answering Bot is private (its link's visitors are off): only the owner's Bots ask it. */
  answererPrivate: boolean;
  /** Whether a read after pairing confirmed that the answering Bot's link was off. */
  answererLinkOff: boolean;
  messaging: PeerMessagingOutcome | null;
  /** A Check again (or Retry cleanup, or Remove the old copy) of this attempt is under way. */
  checking: boolean;
  noticeHidden?: boolean;
  ctx: Ctx;
}

const attempts = new Map<number, PeerAttempt>();
let attemptSeq = 0;
/** The last half-finished end per pair id (it names the step better than a read), for this page life. */
const halfEnds = new Map<string, { step: BotPeerStep; attemptId?: number }>();

/** Shown only while the context it was made in lives (an account or realm change forgets it). */
const live = (a: PeerAttempt): boolean => alive(a.ctx);

const setAttempt = (a: PeerAttempt): void => {
  attempts.set(a.id, a);
  emit();
};

/** The attempts that touch one Bot, oldest first. */
export function attemptsOf(key: string): PeerAttempt[] {
  return [...attempts.values()].filter((a) => a.bots.includes(key) && live(a)).sort((x, y) => x.id - y.id);
}

export function usePeerAttempts(key: string): PeerAttempt[] {
  useSyncExternalStore(subscribe, storeVersion);
  return attemptsOf(key);
}

/** One attempt by id (the drawer follows the one its press made). */
export function usePeerAttempt(id: number | null): PeerAttempt | null {
  useSyncExternalStore(subscribe, storeVersion);
  const a = id === null ? undefined : attempts.get(id);
  return a && live(a) ? a : null;
}

export function useHalfEnds(): ReadonlyMap<string, LastAttempt> {
  useSyncExternalStore(subscribe, storeVersion);
  return halfEnds;
}

/** Ends a finished or "may have gone through" attempt's notice (a warned Stop tracking for the latter). */
export function clearPeerAttempt(id: number): void {
  const a = attempts.get(id);
  if (!a || a.running) return;
  // The row still needs its Resume action after the owner closes the notice.
  // A permission whose link does not work yet keeps saying so on its row.
  if (peerCanRetryResume(a) || (a.kind === 'resume' && a.end === 'waiting') || a.end === 'linking') setAttempt({ ...a, noticeHidden: true });
  else {
    attempts.delete(id);
    if (a.end === 'waiting' && a.pairId && halfEnds.get(a.pairId)?.attemptId === id) halfEnds.delete(a.pairId);
    emit();
  }
}

/** The lock an attempt holds while it runs or its outcome is unknown. */
const holds = (a: PeerAttempt): boolean => live(a) && (a.running || a.end === 'unknown');

/** True while a change holding `lock` runs or may have gone through: a new one waits for it. */
export function peerLocked(lock: string): boolean {
  for (const a of attempts.values()) if (a.lock === lock && holds(a)) return true;
  return false;
}

// The three lock kinds never collide: a pair id (`bp_…`), a Bot key (`<computer>~<realm>~<id>`), and an ordered Bot
// pair (a JSON array of two Bot keys).
export const pairLock = (pairId: string): string => pairId;

export const peerCanRetryResume = (a: PeerAttempt): boolean =>
  a.kind === 'resume' && a.pairId !== null && !a.running && (a.end === 'half' || a.end === 'stopped')
  && a.next.includes('resume');

export const peerNeedsResumeSetup = (a: PeerAttempt): boolean =>
  a.kind === 'resume' && a.pairId !== null && !a.running && a.next.includes('finish');

type ResumeBlocked =
  | { blocked: 'reading' | 'readFailed' | 'gone' | 'held' | 'messagingOff' | 'changed' | 'missing' | 'staleKey' | 'pending' | 'done' | 'unreachable' | 'agentUpdate' }
  | { blocked: 'botGone' | 'paused'; view: BotPeerView };

/** A notice can act only on the pair the current list confirms for this Bot. */
export function peerResumeTarget(a: PeerAttempt, botKey: string, action: 'resume' | 'finish'): BotPeerView | ResumeBlocked {
  const read = reads.get(botKey);
  if (!read?.ctx || !alive(read.ctx) || read.views === null) return { blocked: read?.listError && !read.loading ? 'readFailed' : 'reading' };
  const view = read.views.find((v) => v.pair.id === a.pairId);
  if (!view || view.status === 'removed') return { blocked: 'gone' };
  if (!sameBots(view, a)) return { blocked: 'changed' };
  if (view.status === 'bot_gone') return { blocked: 'botGone', view };
  if (view.status === 'paused') return action === 'resume' && view.actions.includes('resume') ? view : { blocked: 'paused', view };
  if (action === 'finish') {
    if (view.actions.includes('finish')) return view;
    if (view.status === 'active') return { blocked: 'done' };
    if (view.status === 'unknown') {
      const needsUpdate = view.asker.contact === 'agent_update_needed' || view.answerer.contact === 'agent_update_needed';
      return { blocked: needsUpdate ? 'agentUpdate' : 'unreachable' };
    }
    return { blocked: view.status === 'messaging_off' ? 'messagingOff' : 'reading' };
  }
  if (view.pair.state === 'pending') return { blocked: 'pending' };
  if (view.pair.peer_key?.published === 'disabled') return { blocked: 'held' };
  const contacts = [view.asker.contact, view.answerer.contact];
  if (contacts.includes('messaging_off')) return { blocked: 'messagingOff' };
  if (contacts.includes('missing')) return { blocked: 'missing' };
  if (contacts.includes('stale_key')) return { blocked: 'staleKey' };
  return view;
}

function retireRepairedResumeNotices(key: string, views: readonly BotPeerView[]): void {
  for (const a of attemptsOf(key)) {
    if (a.checking || !peerNeedsResumeSetup(a)) continue;
    const repaired = views.some((v) => v.pair.id === a.pairId && sameBots(v, a)
      && v.status === 'active' && v.asker.contact === 'active' && v.answerer.contact === 'active');
    if (repaired) attempts.delete(a.id);
  }
}

function retireResumeNotices(a: PeerAttempt): void {
  if (a.pairId === null) return;
  for (const older of attempts.values()) {
    if (older.id < a.id && older.pairId === a.pairId && older.kind === 'resume' && live(older)
      && !older.running && older.end !== 'done') attempts.delete(older.id);
  }
}

/** The wait for a pair's link ends with the permission it was for: paused, removed, or set up again by a newer press. */
function retireLinkWaits(pairId: string): void {
  for (const a of attempts.values()) if (a.end === 'linking' && !a.running && a.pairId === pairId) attempts.delete(a.id);
}

/** The permissions that wait for their answering link, by pair id (the rows say so until it works). */
export function linkWaitsOf(list: readonly PeerAttempt[]): Map<string, LinkWait> {
  return new Map(list.flatMap((a) => (a.end === 'linking' && a.pairId !== null ? [[a.pairId, a.linkWait ?? 'pending'] as const] : [])));
}

export function recoverPeerResume(id: number, botKey: string, action: 'resume' | 'finish'): void {
  const a = attempts.get(id);
  if (!a || !live(a) || a.pairId === null || featureOffNow() || a.checking
    || !(action === 'resume' ? peerCanRetryResume(a) : peerNeedsResumeSetup(a))
    || peerRowReadPending(botKey, a.pairId)
    || (a.asker && a.answerer && peerLocked(allowLock(a.asker.key, a.answerer.key)))) return;
  const view = peerResumeTarget(a, botKey, action);
  if ('blocked' in view) return;
  startPeerAttempt({
    kind: action, origin: botKey, pairId: a.pairId, asker: a.asker, answerer: a.answerer,
    askerName: a.askerName, answererName: a.answererName,
    ...(action === 'finish' ? { keyBefore: view.pair.peer_key?.id } : {}),
  });
}

/** What holds a section's confirmations: `bot` while a change of this Bot's messaging (or its restart) runs or may have
 *  gone through; `pair` the same for the pair a Remove confirmation names (null: none open); `pairGone` when a read
 *  that has finished no longer lists that pair. */
export function usePeerHolds(key: string, pairId: string | null, listed: readonly { id: string }[] | null): { bot: boolean; pair: boolean; pairGone: boolean } {
  useSyncExternalStore(subscribe, storeVersion);
  return {
    bot: peerLocked(botLock(key)),
    pair: pairId !== null && peerLocked(pairLock(pairId)),
    pairGone: pairId !== null && listed !== null && !listed.some((r) => r.id === pairId),
  };
}
export const allowLock = (askerKey: string, answererKey: string): string => JSON.stringify([askerKey, answererKey]);
export const botLock = (key: string): string => key;

/** How long an answer that Bot-to-Bot is not available yet holds Allow, Finish setup and Resume back: after it, the next
 *  press asks the Hoody API again (it may have been switched on meanwhile). */
export const FEATURE_OFF_MS = 60_000;
/** Until when the Hoody API's last "Bot-to-Bot is not available yet" answer holds (allow, Finish setup and Resume are
 *  refused; the list, Pause and Remove still work). Cleared by a sign-out or an account change. */
let featureOffUntil = 0;
let featureOffTimer: ReturnType<typeof setTimeout> | null = null;
function markFeatureOff(): void {
  featureOffUntil = Date.now() + FEATURE_OFF_MS;
  if (featureOffTimer !== null) clearTimeout(featureOffTimer);
  featureOffTimer = setTimeout(() => {
    featureOffTimer = null;
    emit();
  }, FEATURE_OFF_MS);
}
export const featureOffNow = (): boolean => Date.now() < featureOffUntil;
export function useFeatureOff(): boolean {
  useSyncExternalStore(subscribe, storeVersion);
  return featureOffNow();
}

export function endOfPairing(r: BotPeerPairingResult, attemptId?: number): Partial<PeerAttempt> {
  if (r.outcome === 'done') {
    halfEnds.delete(r.pair.id);
    return { end: 'done', step: null, failure: null, pairId: r.pair.id, linkId: r.pair.answerer.bot_url_id || null, hosts: r.hosts, next: [], sessions: r.sessions ?? null, answererPrivate: r.pair.answerer.visitors_enabled === false, answererLinkOff: r.answererLinkOff === true };
  }
  const failure = peerFailureOf(r.error);
  if (r.outcome === 'half_finished') {
    // A step whose answer was lost may have gone through: only a fresh read says whether the pair is set up.
    if (mayHaveGoneThrough(failure)) return { end: 'unknown', step: r.step, side: r.side ?? null, failure, pairId: r.pair.id, next: ['check', ...r.next.filter((n) => n !== 'check')] };
    // A key Hoody holds switched off is not "almost ready": the run stopped before the contacts, and the row says so
    // from its own read (the contacts not on yet), never as Hoody's servers still taking the change.
    if (failure.code === 'REQUEST_FAILED' && failure.reason === 'key_held') {
      halfEnds.delete(r.pair.id);
      return { end: 'half', step: r.step, side: r.side ?? null, failure, pairId: r.pair.id, next: r.next };
    }
    // Paused meanwhile: the pair rests paused (its row offers Resume); nothing is being taken by the servers.
    if (failure.code === 'PAIR_STATE' && failure.reason === 'paused') {
      halfEnds.delete(r.pair.id);
      return { end: 'half', step: r.step, side: r.side ?? null, failure, pairId: r.pair.id, next: r.next };
    }
    halfEnds.set(r.pair.id, { step: r.step, attemptId });
    // An old copy of an earlier pair of the same Bots stopped it: "Remove the old copy" cleans it from the receipt.
    const oldCopy: PeerCleanup | null = r.cleanup ? { receipt: r.cleanup, asker: r.cleanup.asker ? 'left' : 'none', answerer: r.cleanup.answerer ? 'left' : 'none' } : null;
    // Only the host wait running out of time is "almost ready"; any other stop at that step is said as it is.
    const waiting = r.step === 'wait_hosts' && failure.code === 'REQUEST_FAILED' && failure.reason === undefined;
    return { end: waiting ? 'waiting' : 'half', step: r.step, side: r.side ?? null, failure, pairId: r.pair.id, next: r.next, oldCopy, oldCopyGone: false };
  }
  return { end: r.effect === 'unknown' ? 'unknown' : 'stopped', step: r.step, side: r.side ?? null, failure, pairId: r.pair?.id ?? null, next: r.next };
}

interface StartArgs {
  kind: PeerAttemptKind;
  origin: string;
  pairId?: string | null;
  asker?: PeerSide | null;
  answerer?: PeerSide | null;
  askerName?: string;
  answererName?: string;
  keyBefore?: string | null;
  expectUid?: string | null;
  cleanup?: PeerCleanup | null;
  /** Messaging on, for a Bot whose agent does not know its owner: whether the question the owner answered said that the press
   *  signs the agent in. Absent: messaging can be turned on as it is. */
  signIn?: boolean;
}

function lockOf(a: StartArgs): string {
  if (a.kind === 'messagingOn' || a.kind === 'messagingOff' || a.kind === 'restart') return botLock(a.origin);
  if (a.kind === 'allow') return allowLock(a.asker?.key ?? '', a.answerer?.key ?? '');
  return pairLock(a.pairId ?? '');
}

const refOf = (s: PeerSide): BotRef => ({ computerId: s.computerId, botId: s.botId, realm: s.realm });

const FULL_FINGERPRINT = /^sha256:[0-9a-f]{64}$/;
const UID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

/** The two Bots exactly as the owner saw them when pressing (uid and full fingerprint): the helper checks them before its
 *  first write and stops, nothing written, when either Bot is not that one any more. A Bot shown without a fingerprint is
 *  pinned by its uid alone; without both uids nothing is pinned (the helper's own uid fences still hold). */
function confirmedOf(a: StartArgs): { confirmed?: BotPeerConfirmed } {
  const one = (s: PeerSide | null | undefined) => (s && UID.test(s.uid) ? { botUid: s.uid, ...(FULL_FINGERPRINT.test(s.fingerprint) ? { fingerprint: s.fingerprint } : {}) } : null);
  const asker = one(a.asker);
  const answerer = one(a.answerer);
  return asker && answerer ? { confirmed: { asker, answerer } } : {};
}

/** After a change settles: both Bots' reads start again (a read from before it is never its result), and the page's
 *  links, views and logs are read again. */
function settled(a: PeerAttempt): void {
  if (!live(a)) return;
  const taken = (a.kind === 'pause' || a.kind === 'remove') && (a.end === 'done' || a.end === 'applying');
  if (taken || (a.kind === 'finish' && (a.end === 'done' || a.end === 'linking'))) retireResumeNotices(a);
  if (taken && a.pairId) retireLinkWaits(a.pairId);
  if (a.messaging?.restart === 'done') {
    for (const older of attemptsOf(a.origin)) {
      if (older.id < a.id && older.origin === a.origin && older.expectUid === a.expectUid && !older.running
        && (older.kind === 'messagingOn' || older.kind === 'restart')) attempts.delete(older.id);
    }
  }
  bump(a.bots);
  for (const k of a.bots) {
    if (!reads.has(k)) continue;
    if (a.pairId) markPeerRowStale(k, a.pairId);
    if (a.kind === 'restart' || a.kind === 'messagingOn' || a.kind === 'messagingOff') staleRestart.set(k, readSeq);
    void refreshPeers(k, true);
  }
  rereadAfterPeerChange();
}

/** The receipt contact cleanup needs, from the pair's two Bots as the page last read them. */
export const receiptOf = (pairId: string, asker: PeerSide, answerer: PeerSide): BotPeerCleanupReceipt => ({
  pairId,
  asker: { computerId: asker.computerId, realm: asker.realm, botId: asker.botId, ...(asker.uid ? { botUid: asker.uid } : {}) },
  answerer: { computerId: answerer.computerId, realm: answerer.realm, botId: answerer.botId, ...(answerer.uid ? { botUid: answerer.uid } : {}) },
});

const sideCleanup = (s: { removed: boolean } | undefined): 'done' | 'left' | 'none' => (s === undefined ? 'none' : s.removed ? 'done' : 'left');

/** A remove is applied once every server has it, or once the asking Bot's copy (the only holder of the key) is gone. */
const removeEnd = (hosts: BotPeerHostsState | null, c: PeerCleanup | null): PeerEnd => (hosts === 'applied' || c?.asker === 'done' ? 'done' : 'applying');

function removeOutcome(r: BotPeerRemoveResult): Partial<PeerAttempt> {
  const cleanup: PeerCleanup = { receipt: r.remaining ?? { pairId: r.receipt.pairId }, asker: sideCleanup(r.asker), answerer: sideCleanup(r.answerer) };
  return { end: removeEnd(r.hosts, cleanup), hosts: r.hosts, cleanup, failure: null,
    linkId: r.pair.answerer.bot_url_id || null, removeGeneration: r.propagation?.generation ?? null };
}

/** Cleans what a remove left, from its receipt; the sides it did not name keep their state. */
async function cleanLeft(t: BotPeerTransport, c: PeerCleanup): Promise<PeerCleanup> {
  if (!c.receipt.asker && !c.receipt.answerer) return c;
  const r = await cleanupBotPeerContacts(t, c.receipt);
  return { receipt: r.remaining ?? { pairId: c.receipt.pairId }, asker: r.asker ? sideCleanup(r.asker) : c.asker, answerer: r.answerer ? sideCleanup(r.answerer) : c.answerer };
}

/** Runs one press of the section through the helper, recording its steps and its end. Null when its lock is held. */
export async function runPeerAttempt(args: StartArgs): Promise<PeerAttempt | null> {
  const started = startPeerAttempt(args);
  return started ? started.done : null;
}

/** The same, with the attempt's id known at once (recorded before its first request leaves), for a view that follows it. */
export function startPeerAttempt(args: StartArgs): { id: number; done: Promise<PeerAttempt> } | null {
  const lock = lockOf(args);
  if (peerLocked(lock)) return null;
  const ctx = capture();
  const t = hubPeerTransport(ctx);
  const bots = [...new Set([args.origin, ...(args.asker ? [args.asker.key] : []), ...(args.answerer ? [args.answerer.key] : [])])];
  const base: PeerAttempt = {
    id: ++attemptSeq,
    kind: args.kind,
    origin: args.origin,
    bots,
    lock,
    pairId: args.pairId ?? null,
    asker: args.asker ?? null,
    answerer: args.answerer ?? null,
    askerName: args.askerName ?? '',
    answererName: args.answererName ?? '',
    keyBefore: args.keyBefore ?? null,
    expectUid: args.expectUid ?? null,
    running: true,
    done: [],
    current: null,
    end: null,
    step: null,
    side: null,
    next: [],
    failure: null,
    hosts: null,
    cleanup: args.cleanup ?? null,
    linkId: null,
    removeGeneration: null,
    linkWait: null,
    linkSince: null,
    linkAt: 0,
    signIn: null,
    signedIn: false,
    oldCopy: null,
    oldCopyGone: false,
    sessions: null,
    answererPrivate: false,
    answererLinkOff: false,
    messaging: null,
    checking: false,
    ctx,
  };
  if (base.kind === 'resume') retireResumeNotices(base);
  if ((base.kind === 'resume' || base.kind === 'finish') && base.pairId) retireLinkWaits(base.pairId);
  bump(bots);
  setAttempt(base);
  return { id: base.id, done: drive(args, base, t) };
}

async function drive(args: StartArgs, base: PeerAttempt, t: BotPeerTransport): Promise<PeerAttempt> {
  let now = base;
  const update = (patch: Partial<PeerAttempt>): void => {
    now = { ...now, ...patch };
    if (attempts.get(now.id)) setAttempt(now);
  };
  const onProgress = (p: BotPeerProgress): void => {
    if (p.phase === 'start') update({ current: p.step });
    else update({ done: now.done.includes(p.step) ? now.done : [...now.done, p.step], current: null });
  };
  /** A pairing's end. One that is set up is done only once its answering link works: read here, then by the page's watch. */
  const finished = async (patch: Partial<PeerAttempt>): Promise<void> => {
    if (waitsForLink(now, patch)) update({ current: 'wait_address' });
    update(await withLink(base.ctx, now, patch));
  };
  try {
    switch (args.kind) {
      case 'allow': {
        if (!args.asker || !args.answerer) throw Object.assign(new Error('two Bots'), { name: 'BotPeerError', code: 'INVALID_INPUT' });
        await finished(endOfPairing(await allowBotPeer(t, { asker: refOf(args.asker), answerer: refOf(args.answerer) }, { onProgress, ...confirmedOf(args) }), base.id));
        break;
      }
      case 'finish': {
        const r = await finishBotPeer(t, args.pairId ?? '', { onProgress, ...confirmedOf(args) });
        await finished({ ...endOfPairing(r, base.id), pairId: r.pair?.id ?? base.pairId });
        break;
      }
      case 'resume': {
        const r = await resumeBotPeer(t, args.pairId ?? '', { onProgress });
        const end = { ...endOfPairing(r, base.id), pairId: r.pair?.id ?? base.pairId };
        if (end.failure?.reason === 'key_held') update({ ...end, end: 'waiting' });
        else update(end);
        break;
      }
      case 'pause': {
        const r = await pauseBotPeer(t, args.pairId ?? '');
        update({ end: r.hosts === 'applied' ? 'done' : 'applying', hosts: r.hosts });
        break;
      }
      case 'remove': {
        const r = await removeBotPeer(t, args.pairId ?? '');
        halfEnds.delete(r.pair.id);
        update(removeOutcome(r));
        break;
      }
      case 'messagingOn': {
        if (args.signIn !== undefined) {
          const bot = botRefOf(args.origin);
          if (!bot) throw Object.assign(new Error('no Bot'), { name: 'BotPeerError', code: 'INVALID_INPUT' });
          const m = await untilOwnerKnown(base.ctx, t, bot, { consent: args.signIn, pollMs: times.readyPollMs, waitMs: times.readyWaitMs, phase: (signIn) => update({ signIn, ...(signIn.phase === 'readying' && signIn.signedIn ? { signedIn: true } : {}) }) });
          if (m === null) {
            update({ end: 'failed' });
            break;
          }
          update({ signIn: null });
          // Messaging was on before the agent was signed out, and works again: nothing to change, no conversation to restart.
          if (m.enabled && m.active && (now.expectUid === null || m.botUid === now.expectUid)) {
            update({ messaging: { setting: 'done', restart: 'none' }, end: 'done' });
            break;
          }
        }
        await messagingOn(t, args.origin, now.expectUid, update);
        break;
      }
      case 'messagingOff': {
        const bot = botRefOf(args.origin);
        if (!bot) throw Object.assign(new Error('no Bot'), { name: 'BotPeerError', code: 'INVALID_INPUT' });
        await setBotMessaging(t, bot, false, now.expectUid ? { confirmedBotUid: now.expectUid } : {});
        update({ end: 'done' });
        break;
      }
      case 'restart':
        update({ messaging: { setting: 'done', restart: await restart(t, args.origin, now.expectUid) } });
        update({ end: now.messaging?.restart === 'done' ? 'done' : now.messaging?.restart === 'unknown' ? 'unknown' : 'failed' });
        break;
    }
  } catch (e) {
    const failure = peerFailureOf(e);
    if (args.kind === 'messagingOn' && now.messaging === null) update({ messaging: { setting: mayHaveGoneThrough(failure) ? 'unknown' : 'failed', restart: 'none' } });
    update({ end: mayHaveGoneThrough(failure) ? 'unknown' : 'failed', failure });
  }
  if (now.failure?.code === 'FEATURE_OFF') markFeatureOff();
  if (now.failure && ownerUnknown(null, now.failure)) update({ failure: await signedOutReason(now, now.failure) });
  if (live(now) && now.end === 'unknown' && (now.kind === 'pause' || now.kind === 'remove')
    && !now.bots.some((key) => mountedReads.has(key))) notifyPending(now.ctx);
  settled(now);
  update({ running: false, current: null });
  return now;
}

/** A refusal because an agent does not know its owner (`f`), with the reason that says so when that agent is not signed in:
 *  then waiting changes nothing. */
async function signedOutReason(a: PeerAttempt, f: PeerFailure): Promise<PeerFailure> {
  const named = a.side ? a[a.side]?.computerId : undefined;
  const computers = named ? [named] : [...new Set(a.bots.flatMap((k) => parseBotKey(k)?.computerId ?? []))];
  const logins = await Promise.all(computers.map((id) => readAgentLogin(a.ctx, id)));
  return logins.includes('login') ? { ...f, reason: SIGNED_OUT_REASON } : f;
}

/** An allow or a finish that ends set up, with a link that is on: the link still has to work. */
const waitsForLink = (a: PeerAttempt, p: Partial<PeerAttempt>): boolean =>
  (a.kind === 'allow' || a.kind === 'finish') && p.end === 'done' && p.answererLinkOff !== true && !!p.linkId;

/** The state of a link's address, read now; `unknown` when no answer says. */
async function readLinkState(ctx: Ctx, linkId: string): Promise<AddressState> {
  try {
    return linkAddressOf(await api(ROUTES.urlGet, { ctx, params: { id: linkId } }), linkId).address.state;
  } catch {
    return 'unknown';
  }
}

/** What one read of the answering link makes of a pairing that is set up: done when its address works, else still `linking`.
 *  Only `ready` is done: a state the API cannot give proves nothing. */
function linkEnd(a: PeerAttempt, state: AddressState): Partial<PeerAttempt> {
  const at = Date.now();
  if (state === 'ready') return { end: 'done', linkWait: null, linkAt: at, done: [...a.done.filter((s) => s !== 'wait_address'), 'wait_address'] };
  const since = a.linkSince ?? at;
  return { end: 'linking', linkSince: since, linkAt: at, linkWait: state === 'failed' ? 'failed' : at - since >= times.linkWaitMs ? 'late' : 'pending' };
}

/** `patch` as it ends `a`, with the answering link read when it still has to work. */
async function withLink(ctx: Ctx, a: PeerAttempt, patch: Partial<PeerAttempt>): Promise<Partial<PeerAttempt>> {
  if (!waitsForLink(a, patch) || !patch.linkId) return patch;
  return { ...patch, ...linkEnd(a, await readLinkState(ctx, patch.linkId)) };
}

/** Messaging on, then the conversation restart, as two outcomes. The restart goes only to the Bot the owner confirmed (its
 *  uid); a setting the agent says applies at once needs none. */
async function messagingOn(t: BotPeerTransport, key: string, expectUid: string | null, update: (p: Partial<PeerAttempt>) => void): Promise<void> {
  const bot = botRefOf(key);
  if (!bot) throw Object.assign(new Error('no Bot'), { name: 'BotPeerError', code: 'INVALID_INPUT' });
  const r = await setBotMessaging(t, bot, true, { restartConversation: false, ...(expectUid ? { confirmedBotUid: expectUid } : {}) });
  if (!r.restartNeeded) {
    update({ messaging: { setting: 'done', restart: 'none' }, end: 'done' });
    return;
  }
  update({ messaging: { setting: 'done', restart: 'needed' } });
  // The Bot the setting reached is not the one the owner confirmed (replaced meanwhile): its conversation is not touched.
  const uid = expectUid ?? r.state.botUid;
  if (r.state.botUid !== '' && r.state.botUid !== uid) {
    update({ messaging: { setting: 'done', restart: 'failed' }, end: 'failed', failure: { code: 'BOT_CHANGED', status: undefined, reason: undefined, remoteCode: undefined, effectUnknown: false, renewalUnanswered: false } });
    return;
  }
  const restarted = await restart(t, key, uid);
  update({ messaging: { setting: 'done', restart: restarted }, end: restarted === 'done' ? 'done' : restarted === 'unknown' ? 'unknown' : 'failed' });
}

/** The conversation restart, fenced with the confirmed uid. */
async function restart(t: BotPeerTransport, key: string, uid: string | null): Promise<PeerMessagingOutcome['restart']> {
  const bot = botRefOf(key);
  if (!bot || !uid) return 'failed';
  try {
    const http = await t.agent(bot.computerId);
    await http.request({ method: 'POST', path: `/api/v1/agent/bots/${encodeURIComponent(bot.botId)}/reset`, query: { expect_uid: uid }, headers: { 'X-Hoody-Realm': bot.realm ?? 'global' } });
  } catch (e) {
    const refusal = e as { status?: unknown; notSent?: unknown } | null;
    if (refusal?.notSent === true) return 'failed';
    const status = refusal?.status;
    return status === 0 || (typeof status === 'number' && status >= 500) ? 'unknown' : 'failed';
  }
  // The agent records the new conversation's messaging as it starts it: a reset it answered is done. A read right after
  // could still say "not yet" and would offer a second reset of an empty conversation.
  return 'done';
}

/** An attempt Check again can settle: one that may have gone through, a change Hoody's servers are still applying, a
 *  permission still waiting for them or for its answering link, or a remove whose cleanup is not finished. */
export function peerCheckable(a: PeerAttempt, botKey?: string): boolean {
  if (a.running) return false;
  if (a.end === 'unknown' || a.end === 'applying' || a.end === 'waiting' || a.end === 'linking' || a.cleanup?.asker === 'left' || a.cleanup?.answerer === 'left'
    || (a.kind === 'resume' && a.next.includes('check'))) return true;
  if (!botKey || !peerNeedsResumeSetup(a)) return false;
  const target = peerResumeTarget(a, botKey, 'finish');
  return 'blocked' in target && (target.blocked === 'unreachable' || target.blocked === 'agentUpdate');
}

/** Two failures that say the same (a check makes a new one each time for some refusals). */
const sameFailure = (x: PeerFailure | null, y: PeerFailure | null): boolean =>
  x === y || (x !== null && y !== null && x.code === y.code && x.reason === y.reason && x.status === y.status);

/**
 * Check again reads the captured pair and Bots. If an unanswered removal gets a GET 404, repeat the idempotent DELETE
 * for the removed record before cleaning either contact. An inconclusive check keeps the notice as it is.
 */
export async function checkPeerAttempt(id: number, botKey?: string, mode?: 'automatic'): Promise<void> {
  const a = attempts.get(id);
  if (!a || a.checking || !live(a) || !peerCheckable(a, botKey)) return;
  // Let the refresh after a change or check land before another automatic check can invalidate it.
  if (mode === 'automatic' && a.bots.some((k) => {
    const read = inflight.get(k);
    return read?.fresh && read.epoch === epochOf(k);
  })) return;
  // A link that takes longer than usual, or failed, is read less often.
  if (mode === 'automatic' && a.end === 'linking' && a.linkWait !== 'pending' && Date.now() - a.linkAt < times.linkSlowMs) return;
  const t = hubPeerTransport(a.ctx);
  const marked = { ...a, checking: true };
  setAttempt(marked);
  let patch: Partial<PeerAttempt> | null = null;
  try {
    if (a.end === 'linking' && a.linkId) patch = linkEnd(a, await readLinkState(a.ctx, a.linkId));
    else {
      patch = await proveAttempt(t, a);
      if (patch) patch = await withLink(a.ctx, a, patch);
    }
  } catch {
    patch = null;
  }
  const still = attempts.get(id);
  if (!still?.checking || !live(still)) return;
  if (patch === null) {
    // Nothing proved: the notice stays as it is; the pages' own reads are taken again all the same.
    setAttempt({ ...still, checking: false });
    for (const k of a.bots) if (reads.has(k)) void refreshPeers(k);
    return;
  }
  const next = { ...still, ...patch, checking: false };
  // The link still does not work: nothing changed for the rows, which say so from this attempt.
  if (a.end === 'linking' && next.end === 'linking') {
    setAttempt(next);
    return;
  }
  if (next.pairId !== null) {
    if (next.end === 'done' || next.end === 'linking' || next.end === 'stopped' || next.end === 'failed'
      || next.kind === 'resume' || next.failure?.reason === 'key_held' || next.failure?.reason === 'paused') halfEnds.delete(next.pairId);
    else if (next.end === 'half' || next.end === 'waiting') halfEnds.set(next.pairId, { step: next.step ?? 'activate_pair', attemptId: id });
  }
  if (next.kind === 'pause' && next.end === 'done' && next.hosts === 'unknown') {
    settled(next);
    clearPeerAttempt(id);
    return;
  }
  // A Resume is checked again on its own every 10 s while it waits: only an automatic check that moved it (another pair,
  // Bot or failure besides the end, step and hosts) reads the pages again; one that found it as it was reads the rows
  // only. A pressed Check again always settles (it fences an older list in flight, even when it repeats the result).
  const resumeMoved = next.kind === 'resume'
    && (mode !== 'automatic' || next.pairId !== a.pairId || next.side !== a.side || !sameFailure(next.failure, a.failure));
  if (resumeMoved || next.end !== a.end || next.hosts !== a.hosts || next.step !== a.step
    || next.cleanup?.asker !== a.cleanup?.asker || next.cleanup?.answerer !== a.cleanup?.answerer) {
    settled(next);
  } else if (next.kind === 'resume') {
    // An automatic check that found the Resume as it was: the rows are read again, fresh, and a list started before this
    // check (it may still show the contact as it was before) is fenced off, without marking the rows stale.
    for (const k of a.bots) if (reads.has(k)) { fencedBelow.set(k, readSeq + 1); void refreshPeers(k, true); }
  } else {
    for (const k of a.bots) if (reads.has(k)) void refreshPeers(k);
  }
  if (next.noticeHidden && next.end !== 'waiting' && !peerCanRetryResume(next)) {
    attempts.delete(id);
    emit();
  } else {
    setAttempt(next);
  }
}

/** Reads the changes still on their way again, every `checkMs`, until the returned function is called. A link that was last
 *  read longer ago than that (its Bot's page was left and opened again) is read at once. */
export function watchPeerAttempts(ids: readonly number[]): () => void {
  const check = (id: number) => void checkPeerAttempt(id, undefined, 'automatic');
  for (const id of ids) {
    const a = attempts.get(id);
    if (a?.end === 'linking' && Date.now() - a.linkAt >= times.checkMs) check(id);
  }
  return every(times.checkMs, () => ids.forEach(check));
}

/** What a fresh read proves about an unknown attempt (a patch), or null when it cannot tell. */
export async function proveAttempt(t: BotPeerTransport, a: PeerAttempt): Promise<Partial<PeerAttempt> | null> {
  if (a.kind === 'messagingOn' || a.kind === 'messagingOff' || a.kind === 'restart') {
    const bot = botRefOf(a.origin);
    if (!bot) return null;
    const m = await getBotMessaging(t, bot);
    if (a.expectUid && m.botUid !== '' && m.botUid !== a.expectUid) return null;
    // An agent that does not know its owner reads messaging as off whatever the setting is: that proves nothing.
    if (m.unavailable === 'owner_unknown') return null;
    if (a.kind === 'messagingOff') return m.enabled ? { end: 'failed', failure: null } : { end: 'done', failure: null };
    if (a.messaging?.restart === 'unknown' && !m.active) return null;
    if (!m.enabled) return a.kind === 'restart' ? null : { end: 'failed', failure: null, messaging: { setting: 'failed', restart: 'none' } };
    if (a.kind === 'messagingOn' && !m.active) {
      const agent = await t.agent(bot.computerId);
      const { data } = await agent.request({
        method: 'GET', path: `/api/v1/agent/bots/${encodeURIComponent(bot.botId)}`, headers: { 'X-Hoody-Realm': bot.realm ?? 'global' },
      });
      const current = data as { uid?: unknown; session_id?: unknown } | null;
      if (current?.uid && current.uid !== m.botUid) return null;
      if (m.botUid !== '' && current?.uid === m.botUid && current.session_id === '') {
        return { end: 'done', failure: null, messaging: { setting: 'done', restart: 'none' } };
      }
    }
    return { end: m.active ? 'done' : 'failed', failure: null, messaging: { setting: 'done', restart: m.active ? 'done' : 'needed' } };
  }
  if (a.kind === 'remove' && a.end !== 'unknown') {
    // The remove was answered: the pair is gone (a read answers "not found"); what is left is the Bots' copies, and
    // whether every server has it (read from the answering Bot's link, which carries the removal).
    const cleanup = a.cleanup ? await cleanLeft(t, a.cleanup) : null;
    const hosts = a.hosts === 'applied' ? 'applied' : await linkReached(a);
    return { end: removeEnd(hosts, cleanup), hosts, cleanup, failure: null };
  }
  const view = a.pairId ? await pairOrGone(t, a.pairId) : await pairBetween(t, a);
  if (view === undefined) return null;
  // The pair the read found must be the one between the Bots the owner pressed for.
  if (view !== null && !sameBots(view, a)) return null;
  if (a.kind === 'resume') return proveResume(a, view);
  switch (a.kind) {
    case 'allow':
    case 'finish': {
      if (view === null || view.pair.state === 'removed') {
        return a.kind === 'allow' ? { end: 'stopped', failure: null, next: [] } : { end: 'failed', failure: PAIR_GONE, next: [] };
      }
      const gone = view.status === 'bot_gone';
      const blocked = gone ? 'bot_gone' : 'messaging_off';
      const side = (gone || view.status === 'messaging_off' || view.status === 'half_finished')
        ? (['asker', 'answerer'] as const).find((role) => view[role].contact === blocked)
        : undefined;
      if (side !== undefined) {
        return {
          end: 'half', step: view.status === 'half_finished' ? 'check_messaging' : stoppedStep(view), pairId: view.pair.id, hosts: view.hosts, side,
          failure: gone ? BOT_GONE : MESSAGING_OFF,
          next: gone ? ['remove'] : ['finish', 'remove'],
        };
      }
      if (view.status === 'active') {
        // On, with its key served on every server: done. Its key held off by Hoody for now: it turns on by itself. Still
        // reaching the servers: almost ready.
        if (view.hosts === 'applied' && view.pair.peer_key?.published === 'enabled') {
          const answererLinkOff = await readBotPeerAnswererLinkOff(t.api, view.pair);
          return {
            end: 'done', failure: null, pairId: view.pair.id, linkId: view.pair.answerer.bot_url_id || null, hosts: view.hosts, next: [],
            sessions: view.sessions ?? a.sessions,
            answererPrivate: view.pair.answerer.visitors_enabled === false, answererLinkOff,
          };
        }
        if (view.hosts === 'applied' && view.pair.peer_key?.published === 'disabled') return { end: 'half', step: 'wait_hosts', failure: KEY_HELD, pairId: view.pair.id, hosts: view.hosts, next: ['finish', 'remove'] };
        return { end: 'waiting', step: 'wait_hosts', failure: null, pairId: view.pair.id, hosts: view.hosts, next: ['wait', 'finish', 'remove'] };
      }
      if (view.status === 'half_finished') {
        // A Finish whose fresh key was never made changed nothing: the same key as before the press.
        if (a.kind === 'finish' && a.keyBefore !== null && view.pair.peer_key?.id === a.keyBefore && a.step === 'reissue_key') return { end: 'stopped', failure: null, next: [] };
        if (view.pair.state === 'active' && view.hosts === 'applied' && view.pair.peer_key?.published === 'disabled') {
          return { end: 'half', step: 'wait_hosts', failure: KEY_HELD, pairId: view.pair.id, hosts: view.hosts, next: ['finish', 'remove'] };
        }
        const step = stoppedStep(view);
        return {
          end: step === 'wait_hosts' ? 'waiting' : 'half', step, failure: null, side: null, hosts: view.hosts,
          pairId: view.pair.id, next: step === 'wait_hosts' ? ['wait', 'finish', 'remove'] : ['finish', 'remove'],
        };
      }
      // Paused meanwhile (by you, or by Hoody): it rests paused; Resume turns it back on. Finish would undo the pause.
      if (view.status === 'paused') return { end: 'half', step: a.step ?? 'wait_hosts', failure: PAUSED, pairId: view.pair.id, next: ['resume', 'remove'] };
      return null;
    }
    case 'pause':
      if (view === null || view.pair.state === 'removed') return { end: 'done', hosts: 'unknown', failure: null };
      if (view.pair.state === 'paused') return { end: view.hosts === 'applied' ? 'done' : 'applying', hosts: view.hosts, failure: null };
      if (view.pair.state === 'active') return { end: 'failed', failure: null };
      return null;
    case 'remove':
      if (view === null) {
        if (a.pairId === null) return null;
        const removed = await confirmBotPeerRemoval(t, a.pairId).catch(() => null);
        return removed === null ? null : removeOutcome(removed);
      }
      if (view.pair.state === 'removed') {
        const cleanup = a.cleanup ? await cleanLeft(t, a.cleanup) : null;
        return { end: removeEnd('unknown', cleanup), hosts: 'unknown', cleanup, failure: null };
      }
      return { end: 'failed', failure: null };
    default:
      return null;
  }
}

function proveResume(a: PeerAttempt, view: BotPeerView | null): Partial<PeerAttempt> | null {
  if (view === null || view.pair.state === 'removed') {
    return { end: 'failed', failure: PAIR_GONE, next: [] };
  }
  const pairId = view.pair.id;
  const hosts = view.hosts;
  const sides = ['asker', 'answerer'] as const;
  const gone = sides.find((side) => view[side].contact === 'bot_gone');
  if (gone) {
    return {
      end: 'half', pairId, hosts, side: gone, next: ['remove'],
      failure: BOT_GONE,
    };
  }
  if (view.status === 'paused') {
    const next: BotPeerNextAction[] = view.actions.includes('resume') ? ['check', 'resume', 'remove'] : ['remove'];
    const firstStep = a.step === null || a.step === 'activate_pair';
    return firstStep && a.end === 'unknown'
      ? { end: 'stopped', failure: null, next: [] }
      : { end: firstStep ? 'stopped' : 'half', failure: PAUSED, pairId, hosts, next };
  }
  const off = sides.find((side) => view[side].contact === 'messaging_off');
  if (off) {
    return {
      end: 'half', pairId, hosts, side: off, next: ['check', 'resume', 'remove'],
      failure: MESSAGING_OFF,
    };
  }
  if (view.pair.state === 'pending') {
    return { end: 'half', step: stoppedStep(view), failure: null, pairId, hosts, next: ['finish'] };
  }
  if (view.status !== 'active' && view.status !== 'half_finished') return null;
  const published = view.pair.peer_key?.published;
  if (hosts !== 'applied' || published !== 'enabled') {
    return { end: 'waiting', step: 'wait_hosts', failure: published === 'disabled' ? KEY_HELD : null, pairId, hosts, next: ['check', 'resume', 'remove'] };
  }
  const setup = sides.find((side) => view[side].contact === 'missing' || view[side].contact === 'stale_key');
  if (setup) {
    const code = view[setup].contact === 'missing' ? 'CONTACT_NOT_FOUND' : 'KEY_CHANGED';
    return {
      end: 'half', step: stoppedStep(view), pairId, hosts, side: setup, next: ['finish'],
      failure: { code, status: undefined, reason: undefined, remoteCode: undefined, effectUnknown: false, renewalUnanswered: false },
    };
  }
  // Pause leaves contacts in place, so a read cannot confirm that Resume turned them on again.
  return { end: 'half', step: 'activate_contacts', failure: null, pairId, hosts, next: ['check', 'resume', 'remove'] };
}

const PAIR_GONE: PeerFailure = { code: 'PAIR_NOT_FOUND', status: 404, reason: undefined, remoteCode: undefined, effectUnknown: false, renewalUnanswered: false };
const BOT_GONE: PeerFailure = { code: 'BOT_NOT_FOUND', status: undefined, reason: undefined, remoteCode: undefined, effectUnknown: false, renewalUnanswered: false };
const MESSAGING_OFF: PeerFailure = { code: 'MESSAGING_OFF', status: undefined, reason: undefined, remoteCode: undefined, effectUnknown: false, renewalUnanswered: false };
const KEY_HELD: PeerFailure = { code: 'REQUEST_FAILED', status: undefined, reason: 'key_held', remoteCode: undefined, effectUnknown: false, renewalUnanswered: false };
const PAUSED: PeerFailure = { code: 'PAIR_STATE', status: undefined, reason: 'paused', remoteCode: undefined, effectUnknown: false, renewalUnanswered: false };

/** A remove's servers, from the answering Bot's link: `applied` once its propagation reached the DELETE's generation;
 *  otherwise (or when the read fails) the state the remove had. */
async function linkReached(a: PeerAttempt): Promise<BotPeerHostsState | null> {
  if (!a.linkId || a.removeGeneration === null) return a.hosts;
  try {
    const raw = await api(ROUTES.urlGet, { ctx: a.ctx, params: { id: a.linkId } });
    const p = raw && typeof raw === 'object' ? (raw as { propagation?: unknown }).propagation : undefined;
    const st = p && typeof p === 'object' ? (p as { state?: unknown; generation?: unknown }) : null;
    if (st && st.state === 'applied' && typeof st.generation === 'number' && st.generation >= a.removeGeneration) return 'applied';
  } catch {
    // Not readable now: the remove keeps the state it had.
  }
  return a.hosts;
}

/** Remove the old copy: cleans, on each Bot's computer, the contact of an earlier pair of the same Bots that stopped a
 *  pairing (uid-fenced deletes from the helper's receipt). Then Finish setup sets the new pair up. */
export async function cleanOldCopy(id: number): Promise<void> {
  const a = attempts.get(id);
  if (!a || a.running || a.checking || !a.oldCopy || !live(a)) return;
  const t = hubPeerTransport(a.ctx);
  const marked = { ...a, checking: true };
  setAttempt(marked);
  let left: PeerCleanup = a.oldCopy;
  try {
    left = await cleanLeft(t, a.oldCopy);
  } catch {
    // Nothing proved: the button stays.
  }
  const still = attempts.get(id);
  if (!still || still !== marked || !live(a)) return;
  const gone = left.asker !== 'left' && left.answerer !== 'left';
  const next: PeerAttempt = gone ? { ...a, checking: false, oldCopy: null, oldCopyGone: true, failure: null, next: ['finish', 'remove'] } : { ...a, checking: false, oldCopy: left };
  setAttempt(next);
  settled(next);
}

/** The pair by id, fresh; null when the Hoody API says there is no such pair; undefined when the read failed. */
async function pairOrGone(t: BotPeerTransport, pairId: string): Promise<BotPeerView | null | undefined> {
  try {
    return await getBotPeer(t, pairId);
  } catch (e) {
    const f = peerFailureOf(e);
    return f.code === 'PAIR_NOT_FOUND' && f.status === 404 ? null : undefined;
  }
}

/** The pair between the two Bots of an allow whose create was never answered, read fresh from the asking Bot's list: null
 *  when the list has none between their uids, undefined when it cannot tell (the read failed, or a uid is not known). */
async function pairBetween(t: BotPeerTransport, a: PeerAttempt): Promise<BotPeerView | null | undefined> {
  if (!a.asker?.uid || !a.answerer?.uid) return undefined;
  try {
    const views = await listBotPeers(t, { bot: refOf(a.asker) });
    return views.find((v) => v.pair.state !== 'removed' && v.asker.bot.botUid === a.asker?.uid && v.answerer.bot.botUid === a.answerer?.uid) ?? null;
  } catch {
    return undefined;
  }
}

/** The read pair names the Bots the attempt was pressed for (by uid when known, else by computer, realm and id). */
function sameBots(v: BotPeerView, a: PeerAttempt): boolean {
  const same = (s: BotPeerView['asker'], want: PeerSide | null): boolean =>
    want === null || (want.uid !== '' ? s.bot.botUid === want.uid : keyOfRef(s.bot) === want.key);
  return same(v.asker, a.asker) && same(v.answerer, a.answerer);
}

/** Forgets every read and attempt: tests, a sign-out or an account change. A realm change forgets the reads (each
 *  attempt already hides once its context is gone). */
export function resetPeerStore(): void {
  reads.clear();
  attempts.clear();
  halfEnds.clear();
  inflight.clear();
  fencedBelow.clear();
  epochs.clear();
  staleRows.clear();
  staleRestart.clear();
  featureOffUntil = 0;
  if (featureOffTimer !== null) clearTimeout(featureOffTimer);
  featureOffTimer = null;
  emit();
}

onAuthPurge(() => resetPeerStore());
onTeardown(() => {
  reads.clear();
  inflight.clear();
  emit();
});
