// mail-summary.ts: the Email page's cheap counts (GET /mail/summary): unread per mailbox, the nav count, the widget.
//
// Contract, in plain words:
//   - mailSummaryRoute is the one declaration of GET /mail/summary (realm scope: the counts of the realm shown, or of
//     a token session's pin). The answer's data is handed over raw: the page parses it (one parser per wire shape).
//   - One poller for the shown account and realm view. Its part is the realm id, or 'base' (All realms, or a token
//     session pinned to all). A realm switch or an account change moves the part: the painted answer is cleared at
//     once, the new part's cached answer (if any) is painted, and it polls now. A token session polls too (its pin).
//   - Keys hub_mail:<uid>:<part>:summary (the last answer, naming its owner and part, re-checked on read; at most
//     64 KiB) and hub_mail:<uid>:<part>:attempt (one poll clock per account and part shared by every tab), registered
//     (purged at sign-out). Another account's leftovers are removed when a poller starts.
//   - Cost bounds: it polls only while someone listens (useMailSummary, onMailSummary), never from a hidden tab, and
//     at most once per period across tabs. The period is the answer's poll_seconds clamped to 15 s..15 min (default
//     60 s). Failures back off in 15 s ticks (5xx, 429, no answer: doubling up to 20 ticks); a refusal (another 4xx, or
//     one refused unsent, e.g. a token without mail.read) stops it until refetch() or the part moves. The last error
//     is kept beside the last answer: a failed poll never clears what is painted, except a refusal of access (401,
//     403, or one refused unsent), which clears the painted counts and the shared cached answer (counts the caller
//     may no longer read are not shown again). The page asks for a fresh poll after its own message writes.
//   - Other tabs repaint from the storage event (a removed answer clears the painted one); a tab hydrates from the
//     cache synchronously, unless its token may not read the counts.
import { useCallback, useSyncExternalStore } from 'react';
import { api, type HubError } from './api';
import { alive, capture, shownId, subscribe, tokenRealm, tokenSession, type Ctx } from './ctx';
import { hostEnv, localStore, registrationGroup } from './host-env';
import { onTeardown } from './realm';
import { tokenLack } from './token';
import { defineRoute } from './routes';
import { storageEntry } from './session';

/** The mail summary read: the counts behind the nav count, the widget and the folder counts. */
export const mailSummaryRoute = defineRoute<{ data?: unknown }>({ method: 'GET', path: '/mail/summary', scope: 'realm', codes: ['ACCOUNT_BANNED', 'INSUFFICIENT_PERMISSIONS', 'MAIL_UNAVAILABLE'] });

const PREFIX = 'hub_mail:';
export const MAIL_TICK_MS = 15_000;
const DEFAULT_PERIOD_MS = 60_000, MIN_PERIOD_MS = 15_000, MAX_PERIOD_MS = 900_000;
const MAX_BACKOFF_TICKS = 20;
const REQUEST_TIMEOUT_MS = 20_000;
const CACHE_MAX = 65536;

/** What the hook shows: the last answer's raw data for the shown account and part (null: none yet), and the last
 *  failure since then (null when the last poll answered). */
export interface MailSummaryState {
  readonly data: unknown | null;
  readonly error: HubError | null;
}
const EMPTY: MailSummaryState = Object.freeze({ data: null, error: null });

// ---- state ----
let uid: string | null = null;
let part: string | null = null;
let state: MailSummaryState = EMPTY;
let periodMs = DEFAULT_PERIOD_MS;
let timer: ReturnType<typeof setInterval> | null = null;
let stopped = false;
let inFlight = false;
let pendingRefresh = false;
let backoffTicks = 0, backoffLevel = 0;
let generation = 0;
let wired = false;
const listeners = new Set<() => void>();

const keyFor = (kind: 'summary' | 'attempt'): string | null => (uid && part ? PREFIX + uid + ':' + part + ':' + kind : null);
function lsGet(k: string): string | null { try { return localStore().getItem(k); } catch { return null; } }
function lsSet(k: string, v: string): void {
  if (!storageEntry('local', k)) return; // never an unregistered key
  try { localStore().setItem(k, v); } catch { /* storage unavailable: per-tab polling */ }
}
const clampPeriod = (s: unknown): number | null => (typeof s === 'number' && Number.isFinite(s) && s > 0 ? Math.min(MAX_PERIOD_MS, Math.max(MIN_PERIOD_MS, s * 1000)) : null);
const pollSecondsOf = (d: unknown): unknown => (d && typeof d === 'object' && !Array.isArray(d) ? (d as { poll_seconds?: unknown }).poll_seconds : undefined);

/** The shown view's part: a token session's pinned realm, else the realm shown; 'base' for all realms. */
function partNow(): string | null {
  const r = tokenSession() ? tokenRealm() : capture().realm;
  if (!r) return tokenSession() ? 'base' : null;
  return r === 'all' ? 'base' : /^[0-9a-f]{24}$/.test(r) ? r : null;
}

function notify(): void { for (const l of [...listeners]) { try { l(); } catch { /* the listener's own */ } } }
function setState(next: MailSummaryState): void {
  if (next.data === state.data && next.error === state.error) return;
  state = Object.freeze(next);
  notify();
}

function readCache(): unknown | null {
  const k = keyFor('summary');
  // A token that may not read the counts never paints them from what another session left.
  if (!k || tokenLack(mailSummaryRoute.method, mailSummaryRoute.path, mailSummaryRoute.path) !== null) return null;
  try {
    const p = JSON.parse(lsGet(k) || 'null') as { user_id?: unknown; part?: unknown; data?: unknown; poll_seconds?: unknown } | null;
    if (p && typeof p === 'object' && p.user_id === uid && p.part === part && p.data !== undefined) {
      const per = clampPeriod(p.poll_seconds);
      if (per) periodMs = per;
      return p.data;
    }
  } catch { /* unreadable: as missing */ }
  return null;
}
function writeCache(data: unknown): void {
  const k = keyFor('summary');
  if (!k) return;
  let text: string;
  try { text = JSON.stringify({ user_id: uid, part, data, poll_seconds: Math.round(periodMs / 1000), fetched_at: Date.now() }); } catch { return; }
  if (text.length > CACHE_MAX) return; // too big to share: this tab paints it, others poll for themselves
  lsSet(k, text);
}
/** Forgets the shared cached answer of this account and part (another tab repaints nothing from it). */
function dropCache(): void {
  const k = keyFor('summary');
  if (!k) return;
  try { localStore().removeItem(k); } catch { /* storage unavailable */ }
}
function lastAttempt(): number {
  const k = keyFor('attempt');
  if (!k) return 0;
  const n = parseInt(lsGet(k) || '0', 10);
  if (!Number.isFinite(n) || n < 0 || n > Date.now() + MAX_PERIOD_MS) return 0; // a future stamp is corrupt
  return n;
}
function noteAttempt(): void { const k = keyFor('attempt'); if (k) lsSet(k, String(Date.now())); }

function transient(): void { backoffLevel = Math.min(MAX_BACKOFF_TICKS, backoffLevel ? backoffLevel * 2 : 1); backoffTicks = backoffLevel; }

// ---- poll ----
function ownCtx(): Ctx | null {
  const ctx = capture(null);
  return uid && ctx.account === uid && alive(ctx) ? ctx : null;
}

function poll(): void {
  if (stopped || inFlight || !uid || !part) return;
  const ctx = ownCtx();
  if (!ctx) { follow(); return; }
  inFlight = true;
  noteAttempt();
  const gen = generation;
  const stale = () => gen !== generation;
  // A context that died under the poll (the switch that moved the part bumps after it started): asked again once it
  // settles, under the context then shown (a sign-out finds none and forgets).
  const again = (): void => { pendingRefresh = true; };
  api(mailSummaryRoute, { ctx, timeoutMs: REQUEST_TIMEOUT_MS }).then((r) => {
    if (stale()) return;
    if (!alive(ctx)) { again(); return; }
    const data = r && typeof r === 'object' && Object.hasOwn(r, 'data') ? (r as { data?: unknown }).data : undefined;
    if (data === undefined || data === null) { transient(); setState({ data: state.data, error: { code: 'BAD_ANSWER', status: 200 } as HubError }); return; }
    backoffTicks = 0; backoffLevel = 0;
    const per = clampPeriod(pollSecondsOf(data));
    if (per) periodMs = per;
    writeCache(data);
    setState({ data, error: null });
  }, (e: unknown) => {
    if (stale()) return;
    const x = (e || {}) as HubError;
    if (x.cancelled || x.stale || !alive(ctx)) { again(); return; } // a switch or sign-out mid-flight
    let denied = false;
    if (x.superseded || x.code === 'REFRESH_UNAVAILABLE' || x.code === 'API_MAINTENANCE') transient();
    else if (x.notSent && x.code !== 'TIMEOUT') { stopped = true; denied = true; } // refused before sending: never retried on a timer
    else {
      const st = typeof x.status === 'number' ? x.status : 0;
      if (st === 0 || st === 429 || st >= 500) transient();
      else { stopped = true; denied = st === 401 || st === 403; } // a refusal (403 without mail.read, 404 before mail exists): until refetch()
    }
    if (denied) dropCache();
    setState({ data: denied ? null : state.data, error: x });
  }).finally(() => {
    if (gen !== generation) return;
    inFlight = false;
    if (pendingRefresh && !stopped) { pendingRefresh = false; tick(true); }
  });
}

function hidden(): boolean { try { return !hostEnv().visible(); } catch { return false; } }

function tick(force: boolean): void {
  if (stopped || !uid || !part || !listeners.size || hidden()) return;
  if (backoffTicks > 0 && !force) { backoffTicks--; return; }
  if (!force && Date.now() - lastAttempt() < periodMs) return;
  poll();
}

function schedule(): void {
  if (timer) clearInterval(timer);
  timer = listeners.size ? setInterval(() => { tick(false); }, MAIL_TICK_MS) : null;
}

function cleanupOrphans(current: string): void {
  try {
    const rm: string[] = [];
    for (let i = 0; i < localStore().length; i++) {
      const k = localStore().key(i);
      if (!k || k.indexOf(PREFIX) !== 0) continue;
      const rest = k.slice(PREFIX.length), sep = rest.indexOf(':');
      if (sep < 0 || rest.slice(0, sep) !== current) rm.push(k);
    }
    for (const k of rm) { try { localStore().removeItem(k); } catch { /* storage unavailable */ } }
  } catch { /* storage unavailable */ }
}

function start(nextUid: string, nextPart: string): void {
  const accountMoved = uid !== nextUid;
  uid = nextUid;
  part = nextPart;
  generation++;
  stopped = false; inFlight = false; pendingRefresh = false;
  backoffTicks = 0; backoffLevel = 0;
  periodMs = DEFAULT_PERIOD_MS;
  if (accountMoved) cleanupOrphans(nextUid);
  // Replaced at once: another part's or account's counts are never painted, not even for a frame.
  const cached = readCache();
  state = Object.freeze({ data: cached, error: null });
  notify();
  // With a cached answer the shared clock decides (another tab may have just polled); without one, now.
  tick(cached === null);
  schedule();
}

function forget(): void {
  generation++;
  stopped = false; inFlight = false; pendingRefresh = false;
  if (timer) { clearInterval(timer); timer = null; }
  uid = null; part = null;
  periodMs = DEFAULT_PERIOD_MS;
  setState(EMPTY);
}

// Follows the shown account and part: a move restarts (the painted answer cleared at once), none forgets.
function follow(): void {
  const id = shownId(), p = id ? partNow() : null;
  if (!id || !p) { if (uid) forget(); return; }
  if (id !== uid || p !== part) start(id, p);
}

function wire(): void {
  if (wired) { follow(); return; }
  wired = true;
  subscribe(() => { if (listeners.size && (uid !== shownId() || part !== partNow())) follow(); });
  onTeardown((reason) => { if (reason !== 'switch') forget(); });
  try {
    registrationGroup(() => {
      hostEnv().onVisibilityChange(() => { if (!hidden()) tick(false); });
      hostEnv().onExternalChange((_area, key) => {
        if (!uid || key !== keyFor('summary')) return;
        // Another tab's answer is painted; its removal (a refusal of access, a sign-out) clears what is painted.
        const c = readCache();
        setState(c !== null ? { data: c, error: null } : { data: null, error: state.error });
      });
    }, () => { /* no document: tests without a DOM */ });
  } catch { /* no document: tests without a DOM */ }
  follow();
}

// ---- public ----

/** The last answer's raw data for the shown account and realm view, or null. */
export function mailSummary(): MailSummaryState {
  return uid && uid === shownId() && part === partNow() ? state : EMPTY;
}

/** l() on every change of mailSummary(); returns the unsubscribe. The poller runs while anyone listens. */
export function onMailSummary(l: () => void): () => void {
  listeners.add(l);
  wire();
  if (listeners.size === 1) schedule();
  return () => {
    listeners.delete(l);
    if (!listeners.size && timer) { clearInterval(timer); timer = null; }
  };
}

/** Poll now (also after a refusal stopped it). One in flight: poll again when it settles. */
export function refreshMailSummary(): void {
  wire();
  if (!uid || !part) return;
  if (stopped) { stopped = false; backoffTicks = 0; backoffLevel = 0; }
  if (inFlight) { pendingRefresh = true; return; }
  tick(true);
}

/** The Email page's hook: the raw answer data (the page parses it), the last error, and refetch. */
export function useMailSummary(): { data: unknown | null; error: HubError | null; refetch: () => void } {
  const s = useSyncExternalStore(onMailSummary, mailSummary, mailSummary);
  const refetch = useCallback(() => { refreshMailSummary(); }, []);
  return { data: s.data, error: s.error, refetch };
}

/** Stops the poller and forgets everything, listeners too (session disposal; tests). */
export function resetMailSummary(): void {
  forget();
  listeners.clear();
}

/** Test seam: the poller's internals. */
export function mailSummaryPollerState() {
  return { uid, part, periodMs, stopped, inFlight, backoffTicks, backoffLevel, pendingRefresh, timer: timer !== null, listeners: listeners.size };
}
