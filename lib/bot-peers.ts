/**
 * Bot-to-Bot pairs: let one Hoody Bot ask another a question. Browser-safe (no Node imports); maintained in lib/,
 * not generated. The Hub and the CLI both call this one helper.
 *
 * A pair "A may ask B" lives in two places: hoody-api holds the pair record and issues a peer key on B's Bot URL for
 * A; each Bot's agent holds a contact entry (on A: B's public keys and the peer key; on B: A's public keys and the
 * key's id). Allowing a pair runs these steps, in this order, and stops at the first refusal:
 *
 *   1 check_agents       both agents list the `bot_messaging` capability (GET /api/v1/agent/version)
 *   2 check_messaging    both Bots have messaging on and keys (GET /bots/{id}, GET /bots/{id}/messaging)
 *   3 create_pair        POST /api/v1/bot-peers: the pair (pending) and the peer key's secret
 *   4 install_answerer   PUT /bots/{B}/peers/{pair} on B: A's keys and the key id
 *   5 install_asker      PUT /bots/{A}/peers/{pair} on A: B's keys, B's Bot URL and the peer key (write-only)
 *   6 activate_pair      POST /api/v1/bot-peers/{id}/activate with both agents' acknowledgements
 *   7 wait_hosts         GET /api/v1/bot-peers/{id} until the key is on every host (one deadline, 60 s at most)
 *     wait_key           then 11 s from `applied` (BOT_PEER_KEY_SETTLE_MS) before any contact is turned on
 *   8 activate_contacts  POST /bots/{id}/peers/{pair}/activate on B, then A
 *
 * Nothing is rolled back automatically. A refusal in steps 1-3 leaves nothing behind (`stopped`, effect `none`). A
 * refusal from step 4 on leaves a pair that is not fully working (`half_finished`). For setup the usual actions are
 * Finish (a fresh key, then steps 4-8 again) or Remove. Resume uses the existing key and offers the recovery its
 * refusal permits. A write whose answer was lost (no answer, a gateway error, an answer that
 * cannot be read) is reconciled with a fresh read; when the read cannot settle it, the result says the effect is
 * `unknown` and names the read to run, never "nothing changed".
 *
 * Confirmation: a caller that showed the owner both Bots' fingerprints passes what was shown as `confirmed`; the Bots
 * read in step 2 must be exactly those (uid and full fingerprint), else the run stops before its first write
 * (IDENTITY_CHANGED). Every agent write is fenced by the uid read in step 2 (`expect_uid`), and each contact's
 * acknowledgement must name the fingerprints the pair records.
 *
 * Two-factor: hoody-api spends one fresh code per guarded call (create, activate, resume, new key). `otpCode` is
 * sent with the first guarded call only; every later guarded call that the account refuses for want of a code asks
 * `getOtpCode` (once per call). With no code to give, the run ends at that step (a pair that exists is
 * `half_finished`, next action Finish).
 *
 * The peer key secret exists in memory once: read from hoody-api's create / re-issue answer into a holder that the
 * asking agent's contact write (step 5) empties as it builds the body. Every call that carries or returns a credential
 * is marked `credential`: the transport keeps it out of hooks, logs, caches and redirects. The secret is never in a
 * result, a progress event or an error this module makes; errors carry fixed texts and allowlisted codes, never a
 * server's words, a request body or a cause. Pairs are projected onto their declared fields before they are returned.
 *
 * All I/O goes through a BotPeerTransport: `botPeerTransport(client)` builds one from a HoodyClient; the Hub passes its
 * own. Nothing is sent anywhere else.
 */

import type {
  AgentBotMessaging,
  AgentBotMessagingSet,
  AgentBotMessagingUnavailable,
  AgentBotPeerContact,
  AgentBotPeerContactIn,
  AgentBotPeerUnusableCode,
  BotDetachReason,
  BotPeerAck,
  BotPeerActivateRequest,
  BotPeerAnswererSide,
  BotPeerCreateRequest,
  BotPeerDenyTarget,
  BotPeerKeyInfo,
  BotPeerPair,
  BotPeerPausedReason,
  BotPeerPropagation,
  BotPeerRemoveReason,
  BotPeerSide,
} from './bot-peers-types.js';

export type {
  AgentBotMessaging,
  AgentBotMessagingKeys,
  AgentBotMessagingSet,
  AgentBotMessagingUnavailable,
  AgentBotPeerContact,
  AgentBotPeerContactIn,
  AgentBotPeerContactList,
  AgentBotPeerContactWithAck,
  AgentBotPeerIn,
  AgentBotPeerUnusableCode,
  BotDetachReason,
  BotPeerAck,
  BotPeerActivateRequest,
  BotPeerAnswererSide,
  BotPeerCreateRequest,
  BotPeerDenyTarget,
  BotPeerKeyInfo,
  BotPeerPair,
  BotPeerPairList,
  BotPeerPausedReason,
  BotPeerPropagation,
  BotPeerRemoveReason,
  BotPeerSide,
} from './bot-peers-types.js';

// ─── Transport ──────────────────────────────────────────────────────────────────────────────────────────────────

export type BotPeerMethod = 'GET' | 'POST' | 'PUT' | 'DELETE';

export interface BotPeerHttpCall {
  method: BotPeerMethod;
  /** Absolute path: `/api/v1/bot-peers…` on hoody-api, `/api/v1/agent/…` on an agent. Path segments already encoded. */
  path: string;
  query?: Record<string, string>;
  /** JSON body (absent for GET/DELETE and body-less POSTs). */
  body?: Record<string, unknown>;
  /** Agent calls carry `X-Hoody-Realm: <realm>`; hoody-api calls carry none. */
  headers?: Record<string, string>;
  /** Body keys whose values must never appear in an error, log or retry record of this call. */
  secretBodyKeys?: readonly string[];
  /**
   * The call carries or returns a credential (the peer key secret, a two-factor code). A transport sends it with no
   * request/response hooks or middleware that could read its body or answer, never answers it from a cache, never
   * follows a redirect with it and never retries it on its own.
   */
  credential?: boolean;
  /** A read that must come from the server: never answered from a cache. */
  fresh?: boolean;
  /** Mint-guarded hoody-api writes set `'otp_code'` (the two-factor step-up field). */
  stepUpField?: string;
  signal?: AbortSignal;
}

/**
 * One JSON request. Resolves with `data` (hoody-api: its envelope's `data`; an agent: the whole JSON body, null for
 * 204) and hoody-api's `propagation` when present; the SDK's HTTP clients return exactly this shape. Rejects (any
 * non-2xx) with an error carrying `status` (number; 0 or absent when no answer came) and `code` (string: hoody-api's
 * `error`, an agent's `code`). Only allowlisted codes are kept from it.
 */
export interface BotPeerHttp {
  request(call: BotPeerHttpCall): Promise<{ data: unknown; propagation?: unknown }>;
}

export interface BotPeerTransport {
  /** hoody-api. */
  api: BotPeerHttp;
  /** The agent of one computer (24-hex id). */
  agent(computerId: string): BotPeerHttp | Promise<BotPeerHttp>;
  /** The clock of the key wait (BOT_PEER_KEY_SETTLE_MS). Absent: the system clock. Tests pass one that does not wait. */
  clock?: BotPeerClock;
}

/** The time a pairing run reads and waits on. */
export interface BotPeerClock {
  /** Milliseconds, only compared with itself. */
  now(): number;
  /** Resolves after `ms`; rejects with the abort error when `signal` aborts. */
  sleep(ms: number, signal?: AbortSignal): Promise<void>;
}

/**
 * How long after hoody-api reports the peer key `applied` a run waits before it turns on the Bots' contacts (pairing,
 * Finish and Resume). Each server keeps a Bot URL's link record for up to 10 s, so a question asked in that time can
 * still meet the old record and be refused as a wrong or switched-off key. 11 s outlasts that, not the server's file
 * cache (up to about a minute more by its defaults): in the first two minutes after the activation such a refusal
 * therefore leaves the question pending, for the Bot to ask again later. Only an agent without that rule marks the
 * contact unusable at once.
 */
export const BOT_PEER_KEY_SETTLE_MS = 11_000;

// A monotonic clock: a wall-clock step cannot shorten the wait.
const SYSTEM_CLOCK: BotPeerClock = { now: () => performance.now(), sleep: (ms, signal) => pause(ms, signal) };

interface SdkRequestHttp {
  request<T>(method: string, path: string, data?: Record<string, unknown>): Promise<T>;
}

/** The HTTP client and URL builder a generated service carries (read the way lib/bot-chat.ts reads them). */
interface SdkServiceInternals {
  http: SdkRequestHttp;
  buildRealmUrl?(path: string): string;
  buildTemplateUrl?(path: string, vars: Record<string, string | number | undefined>, query?: Record<string, unknown>, pathParams?: Record<string, unknown>): string;
}

/** Names redacted from every credential call's records, beside the call's own `secretBodyKeys`. */
const CREDENTIAL_NAMES = ['secret', 'key', 'otp_code'];

function sdkCall(call: BotPeerHttpCall): Record<string, unknown> {
  const redact = [...(call.secretBodyKeys ?? []), ...(call.credential === true ? CREDENTIAL_NAMES : [])];
  return {
    ...(call.query !== undefined ? { query: call.query } : {}),
    ...(call.body !== undefined ? { body: call.body } : {}),
    ...(call.headers !== undefined ? { headers: call.headers } : {}),
    ...(call.signal !== undefined ? { signal: call.signal } : {}),
    ...(redact.length > 0 ? { redactBodyKeys: [...new Set(redact)] } : {}),
    // Never from the client's GET cache: a poll or a read after a write must see the server.
    // A browser client's own fetch cache (fetchCache) is bypassed the same way.
    ...(call.method === 'GET' ? { cache: false, fetchCache: 'no-store' } : {}),
    // A credential is never replayed to a redirect target, never retried, and its bytes are not kept for hooks.
    // No caller hook runs for it either, also one added while it is in flight (the client's skipCallerMiddlewares).
    ...(call.credential === true ? { redirect: 'error', retries: 0, captureRawBody: false, skipCallerMiddlewares: true } : {}),
    // A write is never sent twice by the transport's own retry: an unknown outcome is this module's to report.
    ...(call.method !== 'GET' ? { responseIsFinal: true } : {}),
    // stepUpField is not passed on: the client's own onStepUp would ask for a second code for the same call. This
    // module asks (getOtpCode) and resends once itself.
  };
}

function serviceInternals(svc: unknown, what: string): SdkServiceInternals {
  const s = svc as Partial<SdkServiceInternals> | null | undefined;
  if (s === null || s === undefined || typeof s.http?.request !== 'function') {
    throw new TypeError(`botPeerTransport(client): ${what} is not available on this client`);
  }
  return s as SdkServiceInternals;
}

/**
 * Whether an SDK HTTP client runs caller middleware (`middlewares`, `use()`, `setMiddlewares()`): request, response and
 * error hooks that see the request body and the parsed answer. The SDK's own finalizers and its kit authentication
 * middleware are set by HoodyClient and are not the caller's; the global `onError` hook gets an ApiError whose request record has the credential names redacted
 * (`redactBodyKeys`) and whose answer is an error, which never carries the secret. Read defensively: a configuration
 * that cannot be read counts as having hooks.
 */
function hasHooks(http: unknown): boolean {
  try {
    const cfg = (http as { config?: { middlewares?: unknown } } | null)?.config;
    if (cfg === undefined || cfg === null) return false;
    // The SDK's own kit authentication middleware (tagged `_proxyAuthMiddleware` by HoodyClient) is not the caller's.
    return Array.isArray(cfg.middlewares) && cfg.middlewares.some((m) => !(m as { _proxyAuthMiddleware?: unknown } | null)?._proxyAuthMiddleware);
  } catch {
    return true;
  }
}

function sdkSend(http: SdkRequestHttp, method: string, path: string, call: BotPeerHttpCall): Promise<{ data: unknown; propagation?: unknown }> {
  // A credential never passes through the caller's hooks: refused before anything is sent.
  if (call.credential === true && hasHooks(http)) throw unsafeClient();
  return http.request(method, path, sdkCall(call));
}

/**
 * The transport for a logged-in HoodyClient: hoody-api through `client.api`, each computer's agent through
 * `client.withComputer(id).agent` (one scoped client per computer and operation). A client with request or response
 * middleware cannot run the calls that carry the peer key or a two-factor code (UNSAFE_CLIENT): use a client without
 * middleware for pairing, Finish and Resume.
 */
export function botPeerTransport(client: {
  api: object;
  withComputer(computer: string): Promise<{ agent: object }>;
}): BotPeerTransport {
  const apiSvc = (): SdkServiceInternals => serviceInternals((client.api as { botUrls?: unknown }).botUrls, 'client.api.botUrls');
  // No agent client is kept here: each operation scopes its own (Calls keeps it for that operation only), so a token
  // the parent client switched to with setToken() is the one the next operation's agent calls carry.
  return {
    api: {
      request: async (call) => {
        const svc = apiSvc();
        try {
          const url = svc.buildRealmUrl?.(call.path) ?? call.path;
          return await sdkSend(svc.http, call.method, url, call);
        } catch (e) {
          // Both the URL builder and the account transport can refuse an invalid realm before sending.
          if (e instanceof Error && e.name === 'ValidationError') throw localError('INVALID_INPUT');
          throw e;
        }
      },
    },
    agent(computerId: string): Promise<BotPeerHttp> {
      return client.withComputer(computerId).then((box) => {
        const svc = serviceInternals((box.agent as { bots?: unknown }).bots, 'the agent kit');
        return {
          request: async (call: BotPeerHttpCall) => {
            // The query picks the host only (as in a generated method); it is sent as the request's query.
            const url = typeof svc.buildTemplateUrl === 'function' ? svc.buildTemplateUrl(call.path, {}, call.query ?? {}, {}) : call.path;
            return sdkSend(svc.http, call.method, url, call);
          },
        };
      });
    },
  };
}

// ─── Identifiers ────────────────────────────────────────────────────────────────────────────────────────────────

/** A Bot on a computer, as the owner names it. `realm` defaults to 'global'. */
export interface BotRef {
  computerId: string;
  botId: string;
  realm?: string;
}

const COMPUTER_ID_RE = /^[a-f0-9]{24}$/;
const BOT_ID_RE = /^[a-z0-9][a-z0-9_-]{0,63}$/;
const REALM_RE = /^(?:global|[a-f0-9]{24})$/;
const PAIR_ID_RE = /^bp_[a-f0-9]{24}$/;
const FINGERPRINT_RE = /^sha256:([a-f0-9]{64})$/;
const PEER_KEY_SECRET_RE = /^hbk_[A-Za-z0-9]{43}$/;
const KEY_ID_RE = /^bk_[a-f0-9]{24}$/;
const BOT_URL_ID_RE = /^bu_[a-f0-9]{24}$/;
const BOT_UID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

export const BOT_MESSAGING_CAPABILITY = 'bot_messaging';

/** Display form of a fingerprint: the first 32 hex characters, upper case, in 8 groups of 4. '' for a malformed value. */
export function formatBotFingerprint(fingerprint: string): string {
  const m = typeof fingerprint === 'string' ? FINGERPRINT_RE.exec(fingerprint) : null;
  if (m === null) return '';
  return m[1]!.slice(0, 32).toUpperCase().match(/.{4}/g)!.join(' ');
}

function realmOf(bot: BotRef): string {
  return bot.realm === undefined || bot.realm === '' ? 'global' : bot.realm;
}

function normalBot(bot: BotRef, what: string): Required<BotRef> {
  if (bot === null || typeof bot !== 'object') throw localError('INVALID_INPUT', `${what}: give the Bot's computer and Bot id.`);
  const computerId = typeof bot.computerId === 'string' ? bot.computerId.toLowerCase() : '';
  if (!COMPUTER_ID_RE.test(computerId)) throw localError('INVALID_INPUT', `${what}: the computer id must be 24 hexadecimal characters.`);
  if (typeof bot.botId !== 'string' || !BOT_ID_RE.test(bot.botId)) {
    throw localError('INVALID_INPUT', `${what}: a Bot id is 1 to 64 lowercase letters, digits, - or _, starting with a letter or digit.`);
  }
  const realm = realmOf(bot);
  if (!REALM_RE.test(realm)) throw localError('INVALID_INPUT', `${what}: the realm is "global" or a 24-hex realm id.`);
  return { computerId, botId: bot.botId, realm };
}

function checkPairId(pairId: string): string {
  if (typeof pairId !== 'string' || !PAIR_ID_RE.test(pairId)) {
    throw localError('INVALID_INPUT', 'A pair id is bp_ followed by 24 hexadecimal characters.');
  }
  return pairId;
}

function sameBot(a: BotRef, b: BotRef): boolean {
  return a.computerId === b.computerId && a.botId === b.botId && realmOf(a) === realmOf(b);
}

/**
 * Two strings equal in full, compared without stopping at the first difference (every position is read, and a length
 * difference is folded in), so the time taken does not tell how much of a value matched.
 */
function sameText(a: string, b: string): boolean {
  const n = Math.max(a.length, b.length);
  let diff = a.length ^ b.length;
  for (let i = 0; i < n; i++) diff |= (a.charCodeAt(i) | 0) ^ (b.charCodeAt(i) | 0);
  return diff === 0;
}

// ─── Errors ─────────────────────────────────────────────────────────────────────────────────────────────────────

export type BotPeerErrorCode =
  | 'AGENT_UPDATE_NEEDED'
  | 'AGENT_UNREACHABLE'
  | 'MESSAGING_OFF'
  | 'MESSAGING_UNAVAILABLE'
  | 'BOT_NOT_FOUND'
  | 'BOT_CHANGED'
  | 'CONTACT_NOT_FOUND'
  | 'SAME_COMPUTER'
  | 'SAME_BOT'
  | 'PAIR_EXISTS'
  | 'PAIR_NOT_FOUND'
  | 'PAIR_STATE'
  | 'KEY_CHANGED'
  | 'IDENTITY_CHANGED'
  | 'OWNER_ONLY'
  | 'BOT_URL_UNUSABLE'
  | 'BOT_FROZEN'
  | 'COMPUTER_NOT_FOUND'
  | 'COMPUTER_UNUSABLE'
  | 'BEING_DELETED'
  | 'REALM_INVALID'
  | 'PEER_LIMIT'
  | 'LINK_LIMIT'
  | 'PAIR_THROTTLED'
  | 'ACK_MISMATCH'
  | 'PEER_CONFLICT'
  | 'FEATURE_OFF'
  | 'VERIFICATION_REQUIRED'
  | 'SIGN_IN_AGAIN'
  | 'RATE_LIMITED'
  | 'NOT_ALLOWED'
  | 'ACCOUNT_RESTRICTED'
  | 'EMAIL_NOT_VERIFIED'
  | 'BOT_BUSY'
  | 'UNSAFE_CLIENT'
  | 'INVALID_INPUT'
  | 'REQUEST_FAILED';

/** The fixed text of each code. A local check may use its own fixed sentence instead. */
export const BOT_PEER_ERROR_TEXT: Readonly<Record<BotPeerErrorCode, string>> = Object.freeze({
  AGENT_UPDATE_NEEDED: "This computer's agent needs an update before its Bots can message other Bots.",
  AGENT_UNREACHABLE: "This computer's agent did not answer. Check that the computer is running, then try again.",
  MESSAGING_OFF: 'Messaging is off for this Bot. Turn it on first (its conversation restarts).',
  MESSAGING_UNAVAILABLE: 'This Bot cannot use messaging.',
  BOT_NOT_FOUND: 'This Bot was not found on its computer.',
  BOT_CHANGED: 'This Bot was replaced since it was read. Read it again and retry.',
  CONTACT_NOT_FOUND: 'This Bot has no contact for this pair. Finish the pair to add it again.',
  SAME_COMPUTER: 'Both Bots are on the same computer. Pair Bots on two different computers.',
  SAME_BOT: 'A Bot cannot be paired with itself.',
  PAIR_EXISTS: 'These two Bots are already paired in this direction.',
  PAIR_NOT_FOUND: 'This pair was not found. It may have been removed.',
  PAIR_STATE: 'This pair cannot do that in its current state.',
  KEY_CHANGED: "Another setup run changed this pair's key at the same time. Finish the pair again.",
  IDENTITY_CHANGED: 'This Bot changed since you checked it. Please look at the fingerprints again before you continue.',
  OWNER_ONLY: 'Only the owner of both computers can pair their Bots.',
  BOT_URL_UNUSABLE: "A Bot URL of this pair cannot be used right now (it is turned off, on hold, detached, or points at another computer or Bot).",
  BOT_FROZEN: "The asking Bot's Bot URL is on hold, so this Bot cannot be paired right now. Contact support if you need help with it.",
  COMPUTER_NOT_FOUND: 'One of the computers was not found in your account (or in this realm). Check the computer and try again.',
  COMPUTER_UNUSABLE: 'One of the computers cannot take part right now (for example it is still being set up, has failed, or is being deleted). Try again once it runs normally.',
  BEING_DELETED: 'The account, a project or a server of this pair is being deleted, so the pair cannot be changed.',
  REALM_INVALID: "A Bot's realm cannot be used on its computer. Check the realm and try again.",
  PEER_LIMIT: 'The answering Bot can already be asked by as many Bots as it can hold (64). Delete one of its pairs first.',
  LINK_LIMIT: 'The answering Bot needs a Bot URL to receive questions, and no new Bot URL can be made for it right now.',
  PAIR_THROTTLED: 'You created many pairs in the last hour (deleted ones count too). Please try again later.',
  ACK_MISMATCH: "The agents' confirmations do not match this pair. Finish the pair to try again.",
  PEER_CONFLICT: 'This Bot already has another pair with the same Bot in this direction. Delete that pair first.',
  FEATURE_OFF: 'Bot-to-Bot messaging is not available yet. Try again later.',
  VERIFICATION_REQUIRED: 'This step needs a fresh two-factor code from your authenticator app.',
  SIGN_IN_AGAIN: 'Your sign-in is no longer valid (it expired, or your password, two-factor or sign-in changed). Sign in again, then retry.',
  RATE_LIMITED: 'Too many changes in a short time. Wait a minute and try again.',
  NOT_ALLOWED: 'This login or token is not allowed to manage Bot pairs.',
  ACCOUNT_RESTRICTED: 'This account cannot pair Bots at the moment. If you think this is a mistake, please contact support.',
  EMAIL_NOT_VERIFIED: 'Please confirm your email address first, then try again.',
  BOT_BUSY: "Another program on this Bot's computer is working with the Bot right now. Try again in a few seconds.",
  UNSAFE_CLIENT: 'This client runs request or response hooks that would see the peer key or the two-factor code. Use a client without middleware for this action.',
  INVALID_INPUT: 'Some of the values given are not valid.',
  REQUEST_FAILED: 'The request failed. Try again.',
});

/** Fixed texts of MESSAGING_UNAVAILABLE by reason. */
const UNAVAILABLE_TEXT: Readonly<Record<string, string>> = {
  no_computer_id: 'This Bot cannot use messaging: its agent does not run on a Hoody computer.',
  owner_unknown: "This Bot cannot use messaging yet: its agent does not know the computer's owner. Try again in a minute.",
  fusion: 'This Bot cannot use messaging: it runs as a fusion of models.',
  unsupported_build: "This Bot cannot use messaging: this computer's agent was built without it. Updating the agent brings it.",
  computer_mismatch: "This Bot's agent reports another computer than the one it was reached on.",
};

/**
 * Codes whose text depends on a reason, and the fixed text of each reason (`BotPeerError.reason`). A reason not listed
 * here is dropped and the code's own text is used.
 */
export const BOT_PEER_REASON_TEXT: Readonly<Partial<Record<BotPeerErrorCode, Readonly<Record<string, string>>>>> = Object.freeze({
  MESSAGING_UNAVAILABLE: UNAVAILABLE_TEXT,
  PEER_CONFLICT: {
    other_pair: 'This Bot already has another pair with the same Bot in this direction. Delete that pair first.',
    pair_mismatch: 'This Bot already holds a different contact under this pair. Delete the pair and create it again.',
    full: 'This Bot already holds as many pairs as it can. Delete one of its pairs first.',
    old_copy: 'This Bot still holds a contact from an earlier pair with the same Bot, which no longer exists. Remove that old copy, then finish the pair.',
  },
  NOT_ALLOWED: {
    bot_peers: "This token cannot manage Bot pairs: it needs the Bot pairs permission (resources.bot_peers). For a token limited to realms, use the realm's address.",
    bot_urls: "The answering Bot has no Bot URL yet, and allowing the pair makes one for it. That needs the Bot URLs permission (resources.bot_urls) too, which this token does not have. Give the token that permission, or create the answering Bot's Bot URL first, then try again.",
    agent: "This computer's agent refused the request. Check that you can reach this computer, then try again.",
    pair_or_link: "This token is missing a permission: Bot pairs (resources.bot_peers), and, when the answering Bot has no Bot URL yet, Bot URLs (resources.bot_urls) too. Give the token both, or create the answering Bot's Bot URL first, then try again. For a token limited to realms, use the realm's address.",
  },
  PAIR_STATE: {
    paused: 'This pair is paused. Resume it to turn it back on.',
  },
  REQUEST_FAILED: {
    key_held: "Hoody is holding this pair's key for the moment, so the Bots' contacts were not turned on yet. Wait a few minutes, then finish the pair.",
  },
  INVALID_INPUT: {
    asker_link: "The asking Bot's Bot URL is set up for another Bot or computer. Check the asking Bot's Bot URL (point it back at this Bot, or delete it), then try again.",
  },
  AGENT_UNREACHABLE: {
    restriction_unknown: "This computer's agent cannot tell yet which realms it may serve. Try again in a minute.",
  },
  BOT_URL_UNUSABLE: {
    answerer: "The answering Bot's Bot URL cannot be used right now (it is turned off, on hold, detached, or points at another computer or Bot).",
    bot_url_off: "The answering Bot's Bot URL is turned off, so it cannot take questions from other Bots either. Turn it on, then try again.",
    asker: "The asking Bot's own Bot URL is detached or points at another computer or Bot. Point it back at the asking Bot, or delete it, then try again.",
  },
  COMPUTER_UNUSABLE: {
    asker: "The asking Bot's computer cannot take part right now (for example it is still being set up, has failed, or is being deleted). Try again once it runs normally.",
    answerer: "The answering Bot's computer cannot take part right now (for example it is still being set up, has failed, is being deleted, or its server cannot hold a Bot URL). Try again once it runs normally.",
    server_on_hold: "The answering Bot's server is on hold or changing its plan. Try again once it is active.",
  },
  LINK_LIMIT: {
    server_full: "The answering Bot needs a Bot URL, and its server has no free Bot URL left. Delete a Bot URL on that server, or create one for the Bot first.",
    hourly: 'The answering Bot needs a Bot URL, and this account made many Bot URLs in the last hour. Please try again later.',
  },
  VERIFICATION_REQUIRED: {
    code_rejected: 'The two-factor code was not accepted. Get a fresh code from your authenticator app and try again.',
  },
  SIGN_IN_AGAIN: {
    credentials_rejected: 'Invalid username or password. Check your credentials and try again.',
  },
  RATE_LIMITED: {
    two_factor: 'Too many two-factor codes were not accepted. Wait a few minutes, then try again with a fresh code.',
  },
});

/** The text of a code with its reason. */
function textOf(code: BotPeerErrorCode, reason: string | undefined): string {
  const byReason = BOT_PEER_REASON_TEXT[code];
  return reason !== undefined && byReason !== undefined && Object.prototype.hasOwnProperty.call(byReason, reason) ? byReason[reason]! : BOT_PEER_ERROR_TEXT[code];
}

export class BotPeerError extends Error {
  declare readonly name: 'BotPeerError';
  readonly code: BotPeerErrorCode;
  /** HTTP status of the refusal (0 = no answer); absent for local checks. */
  readonly status?: number;
  /** The server's code when it is one this module knows (`BOT_PEER_STATE`, `peer_not_found`, …), else `other`. */
  readonly remoteCode?: string;
  /** Which side the refusal came from. */
  readonly where?: 'api' | 'asker' | 'answerer';
  /** The Bot it concerns, when one. */
  readonly bot?: BotRef;
  /**
   * Why, for the codes with more than one cause (each value has its own fixed text, `BOT_PEER_REASON_TEXT`):
   * MESSAGING_UNAVAILABLE `no_computer_id` | `owner_unknown` | `fusion` | `unsupported_build` | `computer_mismatch` (local);
   * PEER_CONFLICT `other_pair` | `pair_mismatch` | `full`; NOT_ALLOWED `bot_peers` | `bot_urls` | `agent`;
   * BOT_URL_UNUSABLE `bot_url_off` (the answering Bot's link is turned off); BOT_URL_UNUSABLE and COMPUTER_UNUSABLE
   * `asker` | `answerer` (COMPUTER_UNUSABLE also `server_on_hold`), when the
   * answer says which; LINK_LIMIT `server_full` | `hourly`; RATE_LIMITED `two_factor`;
   * VERIFICATION_REQUIRED `code_missing` | `code_rejected`; SIGN_IN_AGAIN `credentials_rejected`.
   */
  readonly reason?: string;
  /** The request may have taken effect (no answer, a gateway error, or an answer that could not be read). */
  readonly effectUnknown?: true;

  constructor(code: BotPeerErrorCode, message: string, extra: {
    status?: number; remoteCode?: string; where?: 'api' | 'asker' | 'answerer'; bot?: BotRef; reason?: string; effectUnknown?: boolean;
  } = {}) {
    super(message);
    Object.defineProperty(this, 'name', { value: 'BotPeerError', enumerable: false, configurable: true, writable: false });
    this.code = code;
    if (extra.status !== undefined) this.status = extra.status;
    if (extra.remoteCode !== undefined) this.remoteCode = extra.remoteCode;
    if (extra.where !== undefined) this.where = extra.where;
    if (extra.bot !== undefined) this.bot = { computerId: extra.bot.computerId, botId: extra.bot.botId, realm: realmOf(extra.bot) };
    if (extra.reason !== undefined) this.reason = extra.reason;
    if (extra.effectUnknown === true) this.effectUnknown = true;
  }
}

export function isBotPeerError(e: unknown): e is BotPeerError {
  return e instanceof BotPeerError;
}

function localError(code: BotPeerErrorCode, message?: string, extra: ConstructorParameters<typeof BotPeerError>[2] = {}): BotPeerError {
  return new BotPeerError(code, message ?? BOT_PEER_ERROR_TEXT[code], extra);
}

function unsafeClient(): BotPeerError {
  return localError('UNSAFE_CLIENT');
}

/** Errors made when a computer's agent could not be looked up: nothing was sent to that agent. */
const LOOKUP_ERRORS = new WeakSet<BotPeerError>();

/**
 * hoody-api codes: every code the eight `/api/v1/bot-peers` operations publish (x-error-codes), plus the sign-in
 * guard's CREDENTIALS_CHANGED. tests/unit/bot-peers-types.test.ts checks the published list against this table.
 */
export const BOT_PEER_API_CODES: Readonly<Record<string, BotPeerErrorCode>> = Object.freeze({
  BOT_PEERS_DISABLED: 'FEATURE_OFF',
  BOTS_DISABLED: 'FEATURE_OFF',
  BOT_PEER_NOT_FOUND: 'PAIR_NOT_FOUND',
  BOT_PEER_OWNER_ONLY: 'OWNER_ONLY',
  BOT_PEER_SAME_COMPUTER: 'SAME_COMPUTER',
  BOT_PEER_EXISTS: 'PAIR_EXISTS',
  BOT_PEER_STATE: 'PAIR_STATE',
  BOT_PEER_ACK_MISMATCH: 'ACK_MISMATCH',
  BOT_PEER_BOT_URL_UNUSABLE: 'BOT_URL_UNUSABLE',
  BOT_PEER_COMPUTER_UNUSABLE: 'COMPUTER_UNUSABLE',
  BOT_URL_FROZEN: 'BOT_FROZEN',
  SUBSERVER_DORMANT: 'COMPUTER_UNUSABLE',
  ACCOUNT_DELETION_IN_PROGRESS: 'BEING_DELETED',
  PROJECT_DELETION_IN_PROGRESS: 'BEING_DELETED',
  SERVER_DELETION_IN_PROGRESS: 'BEING_DELETED',
  COMPUTER_NOT_FOUND: 'COMPUTER_NOT_FOUND',
  BOT_REALM_INVALID: 'REALM_INVALID',
  BOT_PEER_LIMIT: 'PEER_LIMIT',
  SERVER_BOT_URL_LIMIT: 'LINK_LIMIT',
  BOT_LABEL_THROTTLED: 'LINK_LIMIT',
  BOT_LABEL_GENERATION_FAILED: 'REQUEST_FAILED',
  BOT_PEER_THROTTLED: 'PAIR_THROTTLED',
  BOT_FIELD_INVALID: 'INVALID_INPUT',
  INVALID_CURSOR: 'INVALID_INPUT',
  RATE_LIMIT_EXCEEDED: 'RATE_LIMITED',
  WRITE_SLOWDOWN: 'RATE_LIMITED',
  TWOFACTOR_RATE_LIMIT: 'RATE_LIMITED',
  OTP_REQUIRED: 'VERIFICATION_REQUIRED',
  INVALID_OTP_CODE: 'VERIFICATION_REQUIRED',
  INSUFFICIENT_PERMISSIONS: 'NOT_ALLOWED',
  ACCOUNT_BANNED: 'ACCOUNT_RESTRICTED',
  EMAIL_NOT_VERIFIED: 'EMAIL_NOT_VERIFIED',
  MISSING_TOKEN: 'SIGN_IN_AGAIN',
  INVALID_TOKEN: 'SIGN_IN_AGAIN',
  TOKEN_EXPIRED: 'SIGN_IN_AGAIN',
  INVALID_CREDENTIALS: 'SIGN_IN_AGAIN',
  AUTH_TOKEN_LINEAGE_REVOKED: 'SIGN_IN_AGAIN',
  CREDENTIALS_CHANGED: 'SIGN_IN_AGAIN',
});

/**
 * Agent codes: every code the seven messaging and contact operations publish (x-error-codes). store_failed,
 * internal_error, service_unavailable and restriction_unknown are kept as `remoteCode` and read by their status.
 */
export const BOT_PEER_AGENT_CODES: Readonly<Record<string, BotPeerErrorCode>> = Object.freeze({
  not_found: 'BOT_NOT_FOUND',
  bot_changed: 'BOT_CHANGED',
  bad_request: 'INVALID_INPUT',
  payload_too_large: 'INVALID_INPUT',
  realm_scope_unsupported: 'REALM_INVALID',
  invalid_realm: 'REALM_INVALID',
  realm_blocked: 'REALM_INVALID',
  forbidden: 'NOT_ALLOWED',
  rate_limited: 'RATE_LIMITED',
  bot_owned_elsewhere: 'BOT_BUSY',
  peer_not_found: 'CONTACT_NOT_FOUND',
  peer_conflict: 'PEER_CONFLICT',
  messaging_disabled: 'MESSAGING_OFF',
  messaging_unavailable: 'MESSAGING_UNAVAILABLE',
});

/** Codes kept as `remoteCode` without a mapping of their own (the status decides). */
export const BOT_PEER_STATUS_CODES: ReadonlySet<string> = new Set(['store_failed', 'internal_error', 'service_unavailable', 'restriction_unknown']);

const API_CODES = BOT_PEER_API_CODES;
const AGENT_CODES = BOT_PEER_AGENT_CODES;
const OTHER_KNOWN_CODES = BOT_PEER_STATUS_CODES;

/** The unusable codes kept from a contact (anything else reads as `other`). */
const UNUSABLE_CODES: ReadonlySet<string> = new Set<AgentBotPeerUnusableCode>(['key_invalid', 'key_disabled', 'ip_not_allowed', 'bot_not_found', 'forbidden']);

function readStatus(e: unknown): number | undefined {
  try {
    const st = (e as { status?: unknown } | null)?.status;
    return typeof st === 'number' && Number.isInteger(st) && st >= 0 && st <= 599 ? st : undefined;
  } catch {
    return undefined;
  }
}

/** The server's code, only when this module knows it (an allowlist: nothing a server makes up is kept). */
function readCode(e: unknown, side: 'api' | 'agent'): string | undefined {
  let c: unknown;
  try {
    c = (e as { code?: unknown } | null)?.code;
  } catch {
    return undefined;
  }
  if (typeof c !== 'string' || c === '') return undefined;
  const table = side === 'api' ? API_CODES : AGENT_CODES;
  if (Object.prototype.hasOwnProperty.call(table, c) || OTHER_KNOWN_CODES.has(c)) return c;
  return 'other';
}

/** An agent's `details.reason` (read only; kept only when the code's reason table names it). */
function readReason(e: unknown): string | undefined {
  try {
    const o = e as { details?: { reason?: unknown }; response?: { details?: { reason?: unknown } } } | null;
    const r = o?.details?.reason ?? o?.response?.details?.reason;
    return typeof r === 'string' ? r : undefined;
  } catch {
    return undefined;
  }
}

/** hoody-api's `data.reason` (or a `details.reason`), when the answer carries one. */
function readDataReason(e: unknown): string | undefined {
  try {
    const o = e as { data?: { reason?: unknown }; response?: { data?: { reason?: unknown } } } | null;
    const r = o?.response?.data?.reason ?? o?.data?.reason;
    return typeof r === 'string' ? r : readReason(e);
  } catch {
    return undefined;
  }
}

/** hoody-api's `data.field`, when the answer carries one. */
function readField(e: unknown): string | undefined {
  try {
    const o = e as { data?: { field?: unknown }; details?: { field?: unknown }; response?: { data?: { field?: unknown } } } | null;
    const f = o?.response?.data?.field ?? o?.data?.field ?? o?.details?.field;
    return typeof f === 'string' ? f : undefined;
  } catch {
    return undefined;
  }
}

/** Which Bot of the pair hoody-api's `data.field` names (`asker.…` / `answerer.…`), when the answer says. */
function readSide(e: unknown): 'asker' | 'answerer' | undefined {
  const f = readField(e);
  if (f === undefined) return undefined;
  return f.startsWith('asker.') ? 'asker' : f.startsWith('answerer.') ? 'answerer' : undefined;
}

/** The reason a refusal carries, for the codes with more than one cause. */
function reasonOf(code: BotPeerErrorCode, remoteCode: string | undefined, e: unknown, side: 'api' | 'agent'): string | undefined {
  switch (code) {
    case 'MESSAGING_UNAVAILABLE':
    case 'PEER_CONFLICT':
      return readReason(e);
    case 'SIGN_IN_AGAIN':
      return loginRefused(e) ? 'credentials_rejected' : undefined;
    case 'VERIFICATION_REQUIRED':
      return remoteCode === 'INVALID_OTP_CODE' ? 'code_rejected' : 'code_missing';
    case 'NOT_ALLOWED':
      return side === 'agent' ? 'agent' : remoteCode === 'INSUFFICIENT_PERMISSIONS' ? 'bot_peers' : undefined;
    case 'BOT_URL_UNUSABLE':
      // hoody-api names a link the owner turned off (data.reason `bot_url_off`); otherwise which side's link it is.
      return readDataReason(e) === 'bot_url_off' ? 'bot_url_off' : readSide(e);
    case 'COMPUTER_UNUSABLE':
      return remoteCode === 'SUBSERVER_DORMANT' ? 'server_on_hold' : readSide(e);
    case 'LINK_LIMIT':
      return remoteCode === 'BOT_LABEL_THROTTLED' ? 'hourly' : 'server_full';
    case 'RATE_LIMITED':
      return remoteCode === 'TWOFACTOR_RATE_LIMIT' ? 'two_factor' : undefined;
    case 'INVALID_INPUT':
      // The asking Bot's uid belongs to a Bot URL of another Bot or computer (create).
      return remoteCode === 'BOT_FIELD_INVALID' && readField(e) === 'asker.bot_uid' ? 'asker_link' : undefined;
    case 'AGENT_UNREACHABLE':
      return remoteCode === 'restriction_unknown' ? 'restriction_unknown' : undefined;
    default:
      return undefined;
  }
}

function isAbort(e: unknown, signal: AbortSignal | undefined): boolean {
  if (signal?.aborted) return true;
  try {
    return (e as { name?: unknown } | null)?.name === 'AbortError';
  } catch {
    return false;
  }
}

function abortError(signal: AbortSignal | undefined): Error {
  const reason: unknown = signal?.reason;
  if (reason instanceof Error && reason.name === 'AbortError') return reason;
  const e = new Error('The operation was aborted.');
  e.name = 'AbortError';
  return e;
}

function removalAbort(signal: AbortSignal | undefined, cause: unknown, receipt: BotPeerCleanupReceipt): Error {
  const error = new Error('The operation was aborted.', { cause: signal?.aborted ? signal.reason : cause });
  error.name = 'AbortError';
  return Object.assign(error, { removed: true, receipt });
}

function loginRefused(source: unknown): boolean {
  return isRecord(source) && typeof source.url === 'string' && /\/auth\/login\b/.test(source.url);
}

/** Keep only the routing and renewal facts needed to describe a refused account token. */
function keepAccountAuth(error: BotPeerError, source: unknown): BotPeerError {
  if (error.code !== 'SIGN_IN_AGAIN' || error.status !== 401 || error.reason === 'credentials_rejected' || !isRecord(source) || !isRecord(source.httpAuth)) return error;
  const { tokenSource, renewalUnanswered } = source.httpAuth;
  const facts: { tokenSource?: { source: 'flag' | 'env'; envName?: string }; renewalUnanswered: boolean } = {
    renewalUnanswered: renewalUnanswered === true,
  };
  if (isRecord(tokenSource)) {
    if (tokenSource.source === 'flag') facts.tokenSource = { source: 'flag' };
    else if (tokenSource.source === 'env' && typeof tokenSource.envName === 'string' && /^[A-Z_][A-Z0-9_]*$/.test(tokenSource.envName)) {
      facts.tokenSource = { source: 'env', envName: tokenSource.envName };
    }
  }
  return Object.defineProperty(error, 'httpAuth', { value: facts });
}

/**
 * A refusal as a BotPeerError: the code from a fixed table, the fixed text of that code, the status and an allowlisted
 * server code. An account 401 can keep safe token source and renewal facts. The original message, request and cause
 * are discarded. No answer, or a server
 * or gateway error without a known code, is `effectUnknown`: the request may have run.
 */
function fromRemote(e: unknown, where: 'api' | 'asker' | 'answerer', bot?: BotRef): BotPeerError {
  const status = readStatus(e);
  const side = where === 'api' ? 'api' : 'agent';
  const remoteCode = readCode(e, side);
  const table = side === 'api' ? API_CODES : AGENT_CODES;
  let mapped = remoteCode !== undefined && remoteCode !== 'other' ? table[remoteCode] : undefined;
  // An agent's contact activation that found a newer key than the one this run installed (expect_key_id).
  if (mapped === 'PEER_CONFLICT' && side === 'agent' && readReason(e) === 'key_changed') mapped = 'KEY_CHANGED';
  const code: BotPeerErrorCode = mapped ?? byStatus(status, side);
  let reason = reasonOf(code, remoteCode, e, side);
  // A reason without a text of its own is not kept (nothing a server makes up is passed on).
  if (reason !== undefined && code !== 'VERIFICATION_REQUIRED' && !Object.prototype.hasOwnProperty.call(BOT_PEER_REASON_TEXT[code] ?? {}, reason)) reason = undefined;
  const unknownEffect = mapped === undefined && (status === undefined || status === 0 || status >= 500)
    && !(isRecord(e) && e.notSent === true);
  const text = textOf(code, reason);
  const error = new BotPeerError(code, text, {
    status: status ?? 0,
    ...(remoteCode !== undefined ? { remoteCode } : {}),
    where,
    ...(bot !== undefined ? { bot } : {}),
    ...(reason !== undefined ? { reason } : {}),
    ...(unknownEffect ? { effectUnknown: true } : {}),
  });
  return where === 'api' ? keepAccountAuth(error, e) : error;
}

function byStatus(status: number | undefined, side: 'api' | 'agent'): BotPeerErrorCode {
  if (status === undefined || status === 0 || status === 502 || status === 503 || status === 504) {
    return side === 'agent' ? 'AGENT_UNREACHABLE' : 'REQUEST_FAILED';
  }
  if (status === 401) return side === 'agent' ? 'NOT_ALLOWED' : 'SIGN_IN_AGAIN';
  if (status === 403) return 'NOT_ALLOWED';
  if (status === 429) return 'RATE_LIMITED';
  if (status === 400 || status === 413 || status === 422) return 'INVALID_INPUT';
  if (status === 404) return side === 'agent' ? 'BOT_NOT_FOUND' : 'PAIR_NOT_FOUND';
  return 'REQUEST_FAILED';
}

// ─── Readers: every answer is checked and projected onto its declared fields ────────────────────────────────────

function isRecord(v: unknown): v is Record<string, unknown> {
  return v !== null && typeof v === 'object' && !Array.isArray(v);
}

function str(v: unknown): string | undefined {
  return typeof v === 'string' ? v : undefined;
}

function strOrNull(v: unknown): string | null {
  return typeof v === 'string' ? v : null;
}

function int(v: unknown): number | undefined {
  return typeof v === 'number' && Number.isSafeInteger(v) ? v : undefined;
}

function oneOf<T extends string>(v: unknown, allowed: readonly T[]): T | undefined {
  return typeof v === 'string' && (allowed as readonly string[]).includes(v) ? v as T : undefined;
}

/** An answer that came (2xx) but cannot be read: the write may have run. */
function malformed(where: 'api' | 'asker' | 'answerer', bot?: BotRef): BotPeerError {
  return new BotPeerError('REQUEST_FAILED', 'The answer could not be read. Try again.', { where, ...(bot !== undefined ? { bot } : {}), effectUnknown: true });
}

const DETACH_REASONS: readonly BotDetachReason[] = ['computer_deleted', 'computer_archived', 'server_expired', 'server_released', 'pool_access_revoked', 'server_access_lost'];
/** Every `paused_reason` hoody-api gives; anything else reads as null. */
export const BOT_PEER_PAUSED_REASONS: readonly BotPeerPausedReason[] = Object.freeze(['owner', ...DETACH_REASONS, 'realm_removed', 'account_banned'] as BotPeerPausedReason[]);
/** Every `remove_reason` hoody-api gives; anything else reads as null. */
export const BOT_PEER_REMOVE_REASONS: readonly BotPeerRemoveReason[] = Object.freeze(['owner', 'computer_deleted', 'bot_url_removed', 'bot_url_moved', 'panic', 'revoke_all', 'project_deleted', 'user_deleted', 'server_deleted'] as BotPeerRemoveReason[]);
const PAUSED_REASONS = BOT_PEER_PAUSED_REASONS;
const REMOVE_REASONS = BOT_PEER_REMOVE_REASONS;

function projectSide(v: unknown): BotPeerSide | undefined {
  if (!isRecord(v)) return undefined;
  const computerId = str(v.computer_id);
  const realm = str(v.realm);
  const botId = str(v.bot_id);
  const botUid = str(v.bot_uid);
  const fp = str(v.fingerprint);
  if (computerId === undefined || !COMPUTER_ID_RE.test(computerId) || realm === undefined || !REALM_RE.test(realm)
    || botId === undefined || !BOT_ID_RE.test(botId) || botUid === undefined || !BOT_UID_RE.test(botUid)
    || fp === undefined || !FINGERPRINT_RE.test(fp)) return undefined;
  return { computer_id: computerId, realm, bot_id: botId, bot_uid: botUid, fingerprint: fp };
}

/** A pair, copied field by field (nothing the server adds is passed on). undefined when it cannot be read. */
function projectPair(v: unknown): BotPeerPair | undefined {
  if (!isRecord(v) || typeof v.id !== 'string' || !PAIR_ID_RE.test(v.id)) return undefined;
  const state = oneOf(v.state, ['pending', 'active', 'paused', 'removed'] as const);
  const asker = projectSide(v.asker);
  const answererBase = projectSide(v.answerer);
  if (state === undefined || asker === undefined || answererBase === undefined || !isRecord(v.answerer)) return undefined;
  const a = v.answerer;
  const botUrlId = str(a.bot_url_id);
  if (botUrlId === undefined || !BOT_URL_ID_RE.test(botUrlId)) return undefined;
  const url = str(a.url);
  const answerer: BotPeerAnswererSide = {
    ...answererBase, bot_url_id: botUrlId, label: strOrNull(a.label),
    url: url !== undefined && /^https:\/\/[^/\s?#]+\/?$/.test(url) ? url : null,
    visitors_enabled: typeof a.visitors_enabled === 'boolean' ? a.visitors_enabled : null,
  };
  let peerKey: BotPeerKeyInfo | null = null;
  if (isRecord(v.peer_key)) {
    const id = str(v.peer_key.id);
    const published = oneOf(v.peer_key.published, ['no', 'enabled', 'disabled'] as const);
    const prefix = str(v.peer_key.prefix);
    if (id === undefined || !KEY_ID_RE.test(id) || published === undefined) return undefined;
    // A prefix that is the whole secret is never passed on.
    peerKey = { id, prefix: prefix !== undefined && prefix.length <= 16 ? prefix : '', published };
  } else if (v.peer_key !== null && v.peer_key !== undefined) {
    return undefined;
  }
  return {
    id: v.id, state, paused_reason: oneOf(v.paused_reason, PAUSED_REASONS) ?? null,
    asker, answerer, peer_key: peerKey,
    confirmed_at: strOrNull(v.confirmed_at), activated_at: strOrNull(v.activated_at), removed_at: strOrNull(v.removed_at),
    remove_reason: oneOf(v.remove_reason, REMOVE_REASONS) ?? null,
    created_at: str(v.created_at) ?? '', updated_at: str(v.updated_at) ?? '',
  };
}

function projectPropagation(v: unknown): BotPeerPropagation | null {
  if (!isRecord(v)) return null;
  const out: BotPeerPropagation = {};
  if (typeof v.committed === 'boolean') out.committed = v.committed;
  if (typeof v.complete === 'boolean') out.complete = v.complete;
  const state = oneOf(v.state, ['applied', 'pending', 'failed', 'unknown', 'superseded'] as const);
  if (state !== undefined) out.state = state;
  const action = oneOf(v.action, ['upsert', 'delete', 'unknown'] as const);
  if (action !== undefined) out.action = action;
  for (const k of ['generation', 'succeeded_count', 'failed_count', 'pending_count', 'target_count'] as const) {
    const n = int(v[k]);
    if (n !== undefined) out[k] = n;
  }
  if (Array.isArray(v.deny_targets)) {
    const targets: BotPeerDenyTarget[] = [];
    for (const t of v.deny_targets) {
      const tState = isRecord(t) ? oneOf(t.state, ['applied', 'pending', 'failed'] as const) : undefined;
      if (!isRecord(t) || tState === undefined) continue;
      targets.push({ server: strOrNull(t.server), server_id: strOrNull(t.server_id), state: tState, blocking: t.blocking === true });
    }
    out.deny_targets = targets;
  }
  return out;
}

/** Where a change stands on the hosts, in one word: applied on every host, still going, failed somewhere, or not known. */
export type BotPeerHostsState = 'applied' | 'pending' | 'failed' | 'unknown';

function hostsOf(p: BotPeerPropagation | null): BotPeerHostsState {
  switch (p?.state) {
    case 'applied': return 'applied';
    case 'failed': return 'failed';
    case 'pending':
    case 'superseded': return 'pending';
    default: return 'unknown';
  }
}

const UNAVAILABLE_REASONS: readonly AgentBotMessagingUnavailable[] = ['no_computer_id', 'owner_unknown', 'fusion', 'unsupported_build'];

function asMessaging(v: unknown): AgentBotMessaging | undefined {
  if (!isRecord(v) || typeof v.enabled !== 'boolean') return undefined;
  let keys: AgentBotMessaging['keys'] = null;
  if (isRecord(v.keys)) {
    const kem = str(v.keys.kem_public);
    const sig = str(v.keys.sig_public);
    const fp = str(v.keys.fingerprint);
    if (kem !== undefined && sig !== undefined && fp !== undefined && FINGERPRINT_RE.test(fp)) keys = { kem_public: kem, sig_public: sig, fingerprint: fp };
  }
  // An unavailable reason this module does not know still means "cannot use messaging": it is kept as unsupported_build
  // (the agent knows something this helper does not: an update of either side brings the words).
  const unavailable = v.unavailable === null || v.unavailable === undefined ? null : oneOf(v.unavailable, UNAVAILABLE_REASONS) ?? 'unsupported_build';
  const computerId = str(v.computer_id);
  return {
    enabled: v.enabled, active: v.active === true, bot_uid: str(v.bot_uid) ?? '', computer_id: computerId !== undefined && computerId !== '' ? computerId : null,
    keys, peers: int(v.peers) ?? 0, unavailable,
  };
}

function asMessagingSet(v: unknown): AgentBotMessagingSet | undefined {
  const m = asMessaging(v);
  if (m === undefined || !isRecord(v)) return undefined;
  const applies = oneOf(v.messaging_applies, ['after_reset', 'next_session', 'now'] as const);
  if (applies === undefined) return undefined;
  return { ...m, messaging_applies: applies };
}

interface AckExpect {
  pairId: string;
  direction: 'ask' | 'answer';
  botUid: string;
  keyId: string;
  /** The acknowledging Bot's fingerprint and its peer's, as the pair records them. */
  ownFingerprint: string;
  peerFingerprint: string;
}

/**
 * The acknowledgement in a contact write's answer, exactly as returned (activation sends it on unchanged). A missing or
 * malformed field is `malformed`; a key id other than the one this run installed is `key` (another run changed it).
 */
function readAck(v: unknown, want: AckExpect): BotPeerAck | 'malformed' | 'key' | 'identity' {
  if (!isRecord(v) || !isRecord(v.ack)) return 'malformed';
  const a = v.ack;
  const direction = oneOf(a.direction, ['ask', 'answer'] as const);
  const pairId = str(a.pair_id);
  const botUid = str(a.bot_uid);
  const own = str(a.own_fingerprint);
  const peer = str(a.peer_fingerprint);
  const keyId = str(a.key_id);
  if (direction === undefined || direction !== want.direction || pairId !== want.pairId || botUid === undefined || botUid !== want.botUid
    || own === undefined || !FINGERPRINT_RE.test(own) || peer === undefined || !FINGERPRINT_RE.test(peer)
    || keyId === undefined || !KEY_ID_RE.test(keyId)) return 'malformed';
  if (keyId !== want.keyId) return 'key';
  // The Bot that wrote the contact holds other keys than the pair records: not the Bot that was checked.
  if (!sameText(own, want.ownFingerprint) || !sameText(peer, want.peerFingerprint)) return 'identity';
  return { pair_id: pairId, direction, bot_uid: botUid, own_fingerprint: own, peer_fingerprint: peer, key_id: keyId };
}

/** The key id an agent's contact answer carries (`link.key_id`), or undefined. */
function contactKeyId(v: unknown): string | undefined {
  if (!isRecord(v) || !isRecord(v.link)) return undefined;
  const k = str(v.link.key_id);
  return k !== undefined && KEY_ID_RE.test(k) ? k : undefined;
}

/** The name a contact carries: the Bot's own name cut to 64 characters (the agent cleans it); its id when empty. */
function contactName(name: string | undefined, botId: string): string {
  const chars = Array.from((name ?? '').trim());
  const cut = chars.length > 64 ? chars.slice(0, 64).join('').trimEnd() : chars.join('');
  return cut === '' ? botId : cut;
}

// ─── Calls ──────────────────────────────────────────────────────────────────────────────────────────────────────

export interface BotPeerCallOptions {
  signal?: AbortSignal;
}

const enc = encodeURIComponent;

function botPath(bot: Required<BotRef>, rest = ''): string {
  return `/api/v1/agent/bots/${enc(bot.botId)}${rest}`;
}

/** Thrown by a call whose own deadline (not the caller's signal) ran out. */
class DeadlineHit {}

/** A signal that fires after `ms`, or with `parent`. `clear()` stops the timer. */
function timedSignal(ms: number, parent: AbortSignal | undefined): { signal: AbortSignal; fired: () => boolean; clear: () => void; abort: () => void } {
  const ctl = new AbortController();
  let fired = false;
  const timer = setTimeout(() => {
    fired = true;
    ctl.abort();
  }, Math.max(0, ms));
  const onParent = (): void => ctl.abort();
  if (parent?.aborted) ctl.abort();
  else parent?.addEventListener('abort', onParent, { once: true });
  return {
    signal: ctl.signal,
    fired: () => fired,
    abort: () => ctl.abort(),
    clear: () => {
      clearTimeout(timer);
      parent?.removeEventListener('abort', onParent);
    },
  };
}

/** `p`, or DeadlineHit as soon as `deadline` fires (what `p` settles to later is dropped). */
function raceDeadline<T>(p: Promise<T>, deadline: AbortSignal): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const onAbort = (): void => {
      p.catch(() => undefined);
      reject(new DeadlineHit());
    };
    if (deadline.aborted) {
      onAbort();
      return;
    }
    deadline.addEventListener('abort', onAbort, { once: true });
    p.then(
      (v) => {
        deadline.removeEventListener('abort', onAbort);
        resolve(v);
      },
      (e: unknown) => {
        deadline.removeEventListener('abort', onAbort);
        reject(e);
      },
    );
  });
}

/** Milliseconds on a monotonic clock: deadlines a wall-clock step cannot move. */
const monoNow = (): number => performance.now();

/** The calls one operation makes, with the agents it reached kept for the operation's length. */
class Calls {
  private readonly agents = new Map<string, Promise<BotPeerHttp>>();
  private readonly caps = new Map<string, Promise<boolean>>();
  readonly clock: BotPeerClock;

  constructor(private readonly t: BotPeerTransport, readonly signal: AbortSignal | undefined) {
    if (t === null || typeof t !== 'object' || typeof t.agent !== 'function' || typeof t.api?.request !== 'function') {
      throw localError('INVALID_INPUT', 'A Bot pairing transport (api and agent) is required.');
    }
    const k = t.clock;
    this.clock = k !== undefined && k !== null && typeof k.now === 'function' && typeof k.sleep === 'function' ? k : SYSTEM_CLOCK;
  }

  private checkAbort(): void {
    if (this.signal?.aborted) throw abortError(this.signal);
  }

  answererLinkOff(pair: BotPeerPair): Promise<boolean> {
    return readBotPeerAnswererLinkOff(this.t.api, pair, this.signal);
  }

  /**
   * The computer's agent transport. A 401 during the account lookup needs account sign-in recovery.
   * A 403 means the lookup was forbidden. Neither is an answer from the agent.
   */
  private agentOf(computerId: string, where: 'asker' | 'answerer'): Promise<BotPeerHttp> {
    let p = this.agents.get(computerId);
    if (p === undefined) {
      p = Promise.resolve().then(() => this.t.agent(computerId)).catch((e: unknown) => {
        if (isAbort(e, this.signal)) throw abortError(this.signal);
        if (e instanceof Error && e.name === 'ValidationError' && 'field' in e && e.field === '_realm') {
          throw localError('INVALID_INPUT');
        }
        const st = readStatus(e);
        const reason = st === 401 && loginRefused(e) ? 'credentials_rejected' : undefined;
        const err = st === 401
          ? keepAccountAuth(localError('SIGN_IN_AGAIN', textOf('SIGN_IN_AGAIN', reason), { where: 'api', status: st, ...(reason ? { reason } : {}) }), e)
          : localError(st === 403 ? 'NOT_ALLOWED' : 'AGENT_UNREACHABLE', undefined, { where, ...(st !== undefined ? { status: st } : {}) });
        LOOKUP_ERRORS.add(err);
        throw err;
      });
      p.catch(() => undefined);
      this.agents.set(computerId, p);
    }
    return p;
  }

  async api(call: Omit<BotPeerHttpCall, 'signal'>, deadline?: AbortSignal): Promise<{ data: unknown; propagation?: unknown }> {
    this.checkAbort();
    const signal = deadline ?? this.signal;
    try {
      const sent = this.t.api.request({ ...call, ...(signal !== undefined ? { signal } : {}) });
      // A deadline ends the wait whether or not the transport honours the abort; a late answer is dropped.
      const r = await (deadline !== undefined ? raceDeadline(sent, deadline) : sent);
      return isRecord(r) ? r as { data: unknown; propagation?: unknown } : { data: undefined };
    } catch (e) {
      if (this.signal?.aborted) throw abortError(this.signal);
      if (deadline?.aborted) throw new DeadlineHit();
      if (isAbort(e, undefined)) throw abortError(this.signal);
      if (e instanceof BotPeerError) throw e;
      throw fromRemote(e, 'api');
    }
  }

  async agent(bot: Required<BotRef>, where: 'asker' | 'answerer', call: Omit<BotPeerHttpCall, 'signal' | 'headers'>, signal = this.signal): Promise<unknown> {
    this.checkAbort();
    try {
      const http = await this.agentOf(bot.computerId, where);
      if (signal?.aborted) throw abortError(signal);
      const r = await http.request({ ...call, headers: { 'X-Hoody-Realm': bot.realm }, ...(signal !== undefined ? { signal } : {}) });
      return isRecord(r) ? r.data : undefined;
    } catch (e) {
      if (isAbort(e, this.signal)) throw abortError(this.signal);
      if (e instanceof BotPeerError) throw e;
      throw fromRemote(e, where, bot);
    }
  }

  /** True when the computer's agent lists bot_messaging, supported and available. */
  supported(computerId: string, where: 'asker' | 'answerer'): Promise<boolean> {
    let p = this.caps.get(computerId);
    if (p === undefined) {
      p = (async () => {
        this.checkAbort();
        let data: unknown;
        const http = await this.agentOf(computerId, where);
        try {
          data = (await http.request({ method: 'GET', path: '/api/v1/agent/version', fresh: true, ...(this.signal !== undefined ? { signal: this.signal } : {}) }))?.data;
        } catch (e) {
          if (isAbort(e, this.signal)) throw abortError(this.signal);
          // An agent from before /version: no capability.
          if (readStatus(e) === 404) return false;
          const err = fromRemote(e, where);
          throw err.code === 'BOT_NOT_FOUND' ? localError('AGENT_UPDATE_NEEDED', undefined, { where }) : err;
        }
        const caps = isRecord(data) && Array.isArray(data.capabilities) ? data.capabilities : [];
        return caps.some((c) => isRecord(c) && c.name === BOT_MESSAGING_CAPABILITY && c.supported === true && c.available === true);
      })();
      p.catch(() => undefined);
      this.caps.set(computerId, p);
    }
    return p;
  }

  async requireSupported(bot: Required<BotRef>, where: 'asker' | 'answerer'): Promise<void> {
    if (!(await this.supported(bot.computerId, where))) throw localError('AGENT_UPDATE_NEEDED', undefined, { where, bot });
  }
}

/** A Bot as its agent reports it now. */
interface BotNow {
  ref: Required<BotRef>;
  uid: string;
  name: string;
  messaging: AgentBotMessaging;
  sessionId: string | undefined;
}

async function readBot(c: Calls, bot: Required<BotRef>, where: 'asker' | 'answerer', signal?: AbortSignal): Promise<{ uid: string; name: string; sessionId: string | undefined }> {
  const data = await c.agent(bot, where, { method: 'GET', path: botPath(bot), fresh: true }, signal);
  if (!isRecord(data) || typeof data.uid !== 'string' || data.uid === '') throw malformed(where, bot);
  return { uid: data.uid, name: str(data.name) ?? '', sessionId: str(data.session_id) };
}

async function readMessaging(c: Calls, bot: Required<BotRef>, where: 'asker' | 'answerer', signal?: AbortSignal): Promise<AgentBotMessaging> {
  const m = asMessaging(await c.agent(bot, where, { method: 'GET', path: botPath(bot, '/messaging'), fresh: true }, signal));
  if (m === undefined) throw malformed(where, bot);
  return m;
}

function computerMismatch(m: AgentBotMessaging, bot: Required<BotRef>): boolean {
  return m.computer_id !== null && m.computer_id.toLowerCase() !== bot.computerId;
}

/** Step 2 for one Bot: it exists, messaging is on and it has keys. */
async function botReady(c: Calls, bot: Required<BotRef>, where: 'asker' | 'answerer'): Promise<BotNow> {
  const { uid, name, sessionId } = await readBot(c, bot, where);
  const messaging = await readMessaging(c, bot, where);
  if (messaging.bot_uid !== '' && messaging.bot_uid !== uid) throw localError('BOT_CHANGED', undefined, { where, bot });
  if (computerMismatch(messaging, bot)) {
    throw localError('MESSAGING_UNAVAILABLE', UNAVAILABLE_TEXT.computer_mismatch, { where, bot, reason: 'computer_mismatch' });
  }
  if (messaging.unavailable !== null) {
    throw localError('MESSAGING_UNAVAILABLE', UNAVAILABLE_TEXT[messaging.unavailable], { where, bot, reason: messaging.unavailable });
  }
  if (!messaging.enabled || messaging.keys === null) throw localError('MESSAGING_OFF', undefined, { where, bot });
  return { ref: bot, uid, name, messaging, sessionId };
}

/** The next conversation can start with messaging when there is no running session. */
function sessionReady(active: boolean | undefined, sessionId: string | undefined): boolean | undefined {
  if (active === true) return true;
  return sessionId === undefined ? undefined : sessionId === '';
}

async function readSessionReady(
  c: Calls, bot: Required<BotRef>, uid: string, where: 'asker' | 'answerer', signal: AbortSignal,
): Promise<boolean | undefined> {
  const messaging = await readMessaging(c, bot, where, signal);
  if (!messaging.enabled || messaging.bot_uid !== uid || computerMismatch(messaging, bot)) return undefined;
  if (messaging.active === true) return true;
  const current = await readBot(c, bot, where, signal);
  return current.uid === uid ? sessionReady(messaging.active, current.sessionId) : undefined;
}

// ─── Messaging on a Bot ─────────────────────────────────────────────────────────────────────────────────────────

export interface BotMessagingState {
  bot: BotRef;
  enabled: boolean;
  /** The running session has the capability (false right after turning it on, until the conversation restarts). */
  active: boolean;
  botUid: string;
  /** The computer the agent reports it runs on; null when it reports none (see `unavailable: no_computer_id`). */
  computerId: string | null;
  /** null: the agent reports no keys (messaging never turned on, or keys bound elsewhere were discarded). */
  keys: { kemPublic: string; sigPublic: string; fingerprint: string } | null;
  /** Number of contacts (pairs) the Bot holds. */
  peers: number;
  /** Why this Bot cannot use messaging (`no_computer_id`, `owner_unknown`, `fusion`, `unsupported_build`); null when it can. */
  unavailable: AgentBotMessagingUnavailable | null;
}

function stateOf(bot: Required<BotRef>, m: AgentBotMessaging): BotMessagingState {
  const k = m.keys;
  return {
    bot: { ...bot },
    enabled: m.enabled,
    active: m.active,
    botUid: m.bot_uid,
    computerId: m.computer_id,
    keys: k !== null ? { kemPublic: k.kem_public, sigPublic: k.sig_public, fingerprint: k.fingerprint } : null,
    peers: m.peers >= 0 ? m.peers : 0,
    unavailable: m.unavailable,
  };
}

/** True when the computer's agent lists bot_messaging, supported and available (false on an agent without /version). */
export async function botMessagingSupported(t: BotPeerTransport, computerId: string, opts: BotPeerCallOptions = {}): Promise<boolean> {
  const id = typeof computerId === 'string' ? computerId.toLowerCase() : '';
  if (!COMPUTER_ID_RE.test(id)) throw localError('INVALID_INPUT', 'The computer id must be 24 hexadecimal characters.');
  return new Calls(t, opts.signal).supported(id, 'asker');
}

/** Whether messaging is on for a Bot, its keys and fingerprint. Checks the agent's capability first. */
export async function getBotMessaging(t: BotPeerTransport, bot: BotRef, opts: BotPeerCallOptions = {}): Promise<BotMessagingState> {
  const ref = normalBot(bot, 'Bot');
  const c = new Calls(t, opts.signal);
  await c.requireSupported(ref, 'asker');
  const m = await readMessaging(c, ref, 'asker');
  if (computerMismatch(m, ref)) throw localError('MESSAGING_UNAVAILABLE', UNAVAILABLE_TEXT.computer_mismatch, { where: 'asker', bot: ref, reason: 'computer_mismatch' });
  return stateOf(ref, m);
}

export interface SetBotMessagingOptions extends BotPeerCallOptions {
  /**
   * Turning messaging on takes effect when the Bot's conversation restarts. true (default): restart it now (the Bot's
   * reset, fenced with its uid). false: leave it; the result says `restartNeeded`. Ignored when turning it off.
   */
  restartConversation?: boolean;
  /**
   * The uid of the Bot the owner confirmed. When given, a different Bot at that id (deleted and made again) stops the
   * call with IDENTITY_CHANGED before anything is written or restarted.
   */
  confirmedBotUid?: string;
}

export interface BotMessagingChange {
  /** The Bot's state as read after the change (and after the restart, when the helper restarted the conversation). */
  state: BotMessagingState;
  /** `after_reset`: works once the conversation restarts; `next_session`: works from the Bot's next conversation; `now`. */
  applies: 'after_reset' | 'next_session' | 'now';
  /** The helper restarted the Bot's conversation. */
  conversationRestarted: boolean;
  /** Messaging is on but the conversation still has to restart for it to work. */
  restartNeeded: boolean;
}

/**
 * Turn messaging on or off for a Bot. Off is immediate for asking and receiving (contacts and keys are kept). On
 * creates the Bot's keys if it has none and applies when its conversation restarts: by default the helper restarts
 * it (POST /bots/{id}/reset) and reads the state again. Callers should say so before turning it on.
 */
export async function setBotMessaging(t: BotPeerTransport, bot: BotRef, enabled: boolean, opts: SetBotMessagingOptions = {}): Promise<BotMessagingChange> {
  const ref = normalBot(bot, 'Bot');
  if (typeof enabled !== 'boolean') throw localError('INVALID_INPUT', 'enabled must be true or false.');
  if (opts.confirmedBotUid !== undefined && (typeof opts.confirmedBotUid !== 'string' || !BOT_UID_RE.test(opts.confirmedBotUid))) {
    throw localError('INVALID_INPUT', 'confirmedBotUid is the Bot\'s uid (a lowercase UUID).');
  }
  const c = new Calls(t, opts.signal);
  await c.requireSupported(ref, 'asker');
  const { uid } = await readBot(c, ref, 'asker');
  if (opts.confirmedBotUid !== undefined && !sameText(uid, opts.confirmedBotUid)) throw identityChanged('asker', ref);
  // Every write below is fenced with this uid (expect_uid): a Bot replaced after this read is refused (BOT_CHANGED).
  const m = asMessagingSet(await c.agent(ref, 'asker', {
    method: 'PUT', path: botPath(ref, '/messaging'), query: { expect_uid: uid }, body: { enabled },
  }));
  if (m === undefined) throw malformed('asker', ref);
  const applies = m.messaging_applies;
  let restarted = false;
  let now: AgentBotMessaging = m;
  if (enabled && applies === 'after_reset' && !m.active && opts.restartConversation !== false) {
    await c.agent(ref, 'asker', { method: 'POST', path: botPath(ref, '/reset'), query: { expect_uid: uid } });
    restarted = true;
    now = await readMessaging(c, ref, 'asker');
  }
  const state = stateOf(ref, now);
  return { state, applies, conversationRestarted: restarted, restartNeeded: enabled && applies === 'after_reset' && !state.active };
}

// ─── Pairing ────────────────────────────────────────────────────────────────────────────────────────────────────

export type BotPeerStep =
  | 'check_agents'
  | 'check_messaging'
  | 'create_pair'
  | 'install_answerer'
  | 'install_asker'
  | 'activate_pair'
  | 'wait_hosts'
  | 'wait_key'
  | 'activate_contacts'
  | 'reissue_key';

export const BOT_PEER_STEP_NUMBER: Readonly<Record<BotPeerStep, number>> = Object.freeze({
  reissue_key: 0,
  check_agents: 1,
  check_messaging: 2,
  create_pair: 3,
  install_answerer: 4,
  install_asker: 5,
  activate_pair: 6,
  wait_hosts: 7,
  wait_key: 7,
  activate_contacts: 8,
});

export interface BotPeerProgress {
  step: BotPeerStep;
  stepNumber: number;
  phase: 'start' | 'done';
  side?: 'asker' | 'answerer';
}

/** The guarded hoody-api calls, each of which spends one fresh two-factor code when the account asks for one. */
export type BotPeerVerificationStep = 'create_pair' | 'reissue_key' | 'activate_pair' | 'resume';

export interface BotPeerVerificationRequest {
  step: BotPeerVerificationStep;
  /** `required`: the call was refused for want of a code; `rejected`: the code sent was refused (wrong or already used). */
  reason: 'required' | 'rejected';
}

/** Gives a fresh two-factor code for one guarded call, or nothing (the run then ends at that step). */
export type BotPeerOtpProvider = (request: BotPeerVerificationRequest) => string | null | undefined | Promise<string | null | undefined>;

export interface BotPeerVerificationOptions {
  /** A two-factor code, sent with the FIRST guarded call only (a code is spent once). */
  otpCode?: string;
  /** Called once per guarded call the account refuses for want of a (fresh) code; the call is then sent once more. */
  getOtpCode?: BotPeerOtpProvider;
}

export interface AllowBotPeerOptions extends BotPeerCallOptions, BotPeerVerificationOptions {
  onProgress?: (p: BotPeerProgress) => void;
  /**
   * The two Bots as the owner saw them when confirming (uid and full fingerprint each). When given, the Bots read in
   * step 2 must be exactly these, else the run stops at step 2 with IDENTITY_CHANGED and nothing written (Finish: before
   * the fresh key). Show the fingerprints from getBotMessaging (or a step-2 read) and pass what was shown. A Bot with
   * no keys yet cannot be paired; if messaging was turned on in the same flow, confirm the keys from
   * setBotMessaging's `state.keys` (or read getBotMessaging again), or pass `botUid` alone to pin only the Bot.
   */
  confirmed?: BotPeerConfirmed;
  /** Step 7: how long to wait for the hosts (default and maximum 60000 ms) and how often to look (default 2000 ms). */
  propagationTimeoutMs?: number;
  propagationPollMs?: number;
}

/** `check`: the outcome is not known; read the pair (or the list) to see what happened. */
/**
 * What to do next: `finish` (finishBotPeer), `remove` (removeBotPeer), `wait` (look again in a minute: getBotPeer),
 * `check` (read the pair to see whether the change happened), `resume` (resumeBotPeer: the pair was paused meanwhile),
 * `cleanup` (cleanupBotPeerContacts with the result's `cleanup` receipt, then try again).
 */
export type BotPeerNextAction = 'finish' | 'remove' | 'wait' | 'check' | 'resume' | 'cleanup';

/** `none`: proven unchanged (a refusal, or a read after a lost answer). `unknown`: it may have changed; read to see. */
export type BotPeerEffect = 'none' | 'unknown';

export type BotPeerStoppedStep = 'check_agents' | 'check_messaging' | 'create_pair' | 'reissue_key' | 'activate_pair';
export type BotPeerHalfStep = 'reissue_key' | 'install_answerer' | 'install_asker' | 'activate_pair' | 'wait_hosts' | 'activate_contacts';

export type BotPeerPairingResult =
  | {
      outcome: 'done'; pair: BotPeerPair; propagation: BotPeerPropagation | null; hosts: BotPeerHostsState;
      /**
       * Whether each Bot can message without a restart. A Bot with no running conversation can start one with messaging.
       * Allow and Finish read readiness before setup. Resume reads it after reactivating the contacts.
       * Omitted if either side's readiness could not be confirmed.
       */
      sessions?: { asker: boolean; answerer: boolean };
      /**
       * True when a read after setup confirms the answering Bot's link is off. Questions can be retried after the
       * link is turned on. Absent if the link is on or its status could not be read.
       */
      answererLinkOff?: true;
    }
  | { outcome: 'stopped'; step: BotPeerStoppedStep; stepNumber: number; side?: 'asker' | 'answerer'; error: BotPeerError; effect: BotPeerEffect; pair?: BotPeerPair; next: BotPeerNextAction[] }
  | {
      outcome: 'half_finished'; step: BotPeerHalfStep; stepNumber: number; side?: 'asker' | 'answerer'; error: BotPeerError; pair: BotPeerPair; next: BotPeerNextAction[];
      /**
       * A Bot still holds a contact of an earlier pair with the same Bot that no longer exists (PEER_CONFLICT): remove
       * it with cleanupBotPeerContacts(cleanup), then finish this pair (next includes `cleanup`).
       */
      cleanup?: BotPeerCleanupReceipt;
    };

/** Thrown inside a run to end it with a result; never escapes this module. */
class Ended {
  constructor(readonly result: BotPeerPairingResult) {}
}

const HALF_STEPS: readonly BotPeerStep[] = ['install_answerer', 'install_asker', 'activate_pair', 'wait_hosts', 'activate_contacts'];

class Run {
  pair: BotPeerPair | undefined;
  /** The key id this run installs: every answer after it must name it. */
  keyId: string | undefined;
  propagation: BotPeerPropagation | null = null;
  /** Resume: a refused api resume changes nothing, so its step 6 is `stopped`. */
  stoppedActivate = false;
  /** When step 7 saw the key `applied` (the run's clock). */
  appliedAt: number | undefined;
  /** The propagation generation step 7 saw applied: a newer one means the key changed hands again (wait again). */
  appliedGeneration: number | undefined;
  /** Step 7's one deadline (monotonic), kept when the run waits for the hosts a second time. */
  hostsDeadline: number | undefined;
  /** The key as last read is switched off by Hoody (held): a timeout then ends `key_held`. */
  keyOff = false;
  private firstCode: string | undefined;
  /** What the owner confirmed (checked after step 2, before the first write). */
  readonly confirmed: BotPeerConfirmed | undefined;

  constructor(readonly c: Calls, readonly opts: AllowBotPeerOptions, readonly resuming = false) {
    this.confirmed = checkConfirmed(opts.confirmed);
    this.firstCode = typeof opts.otpCode === 'string' && opts.otpCode.trim() !== '' ? opts.otpCode.trim() : undefined;
  }

  progress(step: BotPeerStep, phase: 'start' | 'done', side?: 'asker' | 'answerer'): void {
    const cb = this.opts.onProgress;
    if (typeof cb !== 'function') return;
    try {
      cb({ step, stepNumber: BOT_PEER_STEP_NUMBER[step], phase, ...(side !== undefined ? { side } : {}) });
    } catch {
      // A progress callback that throws does not stop the pairing.
    }
  }

  /** Run one step: a BotPeerError ends the run as `stopped` (no pair yet) or `half_finished`. */
  async step<T>(step: BotPeerStep, fn: () => Promise<T>, side?: 'asker' | 'answerer', halfNext?: BotPeerNextAction[]): Promise<T> {
    this.progress(step, 'start', side);
    try {
      const v = await fn();
      this.progress(step, 'done', side);
      return v;
    } catch (e) {
      if (!(e instanceof BotPeerError)) throw e;
      throw new Ended(this.end(step, e, side, halfNext));
    }
  }

  end(step: BotPeerStep, error: BotPeerError, side?: 'asker' | 'answerer', halfNext?: BotPeerNextAction[]): BotPeerPairingResult {
    const n = BOT_PEER_STEP_NUMBER[step];
    if (this.pair !== undefined && HALF_STEPS.includes(step) && !(step === 'activate_pair' && this.stoppedActivate)) {
      const removedDuringSetup = error.code === 'PAIR_NOT_FOUND';
      return {
        outcome: 'half_finished', step: step as BotPeerHalfStep, stepNumber: n, ...(side !== undefined ? { side } : {}),
        error, pair: this.pair, next: removedDuringSetup ? ['remove'] : halfNext ?? ['finish', 'remove'],
      };
    }
    // Steps 1 and 2 only read: whatever their failure, nothing changed.
    const readOnly = step === 'check_agents' || step === 'check_messaging';
    return this.stopped(step as BotPeerStoppedStep, error, error.effectUnknown === true && !readOnly ? 'unknown' : 'none', side);
  }

  stopped(step: BotPeerStoppedStep, error: BotPeerError, effect: BotPeerEffect, side?: 'asker' | 'answerer'): BotPeerPairingResult {
    return {
      outcome: 'stopped', step, stepNumber: BOT_PEER_STEP_NUMBER[step], ...(side !== undefined ? { side } : {}), error, effect,
      ...(this.pair !== undefined ? { pair: this.pair } : {}),
      next: effect === 'unknown' ? ['check'] : [],
    };
  }

  half(step: BotPeerHalfStep | 'reissue_key', error: BotPeerError, side?: 'asker' | 'answerer', next: BotPeerNextAction[] = ['finish', 'remove']): Ended {
    return new Ended({
      outcome: 'half_finished', step, stepNumber: BOT_PEER_STEP_NUMBER[step], ...(side !== undefined ? { side } : {}),
      error, pair: this.pair!, next: error.code === 'PAIR_NOT_FOUND' ? ['remove'] : next,
    });
  }

  /**
   * One guarded hoody-api call. The first guarded call of the run carries `otpCode`; a refusal for want of a (fresh)
   * code asks `getOtpCode` once and sends the call once more. With no code to give, VERIFICATION_REQUIRED.
   */
  async guarded<T>(step: BotPeerVerificationStep, send: (code: string | undefined) => Promise<T>): Promise<T> {
    const first = this.firstCode;
    this.firstCode = undefined;
    try {
      return await send(first);
    } catch (e) {
      if (!(e instanceof BotPeerError) || e.code !== 'VERIFICATION_REQUIRED') throw e;
      let next: string | undefined;
      const provider = this.opts.getOtpCode;
      if (typeof provider === 'function') {
        try {
          const v = await provider({ step, reason: first === undefined && e.reason !== 'code_rejected' ? 'required' : 'rejected' });
          next = typeof v === 'string' && v.trim() !== '' ? v.trim() : undefined;
        } catch {
          next = undefined;
        }
      }
      if (next === undefined) throw e;
      return send(next);
    }
  }
}

function otpField(code: string | undefined): { otp_code?: string } {
  return code !== undefined ? { otp_code: code } : {};
}

function sideOf(b: BotNow): BotPeerSide {
  return { computer_id: b.ref.computerId, realm: b.ref.realm, bot_id: b.ref.botId, bot_uid: b.uid, fingerprint: b.messaging.keys!.fingerprint };
}

function peerOf(b: BotNow): { bot_uid: string; bot_id: string; name: string; kem_public: string; sig_public: string } {
  return { bot_uid: b.uid, bot_id: b.ref.botId, name: contactName(b.name, b.ref.botId), kem_public: b.messaging.keys!.kem_public, sig_public: b.messaging.keys!.sig_public };
}

/** Steps 1 and 2 for both Bots: agents first (both), then each Bot. */
async function checkBoth(r: Run, asker: Required<BotRef>, answerer: Required<BotRef>): Promise<{ a: BotNow; b: BotNow }> {
  await r.step('check_agents', async () => {
    await r.c.requireSupported(asker, 'asker');
    await r.c.requireSupported(answerer, 'answerer');
  });
  const a = await r.step('check_messaging', () => botReady(r.c, asker, 'asker'), 'asker');
  const b = await r.step('check_messaging', () => botReady(r.c, answerer, 'answerer'), 'answerer');
  return { a, b };
}

/** The peer key secret, held until the asking Bot's contact write takes it. */
interface SecretHolder {
  secret: string | undefined;
}

/** The pair and the secret from a create / re-issue answer; the answer object itself is not kept. */
function createdOf(data: unknown): { pair: BotPeerPair | undefined; holder: SecretHolder } {
  if (!isRecord(data)) return { pair: undefined, holder: { secret: undefined } };
  const secret = typeof data.secret === 'string' && PEER_KEY_SECRET_RE.test(data.secret) ? data.secret : undefined;
  return { pair: projectPair(data.pair), holder: { secret } };
}

function keyMismatch(where: 'api' | 'asker' | 'answerer', bot?: BotRef): BotPeerError {
  return localError('KEY_CHANGED', undefined, { where, ...(bot !== undefined ? { bot } : {}) });
}

function identityChanged(where: 'asker' | 'answerer', bot: BotRef): BotPeerError {
  return localError('IDENTITY_CHANGED', undefined, { where, bot });
}

/** What the owner saw and confirmed for one Bot. */
export interface BotPeerConfirmedBot {
  /** The Bot's uid (lowercase UUID) as shown. */
  botUid: string;
  /**
   * The full fingerprint shown (`sha256:` + 64 hex). Leave it out only when the Bot had no keys when the owner
   * confirmed (then only the uid is pinned; see AllowBotPeerOptions.confirmed).
   */
  fingerprint?: string;
}

/** The two Bots as the owner saw them when confirming. */
export interface BotPeerConfirmed {
  asker: BotPeerConfirmedBot;
  answerer: BotPeerConfirmedBot;
}

function checkConfirmed(c: BotPeerConfirmed | undefined): BotPeerConfirmed | undefined {
  if (c === undefined) return undefined;
  const bad = (x: unknown): boolean => {
    if (!isRecord(x) || typeof x.botUid !== 'string' || !BOT_UID_RE.test(x.botUid)) return true;
    return x.fingerprint !== undefined && (typeof x.fingerprint !== 'string' || !FINGERPRINT_RE.test(x.fingerprint));
  };
  if (!isRecord(c) || bad(c.asker) || bad(c.answerer)) {
    throw localError('INVALID_INPUT', 'confirmed: give each Bot\'s uid (a lowercase UUID) and, when it has keys, its full sha256: fingerprint.');
  }
  return { asker: { ...c.asker }, answerer: { ...c.answerer } };
}

/** The Bot read now is the one the owner confirmed: same uid and, when one was confirmed, the same fingerprint. */
function matchesConfirmed(b: BotNow, want: BotPeerConfirmedBot): boolean {
  const uidOk = sameText(b.uid, want.botUid);
  const fpOk = want.fingerprint === undefined || sameText(b.messaging.keys?.fingerprint ?? '', want.fingerprint);
  return uidOk && fpOk;
}

/** Stops the run (nothing written) when a Bot read in step 2 is not the one the owner confirmed. */
function requireConfirmed(r: Run, a: BotNow, b: BotNow): BotPeerPairingResult | undefined {
  const want = r.confirmed;
  if (want === undefined) return undefined;
  // Both are compared before deciding, so the answer does not tell which one differed first.
  const askerOk = matchesConfirmed(a, want.asker);
  const answererOk = matchesConfirmed(b, want.answerer);
  if (!askerOk) return r.stopped('check_messaging', identityChanged('asker', a.ref), 'none', 'asker');
  if (!answererOk) return r.stopped('check_messaging', identityChanged('answerer', b.ref), 'none', 'answerer');
  return undefined;
}

/**
 * The key each Bot's contact of this pair held before this run's key was issued: a key id, `none` (no contact of this
 * pair), or undefined (a read that could not tell: that install is sent without the key fence).
 */
interface HeldKeys {
  asker: string | undefined;
  answerer: string | undefined;
}

/** A fresh pair: neither Bot holds a contact of it yet. */
const NO_CONTACTS: HeldKeys = { asker: 'none', answerer: 'none' };

/** The install's key fence: the agent writes the contact only while it still holds this key (or none). */
function expectKey(held: string | undefined): Record<string, string> {
  return held !== undefined ? { expect_key_id: held } : {};
}

/** What a Bot's contact of this pair holds now (see HeldKeys). Aborts still throw. */
/**
 * The key id a Bot's contact for this pair holds ('none' when it has no contact), or the error when the read could not
 * tell: a key fence needs a known key, so the caller stops rather than write without one.
 */
async function heldKeyOf(c: Calls, x: { ref: Required<BotRef>; uid: string; role: 'asker' | 'answerer' }, pairId: string): Promise<string | BotPeerError> {
  try {
    const held = contactKeyId(await c.agent(x.ref, x.role, { method: 'GET', path: botPath(x.ref, `/peers/${enc(pairId)}`), query: { expect_uid: x.uid } }));
    return held ?? malformed(x.role, x.ref);
  } catch (e) {
    if (!(e instanceof BotPeerError)) throw e;
    return e.code === 'CONTACT_NOT_FOUND' ? 'none' : e;
  }
}

/**
 * Steps 4-8. The holder is emptied as step 5 builds its body. Each install carries the key its contact held before
 * this run's key was issued: when another run (a second Finish) installed a newer key since, the agent refuses with
 * KEY_CHANGED and writes nothing, so this run never puts its older key back over that run's contact.
 */
async function installAndActivate(r: Run, a: BotNow, b: BotNow, holder: SecretHolder, held: HeldKeys): Promise<BotPeerPairingResult> {
  const pair = r.pair!;
  const keyId = pair.peer_key?.id;
  const url = pair.answerer.url;
  if (typeof keyId !== 'string' || url === null) {
    holder.secret = undefined;
    throw r.half('install_answerer', malformed('api'), 'answerer');
  }
  r.keyId = keyId;

  const answerIn: AgentBotPeerContactIn = { direction: 'answer', peer: peerOf(a), link: { exposure_id: pair.answerer.bot_url_id, key_id: keyId } };
  let ackB: BotPeerAck;
  try {
    ackB = await r.step('install_answerer', async () => {
      await keyStillThis(r);
      let answer: unknown;
      try {
        answer = await r.c.agent(b.ref, 'answerer', {
          method: 'PUT', path: botPath(b.ref, `/peers/${enc(pair.id)}`), query: { expect_uid: b.uid, ...expectKey(held.answerer) }, body: answerIn as unknown as Record<string, unknown>,
        });
      } catch (e) {
        throw await explainConflict(r, 'install_answerer', b, a, e, held.answerer);
      }
      const ack = readAck(answer, { pairId: pair.id, direction: 'answer', botUid: b.uid, keyId, ownFingerprint: pair.answerer.fingerprint, peerFingerprint: pair.asker.fingerprint });
      if (ack === 'key') throw keyMismatch('answerer', b.ref);
      if (ack === 'identity') throw identityChanged('answerer', b.ref);
      if (ack === 'malformed') throw malformed('answerer', b.ref);
      return ack;
    }, 'answerer');
  } catch (e) {
    holder.secret = undefined;
    throw e;
  }

  const ackA = await r.step('install_asker', async () => {
    const secret = holder.secret;
    holder.secret = undefined;
    if (secret === undefined) throw malformed('api');
    await keyStillThis(r);
    let askIn: AgentBotPeerContactIn | undefined = { direction: 'ask', peer: peerOf(b), link: { url, key_id: keyId, key: secret } };
    let answer: unknown;
    try {
      answer = await r.c.agent(a.ref, 'asker', {
        method: 'PUT', path: botPath(a.ref, `/peers/${enc(pair.id)}`), query: { expect_uid: a.uid, ...expectKey(held.asker) }, body: askIn as unknown as Record<string, unknown>,
        secretBodyKeys: ['key'], credential: true,
      });
    } catch (e) {
      throw await explainConflict(r, 'install_asker', a, b, e, held.asker);
    } finally {
      // The secret is not used past this point.
      askIn = undefined;
    }
    const ack = readAck(answer, { pairId: pair.id, direction: 'ask', botUid: a.uid, keyId, ownFingerprint: pair.asker.fingerprint, peerFingerprint: pair.answerer.fingerprint });
    if (ack === 'key') throw keyMismatch('asker', a.ref);
    if (ack === 'identity') throw identityChanged('asker', a.ref);
    if (ack === 'malformed') throw malformed('asker', a.ref);
    return ack;
  }, 'asker');

  await r.step('activate_pair', async () => {
    let res: { data: unknown; propagation?: unknown };
    try {
      res = await r.guarded('activate_pair', (code) => {
        const body: BotPeerActivateRequest = { asker_ack: ackA, answerer_ack: ackB, ...otpField(code) };
        return r.c.api({ method: 'POST', path: `/api/v1/bot-peers/${enc(pair.id)}/activate`, body: body as unknown as Record<string, unknown>, stepUpField: 'otp_code', credential: true });
      });
    } catch (e) {
      if (!(e instanceof BotPeerError) || e.effectUnknown !== true) throw e;
      // The answer was lost: the pair is active with this key only if a fresh read says so.
      const read = await readPairSafe(r.c, pair.id);
      if (read === undefined || read.pair.state !== 'active' || read.pair.peer_key?.id !== keyId) throw e;
      r.pair = read.pair;
      return;
    }
    const next = projectPair(res.data);
    if (next === undefined) throw malformed('api');
    r.pair = next;
    if (next.peer_key?.id !== keyId) throw keyMismatch('api');
  });

  await waitHosts(r);
  await activateContacts(r, [{ ref: b.ref, uid: b.uid, role: 'answerer' }, { ref: a.ref, uid: a.uid, role: 'asker' }]);
  const askerReady = sessionReady(a.messaging.active, a.sessionId);
  const answererReady = sessionReady(b.messaging.active, b.sessionId);
  return {
    outcome: 'done', pair: r.pair!, propagation: r.propagation, hosts: hostsOf(r.propagation),
    ...(askerReady !== undefined && answererReady !== undefined ? { sessions: { asker: askerReady, answerer: answererReady } } : {}),
    ...(await r.c.answererLinkOff(r.pair!) ? { answererLinkOff: true as const } : {}),
  };
}

/** Best-effort link status after pairing. A failed or cancelled read leaves the completed pairing intact. */
export async function readBotPeerAnswererLinkOff(api: BotPeerHttp, pair: BotPeerPair, signal?: AbortSignal): Promise<boolean> {
  if (signal?.aborted) return false;
  const deadline = timedSignal(2_000, signal);
  try {
    const sent = api.request({ method: 'GET', path: `/api/v1/bot-urls/${enc(pair.answerer.bot_url_id)}`, fresh: true, signal: deadline.signal });
    const res = await raceDeadline(sent, deadline.signal);
    return !deadline.signal.aborted && isRecord(res) && isRecord(res.data) && res.data.owner_enabled === false;
  } catch {
    return false;
  } finally {
    deadline.clear();
  }
}

/**
 * Right before a contact write: the pair still holds this run's key. Another run (a second Finish) may have issued a
 * newer key meanwhile; writing this run's older key would undo that run's working contacts (the agent puts a contact
 * with another key back to pending), so the run stops with KEY_CHANGED and writes nothing.
 */
async function keyStillThis(r: Run): Promise<void> {
  let pair: BotPeerPair;
  try {
    pair = (await readPair(r.c, r.pair!.id)).pair;
  } catch (e) {
    // A read that did not come back cannot tell: the write goes ahead (the agent's own key fence on activation, and
    // hoody-api's on the acknowledgements, still hold). Any refusal ends the step.
    if (e instanceof BotPeerError && (e.effectUnknown === true || e.code === 'RATE_LIMITED')) return;
    throw e;
  }
  if (pair.peer_key?.id !== r.keyId) throw keyMismatch('api');
}

function cleanupSideOfBot(b: BotNow): BotPeerCleanupSide {
  return { computerId: b.ref.computerId, realm: b.ref.realm, botId: b.ref.botId, botUid: b.uid };
}

/** The most contacts one Bot holds (the agent's limit): a conflict at that count is `full`. */
const BOT_CONTACTS_MAX = 128;

/**
 * An agent refused a contact write as PEER_CONFLICT (its reason may be dropped on the way): find out which conflict it
 * is from the Bot's own contacts. A contact for the same Bot in the same direction under another pair id that hoody-api
 * no longer has (a pair removed by revoking all links, a deleted link, a lost computer …) is an old copy: the run ends
 * with a cleanup receipt for it, naming both Bots of this run (the other one usually holds its copy of the same old
 * pair; a side with none counts as cleaned). Nothing is deleted here: a pair hoody-api does not show may belong to
 * another realm. Anything else (not a conflict, or the read fails) is the original error.
 */
async function explainConflict(r: Run, step: 'install_answerer' | 'install_asker', bot: BotNow, other: BotNow, e: unknown, expected: string | undefined): Promise<unknown> {
  if (!(e instanceof BotPeerError) || e.code !== 'PEER_CONFLICT' || (e.reason !== undefined && e.reason !== 'other_pair' && e.reason !== 'full')) return e;
  const role: 'asker' | 'answerer' = step === 'install_asker' ? 'asker' : 'answerer';
  const peerUid = other.uid;
  const base = { where: role, bot: bot.ref, ...(e.status !== undefined ? { status: e.status } : {}), ...(e.remoteCode !== undefined ? { remoteCode: e.remoteCode } : {}) };
  const direction = role === 'asker' ? 'ask' : 'answer';
  let rows: unknown[];
  try {
    const data = await r.c.agent(bot.ref, role, { method: 'GET', path: botPath(bot.ref, '/peers'), query: { expect_uid: bot.uid } });
    rows = isRecord(data) && Array.isArray(data.peers) ? data.peers : [];
  } catch (x) {
    if (x instanceof BotPeerError) return e;
    throw x;
  }
  // A refusal that came without its reason (a client that keeps only the code): the contact of this pair holding
  // another key than the one sent as expected is the key fence's refusal. A contact already holding this run's key
  // never fails the fence.
  if (e.reason === undefined && expected !== undefined) {
    const mine = rows.find((row) => isRecord(row) && row.pair_id === r.pair!.id && row.direction === direction);
    const holds = mine === undefined ? 'none' : contactKeyId(mine);
    if (holds !== undefined && holds !== expected && holds !== r.keyId) return keyMismatch(role, bot.ref);
  }
  const old = rows.find((row): row is Record<string, unknown> & { pair_id: string } =>
    isRecord(row) && row.direction === direction && isRecord(row.peer) && row.peer.bot_uid === peerUid
    && typeof row.pair_id === 'string' && PAIR_ID_RE.test(row.pair_id) && row.pair_id !== r.pair!.id);
  if (old === undefined) {
    return rows.length >= BOT_CONTACTS_MAX ? localError('PEER_CONFLICT', textOf('PEER_CONFLICT', 'full'), { ...base, reason: 'full' }) : e;
  }
  try {
    await readPair(r.c, old.pair_id);
  } catch (x) {
    if (!(x instanceof BotPeerError)) throw x;
    if (x.code !== 'PAIR_NOT_FOUND') return e;
    const error = localError('PEER_CONFLICT', textOf('PEER_CONFLICT', 'old_copy'), { ...base, reason: 'other_pair' });
    return new Ended({
      outcome: 'half_finished', step, stepNumber: BOT_PEER_STEP_NUMBER[step], side: role, error, pair: r.pair!,
      next: ['cleanup', 'finish', 'remove'],
      cleanup: { pairId: old.pair_id, [role]: cleanupSideOfBot(bot), [role === 'asker' ? 'answerer' : 'asker']: cleanupSideOfBot(other) },
    });
  }
  return localError('PEER_CONFLICT', textOf('PEER_CONFLICT', 'other_pair'), { ...base, reason: 'other_pair' });
}

const PROPAGATION_MAX_MS = 60_000;

/**
 * Step 7: until the answerer link's propagation is `applied` with the key served switched on
 * (`peer_key.published` `enabled`; Hoody may hold an active pair's key off for a while). One deadline (at most 60 s) covers every request, retry
 * and wait; a request still running at the deadline is cancelled. Reads are never answered from a cache.
 */
async function waitHosts(r: Run): Promise<void> {
  const limit = Math.min(positive(r.opts.propagationTimeoutMs, PROPAGATION_MAX_MS), PROPAGATION_MAX_MS);
  const pollMs = positive(r.opts.propagationPollMs, 2_000);
  const id = r.pair!.id;
  // One deadline for the run, kept when it waits a second time after the key settle wait; monotonic, so a wall-clock
  // step neither shortens nor stretches it.
  const deadline = (r.hostsDeadline ??= monoNow() + limit);
  // The key as last read (r.keyOff): a key Hoody serves switched off never lets the contacts be turned on (a question
  // would be refused and the asking Bot would mark its contact unusable). Still off at the deadline: its own ending.
  const timeout = (): Ended => r.half('wait_hosts',
    r.keyOff
      ? localError('REQUEST_FAILED', r.resuming
        ? "Hoody is holding this pair's key for the moment, so the Bots' contacts were not turned on yet. Check again in a few minutes, then resume the pair once the key is enabled."
        : textOf('REQUEST_FAILED', 'key_held'), { where: 'api', reason: 'key_held' })
      : localError('REQUEST_FAILED', r.resuming
        ? 'The hosts have not all taken the change yet. Check again in a minute, then resume the pair once the hosts are ready.'
        : 'The hosts have not all taken the change yet. Wait a minute; if it does not settle, finish the pair.', { where: 'api' }),
    undefined, ['wait', 'finish', 'remove']);
  await r.step('wait_hosts', async () => {
    for (;;) {
      const left = deadline - monoNow();
      if (left <= 0) throw timeout();
      const t = timedSignal(left, r.c.signal);
      let res: { data: unknown; propagation?: unknown } | undefined;
      try {
        res = await r.c.api({ method: 'GET', path: `/api/v1/bot-peers/${enc(id)}`, fresh: true }, t.signal);
      } catch (e) {
        if (e instanceof DeadlineHit) throw timeout();
        // A passing failure (no answer, a gateway error, too many requests) is looked at again until the deadline.
        if (!(e instanceof BotPeerError) || (e.effectUnknown !== true && e.code !== 'RATE_LIMITED')) throw e;
        res = undefined;
      } finally {
        t.clear();
      }
      if (res !== undefined) {
        const p = projectPair(res.data);
        if (p === undefined) throw malformed('api');
        r.pair = p;
        if (p.state !== 'active') throw notActive(r, 'wait_hosts', p);
        if (r.keyId !== undefined && p.peer_key?.id !== r.keyId) throw keyMismatch('api');
        r.propagation = projectPropagation(res.propagation);
        r.keyOff = p.peer_key?.published === 'disabled';
        if (r.propagation?.state === 'applied' && p.peer_key?.published === 'enabled') {
          r.appliedAt = r.c.clock.now();
          r.appliedGeneration = r.propagation.generation;
          return;
        }
      }
      const wait = deadline - monoNow();
      if (wait <= 0) throw timeout();
      await pause(Math.min(pollMs, wait), r.c.signal);
    }
  });
}

/**
 * Between steps 7 and 8: wait until BOT_PEER_KEY_SETTLE_MS have passed since the key was `applied`, so that the
 * server's own 10 s record cache has passed (BOT_PEER_KEY_SETTLE_MS says what it does not cover). Only an abort ends it early (the run then throws the abort error).
 */
async function waitKey(r: Run): Promise<void> {
  const clock = r.c.clock;
  const since = r.appliedAt === undefined ? 0 : Math.max(0, clock.now() - r.appliedAt);
  // A clock that gives no number waits the whole time.
  // Rounded up: never shorter than the settle time.
  const left = Number.isFinite(since) ? Math.ceil(Math.min(BOT_PEER_KEY_SETTLE_MS, BOT_PEER_KEY_SETTLE_MS - since)) : BOT_PEER_KEY_SETTLE_MS;
  r.progress('wait_key', 'start');
  if (left > 0) await clock.sleep(left, r.c.signal);
  r.progress('wait_key', 'done');
}

/**
 * Step 8, in the order given (answerer first: it can then receive, then asker), after waitKey. Each answer must name
 * this run's key.
 */
async function activateContacts(r: Run, order: Array<{ ref: Required<BotRef>; uid: string; role: 'asker' | 'answerer' }>): Promise<void> {
  // A pause or a hold that starts during the settle wait keeps the key id (so expect_key_id would still pass): the pair
  // is read again after it, and the hosts are waited for again until it is still served as it was.
  for (;;) {
    await waitKey(r);
    if (await stillServed(r)) break;
    await waitHosts(r);
  }
  const id = r.pair!.id;
  for (const x of order) {
    await r.step('activate_contacts', async () => {
      // expect_key_id: the agent turns the contact on only while it still holds this run's key (another run may have
      // installed a newer one meanwhile); otherwise it refuses with key_changed (KEY_CHANGED) and changes nothing.
      const query: Record<string, string> = { expect_uid: x.uid, ...(r.keyId !== undefined ? { expect_key_id: r.keyId } : {}) };
      const activate = () => r.c.agent(x.ref, x.role, { method: 'POST', path: botPath(x.ref, `/peers/${enc(id)}/activate`), query });
      let answer: unknown;
      try {
        answer = await activate();
      } catch (e) {
        if (!(e instanceof BotPeerError) || e.effectUnknown !== true) throw e;
        if (r.resuming) {
          // Resume keeps the existing key. Reading an active contact cannot prove its activation was renewed.
          answer = await activate();
        } else {
          const seen = await readContactSafe(r.c, x, id);
          if (!isRecord(seen) || seen.state !== 'active' || (r.keyId !== undefined && contactKeyId(seen) !== r.keyId)) {
            throw r.half('activate_contacts', e, x.role, ['check', 'finish', 'remove']);
          }
          answer = seen;
        }
      }
      const k = contactKeyId(answer);
      if (k === undefined) throw malformed(x.role, x.ref);
      if (r.keyId !== undefined && k !== r.keyId) throw keyMismatch(x.role, x.ref);
    }, x.role);
  }
}

/** A Bot's contact for this pair as its agent has it now, or undefined when the read fails. Aborts still throw. */
async function readContactSafe(c: Calls, x: { ref: Required<BotRef>; uid: string; role: 'asker' | 'answerer' }, pairId: string): Promise<unknown> {
  try {
    return await c.agent(x.ref, x.role, { method: 'GET', path: botPath(x.ref, `/peers/${enc(pairId)}`), query: { expect_uid: x.uid } });
  } catch (e) {
    if (e instanceof BotPeerError) return undefined;
    throw e;
  }
}

/** The longest the read after the settle wait may take when step 7's deadline is (nearly) spent. */
const SETTLED_READ_MS = 15_000;

/**
 * After the settle wait: the pair is still active with this run's key, served switched on, and the propagation step 7
 * saw applied is still the latest. True: turn the contacts on. False: wait for the hosts again (a held key, a newer
 * generation, or a read that did not come back). Paused or removed: its own ending (Resume or Remove, never Finish).
 */
async function stillServed(r: Run): Promise<boolean> {
  const t = timedSignal(Math.max((r.hostsDeadline ?? 0) - monoNow(), SETTLED_READ_MS), r.c.signal);
  let res: { data: unknown; propagation?: unknown };
  try {
    res = await r.c.api({ method: 'GET', path: `/api/v1/bot-peers/${enc(r.pair!.id)}`, fresh: true }, t.signal);
  } catch (e) {
    if (e instanceof DeadlineHit) return false;
    if (!(e instanceof BotPeerError)) throw e;
    if (e.effectUnknown === true || e.code === 'RATE_LIMITED') return false;
    throw new Ended(r.end('activate_contacts', e));
  } finally {
    t.clear();
  }
  const p = projectPair(res.data);
  if (p === undefined) throw new Ended(r.end('activate_contacts', malformed('api')));
  r.pair = p;
  if (p.state !== 'active') throw notActive(r, 'activate_contacts', p);
  if (r.keyId !== undefined && p.peer_key?.id !== r.keyId) throw new Ended(r.end('activate_contacts', keyMismatch('api')));
  const prop = projectPropagation(res.propagation);
  r.propagation = prop;
  r.keyOff = p.peer_key?.published === 'disabled';
  return prop?.state === 'applied' && p.peer_key?.published === 'enabled' && prop.generation === r.appliedGeneration;
}

/** A pair that stopped being active while the run waited: paused (Resume or Remove), pending (Finish) or removed. */
function notActive(r: Run, step: 'wait_hosts' | 'activate_contacts', p: BotPeerPair): Ended {
  const paused = p.state === 'paused';
  const error = localError('PAIR_STATE', paused ? textOf('PAIR_STATE', 'paused') : undefined, { where: 'api', ...(paused ? { reason: 'paused' } : {}) });
  return r.half(step, error, undefined, paused ? ['resume', 'remove'] : p.state === 'pending' ? ['finish', 'remove'] : ['remove']);
}

function positive(v: number | undefined, dflt: number): number {
  return typeof v === 'number' && Number.isFinite(v) && v >= 0 ? v : dflt;
}

function pause(ms: number, signal: AbortSignal | undefined): Promise<void> {
  return new Promise((resolve, reject) => {
    if (signal?.aborted) {
      reject(abortError(signal));
      return;
    }
    const timer = setTimeout(() => {
      signal?.removeEventListener('abort', onAbort);
      resolve();
    }, ms);
    const onAbort = (): void => {
      clearTimeout(timer);
      reject(abortError(signal));
    };
    signal?.addEventListener('abort', onAbort, { once: true });
  });
}

async function runPairing(r: Run, body: () => Promise<BotPeerPairingResult>): Promise<BotPeerPairingResult> {
  try {
    return await body();
  } catch (e) {
    if (e instanceof Ended) return e.result;
    if (isAbort(e, r.c.signal)) throw abortError(r.c.signal);
    throw e;
  }
}

/** A live pair (not removed) from these asking and answering Bots, found through the list; null when there is none. */
async function findPair(c: Calls, askerUid: string, answererUid: string): Promise<BotPeerPair | null> {
  let cursor: string | undefined;
  for (let page = 0; page < LIST_PAGE_MAX; page++) {
    const res = await c.api({ method: 'GET', path: '/api/v1/bot-peers', query: { bot_uid: askerUid, ...(cursor !== undefined ? { cursor } : {}) }, fresh: true });
    const data = res.data;
    if (!isRecord(data) || !Array.isArray(data.bot_peers)) throw malformed('api');
    for (const raw of data.bot_peers) {
      const p = projectPair(raw);
      if (p !== undefined && p.state !== 'removed' && p.asker.bot_uid === askerUid && p.answerer.bot_uid === answererUid) return p;
    }
    const next = typeof data.next_cursor === 'string' && data.next_cursor !== '' ? data.next_cursor : undefined;
    if (next === undefined || next === cursor) return null;
    cursor = next;
  }
  return null;
}

/**
 * Allow "asker may ask answerer": the whole sequence, steps 1-8. Never throws for a refused step (see the result);
 * throws BotPeerError for invalid input (INVALID_INPUT, SAME_BOT, SAME_COMPUTER) and an AbortError on `signal`.
 *
 * A create whose answer was lost, or that hoody-api refuses because these two Bots already have a pair in this
 * direction, is settled by a read: a pending pair (half-finished, its key lost) is finished in the same run (a fresh
 * key, then steps 4-8); an active or paused one is reported as PAIR_EXISTS; none at all means nothing was created.
 */
export async function allowBotPeer(t: BotPeerTransport, pair: { asker: BotRef; answerer: BotRef }, opts: AllowBotPeerOptions = {}): Promise<BotPeerPairingResult> {
  if (pair === null || typeof pair !== 'object') throw localError('INVALID_INPUT', 'Give the asking Bot and the answering Bot.');
  const asker = normalBot(pair.asker, 'Asking Bot');
  const answerer = normalBot(pair.answerer, 'Answering Bot');
  if (sameBot(asker, answerer)) throw localError('SAME_BOT');
  if (asker.computerId === answerer.computerId) throw localError('SAME_COMPUTER');
  const r = new Run(new Calls(t, opts.signal), opts);
  return runPairing(r, async () => {
    const { a, b } = await checkBoth(r, asker, answerer);
    const changed = requireConfirmed(r, a, b);
    if (changed !== undefined) return changed;
    // Step 3. The secret goes from this answer into the holder, and from there into step 5 only.
    r.progress('create_pair', 'start');
    let created: { pair: BotPeerPair | undefined; holder: SecretHolder } | undefined;
    let failure: BotPeerError | undefined;
    try {
      created = await r.guarded('create_pair', async (code) => {
        const body: BotPeerCreateRequest = { asker: sideOf(a), answerer: sideOf(b), ...otpField(code) };
        const res = await r.c.api({ method: 'POST', path: '/api/v1/bot-peers', body: body as unknown as Record<string, unknown>, stepUpField: 'otp_code', credential: true });
        return createdOf(res.data);
      });
    } catch (e) {
      if (!(e instanceof BotPeerError)) throw e;
      failure = e;
    }
    if (created !== undefined && created.pair !== undefined) {
      r.progress('create_pair', 'done');
      r.pair = created.pair;
      return installAndActivate(r, a, b, created.holder, NO_CONTACTS);
    }
    if (created !== undefined) {
      created.holder.secret = undefined;
      failure = malformed('api');
    }
    let err = failure!;
    if (err.code === 'NOT_ALLOWED' && err.remoteCode === 'INSUFFICIENT_PERMISSIONS') err = await whichPermission(r.c, err);
    if (err.code !== 'PAIR_EXISTS' && err.effectUnknown !== true) return r.stopped('create_pair', err, 'none');
    // Settle it with a read.
    let found: BotPeerPair | null;
    try {
      found = await findPair(r.c, a.uid, b.uid);
    } catch (e) {
      if (!(e instanceof BotPeerError)) throw e;
      return r.stopped('create_pair', err, err.code === 'PAIR_EXISTS' ? 'none' : 'unknown');
    }
    // No pair after a create whose answer was lost: one read may still come before the create lands, so it may yet
    // appear (check again); after a PAIR_EXISTS refusal nothing was created.
    if (found === null) return r.stopped('create_pair', err, err.code === 'PAIR_EXISTS' ? 'none' : 'unknown');
    r.pair = found;
    if (found.state !== 'pending') return r.stopped('create_pair', localError('PAIR_EXISTS', undefined, { where: 'api' }), 'none');
    // The pending pair must have been made for these very Bots (fingerprints as recorded) before a key is issued on it.
    if (!matchesSide(a, found.asker)) return r.stopped('create_pair', botChanged('asker', a.ref), 'none', 'asker');
    if (!matchesSide(b, found.answerer)) return r.stopped('create_pair', botChanged('answerer', b.ref), 'none', 'answerer');
    r.progress('create_pair', 'done');
    return reissueAndInstall(r, a, b, true);
  });
}

/**
 * A create refused for a missing token permission: the route itself needs the Bot pairs permission, and the Bot URL a
 * create makes for an answering Bot that has none needs the Bot URLs permission. A list read (Bot pairs only) tells
 * which one is missing; when it cannot tell, the text names both.
 */
async function whichPermission(c: Calls, refused: BotPeerError): Promise<BotPeerError> {
  const as = (reason: string): BotPeerError => new BotPeerError('NOT_ALLOWED', textOf('NOT_ALLOWED', reason), {
    ...(refused.status !== undefined ? { status: refused.status } : {}), remoteCode: 'INSUFFICIENT_PERMISSIONS', where: 'api', reason,
  });
  try {
    await c.api({ method: 'GET', path: '/api/v1/bot-peers', query: { limit: '1' }, fresh: true });
    return as('bot_urls');
  } catch (e) {
    if (!(e instanceof BotPeerError)) throw e;
    // Only a refusal that names the missing permission proves it; anything else names both.
    return e.code === 'NOT_ALLOWED' && e.remoteCode === 'INSUFFICIENT_PERMISSIONS' ? as('bot_peers') : as('pair_or_link');
  }
}

async function readPair(c: Calls, pairId: string): Promise<{ pair: BotPeerPair; propagation: BotPeerPropagation | null }> {
  const res = await c.api({ method: 'GET', path: `/api/v1/bot-peers/${enc(pairId)}`, fresh: true });
  const pair = projectPair(res.data);
  if (pair === undefined) throw malformed('api');
  return { pair, propagation: projectPropagation(res.propagation) };
}

/** readPair, or undefined when the read itself fails (a reconciling read). Aborts still throw. */
async function readPairSafe(c: Calls, pairId: string): Promise<{ pair: BotPeerPair; propagation: BotPeerPropagation | null } | undefined> {
  try {
    return await readPair(c, pairId);
  } catch (e) {
    if (e instanceof BotPeerError) return undefined;
    throw e;
  }
}

function refOfSide(s: BotPeerSide): Required<BotRef> {
  return { computerId: s.computer_id, botId: s.bot_id, realm: s.realm === '' || s.realm === undefined ? 'global' : s.realm };
}

/** "Bot gone": the Bot on that computer is not the one the pair was made for. Finishing cannot help; remove it. */
function botChanged(role: 'asker' | 'answerer', bot: BotRef): BotPeerError {
  const who = role === 'asker' ? 'asking' : 'answering';
  return localError('BOT_CHANGED', `The ${who} Bot is not the one this pair was made for (it was deleted or its keys changed). Remove the pair.`, { where: role, bot });
}

/** The Bot is still the one the pair names: same uid and same key fingerprint. */
function matchesSide(b: BotNow, s: BotPeerSide): boolean {
  return b.uid === s.bot_uid && b.messaging.keys?.fingerprint === s.fingerprint;
}

/**
 * Issue a fresh key on r.pair (step 0), then steps 4-8. A lost answer is settled by a read: a new key id means the
 * key was re-issued (the old one no longer works) and its secret is lost, so the pair is half-finished; the same key
 * id means nothing changed.
 */
async function reissueAndInstall(r: Run, a: BotNow, b: BotNow, recoveringCreate = false): Promise<BotPeerPairingResult> {
  const beforeReissue = (e: BotPeerError): BotPeerPairingResult => {
    if (recoveringCreate) throw r.half('reissue_key', e);
    return r.stopped('reissue_key', e, 'none');
  };
  const id = r.pair!.id;
  const oldKey = r.pair!.peer_key?.id;
  // Read before the new key exists, so a contact another run writes after this point fails the install's key fence.
  // A read that cannot tell stops here, before the new key: every install of this run carries a known key.
  const answererHeld = await heldKeyOf(r.c, { ref: b.ref, uid: b.uid, role: 'answerer' }, id);
  if (answererHeld instanceof BotPeerError) return beforeReissue(answererHeld);
  const askerHeld = await heldKeyOf(r.c, { ref: a.ref, uid: a.uid, role: 'asker' }, id);
  if (askerHeld instanceof BotPeerError) return beforeReissue(askerHeld);
  const held: HeldKeys = { answerer: answererHeld, asker: askerHeld };
  r.progress('reissue_key', 'start');
  let created: { pair: BotPeerPair | undefined; holder: SecretHolder } | undefined;
  try {
    created = await r.guarded('reissue_key', async (code) => {
      const res = await r.c.api({ method: 'POST', path: `/api/v1/bot-peers/${enc(id)}/key`, body: { ...otpField(code) }, stepUpField: 'otp_code', credential: true });
      return createdOf(res.data);
    });
  } catch (e) {
    if (!(e instanceof BotPeerError)) throw e;
    if (e.effectUnknown !== true) return beforeReissue(e);
    return settleReissue(r, id, oldKey, e);
  }
  if (created.pair === undefined) {
    created.holder.secret = undefined;
    return settleReissue(r, id, oldKey, malformed('api'));
  }
  r.progress('reissue_key', 'done');
  r.pair = created.pair;
  return installAndActivate(r, a, b, created.holder, held);
}

async function settleReissue(r: Run, id: string, oldKey: string | undefined, err: BotPeerError): Promise<BotPeerPairingResult> {
  const read = await readPairSafe(r.c, id);
  if (read === undefined) return r.stopped('reissue_key', err, 'unknown');
  r.pair = read.pair;
  // The old key still there after a lost or unreadable answer: one read may come before the new key lands, so check
  // again rather than call it unchanged.
  if (read.pair.peer_key?.id === oldKey) return r.stopped('reissue_key', err, 'unknown');
  throw r.half('reissue_key', err);
}

/**
 * Finish a half-finished pair: check both agents and Bots (steps 1-2), issue a fresh key (the old one stops working
 * and the pair goes back to pending), then steps 4-8. A refusal before the fresh key is `stopped` when the pair is known. An unanswered initial read is also `stopped`. A
 * paused pair is not finished (PAIR_STATE, reason `paused`): resume it instead.
 */
export async function finishBotPeer(t: BotPeerTransport, pairId: string, opts: AllowBotPeerOptions = {}): Promise<BotPeerPairingResult> {
  const id = checkPairId(pairId);
  checkConfirmed(opts.confirmed);
  const c = new Calls(t, opts.signal);
  const r = new Run(c, opts);
  return runPairing(r, async () => {
    let pair: BotPeerPair;
    try {
      pair = (await readPair(c, id)).pair;
    } catch (e) {
      if (!(e instanceof BotPeerError) || e.effectUnknown !== true) throw e;
      return r.stopped('reissue_key', e, 'none');
    }
    r.pair = pair;
    // Finish is for a pending or half-set-up active pair: a new key on a paused pair would turn it back on (Resume
    // does that, with its own checks), and a removed one cannot be finished.
    if (pair.state === 'paused') return r.stopped('reissue_key', localError('PAIR_STATE', textOf('PAIR_STATE', 'paused'), { where: 'api', reason: 'paused' }), 'none');
    if (pair.state !== 'pending' && pair.state !== 'active') return r.stopped('reissue_key', localError('PAIR_STATE', undefined, { where: 'api' }), 'none');
    const asker = refOfSide(pair.asker);
    const answerer = refOfSide(pair.answerer);
    const { a, b } = await checkBoth(r, asker, answerer);
    const changed = requireConfirmed(r, a, b);
    if (changed !== undefined) return changed;
    // "Bot gone": the Bot on that computer is not the one the pair was made for. Finishing cannot help; remove it.
    if (!matchesSide(a, pair.asker)) return r.stopped('check_messaging', botChanged('asker', asker), 'none', 'asker');
    if (!matchesSide(b, pair.answerer)) return r.stopped('check_messaging', botChanged('answerer', answerer), 'none', 'answerer');
    return reissueAndInstall(r, a, b);
  });
}

// ─── Pause, resume, remove ──────────────────────────────────────────────────────────────────────────────────────

/** A pair after a change, with where the change stands on the hosts. `hosts: 'applied'` only once every host has it. */
export interface BotPeerChange {
  pair: BotPeerPair;
  propagation: BotPeerPropagation | null;
  hosts: BotPeerHostsState;
}

/**
 * Pause a pair: its key is disabled on every host (`hosts` says whether they all have it yet); the asking Bot learns it
 * from its next refused question. A lost answer is settled by a read.
 */
export async function pauseBotPeer(t: BotPeerTransport, pairId: string, opts: BotPeerCallOptions = {}): Promise<BotPeerChange> {
  const id = checkPairId(pairId);
  const c = new Calls(t, opts.signal);
  let res: { data: unknown; propagation?: unknown };
  try {
    res = await c.api({ method: 'POST', path: `/api/v1/bot-peers/${enc(id)}/pause` });
  } catch (e) {
    if (!(e instanceof BotPeerError) || e.effectUnknown !== true) throw e;
    const read = await readPairSafe(c, id);
    if (read === undefined) throw e;
    // Not paused in one read: the pause may yet land; the error still says it may have taken effect.
    if (read.pair.state !== 'paused') throw localError(e.code, e.message, { where: 'api', ...(e.status !== undefined ? { status: e.status } : {}), effectUnknown: true });
    return { pair: read.pair, propagation: read.propagation, hosts: hostsOf(read.propagation) };
  }
  const pair = projectPair(res.data);
  if (pair === undefined) throw malformed('api');
  const propagation = projectPropagation(res.propagation);
  return { pair, propagation, hosts: hostsOf(propagation) };
}

export interface ResumeBotPeerOptions extends BotPeerCallOptions, BotPeerVerificationOptions {
  onProgress?: (p: BotPeerProgress) => void;
  propagationTimeoutMs?: number;
  propagationPollMs?: number;
}

function resumeNext(result: Exclude<BotPeerPairingResult, { outcome: 'done' }>): BotPeerNextAction[] {
  if (result.outcome === 'stopped' && result.effect === 'unknown') return ['check'];
  const { code, reason } = result.error;
  if (code === 'PAIR_NOT_FOUND' || result.pair?.state === 'removed') return [];
  if (code === 'CONTACT_NOT_FOUND' || code === 'KEY_CHANGED' || (code === 'PAIR_STATE' && result.pair?.state === 'pending')) return ['finish'];
  if (code === 'VERIFICATION_REQUIRED') return ['resume'];
  const auth = (result.error as BotPeerError & { httpAuth?: { renewalUnanswered?: boolean } }).httpAuth;
  if (code === 'SIGN_IN_AGAIN') return auth?.renewalUnanswered ? ['check', 'resume', 'remove'] : [];
  if (code === 'RATE_LIMITED' || code === 'BOT_BUSY' || code === 'AGENT_UNREACHABLE' || code === 'REQUEST_FAILED'
    || code === 'FEATURE_OFF' || code === 'MESSAGING_OFF' || code === 'BOT_URL_UNUSABLE' || code === 'COMPUTER_UNUSABLE'
    || code === 'EMAIL_NOT_VERIFIED' || code === 'ACCOUNT_RESTRICTED' || code === 'PAIR_THROTTLED' || code === 'BOT_FROZEN'
    || (code === 'NOT_ALLOWED' && result.outcome === 'half_finished')
    || (code === 'PAIR_STATE' && reason === 'paused')
    || (code === 'LINK_LIMIT' && reason === 'hourly')
    || (code === 'MESSAGING_UNAVAILABLE' && (reason === 'owner_unknown' || reason === 'computer_mismatch'))) return ['check', 'resume', 'remove'];
  if (code === 'AGENT_UPDATE_NEEDED' || code === 'UNSAFE_CLIENT') return [];
  if (code === 'BOT_NOT_FOUND' || code === 'BOT_CHANGED' || code === 'IDENTITY_CHANGED' || result.outcome === 'half_finished') return ['remove'];
  return [];
}

/**
 * Resume a paused pair: hoody-api resume (step 6; a refusal is `stopped`, nothing changed), wait for the hosts
 * (step 7), then make both contacts active again (step 8, answerer first; this clears the asking Bot's "unusable").
 */
export async function resumeBotPeer(t: BotPeerTransport, pairId: string, opts: ResumeBotPeerOptions = {}): Promise<BotPeerPairingResult> {
  const id = checkPairId(pairId);
  const c = new Calls(t, opts.signal);
  const r = new Run(c, opts, true);
  const result = await runPairing(r, async () => {
    try {
      r.pair = (await readPair(c, id)).pair;
    } catch (e) {
      if (!(e instanceof BotPeerError)) throw e;
      return r.stopped('activate_pair', e, 'none');
    }
    r.stoppedActivate = true;
    r.progress('activate_pair', 'start');
    try {
      const res = await r.guarded('resume', (code) => c.api({ method: 'POST', path: `/api/v1/bot-peers/${enc(id)}/resume`, body: { ...otpField(code) }, stepUpField: 'otp_code', credential: true }));
      const next = projectPair(res.data);
      if (next === undefined) throw malformed('api');
      r.pair = next;
    } catch (e) {
      if (!(e instanceof BotPeerError)) throw e;
      if (e.effectUnknown !== true) {
        if (e.code === 'PAIR_STATE') {
          const current = await readPairSafe(c, id);
          if (current !== undefined) r.pair = current.pair;
        }
        return r.stopped('activate_pair', e, 'none');
      }
      const read = await readPairSafe(c, id);
      if (read === undefined) return r.stopped('activate_pair', e, 'unknown');
      r.pair = read.pair;
      // Still paused in one read: the resume may yet land, so check again rather than call it unchanged.
      if (read.pair.state !== 'active') return r.stopped('activate_pair', e, 'unknown');
    }
    r.progress('activate_pair', 'done');
    r.stoppedActivate = false;
    r.keyId = r.pair!.peer_key?.id;
    await waitHosts(r);
    const p = r.pair!;
    const asker = refOfSide(p.asker);
    const answerer = refOfSide(p.answerer);
    await activateContacts(r, [
      { ref: answerer, uid: p.answerer.bot_uid, role: 'answerer' },
      { ref: asker, uid: p.asker.bot_uid, role: 'asker' },
    ]);
    let sessions: { asker: boolean; answerer: boolean } | undefined;
    const deadline = timedSignal(2_000, c.signal);
    try {
      const [a, b] = await raceDeadline(Promise.all([
        readSessionReady(c, asker, p.asker.bot_uid, 'asker', deadline.signal),
        readSessionReady(c, answerer, p.answerer.bot_uid, 'answerer', deadline.signal),
      ]), deadline.signal);
      if (a !== undefined && b !== undefined) sessions = { asker: a, answerer: b };
    } catch (e) {
      // The pair was resumed even when its conversations could not be read.
      if (!(e instanceof BotPeerError) && !(e instanceof DeadlineHit) && !isAbort(e, c.signal)) throw e;
    } finally {
      deadline.abort();
      deadline.clear();
    }
    return {
      outcome: 'done', pair: r.pair!, propagation: r.propagation, hosts: hostsOf(r.propagation),
      ...(sessions !== undefined ? { sessions } : {}),
      ...(await c.answererLinkOff(r.pair!) ? { answererLinkOff: true as const } : {}),
    };
  });
  return result.outcome === 'done' ? result : { ...result, next: resumeNext(result) };
}

/** One Bot whose contact for a removed pair may still need removing. Enough to retry without the account record. */
export interface BotPeerCleanupSide {
  computerId: string;
  realm: string;
  botId: string;
  /** Fences the delete to this Bot (a replaced Bot has no contact of this pair). */
  botUid?: string;
}

/** What contact cleanup needs after a pair is removed; keep it to retry later with cleanupBotPeerContacts. */
export interface BotPeerCleanupReceipt {
  pairId: string;
  asker?: BotPeerCleanupSide;
  answerer?: BotPeerCleanupSide;
}

export interface BotPeerSideCleanup {
  /** The contact is gone (removed now, or there was none). */
  removed: boolean;
  /** Why it is still there: the agent could not be reached or looked up, or it is not ready (owner not known yet). */
  error?: BotPeerError;
}

export interface BotPeerCleanupResult {
  asker?: BotPeerSideCleanup;
  answerer?: BotPeerSideCleanup;
  /** The sides still to clean, or null when both are done. */
  remaining: BotPeerCleanupReceipt | null;
}

export interface BotPeerRemoveResult extends BotPeerChange {
  /** Best-effort contact removal on each agent; a failure is shown, the pair stays removed. */
  asker: BotPeerSideCleanup;
  answerer: BotPeerSideCleanup;
  /** The full receipt (pair id, both computers and Bots): retry contact cleanup from it with cleanupBotPeerContacts. */
  receipt: BotPeerCleanupReceipt;
  /** The sides still to clean, or null when both are done. */
  remaining: BotPeerCleanupReceipt | null;
}

function cleanupSideOf(s: BotPeerSide): BotPeerCleanupSide {
  return { computerId: s.computer_id, realm: s.realm, botId: s.bot_id, botUid: s.bot_uid };
}

function normalCleanupSide(side: BotPeerCleanupSide | undefined, what: string): BotPeerCleanupSide | undefined {
  if (side === undefined) return undefined;
  const ref = normalBot(side, what);
  const uid = side.botUid;
  if (uid === undefined) return ref;
  if (typeof uid !== 'string' || !BOT_UID_RE.test(uid)) throw localError('INVALID_INPUT', 'A Bot uid is a lowercase UUID.');
  return { ...ref, botUid: uid };
}

async function dropContact(c: Calls, pairId: string, ref: BotPeerCleanupSide, role: 'asker' | 'answerer'): Promise<BotPeerSideCleanup> {
  try {
    await c.agent(ref, role, {
      method: 'DELETE', path: botPath(ref, `/peers/${enc(pairId)}`),
      ...(ref.botUid !== undefined ? { query: { expect_uid: ref.botUid } } : {}),
    });
    return { removed: true };
  } catch (e) {
    if (isAbort(e, c.signal)) throw e;
    if (!(e instanceof BotPeerError)) return { removed: false, error: localError('REQUEST_FAILED', undefined, { where: role, bot: ref }) };
    // The computer could not be looked up: nothing reached its agent.
    if (LOOKUP_ERRORS.has(e)) return { removed: false, error: e };
    // The agent says there is no such contact, no such Bot, or a Bot that is not this one: nothing of the pair is left.
    if (e.code === 'CONTACT_NOT_FOUND' || e.code === 'BOT_CHANGED' || (e.code === 'BOT_NOT_FOUND' && e.remoteCode === 'not_found')) return { removed: true };
    return { removed: false, error: e };
  }
}

function remainingOf(pairId: string, sides: { asker?: [BotPeerCleanupSide, BotPeerSideCleanup]; answerer?: [BotPeerCleanupSide, BotPeerSideCleanup] }): BotPeerCleanupReceipt | null {
  const out: BotPeerCleanupReceipt = { pairId };
  if (sides.asker !== undefined && !sides.asker[1].removed) out.asker = { ...sides.asker[0] };
  if (sides.answerer !== undefined && !sides.answerer[1].removed) out.answerer = { ...sides.answerer[0] };
  return out.asker === undefined && out.answerer === undefined ? null : out;
}

/**
 * Remove a pair's contact from the Bots a receipt names (best effort, both at once). Works without the account
 * record, so it can be retried after the pair is gone (for example once a computer that was off is back).
 */
export async function cleanupBotPeerContacts(t: BotPeerTransport, receipt: BotPeerCleanupReceipt, opts: BotPeerCallOptions = {}): Promise<BotPeerCleanupResult> {
  if (receipt === null || typeof receipt !== 'object') throw localError('INVALID_INPUT', 'Give the receipt of the removed pair.');
  const pairId = checkPairId(receipt.pairId);
  const askingBot = normalCleanupSide(receipt.asker, 'Asking Bot');
  const answeringBot = normalCleanupSide(receipt.answerer, 'Answering Bot');
  if (askingBot === undefined && answeringBot === undefined) throw localError('INVALID_INPUT', 'Name at least one Bot to clean up.');
  const c = new Calls(t, opts.signal);
  const [asker, answerer] = await Promise.all([
    askingBot ? dropContact(c, pairId, askingBot, 'asker') : Promise.resolve(undefined),
    answeringBot ? dropContact(c, pairId, answeringBot, 'answerer') : Promise.resolve(undefined),
  ]);
  return {
    ...(asker !== undefined ? { asker } : {}),
    ...(answerer !== undefined ? { answerer } : {}),
    remaining: remainingOf(pairId, {
      ...(asker !== undefined ? { asker: [receipt.asker!, asker] as [BotPeerCleanupSide, BotPeerSideCleanup] } : {}),
      ...(answerer !== undefined ? { answerer: [receipt.answerer!, answerer] as [BotPeerCleanupSide, BotPeerSideCleanup] } : {}),
    }),
  };
}

/**
 * Remove a pair, then remove its contact on both agents, best effort. A repeat DELETE returns the removed pair
 * so the cleanup can be retried by id. If the first DELETE has no answer and the pair is no longer readable,
 * a repeat DELETE can confirm removal. If it says the pair was not found, the outcome stays unknown and the
 * error carries the earlier Bot references when available. Once removal is confirmed, an abort carries the
 * cleanup receipt when those references are known.
 */
export async function removeBotPeer(t: BotPeerTransport, pairId: string, opts: BotPeerCallOptions = {}): Promise<BotPeerRemoveResult> {
  const id = checkPairId(pairId);
  const c = new Calls(t, opts.signal);
  const before = await readPairSafe(c, id);
  let removed: Awaited<ReturnType<typeof deletePair>> | undefined;
  try {
    removed = await deletePair(c, id);
  } catch (e) {
    if (!(e instanceof BotPeerError) || e.effectUnknown !== true) throw e;
    try {
      await readPair(c, id);
    } catch (readErr) {
      if (!(readErr instanceof BotPeerError)) throw readErr;
      if (readErr.code !== 'PAIR_NOT_FOUND') throw e;
      removed = await deletePair(c, id).catch((retryError: unknown) => {
        if (before?.pair.id === id && isAbort(retryError, c.signal)) {
          throw removalAbort(c.signal, retryError, removalReceipt(before.pair));
        }
        if (!(retryError instanceof BotPeerError)) throw retryError;
        if (before?.pair.id !== id) throw e;
        // A repeat DELETE can return a removed record. A 404 can mean the pair left this realm.
        if (retryError.code === 'PAIR_NOT_FOUND') throw Object.assign(e, { receipt: removalReceipt(before.pair) });
        return { pair: { ...before.pair, state: 'removed' as const, peer_key: null }, propagation: null };
      });
    }
    if (removed === undefined) throw e;
  }
  return cleanRemovedPair(c, removed);
}

/** Reconcile an unanswered removal using one DELETE. Only its removed record authorizes contact cleanup. @internal */
export async function confirmBotPeerRemoval(t: BotPeerTransport, pairId: string): Promise<BotPeerRemoveResult> {
  const id = checkPairId(pairId);
  const c = new Calls(t, undefined);
  return cleanRemovedPair(c, await deletePair(c, id));
}

async function deletePair(c: Calls, id: string): Promise<{ pair: BotPeerPair; propagation: BotPeerPropagation | null }> {
  const res = await c.api({ method: 'DELETE', path: `/api/v1/bot-peers/${enc(id)}` });
  const pair = projectPair(res.data);
  if (pair?.id !== id || pair.state !== 'removed') throw malformed('api');
  return { pair, propagation: projectPropagation(res.propagation) };
}

function removalReceipt(pair: BotPeerPair): BotPeerCleanupReceipt {
  return { pairId: pair.id, asker: cleanupSideOf(pair.asker), answerer: cleanupSideOf(pair.answerer) };
}

async function cleanRemovedPair(c: Calls, { pair, propagation }: Awaited<ReturnType<typeof deletePair>>): Promise<BotPeerRemoveResult> {
  const id = pair.id;
  const receipt = removalReceipt(pair);
  let asker: BotPeerSideCleanup;
  let answerer: BotPeerSideCleanup;
  try {
    [asker, answerer] = await Promise.all([dropContact(c, id, receipt.asker!, 'asker'), dropContact(c, id, receipt.answerer!, 'answerer')]);
  } catch (e) {
    // The pair is removed; only the contact cleanup was cut short. The abort error carries what is needed to finish it.
    if (isAbort(e, c.signal)) throw removalAbort(c.signal, e, receipt);
    throw e;
  }
  return {
    pair, propagation, hosts: hostsOf(propagation), asker, answerer, receipt,
    remaining: remainingOf(id, { asker: [receipt.asker!, asker], answerer: [receipt.answerer!, answerer] }),
  };
}

// ─── Reading pairs ──────────────────────────────────────────────────────────────────────────────────────────────

/**
 * A contact as seen from its Bot's agent. `stale_key`: the contact holds another key than the pair's current one
 * (an older or interleaved Finish). `messaging_off`: the Bot has messaging off or reports no keys (it cannot message).
 */
export type BotPeerContactState =
  | 'active' | 'pending' | 'unusable' | 'missing' | 'stale_key' | 'messaging_off'
  | 'bot_gone' | 'agent_update_needed' | 'unreachable' | 'not_read';

export interface BotPeerSideView {
  role: 'asker' | 'answerer';
  bot: Required<BotRef> & { botUid: string };
  /** The Bot's name as its agent reports it (null when not read). */
  name: string | null;
  /** The fingerprint the pair records and its display form. */
  fingerprint: string;
  fingerprintDisplay: string;
  /** The Bot's current fingerprint equals the recorded one: true, false (another Bot or other keys), null (not checked). */
  fingerprintMatch: boolean | null;
  /** The fingerprint the Bot reports now (null when it was not read or reports no keys). */
  currentFingerprint: string | null;
  contact: BotPeerContactState;
  /** Why the contact is unusable (one of the "permission gone" refusals, or `other`); null otherwise. */
  unusableCode: AgentBotPeerUnusableCode | 'other' | null;
}

export type BotPeerStatus = 'active' | 'paused' | 'half_finished' | 'messaging_off' | 'bot_gone' | 'removed' | 'unknown';
export type BotPeerAction = 'pause' | 'resume' | 'finish' | 'remove';

export interface BotPeerView {
  pair: BotPeerPair;
  /** The answerer link's propagation (getBotPeer only; null in a list). */
  propagation: BotPeerPropagation | null;
  hosts: BotPeerHostsState;
  status: BotPeerStatus;
  asker: BotPeerSideView;
  answerer: BotPeerSideView;
  /** Whether messaging is active in each Bot's running conversation, when verified for an active pair. */
  sessions?: { asker: boolean; answerer: boolean };
  actions: BotPeerAction[];
}

export interface ListBotPeersOptions extends BotPeerCallOptions {
  /** Pairs where this Bot asks or answers (its uid is read from its agent). */
  bot?: BotRef;
  /** Pairs touching this computer. */
  computerId?: string;
  /** Read both agents' contact state (default true). */
  contacts?: boolean;
}

/** What one Bot's agent says about it, read once per Bot per call. */
interface BotSnapshot {
  state: 'ok' | 'bot_gone' | 'agent_update_needed' | 'unreachable';
  uid?: string;
  name?: string;
  enabled?: boolean;
  active?: boolean;
  sessionId?: string;
  fingerprint?: string;
  contacts?: Map<string, { state: string; unusableCode: string | null; keyId: string | undefined }>;
}

function botKey(b: Required<BotRef>): string {
  return `${b.computerId}/${b.realm}/${b.botId}`;
}

async function snapshot(c: Calls, bot: Required<BotRef>, role: 'asker' | 'answerer'): Promise<BotSnapshot> {
  try {
    if (!(await c.supported(bot.computerId, role))) return { state: 'agent_update_needed' };
    const { uid, name, sessionId } = await readBot(c, bot, role);
    const m = await readMessaging(c, bot, role);
    const list = await c.agent(bot, role, { method: 'GET', path: botPath(bot, '/peers'), fresh: true });
    const contacts = new Map<string, { state: string; unusableCode: string | null; keyId: string | undefined }>();
    const rows = isRecord(list) && Array.isArray(list.peers) ? list.peers : [];
    for (const row of rows as unknown[]) {
      if (!isRecord(row) || typeof row.pair_id !== 'string' || !PAIR_ID_RE.test(row.pair_id)) continue;
      contacts.set(row.pair_id, { state: str(row.state) ?? '', unusableCode: strOrNull(row.unusable_code), keyId: contactKeyId(row) });
    }
    return { state: 'ok', uid, name, enabled: m.enabled, active: m.active, ...(sessionId !== undefined ? { sessionId } : {}), ...(m.keys !== null ? { fingerprint: m.keys.fingerprint } : {}), contacts };
  } catch (e) {
    if (isAbort(e, c.signal)) throw e;
    if (e instanceof BotPeerError) {
      if (e.code === 'BOT_NOT_FOUND' && e.status === 404 && !LOOKUP_ERRORS.has(e)) return { state: 'bot_gone' };
      if (e.code === 'AGENT_UPDATE_NEEDED') return { state: 'agent_update_needed' };
    }
    return { state: 'unreachable' };
  }
}

function sideView(role: 'asker' | 'answerer', side: BotPeerSide, pair: BotPeerPair, snap: BotSnapshot | undefined): BotPeerSideView {
  const ref = refOfSide(side);
  let contact: BotPeerContactState = 'not_read';
  let unusableCode: BotPeerSideView['unusableCode'] = null;
  let name: string | null = null;
  let match: boolean | null = null;
  const current = snap !== undefined && snap.state === 'ok' && snap.fingerprint !== undefined ? snap.fingerprint : null;
  if (snap !== undefined) {
    if (snap.state !== 'ok') contact = snap.state;
    else if (snap.uid !== side.bot_uid || (snap.fingerprint !== undefined && snap.fingerprint !== side.fingerprint)) {
      contact = 'bot_gone';
      match = false;
    } else {
      name = snap.name ?? null;
      // No keys: nothing to compare (not checked), and the Bot cannot message.
      match = snap.fingerprint !== undefined ? true : null;
      if (snap.fingerprint === undefined || snap.enabled !== true) contact = 'messaging_off';
      else {
        const row = snap.contacts?.get(pair.id);
        if (row === undefined) contact = 'missing';
        else if (pair.peer_key !== null && row.keyId !== undefined && row.keyId !== pair.peer_key.id) contact = 'stale_key';
        else {
          contact = row.state === 'active' || row.state === 'pending' || row.state === 'unusable' ? row.state : 'missing';
          if (row.state === 'unusable') unusableCode = row.unusableCode !== null && UNUSABLE_CODES.has(row.unusableCode) ? row.unusableCode as AgentBotPeerUnusableCode : 'other';
        }
      }
    }
  }
  return {
    role, bot: { ...ref, botUid: side.bot_uid }, name, fingerprint: side.fingerprint, fingerprintDisplay: formatBotFingerprint(side.fingerprint),
    fingerprintMatch: match, currentFingerprint: current, contact, unusableCode,
  };
}

const INCOMPLETE: readonly BotPeerContactState[] = ['pending', 'unusable', 'missing', 'stale_key'];
const UNKNOWN: readonly BotPeerContactState[] = ['unreachable', 'agent_update_needed'];

function viewOf(pair: BotPeerPair, snaps: Map<string, BotSnapshot> | undefined, propagation: BotPeerPropagation | null): BotPeerView {
  const askerSnap = snaps?.get(botKey(refOfSide(pair.asker)));
  const answererSnap = snaps?.get(botKey(refOfSide(pair.answerer)));
  const asker = sideView('asker', pair.asker, pair, askerSnap);
  const answerer = sideView('answerer', pair.answerer, pair, answererSnap);
  const contacts = [asker.contact, answerer.contact];
  let status: BotPeerStatus;
  let actions: BotPeerAction[];
  if (pair.state === 'removed') {
    status = 'removed';
    actions = [];
  } else if (contacts.includes('bot_gone')) {
    status = 'bot_gone';
    actions = ['remove'];
  } else if (pair.state === 'paused') {
    status = 'paused';
    // A system pause can be resumed only once both computers are the owner's again: offered when both Bots were read.
    const bothReached = askerSnap?.state === 'ok' && answererSnap?.state === 'ok';
    actions = pair.paused_reason === 'owner' || bothReached ? ['resume', 'remove'] : ['remove'];
  } else if (pair.state === 'pending') {
    status = 'half_finished';
    actions = ['finish', 'remove'];
  } else if (contacts.some((s) => INCOMPLETE.includes(s))) {
    // A contact known to be incomplete outranks one that could not be read.
    status = 'half_finished';
    actions = ['finish', 'pause', 'remove'];
  } else if (contacts.includes('messaging_off')) {
    status = 'messaging_off';
    actions = ['pause', 'remove'];
  } else if (contacts.some((s) => UNKNOWN.includes(s))) {
    status = 'unknown';
    actions = ['pause', 'remove'];
  } else {
    status = 'active';
    actions = ['pause', 'remove'];
  }
  const askerReady = sessionReady(askerSnap?.active, askerSnap?.sessionId);
  const answererReady = sessionReady(answererSnap?.active, answererSnap?.sessionId);
  const sessions = status === 'active' && askerReady !== undefined && answererReady !== undefined
    ? { sessions: { asker: askerReady, answerer: answererReady } }
    : {};
  return { pair, propagation, hosts: hostsOf(propagation), status, asker, answerer, actions, ...sessions };
}

async function snapshotsFor(c: Calls, pairs: BotPeerPair[]): Promise<Map<string, BotSnapshot>> {
  const want = new Map<string, { ref: Required<BotRef>; role: 'asker' | 'answerer' }>();
  for (const p of pairs) {
    for (const [side, role] of [[p.asker, 'asker'], [p.answerer, 'answerer']] as const) {
      const ref = refOfSide(side);
      if (!want.has(botKey(ref))) want.set(botKey(ref), { ref, role });
    }
  }
  const out = new Map<string, BotSnapshot>();
  // A few Bots at a time: each costs three reads on its agent.
  const queue = [...want.entries()];
  const worker = async (): Promise<void> => {
    for (let next = queue.shift(); next !== undefined; next = queue.shift()) {
      out.set(next[0], await snapshot(c, next[1].ref, next[1].role));
    }
  };
  await Promise.all(Array.from({ length: Math.min(4, queue.length) }, worker));
  return out;
}

const LIST_PAGE_MAX = 200;

/** Every pair the account holds (optionally for one Bot or one computer), merged with both agents' contact state. */
export async function listBotPeers(t: BotPeerTransport, opts: ListBotPeersOptions = {}): Promise<BotPeerView[]> {
  const c = new Calls(t, opts.signal);
  const query: Record<string, string> = {};
  if (opts.bot !== undefined) {
    const ref = normalBot(opts.bot, 'Bot');
    await c.requireSupported(ref, 'asker');
    query.bot_uid = (await readBot(c, ref, 'asker')).uid;
  }
  if (opts.computerId !== undefined) {
    const id = typeof opts.computerId === 'string' ? opts.computerId.toLowerCase() : '';
    if (!COMPUTER_ID_RE.test(id)) throw localError('INVALID_INPUT', 'The computer id must be 24 hexadecimal characters.');
    query.computer_id = id;
  }
  const pairs: BotPeerPair[] = [];
  let cursor: string | undefined;
  for (let page = 0; page < LIST_PAGE_MAX; page++) {
    const res = await c.api({ method: 'GET', path: '/api/v1/bot-peers', query: { ...query, ...(cursor !== undefined ? { cursor } : {}) }, fresh: true });
    const data = res.data;
    if (!isRecord(data) || !Array.isArray(data.bot_peers)) throw malformed('api');
    for (const p of data.bot_peers) {
      const pair = projectPair(p);
      if (pair !== undefined) pairs.push(pair);
    }
    const nextCursor = typeof data.next_cursor === 'string' && data.next_cursor !== '' ? data.next_cursor : undefined;
    if (nextCursor === undefined || nextCursor === cursor) break;
    if (page === LIST_PAGE_MAX - 1) {
      throw localError('REQUEST_FAILED', 'The Bot pair list is incomplete. Try listing pairs for one Bot or computer.', { where: 'api' });
    }
    cursor = nextCursor;
  }
  const snaps = opts.contacts === false ? undefined : await snapshotsFor(c, pairs);
  return pairs.map((p) => viewOf(p, snaps, null));
}

/** One pair, merged with both agents' contact state (unless `contacts: false`), and its propagation. */
export async function getBotPeer(t: BotPeerTransport, pairId: string, opts: BotPeerCallOptions & { contacts?: boolean } = {}): Promise<BotPeerView> {
  const id = checkPairId(pairId);
  const c = new Calls(t, opts.signal);
  const { pair, propagation } = await readPair(c, id);
  const snaps = opts.contacts === false ? undefined : await snapshotsFor(c, [pair]);
  return viewOf(pair, snaps, propagation);
}
