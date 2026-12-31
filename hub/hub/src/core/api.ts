// api.ts: the one request helper.
//
// Contract:
//   - api(route, input) sends one declared route (routes.ts). Anything else is refused unsent.
//   - Scopes. base: this page's Hoody API. realm: the captured realm's host (hubApiBase). agent: the
//     computer's agent at its named URL, credentials omitted, never a bearer or X-Hoody-* header (the login a person
//     gave for a computer that asks for one: computer-login.ts), realm= as the route's realm kind allows (default: the captured realm, or a token session's pin). kit: a Hoody
//     Kit program (kit.ts). The host is the route table's alone: account-wide routes (BASE_ONLY) always go
//     to the base host, a membership move (realm_ids) only as a base PATCH/PUT of the full new set, a Global
//     Bot create only on base. A mailbox's or mail domain's realm set (an empty set is valid there) and a mailbox's
//     project_id go to the base host whatever the route's scope. A token session sends every Hoody API call to its
//     pinned realm's host and refuses account-only routes unsent (TOKEN_SESSION_REFUSED: the BASE_ONLY table, a realm
//     set; pinned to one realm, also a route declared baseOnly that needs a leaf and a mailbox's project_id), and a call
//     its token lacks the leaf for (routePerms.ts, token.ts tokenLack) unsent as TOKEN_LACKS with `perm`.
//   - A change is any method but GET and HEAD, and a kit GET its route declares a change (routes.ts change: a
//     create-or-get); its rejections carry change: true.
//   - Framed pages refuse every change, in every scope, and the sensitive reads (shared.js's list), unsent.
//   - alive(ctx) is checked before every send, the refresh retry and the 2FA retry; the 2FA retry keeps the
//     captured host. A call whose context is dead is not sent: superseded {status: 401, superseded} when the
//     session changed, else stale.
//   - change outcomes. A read's answer that arrives after the context died is dropped (kind 'stale'). A change that
//     was sent and whose answer is lost, late, any 5xx, a 2xx the transport could not use, or any answer at all
//     (a refusal included) that arrives after the context died, is pending (kind 'pending'): it may have gone
//     through (a refusal may answer a repeat of an earlier send whose outcome is unknown), it is never reported as
//     cancelled, and it must never be resent blindly; read it back. Only a change that was never sent reads
//     not_sent. While the context lives, a 4xx is a definite refusal, except a 409 saying the same request is still
//     running, or a 404 or 409 whose code the route lists in unknownCodes (routes.ts): that change may be under
//     way, so it is pending too, decided before any 2FA handling. Pending shows one notice per context (onPending) unless the caller recovers it itself
//     while its context lives (recovers), or reads from the answer's details what became of every step (proven).
//   - Rejections carry kind 'not_sent' | 'stale' | 'pending' for those outcomes; an answered refusal is
//     passed on as its transport made it (a copy). A secret call (route.secret or a scrub) has its
//     rejection rebuilt from safe fields only: no data, details or message, and a code only when it is one
//     of the route's fixed codes (one exception: a 409 with a code the route opts in by name, Route.jobIdOn, keeps
//     details.job_id when it is a short id; bareRejection). A scrub sees every raw success answer exactly once, before the liveness
//     check, also an answer that is then dropped; a scrub that throws settles the call with no result.
//   - Every Hoody API change is sent as the user this page shows (or the captured account before the
//     identity is known) and goes through the 2FA step: OTP_REQUIRED asks the shell's prompt for a code and
//     retries with otp_code, until the user cancels. A token session cannot do 2FA. The prompt belongs to the page that
//     started the change: once the person has moved to another page, no prompt is shown and the change ends cancelled.
//   - Only a request that reached the send point (onSend) can be pending, and only those are open for the
//     sign-out warning (openMutations).
//   - idem on a Hoody API route (routes.ts): the call must carry a key of newKey()'s shape (else IDEMPOTENCY_KEY_INVALID,
//     unsent), sent as Idempotency-Key on the request and every retry of it (refresh, 2FA); a key on any other base or
//     realm route is refused the same way.
//   - hoodyLeg (kit-io.ts downloadApi / uploadApi only): the same rules for a Hoody API bytes route (the answer is a
//     file's bytes, HoodyBytes) or rawBody route (the body is a file's bytes, the answer JSON). api() refuses both
//     (routes.ts build: ROUTE_NOT_ALLOWED); an upload never takes the 2FA step (its body cannot carry a code).
import { alive, capture, identity, page, sessionGone, tokenRealm, tokenSession, vgen, type Ctx } from './ctx';
import { admit, agentRealm, isMintedKey, rejection, send as kitSend, type KitPlan } from './kit';
import { edgeSays } from './edgeCodes';
import { noteRulesWrite } from './shut-note';
import { loginCauseOf, type LoginCause } from './loginCause';
import { answerTickets, settleTickets, type SpentTickets } from './ticket';
import { otpPrompt } from './otp';
import { build, buildRequest, IF_MATCH, IF_MATCH_ETAG, isChangeCall, isDeclared, type CallInput, type Route } from './routes';
import { API_BASE, hubApiBase, isFramed, sessionUid, shared, type ApiCallOpts, type HubErrorBase } from './session';
import { tokenLack, tokenLacked } from './token';
import { needsNoLeaf } from './routePerms';
import { routeLabel, traceIdOf } from './trace-id';
import { hostEnv } from './host-env';
import { lockoutSeconds } from './lockout';
import { transport } from './transport';
import { isRealmId } from './realm-id';
import { maintenanceError } from './maintenance';

export interface HubError extends HubErrorBase {
  /** Outcome kinds set here: 'not_sent', 'stale', 'pending'. A transport's answered refusal keeps its own kind. */
  kind?: string;
  /** A token session's refusal (TOKEN_LACKS unsent, or a 403 token.ts named): the permission leaf the token lacks,
   *  null when nothing names it. A routePerms.ts leaf only, never server text. */
  perm?: string | null;
  /** An agent route's refuses code (routes.ts): the agent said it refused before applying anything. A definite refusal
   *  whatever the status (a 5xx or a 200 tool envelope included); set by kit.ts only. */
  notApplied?: boolean;
  /** With the code COMPUTER_LOGIN only (kit.ts): the address that asks for a login (computer-login.ts loginWanted). */
  loginAt?: string;
  /** With the code restriction_unknown only, on an answer rebuilt without its details: why the agent cannot tell (loginCause.ts). */
  loginCause?: LoginCause;
  /** The computer an answered agent or kit call went to (kit.ts), for the words' way on (errors.ts errorComputer). */
  computer?: string;
  /** The shell's toast named this refusal (token.ts notice 'notAllowed'): a page's error toast steps aside for it. */
  tokenSaid?: true;
  /** A keepDetails route's (routes.ts) pending answer whose details were over DETAILS_MAX: none are kept (keptDetails). */
  detailsDropped?: true;
  /** A keepDataOn route's refusal: the named, checked and bounded fields of its answer's data (keptData). */
  refusalData?: Record<string, string[]>;
}

export type Outcome = 'done' | 'pending' | 'failed' | 'not_sent' | 'stale';

// ---- host table ----
// Always the base host, whatever scope a caller names: account-wide data and the routes a realm host
// refuses with 403 (notification acks, retry-setup, auth/sessions, runtime). The referral program
// is the account's own: its unknown-outcome hold is one hold whatever realm the view shows. So are
// the member's support tickets (the API refuses every member route on a realm host).
export const BASE_ONLY: readonly RegExp[] = [
  /^\/realms(?:\/|$)/, /^\/auth\/tokens(?:\/|$)/, /^\/vault(?:\/|$)/, /^\/users(?:\/|$)/,
  /^\/notifications(?:\/|$)/, /^\/wallet(?:\/|$)/, /^\/offers(?:\/|$)/, /^\/reservations(?:\/|$)/,
  /^\/subserver-plans(?:\/|$)/, /^\/servers\/available$/, /^\/servers\/[^/]+\/(?:rent|runtime)$/,
  /^\/rentals\/[^/]+\/runtime$/, /^\/referrals(?:\/|$)/, /^\/support(?:\/|$)/,
  // Domains are the account's own (the API refuses realm hosts and realm-bound keys): a token session is refused unsent.
  /^\/domains(?:\/|$)/,
];
/** A Hoody API change to realm-owned data (its unknown-outcome lock is filed under the realm, query.ts changeScope): a
 *  realm-host route that is not base-only. A base route, or one the table sends to the base host, is
 *  account-wide. Agent and kit routes act on a computer: changeScope files them under it, and under the realm
 *  only when the call sends one (an agent route whose realm kind is not 'none'). */
export function realmScopedRoute(route: Route): boolean {
  return route.scope === 'realm' && !route.baseOnly && !BASE_ONLY.some((re) => re.test(route.path));
}
const MEMBERSHIP = /^\/(?:projects\/[^/]+\/)?computers\/[^/]+$/;
// A mailbox's or a mail domain's realm set: moved on the base host only, as a computer's, but an empty set is valid
// there (the item is then seen on the base host alone).
const MAIL_MEMBERSHIP = /^\/mail\/(?:mailboxes|domains)\/[^/]+$/;
// A mailbox shared with a project (project_id, set or cleared): the same place rule as its realm set.
const MAIL_PROJECT = /^\/mail\/mailboxes\/[^/]+$/;
const changesMailPlace = (m: string, path: string, body: unknown): boolean =>
  (m === 'PATCH' || m === 'PUT') && ((MAIL_MEMBERSHIP.test(path) && has(body, 'realm_ids')) || (MAIL_PROJECT.test(path) && has(body, 'project_id')));

function has(o: unknown, k: string): o is Record<string, unknown> {
  return !!o && typeof o === 'object' && Object.hasOwn(o, k);
}
function globalBot(m: string, path: string, body: unknown): boolean {
  if (m !== 'POST' || path !== '/bot-urls' || !has(body, 'bot')) return false;
  const b = body.bot as Record<string, unknown> | null;
  return !!b && typeof b === 'object' && b.realm === 'global';
}

/** The Hoody API host for (method, path, body, scope, realm): {base} or {refused: code}. `template`: the route's declared
 *  path, when known (a token session lets a base-only route that needs no leaf, routePerms.ts, keep its pinned host). */
export function hoodyRoute(m: string, path: string, body: unknown, scope: 'base' | 'realm', realm: string, baseOnly = false, template?: string): { base: string } | { refused: string } {
  if (tokenSession()) return tokenRoute(m, path, body, baseOnly && !(template !== undefined && needsNoLeaf(m, template)));
  // Moving a container between realms: a realm host merges its own realm back in, so only a base PATCH
  // with the full new realm_ids set moves it.
  if ((m === 'PATCH' || m === 'PUT') && MEMBERSHIP.test(path) && has(body, 'realm_ids')) {
    const ids = body.realm_ids;
    if (!Array.isArray(ids) || !ids.length || ids.some((r) => !isRealmId(r))) return { refused: 'MEMBERSHIP_SET_INVALID' };
    return scope === 'base' ? { base: API_BASE } : { refused: 'MEMBERSHIP_ON_BASE_ONLY' };
  }
  // A mailbox's or domain's realm set (whole set, empty allowed) or a mailbox's project: the base host, whatever scope
  // the route declares (the mailbox route carries other settings that follow the realm).
  if (changesMailPlace(m, path, body)) {
    const ids = has(body, 'realm_ids') ? body.realm_ids : [];
    if (!Array.isArray(ids) || ids.some((r) => !isRealmId(r))) return { refused: 'MEMBERSHIP_SET_INVALID' };
    return { base: API_BASE };
  }
  if (baseOnly || BASE_ONLY.some((re) => re.test(path))) return { base: API_BASE };
  // Global Bots are created on the base host only.
  if (globalBot(m, path, body)) return { base: API_BASE };
  return { base: scope === 'realm' ? hubApiBase(realm) : API_BASE };
}

// Under a token pin both Hoody API scopes go to the pinned realm's host (base for `all`). Only the identity
// read may cross BASE_ONLY; every other account route, a membership move and a Global Bot create are refused. Pinned to
// one realm, a route declared base-only that needs a leaf (`accountOnly`: account-wide data, e.g. the mail subdomain,
// hooks and forwarding) and a mailbox's project change are refused too: that realm's host would refuse them.
function tokenRoute(m: string, path: string, body: unknown, accountOnly: boolean): { base: string } | { refused: string } {
  const pin = tokenRealm();
  const pinned = !!pin && pin !== 'all';
  const base = pinned ? hubApiBase(pin) : API_BASE;
  if (m === 'GET' && path === '/users/auth/me') return { base };
  if (MEMBERSHIP.test(path) && has(body, 'realm_ids')) return { refused: 'TOKEN_SESSION_REFUSED' };
  if ((m === 'PATCH' || m === 'PUT') && MAIL_MEMBERSHIP.test(path) && has(body, 'realm_ids')) return { refused: 'TOKEN_SESSION_REFUSED' };
  if (pinned && changesMailPlace(m, path, body)) return { refused: 'TOKEN_SESSION_REFUSED' };
  if (pinned && accountOnly) return { refused: 'TOKEN_SESSION_REFUSED' };
  if (globalBot(m, path, body)) return { refused: 'TOKEN_SESSION_REFUSED' };
  if (BASE_ONLY.some((re) => re.test(path))) return { refused: 'TOKEN_SESSION_REFUSED' };
  return { base };
}

// ---- outcome helpers ----
function refusal(code: string): HubError {
  return { kind: 'not_sent', code, notSent: true };
}

// A dead context's rejection: the session ended or changed → the superseded refusal {status: 401,
// superseded: true}; only the generation moved → {stale: true}. Neither is pending.
function gone(ctx: Ctx, notSent: boolean): HubError {
  const e: HubError = sessionGone(ctx) ? { ...shared().supersededAuthError() } : { stale: true };
  e.kind = notSent ? 'not_sent' : 'stale';
  if (notSent) e.notSent = true;
  else if (e.stale) e.notSent = false;
  return e;
}

// A copy of `e` that carries notSent exactly when nothing of the operation went out.
function sentAs(e: unknown, notSent: boolean): unknown {
  if (!e || typeof e !== 'object') return notSent ? { kind: 'not_sent', notSent: true } : e;
  const c: HubError = Object.assign({}, e as HubError);
  if ((e as Error).message !== undefined) c.message = (e as Error).message;
  if (notSent) { c.notSent = true; if (!c.kind) c.kind = 'not_sent'; } else { delete c.notSent; if (c.kind === 'not_sent') delete c.kind; }
  return c;
}

/**
 * A sent change whose answer does not say whether it was applied: no answer (network, timeout, an abort
 * after the send), any 5xx, or a rejection carrying a 2xx. Every 4xx is a definite refusal, except a 404 or 409
 * whose route lists its code in unknownCodes: api() reads the route and makes that one pending too (this function
 * does not; listedUnderWay).
 */
export function unknownOutcome(e: unknown): boolean {
  const x = e as HubError | null;
  if (x && x.notApplied === true) return false;
  return !x || typeof x.status !== 'number' || (x.status === 0 && !x.cancelled) || x.code === 'TIMEOUT'
    || (x.status >= 500 && x.status < 600) || (x.status >= 200 && x.status < 300);
}

/** The most JSON bytes of an answer's details a keepDetails route keeps. */
export const DETAILS_MAX = 8192;
/**
 * The details a keepDetails route's (routes.ts) rejection keeps: a plain copy of the agent's details object when its JSON
 * is at most DETAILS_MAX bytes, else none and detailsDropped (never a part of it). Nothing for any other route, and
 * nothing for an empty or missing object.
 */
export function keptDetails(route: Pick<Route, 'keepDetails' | 'scope'>, e: unknown): { details?: Record<string, unknown>; detailsDropped?: true } {
  if (route.keepDetails !== true || route.scope !== 'agent') return {};
  const d = (e as HubError | null)?.details;
  if (!d || typeof d !== 'object' || Array.isArray(d) || !Object.keys(d).length) return {};
  let json: string;
  try { json = JSON.stringify(d); } catch { return { detailsDropped: true }; }
  if (typeof json !== 'string' || new TextEncoder().encode(json).length > DETAILS_MAX) return { detailsDropped: true };
  return { details: JSON.parse(json) as Record<string, unknown> };
}

/** Whether the caller reads from this answer's kept details what became of every step (CallInput.proven). Never for a route with a key
 *  (the send may repeat an earlier one), an answer without a status, or one whose details are missing or were dropped. */
function saysAll(route: Pick<Route, 'keepDetails' | 'scope' | 'idem'>, input: Pick<CallInput, 'proven'>, e: unknown): boolean {
  const x = e as HubError | null, { details } = keptDetails(route, x);
  if (!input.proven || route.idem || !details || typeof x?.status !== 'number' || !x.status) return false;
  try { return input.proven({ ...(typeof x.code === 'string' ? { code: x.code } : {}), status: x.status, details }) === true; } catch { return false; }
}

/** The most items a kept refusal field holds, by its kind, and the longest item. */
const KEPT_MAX = { addresses: { count: 500, length: 254 }, ids: { count: 500, length: 64 }, time: { count: 1, length: 40 }, word: { count: 1, length: 64 } } as const;
// An address as the Hoody API names it: a local part and a domain. The local part is plain (no space, angle bracket,
// comma, semicolon, quote, parenthesis, bracket, backslash or control character; an apostrophe is a valid local-part
// character, o'neil@x.test) or quoted ("a b"@x.test: any printable character but a quote or backslash between the
// quotes). The domain has none of those. Shown as text only, never as markup.
const KEPT_ADDRESS = /^(?:[^\s@<>,;"()[\]\\\u0000-\u001f\u007f]{1,64}|"[^"\\\u0000-\u001f\u007f]{1,62}")@[^\s@<>,;"'()[\]\\\u0000-\u001f\u007f]{1,190}$/u;
const KEPT_ID = /^[A-Za-z0-9_-]{1,64}$/;
// A time as the Hoody API writes one: a UTC (or offset) ISO 8601 date-time, digits and separators only, that parses.
const KEPT_TIME = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(?::\d{2}(?:\.\d{1,9})?)?(?:Z|[+-]\d{2}:\d{2})$/;
/**
 * The fields a keepDataOn route (routes.ts) keeps of its refusal: only for a code the route names, only the fields it
 * names for that code, each an array of strings of its kind ('addresses': plain email addresses; 'ids': id-shaped
 * strings) within its count and length bounds, or one id-shaped string ('key') or one plain address ('address') kept as a one-item array, or ('time') one
 * date-time string, ('word') one id-shaped string or ('flag') one boolean as 'true' or 'false', each also kept as a one-item list. A field that is missing, not an array, over its bound or holding one
 * item of the wrong kind is dropped whole (never a part of it). Fresh arrays of fresh strings: nothing of the answer's
 * own objects reaches the page. Never logged. undefined when nothing is kept.
 */
export function keptData(route: Pick<Route, 'keepDataOn'>, e: unknown): Record<string, string[]> | undefined {
  const spec = route.keepDataOn;
  const x = e as HubError | null;
  if (!spec || !x || typeof x !== 'object' || typeof x.code !== 'string' || !Object.prototype.hasOwnProperty.call(spec, x.code)) return undefined;
  // A rejection carries the answer in one of two shapes (as core/lockout.ts and source.ts retryWaitOf read it): `data` is the
  // whole answer body, so the fields sit in its own `data` (the web page's client), or `data` is the body's own `data` (the
  // terminal's client). Both are read, the body's own `data` first for each field.
  const body = (x as { data?: unknown }).data;
  const plain = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object' && !Array.isArray(v);
  if (!plain(body)) return undefined;
  const inner = plain(body.data) ? body.data : undefined;
  const out: Record<string, string[]> = {};
  for (const [field, kind] of Object.entries(spec[x.code]!)) {
    const from = [inner, body].find((o) => o !== undefined && Object.prototype.hasOwnProperty.call(o, field));
    const v = from ? from[field] : undefined;
    // One key-shaped word (a limit's name): kept as a one-item list, never anything longer or wider.
    if (kind === 'key') {
      if (typeof v === 'string' && v.length <= KEPT_MAX.ids.length && KEPT_ID.test(v)) out[field] = [String(v)];
      continue;
    }
    // One plain address (the one a refusal names): kept as a one-item list, checked as each item of 'addresses' is.
    if (kind === 'address') {
      if (typeof v === 'string' && v.length <= KEPT_MAX.addresses.length && KEPT_ADDRESS.test(v)) out[field] = [String(v)];
      continue;
    }
    // One true or false (whether a part of the change was put back), kept as a one-item list: 'true' or 'false'.
    if (kind === 'flag') {
      if (typeof v === 'boolean') out[field] = [v ? 'true' : 'false'];
      continue;
    }
    // One whole number (a limit's most), kept as its decimal text: nothing else, nothing larger.
    if (kind === 'count') {
      if (typeof v === 'number' && Number.isSafeInteger(v) && v >= 0 && v <= 1_000_000) out[field] = [String(v)];
      continue;
    }
    const max = KEPT_MAX[kind];
    if (kind === 'time') {
      if (typeof v === 'string' && v.length <= max.length && KEPT_TIME.test(v) && Number.isFinite(Date.parse(v))) out[field] = [String(v)];
      continue;
    }
    // One id-shaped word (a refusal's `field`, a reason), kept as a one-item list.
    if (kind === 'word') {
      if (typeof v === 'string' && v.length <= max.length && KEPT_ID.test(v)) out[field] = [String(v)];
      continue;
    }
    if (!Array.isArray(v) || v.length > max.count) continue;
    const re = kind === 'addresses' ? KEPT_ADDRESS : KEPT_ID;
    if (!v.every((i) => typeof i === 'string' && i.length <= max.length && re.test(i))) continue;
    out[field] = v.map((i) => String(i));
  }
  return Object.keys(out).length ? out : undefined;
}

// A 409 that says the same request is still running (the agent's in_progress for a key whose first request has
// not finished; the API's IDEMPOTENCY_REQUEST_IN_PROGRESS; the agent's gate_decision_pending, a decision for
// the gate still being applied): the first send may still apply. Fixed codes that carry nothing the request sent.
const STILL_RUNNING = ['in_progress', 'IDEMPOTENCY_REQUEST_IN_PROGRESS', 'gate_decision_pending'];

// A secret call's rejection: rebuilt from fields that cannot carry what the request sent. Its code survives when
// the route lists it (codes or unknownCodes), or when it says the request is still running (STILL_RUNNING: outcomeOf
// needs it).
const SAFE_FLAGS = ['notSent', 'stale', 'superseded', 'cancelled', 'framed', 'pending', 'notApplied'] as const;
// A job id the agent names: a short opaque token, nothing longer or wider than an id.
const JOB_ID = /^[A-Za-z0-9_-]{1,64}$/;
function bareRejection(e: HubError, codes: readonly string[] | null, unknownCodes: readonly string[] | null, jobIdOn: readonly string[] | null = null, reasonOn: Readonly<Record<string, readonly string[]>> | null = null): HubError {
  // The Hoody API's maintenance answer (503 API_MAINTENANCE) is a fixed code too: the error words and the panel read it.
  const listed = typeof e.code === 'string' && !!codes && codes.includes(e.code);
  // So is an answer the proxy gives in the computer's place (edgeCodes.ts), with the computer the call went to.
  const edge = edgeSays(e.code) !== null;
  // And a computer's missing login (kit.ts), with the address that asks: both are the Hub's own words, for the notice's Sign in.
  const login = e.code === 'COMPUTER_LOGIN' && typeof e.loginAt === 'string';
  const keep = typeof e.code === 'string' && (listed || (unknownCodes && unknownCodes.includes(e.code)) || STILL_RUNNING.includes(e.code) || maintenanceError(e) || edge || login);
  const c: HubError = { code: keep ? e.code : null };
  // A 409 with a code the route opted in by name (Route.jobIdOn: a provider sign-in's start, whose body carries no
  // credential): the job it names (details.job_id, an id and nothing else) is the agent's own, so it stays, and the Hub
  // can follow the sign-in already waiting (oauth_in_progress). Every other secret route keeps no detail at all.
  const d = e.details && typeof e.details === 'object' ? (e.details as { job_id?: unknown }) : null;
  if (e.status === 409 && typeof e.code === 'string' && !!jobIdOn && jobIdOn.includes(e.code) && typeof d?.job_id === 'string' && JOB_ID.test(d.job_id)) c.details = { job_id: d.job_id };
  // A code the route opted in by name (Route.reasonOn): its data.reason stays when it is one of the listed fixed words
  // (the answering Bot URL turned off), as { reason } and nothing else of the data.
  const reasons = keep && typeof e.code === 'string' && reasonOn ? reasonOn[e.code] : undefined;
  if (reasons) {
    const reason = reasonOf(e.data);
    if (reason !== undefined && reasons.includes(reason)) c.data = { reason };
    // An agent says it in its details: the same listed words, kept as details.reason and nothing else of them.
    const said = e.details && typeof e.details === 'object' ? (e.details as { reason?: unknown }).reason : undefined;
    if (typeof said === 'string' && reasons.includes(said)) c.details = { reason: said };
  }
  if (typeof e.kind === 'string' && /^[a-z_]{1,32}$/.test(e.kind)) c.kind = e.kind;
  for (const k of ['status', 'retryAfter', 'retryAfterMs'] as const) if (typeof e[k] === 'number') (c as Record<string, unknown>)[k] = e[k];
  for (const k of SAFE_FLAGS) if (e[k] === true) c[k] = true;
  // The API's trace id carries nothing the request sent (trace-id.ts): support looks the call up by it.
  const tid = traceIdOf(e.traceId);
  if (tid) c.traceId = tid;
  if (login) c.loginAt = e.loginAt;
  if ((edge || login) && typeof e.computer === 'string') c.computer = e.computer;
  return c;
}

/** A refusal's data.reason (in its data, or the data the answer body nests), when it is a string. */
function reasonOf(d: unknown): string | undefined {
  if (!d || typeof d !== 'object') return undefined;
  const own = (d as { reason?: unknown }).reason;
  if (typeof own === 'string') return own;
  const inner = (d as { data?: unknown }).data;
  const nested = inner && typeof inner === 'object' ? (inner as { reason?: unknown }).reason : undefined;
  return typeof nested === 'string' ? nested : undefined;
}

/** The suspended account's answer: 403 ACCOUNT_BANNED, strict on both (Hub.bannedError). */
export function bannedError(err: unknown): boolean {
  const e = err as HubError | null;
  return !!(e && e.status === 403 && e.code === 'ACCOUNT_BANNED');
}

/**
 * A rejection's outcome for the UI. change: the call was a change, so SCRUB_FAILED (its answer arrived but
 * could not be read) means it was made: pending (the old adapters' outcome(x, isChange)); and a 409 saying the
 * same request is still running is pending, never failed.
 */
export function outcomeOf(err: unknown, change = false): Exclude<Outcome, 'done'> {
  const e = err as HubError | null;
  if (e && (e.kind === 'pending' || e.pending === true)) return 'pending';
  if (change && e && e.code === 'SCRUB_FAILED') return 'pending';
  if (change && e && e.status === 409 && typeof e.code === 'string' && STILL_RUNNING.includes(e.code)) return 'pending';
  if (e && (e.kind === 'stale' || (e.stale === true && !e.notSent))) return 'stale';
  if (e && (e.kind === 'not_sent' || e.notSent === true)) return 'not_sent';
  return 'failed';
}

// ---- notices and hooks (the shell wires them) ----
export interface PendingNotice {
  /** The realm the change was sent in ("check in <realm>"). */
  readonly realm: string;
  /** Sign-out started while the change was in flight. */
  readonly signingOut: boolean;
  /** The idempotency key the change was sent with (null: its route takes none, or a sign-out's notice): a page's mark
   *  of one held send names the same key (data-outcome-key), so the shell can tell its own change from another. */
  readonly key: string | null;
}
/** Where the change was sent from, beside the notice (the notice itself stays realm + signingOut). */
export interface PendingFrom {
  /** The view generation at capture (ctx.vgen): a shell that cannot see the page's own outcome tells the person once
   *  the view has changed since. */
  readonly vgen: number;
  /** The context generation at capture (ctx.gen): a switch or account change since then took the page's outcome too. */
  readonly gen: number;
  /** The account at capture (ctx.account): a notice is never shown to another account. */
  readonly account: string | null;
}
const pendingListeners = new Set<(n: PendingNotice, from: PendingFrom) => void>();

/** One notice per context that has a change that may have gone through. */
export function notifyPending(ctx: Ctx | null | undefined, signingOut = false, key: string | null = null): void {
  if (!ctx || ctx.pendingShown) return;
  ctx.pendingShown = true;
  const n: PendingNotice = Object.freeze({ realm: ctx.realm, signingOut, key });
  const from: PendingFrom = Object.freeze({ vgen: ctx.vgen, gen: ctx.gen, account: ctx.account });
  for (const l of [...pendingListeners]) { try { l(n, from); } catch { /* the listener's own */ } }
}

/** Subscribes to calls whose outcome still needs confirmation. */
export function onPending(l: (n: PendingNotice, from: PendingFrom) => void): () => void {
  pendingListeners.add(l);
  return () => { pendingListeners.delete(l); };
}

let bannedHandler: (() => void) | null = null;
/** lifecycle.ts: the account this page shows is suspended (a Hoody API 403 ACCOUNT_BANNED). */
export function setBannedHandler(fn: (() => void) | null): void { bannedHandler = fn; }

let maintenanceHandler: ((kind: 'maintenance' | 'unavailable') => void) | null = null;
/** app/core-boot.ts (the web Hub only): a Hoody API 503 in the base or realm scope, sent or not. 'maintenance': its code
 *  is API_MAINTENANCE; 'unavailable': any other 503 (a refresh that reached no verdict included). The handler reads the
 *  status (core/maintenance.ts maintenanceTrigger); the answer itself sets nothing. */
export function setMaintenanceHandler(fn: ((kind: 'maintenance' | 'unavailable') => void) | null): void { maintenanceHandler = fn; }
/** A Hoody API answer to a call that does not go through api() (a raw transport probe, a shared.js call): a 503 goes to
 *  the maintenance handler as api() sends it. Without a handler (the terminal Hub, a page before its boot) nothing
 *  happens. */
export function noteHoodyRefusal(err: unknown): void {
  if (!maintenanceHandler || !err || typeof err !== 'object' || (err as { status?: unknown }).status !== 503) return;
  try { maintenanceHandler(maintenanceError(err) ? 'maintenance' : 'unavailable'); } catch { /* the handler's own */ }
}

let tokenRefusal: ((e: HubError, route: Route, path: string, change: boolean, raw: HubError) => HubError) | null = null;
/** The token-session module: a Hoody API 401/403 in a token session becomes its refusal. */
export function setTokenRefusal(fn: ((e: HubError, route: Route, path: string, change: boolean, raw: HubError) => HubError) | null): void { tokenRefusal = fn; }

export interface OtpPrompt {
  /** Ask for a 2FA code; null = cancelled. One prompt at a time (a second caller gets null). retry: the API
   *  refused the code just sent (wrong or expired), so this ask follows it. */
  ask(o?: { retry: boolean; op?: object }): Promise<string | null>;
  /** The attempt sent with the last code settled without asking again (done, failed or stopped). op: the change
   *  that asked (the same object it passed to ask), so a late answer of a dismissed change never closes another's. */
  settle?(op?: object): void;
  /** Close an open prompt without an answer (realm switch, sign-out). */
  cancel(): void;
}
// Default: otp.ts, the prompt state the shell renders. null = no prompt (every OTP_REQUIRED is a cancel).
let otp: OtpPrompt | null = otpPrompt;
/** Registers the prompt for a required one-time code. */
export function setOtpPrompt(p: OtpPrompt | null): void { otp = p; }
/** Cancels the active verification prompt. */
export function cancelOtpPrompt(): void { try { otp?.cancel(); } catch { /* the prompt's own */ } }

// ---- open changes (sign-out warns about them) ----
const open: Ctx[] = [];

// The transport's own timeout (timeoutMs) starts at the send, after a token refresh that may hang. So one call
// (refresh, send, the transport's internal retries; never a 2FA prompt, which sits between calls) is bounded too:
// past timeoutMs + this slack it rejects TIMEOUT, and a request not yet out never leaves (its alive turns false
// before the wire). Not sent by then = not sent (the error path says so); sent = unknown, as any timeout.
const CALL_SLACK_MS = 5000;
function boundedCall(m: string, url: string, b: unknown, opts: ApiCallOpts, meta: Parameters<ReturnType<typeof transport>['hoody']>[4]): Promise<unknown> {
  const ms = typeof opts.timeoutMs === 'number' && opts.timeoutMs > 0 ? opts.timeoutMs + CALL_SLACK_MS : 0;
  if (!ms) return transport().hoody(m, url, b, opts, meta);
  let over = false;
  const inner = opts.alive;
  const o: ApiCallOpts = { ...opts, alive: () => !over && (typeof inner !== 'function' || inner()) };
  return new Promise<unknown>((resolve, reject) => {
    const t = setTimeout(() => { over = true; reject({ status: 0, code: 'TIMEOUT' } as HubError); }, ms);
    transport().hoody(m, url, b, o, meta).then((v) => { clearTimeout(t); resolve(v); }, (e: unknown) => { clearTimeout(t); reject(e); });
  });
}
/** Reports mutations that are still in flight. */
export function openMutations(): readonly Ctx[] { return open.slice(); }

/** A 404 or 409 whose code the route lists in unknownCodes (routes.ts): the change may still be under way. */
function listedUnderWay(e: unknown, unknownCodes: readonly string[] | null | undefined): boolean {
  const x = e as HubError | null;
  return !!(x && (x.status === 404 || x.status === 409) && typeof x.code === 'string' && unknownCodes && unknownCodes.includes(x.code));
}
/** A definite refusal (the server refused, so nothing changed): a 4xx, a 412/428 precondition refusal included, but
 *  not a 409 saying the same request is still running (STILL_RUNNING) nor a 404/409 the route lists (listedUnderWay). */
function definiteRefusal(e: unknown, unknownCodes: readonly string[] | null | undefined): boolean {
  const x = e as HubError | null;
  return !!(x && typeof x.status === 'number' && x.status >= 400 && x.status < 500
    && !(x.status === 409 && typeof x.code === 'string' && STILL_RUNNING.includes(x.code)) && !listedUnderWay(x, unknownCodes));
}

// ---- 2FA ----
// Only the explicit challenge asks for a code. INVALID_OTP_CODE asks again only when the code it refuses is
// the prompt's own (otp_code was sent); otherwise it is the endpoint's own `code` field, answered to its form
// (resending that wrong code beside a new otp_code would spend attempts). Messages are never matched.
function isOtpRequired(e: unknown, sentCode: boolean): boolean {
  const x = e as HubError | null;
  return !!(x && (x.code === 'OTP_REQUIRED' || (sentCode && x.code === 'INVALID_OTP_CODE')));
}

// apiCall that answers OTP_REQUIRED with the prompt and retries with otp_code. Every attempt is bound to
// the operation's user (owner) or page identity (session); once storage names another, no prompt, no retry.
function withOtp(m: string, url: string, body: unknown, opts: ApiCallOpts, meta: Parameters<ReturnType<typeof transport>['hoody']>[4], unknownCodes: readonly string[] | null = null, onView: () => boolean = () => true): Promise<unknown> {
  const sess = opts.session || null;
  const owner = sess ? sess.uid : (opts.owner ?? null);
  const bound: ApiCallOpts = { ...opts, owner };
  const held = () => (sess ? shared().holdsIdentity(sess) : !!owner && sessionUid(null) === String(owner));
  // This change's identity at the prompt: its settle and its retry ask touch only its own checking state.
  const op = {};
  const settleOwn = (): void => { try { otp?.settle?.(op); } catch { /* the prompt's own */ } };
  function attempt(extra?: Record<string, string>): Promise<unknown> {
    // A bodyless change stays bodyless until the prompt adds its code.
    const b = extra ? Object.assign({}, (body as object) || {}, extra) : body;
    // The prompt shows "checking" from the code's submit until this attempt settles; every way out of an
    // attempt that carried a code settles it, except asking again (which replaces the checking state).
    const settled = (): void => { if (extra) settleOwn(); };
    return boundedCall(m, url, b, bound, meta).then((v) => { settled(); return v; }, (e: unknown) => {
      // Only a definite refusal can start the prompt or a retry (challenges come as 400, 401 or 403: the token mint
      // and the token gate answer 400 OTP_REQUIRED, for example). Any other answer (a 5xx, a 2xx, none, a 404/409 the
      // route lists in unknownCodes: the change may be under way) ends the operation with that answer, so no later
      // attempt's refusal, context death or refresh failure ever stands for an unknown outcome (api() makes it
      // pending).
      if (!definiteRefusal(e, unknownCodes) || !isOtpRequired(e, !!extra)) { settled(); throw e; }
      if (sess && sess.kind === 'token') { settled(); throw Object.assign({}, e as object, { notAllowed: true }); }
      if (typeof opts.alive === 'function' && !opts.alive()) { settled(); throw { cancelled: true }; }
      // A code is asked on the page that started the change: when the person has left it (before the first ask, or while
      // a code was being checked and a new one is needed), nothing is asked on the page they are on now and nothing more is sent.
      if (!onView()) { settled(); throw { cancelled: true }; }
      if (!held()) { settled(); throw shared().supersededAuthError(); }
      if (!otp) throw { cancelled: true };
      return otp.ask({ retry: !!extra, op }).then((code) => {
        if (!code) throw { cancelled: true };
        // The prompt can stay open for minutes (a sleeping tab): the caller's liveness is read again before the
        // code goes out, not only before the prompt.
        if (typeof opts.alive === 'function' && !opts.alive()) { settleOwn(); throw { cancelled: true }; }
        if (!held()) { settleOwn(); throw shared().supersededAuthError(); }
        return attempt({ otp_code: code });
      });
    });
  }
  return attempt();
}

// ---- reissued sessions (2FA on/off revoke every session and answer a fresh pair for this one) ----
// The answer's copies are wiped at once; the pair is adopted inside the cross-tab auth lock that refreshes
// take ('hoody-auth-refresh'), where shared.js checks storage again before it writes, so a refresh in another
// tab cannot interleave. A sign-in or sign-out in another tab does not take that lock.
// Resolves once adopted or refused; the caller's answer waits for it.
async function reissued(res: unknown, owner: string | null): Promise<void> {
  const d = res && typeof res === 'object' ? (res as { data?: unknown }).data : null;
  if (!d || typeof d !== 'object') return;
  const rec = d as Record<string, unknown>;
  const pair = { token: rec.token, refreshToken: rec.refreshToken, session_id: rec.session_id };
  rec.token = null;
  rec.refreshToken = null;
  if (!owner) return;
  const adopt = (): void => { try { shared().adoptReissuedSession(pair, owner); } catch { /* not adopted: the next call signs in again */ } };
  // The lock manager is the host's (host-env.ts): navigator.locks on the web, the session's own where there is no
  // navigator. Never the global itself: a host without one may refuse the read.
  const locks = ((): { request?: (name: string, fn: () => void) => Promise<unknown> } | null => {
    try { return hostEnv().locks as { request?: (name: string, fn: () => void) => Promise<unknown> } | null; } catch { return null; }
  })();
  if (!locks || typeof locks.request !== 'function') { adopt(); return; }
  try { await locks.request('hoody-auth-refresh', adopt); } catch { /* the lock failed: not adopted */ }
}

// ---- the helper ----

// A shared read may also come directly from a dashboard, outside the query cache.
type ReadObserver = (input: CallInput) => (answer: unknown, failed: boolean) => void;
const observers = new WeakMap<Route, ReadObserver>();
export function observeRead(route: Route, start: ReadObserver): void { observers.set(route, start); }

/** Sends one declared route. Resolves the answer; rejects a HubError (see the contract above) that names the
 *  declared route it was for (`route`, "METHOD /template": error details). */
export function api<R, B = never>(route: Route<R, B>, input: CallInput<B> = {}): Promise<R> {
  const finish = observers.get(route)?.(input);
  const result = call(route, input, JSON_LEG) as Promise<R>;
  if (finish) void result.then((v) => finish(v, false), () => finish(undefined, true));
  return result;
}

/** How a Hoody API call carries its body and answer: JSON (api()), a byte read or a raw-body upload (hoodyLeg). */
type Leg = { readonly kind: 'json' } | { readonly kind: 'bytes'; readonly maxBytes: number } | { readonly kind: 'raw'; readonly body: Blob | ArrayBuffer | ArrayBufferView };
const JSON_LEG: Leg = Object.freeze({ kind: 'json' });

/** kit-io.ts only (downloadApi, uploadApi): one Hoody API bytes or rawBody route with every rule of api(). A byte read
 *  resolves HoodyBytes; an upload the answer's JSON. */
export function hoodyLeg(route: Route, input: CallInput, leg: Exclude<Leg, { kind: 'json' }>): Promise<unknown> {
  return call(route, input, leg);
}

function call(route: Route, input: CallInput, leg: Leg): Promise<unknown> {
  // The tickets this call spent (ticket.ts), filled by request() at admission: told the call's settled outcome, exactly once,
  // as the caller gets it (step 7).
  const held: { spent: SpentTickets | null } = { spent: null };
  // Admission is synchronous and may spend tickets; whatever the rest of the synchronous setup throws after that is this call's
  // rejection, so the handler below settles the tickets (step 7) like any other end.
  let p: Promise<unknown>;
  try { p = request(route as Route, input as CallInput, held, leg); } catch (thrown) { p = Promise.reject(thrown); }
  // Only a declared route's template: a hand-made route object's path is the caller's and could carry anything.
  if (!isDeclared(route)) return p;
  const label = routeLabel(route.method, route.path);
  const params = (input as CallInput | undefined)?.params;
  return p.then((v) => { settleTickets(held.spent, { ok: true, body: v }); noteRulesWrite(route.method, route.path, params); return v; }, (e: unknown) => {
    // A foreign throwable is never read or copied here without a guard: if labelling it throws, the caller and the issuers get
    // an error of our own that holds the original as its cause.
    let out: unknown;
    try { out = withRoute(e, label, route.change === true); } catch { out = Object.assign(new Error('the call failed'), { kind: 'unreachable', status: 0, code: 'CALL_FAILED', route: label, cause: e }); }
    settleTickets(held.spent, { ok: false, err: out });
    noteRulesWrite(route.method, route.path, params);
    throw out;
  });
}

// A copy of a plain rejection with `route` set, and `change` for a GET declared a change (errors.ts errorInfo reads a
// change's outcomes from it: the label alone reads a GET as a read). Never marked in place: a rejection may be shared;
// anything else (an Error a transport threw) passes unchanged.
/** True when a thrown value can be read and copied the way the rejection handler does. */
function readable(e: unknown): boolean {
  if (!e || typeof e !== 'object') return true;
  try { Object.assign({}, e as object); void (e as Error).message; return true; } catch { return false; }
}

function withRoute(e: unknown, route: string, change: boolean): unknown {
  if (!e || typeof e !== 'object') return e;
  const proto = Object.getPrototypeOf(e);
  if (proto !== Object.prototype && proto !== null) return e;
  return Object.assign({}, e, change ? { route, change: true } : { route });
}

function request(route: Route, input: CallInput, held: { spent: SpentTickets | null }, leg: Leg): Promise<unknown> {
  if (!isDeclared(route)) return Promise.reject(refusal('ROUTE_NOT_DECLARED'));
  const m = route.method, scope = route.scope;
  const hoodyScope = scope === 'base' || scope === 'realm';
  // A byte read and an upload go only through their own leg, and only on a route that declares it.
  if (leg.kind === 'bytes' ? !(hoodyScope && route.bytes) : leg.kind === 'raw' ? !route.rawBody : false) return Promise.reject(refusal('ROUTE_NOT_ALLOWED'));
  // A scrub that is not a function would leave a secret in place: refused before anything is sent.
  if (input.scrub != null && typeof input.scrub !== 'function') return Promise.reject(refusal('SCRUB_INVALID'));
  const scrub = input.scrub || null;
  const secret = route.secret || !!scrub;
  const codes = route.codes;
  // The idempotency key, read once: the value checked is the value admitted and sent (a getter or a body's toJSON
  // during build() never changes it).
  const idem: unknown = input.idem;
  // The key a lost answer's notice names (PendingNotice.key): only a key this route sends.
  const sentKey = route.idem && typeof idem === 'string' ? idem : null;
  // A Hoody API idem route takes exactly one key of newKey()'s shape; any other base or realm route takes none.
  if (hoodyScope && (route.idem ? !isMintedKey(idem) : idem != null)) return Promise.reject(refusal('IDEMPOTENCY_KEY_INVALID'));
  // If-Match: exactly on an ifMatch route, one strong token (routes.ts IF_MATCH). Read once: the value checked is
  // the value sent (a getter or a body's toJSON during build() never changes it).
  // An etagMatch route takes no value (no header) or one quoted strong ETag.
  const ifMatch: unknown = input.ifMatch;
  // An agent write with cas {via:'etag'} requires the read's quoted ETag: none is CAS_REQUIRED, a malformed one IF_MATCH_INVALID.
  const casEtag = route.cas?.via === 'etag';
  // An optional cas etag route (routes.ts) sends a call that carries no ETag with no If-Match.
  const casOptional = casEtag && route.cas?.via === 'etag' && route.cas.optional === true;
  if (casEtag && ifMatch == null && !casOptional) return Promise.reject(refusal('CAS_REQUIRED'));
  if (route.ifMatch ? !(typeof ifMatch === 'string' && IF_MATCH.test(ifMatch))
    : casEtag ? !(casOptional && ifMatch == null) && !(typeof ifMatch === 'string' && IF_MATCH_ETAG.test(ifMatch))
    : route.etagMatch ? !(ifMatch == null || (typeof ifMatch === 'string' && IF_MATCH_ETAG.test(ifMatch)))
    : ifMatch != null) return Promise.reject(refusal('IF_MATCH_INVALID'));
  const sendIfMatch = route.ifMatch || (route.etagMatch && ifMatch != null) ? { ifMatch: ifMatch as string } : {};
  // If-None-Match: '*' only, on an etagMatch route, never beside an If-Match value. Read once, like ifMatch.
  const ifNoneMatch: unknown = input.ifNoneMatch;
  if (ifNoneMatch != null && !(route.etagMatch && ifNoneMatch === '*' && ifMatch == null)) return Promise.reject(refusal('IF_MATCH_INVALID'));
  const sendIfNoneMatch = ifNoneMatch != null ? { ifNoneMatch: '*' as const } : {};
  // The answer's ETag (onEtag), read once like ifMatch: only a Hoody API leg reports it, so any other scope refuses.
  const onEtag: unknown = input.onEtag;
  // Hoody API routes always; an agent route only when it declares an ETag (readsEtag, or a cas etag write).
  const etagScope = scope === 'base' || scope === 'realm' || (scope === 'agent' && (route.readsEtag || casEtag));
  if (onEtag != null && (typeof onEtag !== 'function' || !etagScope)) return Promise.reject(refusal('IF_MATCH_INVALID'));
  // The last success answer's tag of this call (a retry's answer replaces it); handed over only once delivered.
  let etag: string | null = null;
  const etagOpt = onEtag ? { onEtag: (t: unknown) => { etag = typeof t === 'string' && IF_MATCH_ETAG.test(t) ? t : null; } } : {};
  // readsStatus (agent routes only, routes.ts): the success answer's status, handed back beside its body. 0 when the transport
  // reported none, so a caller that needs one status reads anything else as not that status.
  let okStatus = 0;
  const statusOpt = route.readsStatus ? { onStatus: (st: number) => { okStatus = st; } } : {};
  // A leg's route is built without a body (an upload's bytes go beside it, never through the body key check).
  const built = leg.kind === 'json' ? build(route, input) : buildRequest(route, { ...input, body: undefined });
  if ('refused' in built) return Promise.reject(refusal(built.refused));
  // Tickets are an agent route's: a ticket on a base or realm call fails, an empty list is no ticket.
  const given: unknown = input.tickets;
  if ((scope === 'base' || scope === 'realm') && given !== undefined && !(Array.isArray(given) && given.length === 0)) return Promise.reject(refusal('TICKET_REFUSED'));
  const ctx = input.ctx || capture(input.target);
  const target = input.target || ctx.target;
  // A kit GET declared a change (routes.ts change: a create-or-get) has a change's outcomes.
  const mutation = isChangeCall(route, m);
  let base = '';
  let plan: KitPlan | null = null;
  if (scope === 'base' || scope === 'realm') {
    const r = hoodyRoute(m, built.path, built.body, scope, ctx.realm, route.baseOnly, route.path);
    if ('refused' in r) return Promise.reject(refusal(r.refused));
    // A token session asks only what its token may do (routePerms.ts): a call it lacks the leaf for is refused unsent,
    // so no page's read or poll draws a 403. A change says so once (token.ts tokenLacked); a read says it in place.
    const lack = tokenLack(m, route.path, built.path);
    if (lack === 'never') return Promise.reject(refusal('TOKEN_SESSION_REFUSED'));
    if (lack) { const said = tokenLacked(lack, mutation); return Promise.reject({ ...refusal('TOKEN_LACKS'), perm: lack, ...(said ? { tokenSaid: true } : {}) } as HubError); }
    base = r.base;
  } else {
    const realm = agentRealm(route, input.realm, ctx);
    // The session id the path was built from (build() read it once); never a second read of the caller's params.
    const pid = built.ids?.id;
    const a = admit(route, built, { target, realm, index: input.index, idem: idem as string | undefined, secret, maxBytes: input.maxBytes, guardCtx: input.guardCtx, asChange: mutation,
      tickets: given, sid: typeof pid === 'string' ? pid : null, ...(input.bind !== undefined ? { bind: input.bind } : {}),
      ...(casEtag && ifMatch != null ? { ifMatch: ifMatch as string } : {}), ...(input.cwd !== undefined ? { cwd: input.cwd } : {}) });
    if ('refused' in a) {
      if (a.refused === 'FRAMED_ACTION_REFUSED') return Promise.reject(Object.assign({}, shared().framedRefusedError(), { kind: 'not_sent' }));
      return Promise.reject(refusal(a.refused));
    }
    plan = a;
    held.spent = a.spent;
  }
  // Framed: every change, in every scope, and the sensitive reads are refused before anything else.
  if (isFramed() && (mutation || ((scope === 'base' || scope === 'realm') && shared().framedSensitiveRoute(m, built.path)))) {
    return Promise.reject(Object.assign({}, shared().framedRefusedError(), { kind: 'not_sent' }));
  }
  if (!alive(ctx)) return Promise.reject(gone(ctx, true));
  // Tickets may be spent by now: anything below that throws synchronously (a getter on the input, a transport that throws)
  // is turned into this call's rejection, so the one rejection handler below runs step 7 and the bookkeeping for it.
  let signal: AbortSignal | undefined, still: (() => boolean) | undefined;
  const stillOk = (): boolean => { try { return !still || still(); } catch { return false; } };
  const live = () => alive(ctx) && !signal?.aborted && stillOk();
  // `sent`: the request itself went out. Only a sent change can be pending, and only a sent change is open
  // for sign-out's warning; work refused before that (a failed refresh, the 2FA prompt) never is.
  let sent = false;
  const onSend = () => { if (sent) return; sent = true; if (mutation) open.push(ctx); };
  let p: Promise<unknown>;
  let owner: string | null = null;
  try {
  signal = input.signal; still = input.still;
  if (plan) {
    p = kitSend(plan, { signal, onSend, alive: live, ...etagOpt, ...statusOpt, ...(input.keepalive === true ? { keepalive: true } : {}) });
  } else {
    const sendIdem = route.idem ? { idempotencyKey: idem as string } : {};
    const meta = { route, method: m, path: built.path, query: built.query, body: built.body, ...sendIfMatch, ...(route.idem ? { idem: idem as string } : {}), ...(input.bind !== undefined ? { bind: input.bind } : {}) };
    const opts: ApiCallOpts = { base, alive: live, onSend, ...(input.abortFetch === true && signal ? { signal } : {}),
      ...sendIfMatch, ...sendIfNoneMatch, ...etagOpt, ...sendIdem,
      ...(leg.kind === 'bytes' ? { binary: { maxBytes: leg.maxBytes } } : {}), ...(leg.kind === 'raw' ? { rawBody: leg.body } : {}) };
    // A bytes or rawBody route may declare its own time bound (a large file); the call's wins.
    const ms = input.timeoutMs || route.timeoutMs;
    if (ms) opts.timeoutMs = ms;
    const pg = page();
    if (tokenSession() && pg) opts.session = pg;
    if (!mutation) p = boundedCall(m, built.url, null, opts, meta);
    else {
      // Sent only as the user this page shows, from the first send through the 2FA retry; before the
      // identity is known, as the account captured with the context.
      const shown = identity();
      if (shown && shown.id != null) opts.owner = String(shown.id);
      else if (ctx.account) opts.owner = ctx.account;
      // No known account: null, never undefined (shared.js binds an owner only when the field is present,
      // and a null owner refuses unsent instead of sending with whatever token another tab stored).
      else if (!opts.session) opts.owner = null;
      owner = opts.owner ?? null;
      // An upload's body is its bytes: it cannot carry a 2FA code, so it goes out once, bound to the same owner.
      p = leg.kind === 'raw' ? boundedCall(m, built.url, null, opts, meta) : withOtp(m, built.url, built.body, opts, meta, route.unknownCodes, () => vgen() === ctx.vgen);
    }
  }
  } catch (thrown) { p = Promise.reject(thrown); }
  const settle = () => {
    if (!mutation || !sent) return;
    const i = open.indexOf(ctx);
    if (i !== -1) open.splice(i, 1);
  };
  return p.then(async (res) => {
    settle();
    // Every answer of a reissuing route, one after its context died included: adopted for the account it was
    // sent as (shared.js refuses another account or session), then the answer's copies are wiped.
    if (route.reissues) await reissued(res, owner);
    // Step 6: the issuers of the spent tickets see the raw success answer first (a lease grant is taken here), then the caller's scrub.
    try { answerTickets(held.spent, res); } catch { throw { code: 'SCRUB_FAILED' } as HubError; }
    if (scrub) {
      try { scrub(res); } catch { throw { code: 'SCRUB_FAILED' } as HubError; }
    }
    if (!alive(ctx)) {
      // A change that was answered after its context died did go out: pending, never a refusal.
      if (mutation) { notifyPending(ctx, false, sentKey); throw { kind: 'pending', pending: true } as HubError; }
      throw gone(ctx, false);
    }
    if (onEtag) { try { (onEtag as (t: string | null) => void)(etag); } catch { /* the caller's note only */ } }
    return route.readsStatus ? { status: okStatus, body: res } : res;
  }, (err0: unknown) => {
    settle();
    // What was thrown may be anything a synchronous failure carried: one that cannot be read or copied is a lost connection
    // (the unknown outcome of a change that went out, an unsent refusal of one that did not), never a different failure.
    const err = readable(err0) ? err0 : rejection('unreachable', 0, 'NETWORK');
    const ban = bannedError(err);
    // The Hoody API under maintenance (503 API_MAINTENANCE): its gate answers before any handler runs, so a change
    // that went out with that answer was not applied. Read on the raw answer, before a secret route's scrub.
    const hoody = scope === 'base' || scope === 'realm';
    const maint = hoody && maintenanceError(err);
    // `sent` is authoritative (it spans 2FA resubmits and internal retries). The error is copied, never
    // marked in place: a refresh rejection is shared between callers.
    let e = sentAs(err, !sent) as HubError;
    if (maint && sent && e && typeof e === 'object') e.notApplied = true;
    // A Hoody API route's refuses code (routes.ts): the API answers it before any change, a 5xx included.
    if (hoody && sent && e && typeof e === 'object' && route.refuses && typeof e.code === 'string' && route.refuses.includes(e.code)) e.notApplied = true;
    // Any Hoody API 503, sent or not, whatever its code: the status read says whether it is maintenance (the panel).
    // The answer keeps its own outcome below (another code's 503 on a sent change stays pending, unless the route refuses it).
    if (hoody && maintenanceHandler && e && typeof e === 'object' && e.status === 503) {
      try { maintenanceHandler(maint ? 'maintenance' : 'unavailable'); } catch { /* the handler's own */ }
    }
    // The answer as it came: the token refusal decides on it (a secret route's scrub below drops its code and
    // message), and returns only the scrubbed copy plus the leaf it names.
    const raw = e;
    // A lockout says its wait in the answer body, with no Retry-After header: kept as retryAfter (a number only, so
    // it is one of the fields a secret route's scrub below keeps).
    if (e && typeof e === 'object' && typeof e.retryAfter !== 'number') {
      const wait = lockoutSeconds(e);
      if (wait !== undefined) e.retryAfter = wait;
    }
    if (secret && e && typeof e === 'object') e = bareRejection(e, codes, route.unknownCodes, scrub ? null : route.jobIdOn, route.reasonOn);
    // A 404 or 409 the route names in unknownCodes: the change may still be under way, so pending like an unknown outcome.
    const underWay = listedUnderWay(e, route.unknownCodes);
    // A cancel (the 2FA prompt answered Cancel) or a framed refusal means nothing was applied only while the
    // context lives: once it died, a change that went out is pending like any other.
    const unsent = !sent || (alive(ctx) && !!(e && (e.cancelled || e.framed)));
    if (!sent && shared().isSupersededAuthError(e)) throw e;
    // Any answer to a change that went out, once the context died, is pending, a definite refusal included: this
    // send may repeat an earlier one whose outcome is unknown (a kept key, a replay, a key carried in the body), and
    // a refusal of this send does not settle that one (an If-Match 412 may answer a repeat of a
    // change that went through). Only a change never sent reads not_sent (gone below).
    // A refusal the route lists (notApplied: the agent proved it changed nothing) stays a definite refusal when the
    // context died meanwhile: the proof is about this send, and it is not repeated by any earlier one.
    const proven = !!(e && e.notApplied === true);
    if (mutation && !unsent && !proven && (!alive(ctx) || unknownOutcome(e) || underWay)) {
      // recovers: the caller reads the outcome back itself, so no notice while its context lives.
      // proven: the answer itself says what became of every step (a commit git refused), and the page says that.
      if (!(alive(ctx) && (input.recovers || (!underWay && saysAll(route, input, e))))) notifyPending(ctx, false, sentKey);
      // A server's "come back later" stays on it: a caller that replays (the run-open machine) waits for it.
      const p: HubError = { kind: 'pending', pending: true, status: e && e.status, code: e && e.code } as HubError;
      if (e && typeof e.retryAfter === 'number') p.retryAfter = e.retryAfter;
      if (e && typeof e.retryAfterMs === 'number') p.retryAfterMs = e.retryAfterMs;
      const tid = traceIdOf(e && e.traceId);
      if (tid) p.traceId = tid;
      // Why the agent could not tell which realms its login may use: one of two fixed words, for what helps now.
      const cause = loginCauseOf(e);
      if (cause) p.loginCause = cause;
      // A keepDetails route: what the agent said it did (a commit that landed before its push failed) stays on it.
      if (route.keepDetails) Object.assign(p, keptDetails(route, e));
      throw p;
    }
    if (!alive(ctx)) throw proven ? e : gone(ctx, !sent);
    // A route that opted in keeps the named, checked fields of this refusal's data (keptData); nothing else of it moves on.
    if (route.keepDataOn && e && typeof e === 'object') {
      const kept = keptData(route, e);
      if (kept) (e as HubError).refusalData = kept;
    }
    // The account this page shows is suspended: an account session's Hoody API scopes only.
    if (ban && sent && (scope === 'base' || scope === 'realm') && !tokenSession() && bannedHandler) bannedHandler();
    // Only the Hoody API scopes carry the token: a kit or agent call's 401/403 is the program's own.
    if (tokenSession() && tokenRefusal && sent && (scope === 'base' || scope === 'realm') && e && (e.status === 401 || e.status === 403)) throw tokenRefusal(e, route, built.path, mutation, raw);
    throw e;
  });
}
