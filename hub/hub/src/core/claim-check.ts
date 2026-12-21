// claim-check.ts: the short browser check an invited account completes to get in line for a free server.
//
// Contract, in plain words:
//   - startClaimCheck() sends POST /challenges/claim once. Its answer gives the check's link and the code the check
//     page shows; the link opens in a new tab at once (hostEnv().openExternal) and openClaimCheck() opens it again
//     from a press. The link, its token and the caller's secret stay in this module's run record: no page, render or
//     React state ever holds them; a page sees the phase and the match code only (useClaimCheck()).
//   - While a check runs, POST /challenges/claim/poll is sent every `interval` seconds (2-30), 31 minutes at most
//     from the first start, as the sign-up check is followed (core/signin.ts). The poll only reads. 200: the claim
//     moved on (passed, sent to review, or no longer invited): the setup state is read again and the run ends. 202
//     CLAIM_CHECK_PENDING: still running; phone_required true asks for the phone step at once. 409 CLAIM_CHECK_FAILED:
//     that try did not go through; the run ends (the failed check is not read again), the phone step stays shown if
//     it was asked, and "Try again" starts a fresh check. 410 CLAIM_CHECK_EXPIRED (or the 31 minutes run out): the
//     check expired; the phone step stays shown if it was asked. A busy, lost or refused poll waits for the
//     next round (a 429's own wait at least).
//   - The pass is written by the check page's last answer, never by this poll: closing the Hub loses nothing. The
//     setup state is read again whenever the Hub gets focus (core/setup.ts).
//   - Start refusals: 409 CLAIM_CHECK_OFF (off), 503 CLAIM_CHECK_UNAVAILABLE / CLAIM_SETTINGS_UNAVAILABLE
//     (unavailable), 409 CLAIM_CHECK_STATE (the claim moved on: the setup state is read again), 429 (limited, with
//     the time the wait ends when the answer says it). A start whose answer is lost is unavailable: a start
//     writes nothing a second start would repeat (no check runs until its page is opened), so Try again is safe.
//   - reportNoPhone() sends POST /challenges/claim/no-phone once (the person has no phone for the phone step); a
//     done answer reads the setup state again.
//   - One run per account: an account change or a sign-out (a bump that does not keep account state) ends it and
//     forgets everything; nothing one account started is shown to another. A realm switch or fallback does not end
//     it: the poll goes on in the context shown now, and a start whose context ended that way reads as a lost answer
//     (unavailable). Any other ending of the context (a suspension, a late answer, a lost session) stops the poll.
//   - A no-phone report stays sending (noPhoneSending, whatever a poll or a reset of the check shows) until an answer
//     read in its own context; one its context did not live to read leaves it sending (its outcome is unknown, so it
//     is never sent again from here; an account change or sign-out forgets it). Its answer ends only the run it was
//     sent for.
//   - A token session never starts a check (can('account') is false), nor does a framed page (core refuses changes
//     there unsent) or a host without a browser (the terminal Hub): the pages show a line instead of the buttons.
import { useSyncExternalStore } from 'react';
import { api, type HubError } from './api';
import { alive, capture, loggingOut, onBump, snapshot, type Ctx } from './ctx';
import { keepsChanges } from './changes';
import { hostEnv } from './host-env';
import { hubSiteOrigin } from './origin';
import { queryClient } from './query';
import { defineRoute } from './routes';
import { can } from './token';
import { reply, type FixtureRule } from './transport';

/** What the check shows: no run (idle), its start out (starting), a check under way (running), and the lines of a
 *  check that did not end in a pass. */
export type ClaimCheckPhase = 'idle' | 'starting' | 'running' | 'failed' | 'limited' | 'unavailable' | 'off' | 'expired';

export interface ClaimCheckView {
  readonly phase: ClaimCheckPhase;
  /** running only: the code the check page shows (letters and digits). */
  readonly matchCode?: string;
  /** running only: the claim asks for the phone step (the poll said so). */
  readonly phone?: boolean;
  /** limited only: when the wait ends (ISO time), when the answer said. */
  readonly retryAt?: string;
  /** A no-phone report is out. */
  readonly noPhoneSending?: boolean;
}

const CODES = ['FREE_TIER_NOT_ELIGIBLE', 'FREE_SERVER_REPLACEMENT_PENDING', 'FREE_TIER_STATUS_UNAVAILABLE', 'CLAIM_CHECK_OFF', 'CLAIM_CHECK_UNAVAILABLE', 'CLAIM_SETTINGS_UNAVAILABLE', 'CLAIM_CHECK_STATE', 'CLAIM_CHECK_FAILED', 'CLAIM_CHECK_EXPIRED', 'CLAIM_CHECK_PENDING', 'RATE_LIMITED'] as const;
export const claimStartRoute = defineRoute<unknown>({ method: 'POST', path: '/challenges/claim', scope: 'base', baseOnly: true, body: [], secret: true, codes: CODES });
export const claimPollRoute = defineRoute<unknown, { token: string; secret: string }>({ method: 'POST', path: '/challenges/claim/poll', scope: 'base', baseOnly: true, body: ['token', 'secret'], secret: true, codes: CODES });
export const claimNoPhoneRoute = defineRoute<unknown>({ method: 'POST', path: '/challenges/claim/no-phone', scope: 'base', baseOnly: true, body: [], secret: true, codes: CODES });

// Token and secrets are base64url (as the API issues them); the link's fragment is `<token>.<browser secret>`.
const B64 = '[A-Za-z0-9_-]';
const SECRET_RE = new RegExp(`^${B64}{8,4000}$`);
const FRAGMENT_RE = new RegExp(`^${B64}{8,4000}\\.${B64}{8,512}$`);
const MATCH_RE = /^[A-Za-z0-9]{1,16}$/;
// A check lives 15 minutes; a check page told "busy" may still start it up to 15 minutes later.
const MAX_RUN_MS = 31 * 60 * 1000;
const RETRY_MAX_S = 24 * 3600;

interface Check { token: string; secret: string; url: string; matchCode: string; intervalMs: number }

/** The start answer's check, read field by field; null when any field read is missing or malformed. The link is
 *  rebuilt on the API's own origin from the answer's fragment (never taken whole). */
export function checkOf(answer: unknown, origin: string): Check | null {
  const body = answer && typeof answer === 'object' ? (answer as { data?: unknown }).data : null;
  if (!body || typeof body !== 'object') return null;
  const { token, secret, verification_url: vu, match_code: mc, interval } = body as Record<string, unknown>;
  if (typeof token !== 'string' || !SECRET_RE.test(token) || typeof secret !== 'string' || !SECRET_RE.test(secret)) return null;
  if (typeof vu !== 'string' || typeof mc !== 'string' || !MATCH_RE.test(mc)) return null;
  const hash = vu.indexOf('#');
  const fragment = hash >= 0 ? vu.slice(hash + 1) : '';
  if (!FRAGMENT_RE.test(fragment) || fragment.slice(0, fragment.indexOf('.')) !== token) return null;
  const s = typeof interval === 'number' && Number.isFinite(interval) ? interval : 5;
  return { token, secret, url: `${origin}/auth/challenge#${fragment}`, matchCode: mc, intervalMs: Math.max(2, Math.min(30, s)) * 1000 };
}

/** One poll answer: 'moved' (200: the claim moved on), pending (202, with the phone step asked or not), or null
 *  for a body that is neither (unknown: the next round reads again). */
export function pollOf(answer: unknown): { kind: 'moved' } | { kind: 'pending'; phone: boolean } | null {
  if (!answer || typeof answer !== 'object') return null;
  const a = answer as { error?: unknown; code?: unknown; data?: unknown };
  const code = typeof a.error === 'string' ? a.error : typeof a.code === 'string' ? a.code : null;
  const data = a.data && typeof a.data === 'object' ? (a.data as Record<string, unknown>) : null;
  if (code === 'CLAIM_CHECK_PENDING') {
    if (!data) return null;
    if (data.state !== 'issued' && data.state !== 'begun') return null;
    if (data.phone_required !== undefined && typeof data.phone_required !== 'boolean') return null;
    return { kind: 'pending', phone: data.phone_required === true };
  }
  if (code !== null) return null;
  // The status object of the free-tier read: a known claim state.
  const st = data && data.claim_check && typeof data.claim_check === 'object' ? (data.claim_check as { state?: unknown }).state : undefined;
  return typeof st === 'string' && STATES.includes(st) ? { kind: 'moved' } : null;
}
const STATES = ['not_invited', 'invited', 'hold', 'review', 'ready', 'refused', 'delivered'];

// ---- the run (one per account) ----
interface Run {
  owner: string;
  ctx: Ctx;
  check: Check | null;
  deadline: number;
  stopped: boolean;
  wake: (() => void) | null;
  /** The poll's wait, cleared when the run ends. */
  timer: ReturnType<typeof setTimeout> | null;
  /** The bump counts when its context was taken (carries). */
  since: Since;
}
let run: Run | null = null;
let view: ClaimCheckView = Object.freeze({ phase: 'idle' });
let viewOwner: string | null = null;
const listeners = new Set<() => void>();
const ACCOUNTLESS = '\u0000';
const ownerKey = (): string => snapshot().account ?? ACCOUNTLESS;

function show(owner: string, v: ClaimCheckView): void {
  viewOwner = owner;
  const { noPhoneSending: _drop, ...rest } = v;
  void _drop;
  view = Object.freeze(reporting && reporting.owner === owner ? { ...rest, noPhoneSending: true } : rest);
  for (const l of [...listeners]) { try { l(); } catch { /* the listener's own */ } }
}
function endRun(): void {
  if (!run) return;
  run.check = null;
  run.stopped = true;
  if (run.timer) { clearTimeout(run.timer); run.timer = null; }
  run.wake?.();
  run = null;
}
// Bumps that keep account state, counted: realm switches and fallbacks (`switches`), and the others, a suspension or
// a late answer (`halts`).
let halts = 0, switches = 0;
interface Since { readonly halts: number; readonly switches: number }
const sinceNow = (): Since => ({ halts, switches });
// A start or run whose context ended carries on only when a realm switch or fallback ended it: the same account still
// shown, no sign-out under way, no other bump since, at least one switch or fallback since, and the context shown now
// alive (a lost session is no switch). The check is the account's, on the base host, so it is not that context's to end.
const carries = (owner: string, since: Since): boolean =>
  ownerKey() === owner && !loggingOut() && halts === since.halts && switches > since.switches && alive(capture());
onBump((reason) => {
  if (!keepsChanges(reason)) { reporting = null; resetClaimCheck(); }
  else if (reason === 'switch' || reason === 'fallback') switches++;
  else halts++;
});
// The no-phone report out, per account: while it is out the view says noPhoneSending, whatever a poll or a reset of the
// check shows meanwhile. An answer its context did not live to read leaves it sending: its outcome is unknown, so
// nothing here sends it again (only an account change or sign-out forgets it). `id` binds its answer to it.
let reporting: { owner: string; id: number } | null = null;
let reports = 0;

const rereadSetup = (): Promise<void> => queryClient.invalidateQueries({ predicate: (q) => q.queryKey.includes('setup-state') || q.queryKey.includes('GET base /users/me/free-tier-status') });
const codeOf = (e: unknown): string => { const x = e as HubError | null; return x && typeof x.code === 'string' ? x.code : ''; };
const statusOf = (e: unknown): number => { const x = e as HubError | null; return x && typeof x.status === 'number' ? x.status : 0; };
function retryAtOf(e: unknown): string | undefined {
  const x = e as HubError | null;
  const s = x && typeof x.retryAfter === 'number' && Number.isFinite(x.retryAfter) && x.retryAfter > 0 ? Math.min(x.retryAfter, RETRY_MAX_S) : 0;
  return s ? new Date(Date.now() + Math.ceil(s) * 1000).toISOString() : undefined;
}
// A refusal of the API's own words for the start and no-phone sends (null: none of them).
function refusalOf(e: unknown): ClaimCheckView | 'moved' | null {
  const code = codeOf(e), status = statusOf(e);
  if ((status === 403 && code === 'FREE_TIER_NOT_ELIGIBLE') || (status === 409 && code === 'FREE_SERVER_REPLACEMENT_PENDING') ||
      (status === 503 && code === 'FREE_TIER_STATUS_UNAVAILABLE')) return 'moved';
  if (code === 'CLAIM_CHECK_OFF') return { phase: 'off' };
  if (code === 'CLAIM_CHECK_STATE') return 'moved';
  if (code === 'CLAIM_CHECK_UNAVAILABLE' || code === 'CLAIM_SETTINGS_UNAVAILABLE') return { phase: 'unavailable' };
  if (status === 429) { const at = retryAtOf(e); return at ? { phase: 'limited', retryAt: at } : { phase: 'limited' }; }
  return null;
}

/** Opens the running check's page again (a press). False when no check runs or the host cannot open it. */
export function openClaimCheck(): boolean {
  const r = run;
  if (!r || r.stopped || !r.check || r.owner !== ownerKey()) return false;
  const open = hostEnv().openExternal;
  return open ? open(r.check.url) : false;
}

/** Starts a check for the shown account (see the contract). Resolves when the start's answer is shown. */
export async function startClaimCheck(): Promise<void> {
  if (!can('account')) return;
  const owner = ownerKey();
  if (run && run.owner === owner && !run.stopped && view.phase === 'starting') return;
  endRun();
  const ctx = capture();
  // The check page lives on the API's own origin: this page's in served mode, the chosen Hoody's in the one-file Hub.
  const origin = hubSiteOrigin() || null;
  const me: Run = { owner, ctx, check: null, deadline: Date.now() + MAX_RUN_MS, stopped: false, wake: null, timer: null, since: sinceNow() };
  run = me;
  show(owner, { phase: 'starting' });
  const got: { check: Check | null } = { check: null };
  try {
    // The scrub sees the raw answer once: the check is copied out and every copy of the token and secrets in the
    // answer is wiped, so nothing else (a cache, a log, details) ever sees them.
    await api(claimStartRoute, { body: {}, ctx, recovers: true, scrub: (raw) => {
      got.check = origin ? checkOf(raw, origin) : null;
      const d = raw && typeof raw === 'object' ? (raw as { data?: Record<string, unknown> }).data : null;
      if (d && typeof d === 'object') for (const k of ['token', 'secret', 'verification_url']) if (k in d) d[k] = null;
    } });
  } catch (e) {
    if (me.stopped) return;
    if (!alive(ctx)) {
      // Its context ended with the same account shown: the answer is not read in it, so the start is unavailable (a
      // start whose answer is lost; Try again is safe). Anything else (an account change, a sign-out) ends the run there.
      if (carries(owner, me.since)) { run = null; show(owner, { phase: 'unavailable' }); }
      return;
    }
    run = null;
    const r = refusalOf(e);
    if (r === 'moved') { show(owner, { phase: 'idle' }); await rereadSetup(); return; }
    show(owner, r ?? { phase: 'unavailable' });
    return;
  }
  if (me.stopped) return;
  if (!alive(ctx)) {
    if (!carries(owner, me.since)) return;
    me.ctx = capture();
    me.since = sinceNow();
  }
  const check = got.check;
  if (!check) { run = null; show(owner, { phase: 'unavailable' }); return; }
  me.check = check;
  show(owner, { phase: 'running', matchCode: check.matchCode, phone: false });
  openClaimCheck();
  void follow(me);
}

/** The run goes on: not stopped, and its context alive, or ended by a realm switch or fallback (carries; then the poll
 *  carries on in the context shown now). False: the run is over for this account. */
function carriedOn(me: Run): boolean {
  if (me.stopped) return false;
  if (alive(me.ctx)) return true;
  if (!carries(me.owner, me.since)) return false;
  me.ctx = capture();
  me.since = sinceNow();
  return true;
}

async function follow(me: Run): Promise<void> {
  const nap = (ms: number) => new Promise<void>((res) => { me.wake = res; me.timer = setTimeout(() => { me.timer = null; res(); }, ms); });
  let phone = false;
  for (;;) {
    const c = me.check;
    if (me.stopped || !c) return;
    const left = me.deadline - Date.now();
    if (left <= 0) { endRun(); show(me.owner, { phase: 'expired', phone }); return; }
    let waitMs = c.intervalMs;
    await nap(Math.min(waitMs, left));
    if (!carriedOn(me)) return;
    try {
      const a = await api(claimPollRoute, { body: { token: c.token, secret: c.secret }, ctx: me.ctx, recovers: true, scrub: () => {} });
      if (me.stopped) return;
      const p = pollOf(a);
      if (p?.kind === 'moved') { endRun(); show(me.owner, { phase: 'idle' }); await rereadSetup(); return; }
      if (p?.kind === 'pending' && p.phone !== phone) { phone = p.phone; show(me.owner, { phase: 'running', matchCode: c.matchCode, phone }); }
    } catch (e) {
      if (me.stopped) return;
      // The poll's context ended by a realm switch or fallback: a lost poll, read as any other (its wait included); the
      // next round goes in the context shown now. Any other ending stops the run here.
      if (!alive(me.ctx) && !carriedOn(me)) return;
      const code = codeOf(e), status = statusOf(e);
      if (status === 410) { endRun(); show(me.owner, { phase: 'expired', phone }); await rereadSetup(); return; }
      if (code === 'CLAIM_CHECK_FAILED') { endRun(); show(me.owner, { phase: 'failed', phone }); return; }
      // A busy or rate-limited Hoody named its wait: the next round waits at least that long.
      const x = e as HubError | null;
      if (x && typeof x.retryAfter === 'number' && x.retryAfter > 0) waitMs = Math.min(x.retryAfter, 60) * 1000;
      if (waitMs > c.intervalMs) await nap(Math.min(waitMs - c.intervalMs, Math.max(0, me.deadline - Date.now())));
    }
  }
}

/** The person has no phone for the phone step: sends it once (see the contract). */
export async function reportNoPhone(): Promise<void> {
  if (!can('account')) return;
  const owner = ownerKey();
  if (reporting && reporting.owner === owner) return;
  const ctx = capture();
  // The run this report is for: its answer ends that run only, never a check started after it.
  const forRun = run;
  const mine = { owner, id: ++reports };
  reporting = mine;
  show(owner, viewOwner === owner ? view : { phase: 'idle' });
  // An answer read in its own context ends the report: the run it was sent for ends (if it is still the current one)
  // and `v` shows; a newer check is left as it is, only the sending flag goes.
  const settle = (v: ClaimCheckView): void => {
    reporting = null;
    if (run && run === forRun) endRun();
    if (!run) show(owner, v); else if (viewOwner === owner) show(owner, view);
  };
  // An answer its context did not live to read (any bump or a lost session): the report stays sending (above).
  const unread = (): boolean => reporting !== mine || !alive(ctx);
  try {
    await api(claimNoPhoneRoute, { body: {}, ctx, recovers: true, scrub: () => {} });
  } catch (e) {
    if (unread()) return;
    const r = refusalOf(e);
    if (r === 'moved') { settle({ phase: 'idle' }); await rereadSetup(); return; }
    settle(r ?? { phase: 'unavailable' });
    return;
  }
  if (unread()) return;
  settle({ phase: 'idle' });
  await rereadSetup();
}

/** The shown account's check (idle for any other account's). */
export function claimCheckView(): ClaimCheckView {
  return viewOwner === ownerKey() ? view : IDLE;
}
const IDLE: ClaimCheckView = Object.freeze({ phase: 'idle' });
const subscribe = (l: () => void) => { listeners.add(l); return () => { listeners.delete(l); }; };

/** The check of the shown account, following every change. */
export function useClaimCheck(): ClaimCheckView {
  return useSyncExternalStore(subscribe, claimCheckView, claimCheckView);
}

/** Ends the run and forgets it (session disposal, dispose.ts; an account change; tests). */
export function resetClaimCheck(): void {
  endRun();
  view = IDLE;
  viewOwner = null;
  // A no-phone report still out stays sending for its account (only an account change or sign-out forgets it).
  if (reporting) { show(reporting.owner, IDLE); return; }
  for (const l of [...listeners]) { try { l(); } catch { /* the listener's own */ } }
}

/** Fixture rules for the check's three sends (pages' fixture states). start: the start's answer ('ok' a check; 'off',
 *  'unavailable', 'limited' (with a wait of an hour) the refusals). poll: what every poll answers ('pending' default,
 *  'phone' the phone step asked, 'failed', 'expired', 'passed' the claim moved on). The sample check is no credential. */
export function claimCheckFixtures(o: { start?: 'ok' | 'off' | 'unavailable' | 'limited'; poll?: 'pending' | 'phone' | 'failed' | 'expired' | 'passed' } = {}): FixtureRule[] {
  const token = 'c1aimSampleTokenAAAAAAAA', browser = 'sampleBrowserSecretBBBB';
  const start = o.start ?? 'ok', poll = o.poll ?? 'pending';
  const refusal = (status: number, code: string, headers?: Record<string, string>) => ({ status, body: { error: code }, ...(headers ? { headers } : {}) });
  return [
    reply(claimStartRoute, start === 'ok'
      ? { status: 200, body: { statusCode: 200, message: 'Check started', data: { token, purpose: 'claim', state: 'issued', secret: 'sampleCallerSecretCCCC', verification_url: `https://cloud.test/auth/challenge#${token}.${browser}`, match_code: 'K7Q2', expires_in: 900, interval: 5 } } }
      : start === 'off' ? refusal(409, 'CLAIM_CHECK_OFF') : start === 'unavailable' ? refusal(503, 'CLAIM_CHECK_UNAVAILABLE') : refusal(429, 'RATE_LIMITED', { 'retry-after': '3600' })),
    reply(claimPollRoute, poll === 'pending' || poll === 'phone'
      ? { status: 202, body: { statusCode: 202, error: 'CLAIM_CHECK_PENDING', data: { state: poll === 'phone' ? 'issued' : 'begun', expires_in: 840, interval: 5, ...(poll === 'phone' ? { phone_required: true } : {}) } } }
      : poll === 'failed' ? refusal(409, 'CLAIM_CHECK_FAILED') : poll === 'expired' ? refusal(410, 'CLAIM_CHECK_EXPIRED')
      : { status: 200, body: { statusCode: 200, message: 'Claim check status', data: { claim_check: { state: 'hold' } } } }),
    reply(claimNoPhoneRoute, { status: 200, body: { statusCode: 200, message: 'Claim check status', data: { claim_check: { state: 'review' } } } }),
  ];
}
