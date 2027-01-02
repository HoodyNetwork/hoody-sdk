// A provider's sign-in by device code (ChatGPT on the provider 'openai', Grok on 'xai'). Device code only: no redirect ever
// reaches the Hub. The code and the sign-in link live only in the open drawer. A provider's own sign-in by a
// pasted code (OpenRouter) follows at the end of the file, sharing the poll loop.
//
//   deviceStart   POST {method:'device_code'} with one Idempotency-Key per click. A lost answer replays once
//                 with the same key (same job) while the drawer lives.
//   devicePoll    every 3 s; 429/503 wait Retry-After (at most 10 s); paused once the page has been hidden for
//                 more than 60 s; ends at 15 minutes (Grok: 30), on a stop, with the context, or when the job was cancelled.
//   deviceCancel  cancelled | complete (the sign-in won the race) | not_confirmed.
import { isStale, isUnknown, type Env, type ProvidersApi as Api, type Stop } from './api';
import { obj, own, str, XAI } from './catalogue';
import { grokSignInProblem } from './grok';
import type { Outcome, Settled } from './types';

export const POLL_STEP = 3000;
export const LIFE = 15 * 60000;
/** A provider whose code lives longer than LIFE: the agent ends its job earlier when the provider's own answer says so. */
const CODE_LIFE: Readonly<Record<string, number>> = { xai: 30 * 60000 };
export const HIDDEN_MAX = 60000;
/** The hosts a provider's sign-in page may stand on. A provider not listed gets no link. */
type Hosts = Readonly<Record<string, ReadonlySet<string>>>;
const CODE_HOSTS: Hosts = {
  openai: new Set(['auth.openai.com', 'chatgpt.com']),
  // xAI's sign-in page has moved between these.
  xai: new Set(['auth.x.ai', 'accounts.x.ai', 'accounts.spacexsi.com']),
};
const PKCE_HOSTS: Hosts = { openrouter: new Set(['openrouter.ai']) };

/** The address, when it is https on one of the provider's own hosts with no user or port. */
function onOwnHost(hosts: Hosts, pid: string, uri: string): URL | null {
  const mine = own(hosts, pid) ? hosts[pid] : undefined;
  if (!mine) return null;
  let u: URL;
  try {
    u = new URL(uri);
  } catch {
    return null;
  }
  return u.protocol !== 'https:' || u.username || u.password || u.port || !mine.has(u.hostname) ? null : u;
}

export interface DeviceCode {
  code: string | null;
  uri: string | null;
}

/** Reads the device code from a provider response. */
export function codeOf(b: unknown): DeviceCode {
  const out: DeviceCode = { code: null, uri: null };
  if (obj(b) && typeof b.user_code === 'string' && /^[A-Za-z0-9-]{4,32}$/.test(b.user_code)) out.code = b.user_code;
  if (obj(b) && typeof b.verification_uri === 'string' && b.verification_uri.length <= 512) out.uri = b.verification_uri;
  return out;
}

/** One URL part decoded until it stops changing (bounded), or null when an escape is malformed. */
function plain(part: string): string | null {
  let v = part.replace(/\+/g, ' ');
  for (let i = 0; i < 6; i++) {
    let n: string;
    try {
      n = decodeURIComponent(v);
    } catch {
      return null;
    }
    if (n === v) return v;
    v = n;
  }
  return null;
}
function flat(s: string): string {
  return s.toUpperCase().replace(/[-‐-―−﹘﹣－]/g, '');
}

/**
 * The sign-in link, shown only for https on the provider's own hosts (CODE_HOSTS) with no user or port, and
 * never when its path, query or fragment carries the code (each part decoded until it stops changing and
 * compared without case or hyphens).
 */
export function linkFor(pid: string, uri: string, code: string | null): string | null {
  const u = onOwnHost(CODE_HOSTS, pid, uri);
  if (!u) return null;
  const parts = u.pathname.split('/').concat(u.search.replace(/^\?/, '').split(/[&=;]/), [u.hash.replace(/^#/, '')]);
  const text: string[] = [];
  for (const part of parts) {
    const p = plain(part);
    if (p === null) return null;
    text.push(p);
  }
  if (code && flat(text.join('\n')).includes(flat(code))) return null;
  return u.href;
}

export interface Plan {
  idem: string;
  another: boolean;
  replay: boolean;
}

// busy: the agent holds another pending sign-in for this provider and names it (details.job_id) to follow or cancel.
export type StartResult =
  | { state: 'job'; job: string; code: DeviceCode }
  | { state: 'busy'; job: string }
  | { state: 'not_confirmed' }
  | { state: 'failed'; err: Outcome }
  | { state: 'stale' };

/** Starts a provider device authorization. */
export async function deviceStart(api: Api, pid: string, plan: Plan, live?: () => boolean): Promise<StartResult> {
  const r = await api.oauthStart(plan.another, plan.idem, pid);
  if (r.ok) return obj(r.body) && str(r.body.job_id) ? { state: 'job', job: r.body.job_id, code: codeOf(r.body) } : { state: 'not_confirmed' };
  if (isStale(r)) return { state: 'stale' };
  if (r.err.code === 'oauth_in_progress' && str(r.err.details.job_id)) return { state: 'busy', job: r.err.details.job_id };
  if (isUnknown(r)) {
    if (plan.replay || (live && !live())) return { state: 'not_confirmed' };
    plan.replay = true;
    return deviceStart(api, pid, plan, live);
  }
  return { state: 'failed', err: r.err };
}

/** Why a job ended in an error, as the agent names it (`error_code`): the person refused, the code ran out, or the provider has
 *  sign-in by code switched off. */
export const JOB_ERRORS = ['denied', 'code_expired', 'code_not_enabled'] as const;
export type JobError = (typeof JOB_ERRORS)[number];

/** `why`: with 'error' only, and only where the agent names one of JOB_ERRORS. */
export type PollResult = { state: 'complete' | 'error' | 'cancelled' | 'gone' | 'expired' | 'stopped' | 'stale'; why?: JobError };

/**
 * One job polled every 3 s until it ends: 429/503 wait Retry-After (at most 10 s), paused once the page has been hidden
 * for more than 60 s, ended after `life`, on a stop, with the context, or when the job is gone (404). `ends` are the
 * job states that end it; every other answer is pending and goes to `pending`.
 */
async function pollJob<E extends string>(read: () => Promise<Settled<unknown>>, env: Env, stop: Stop, ends: readonly E[], pending: (body: unknown) => void, life = LIFE): Promise<{ state: E | 'gone' | 'expired' | 'stopped' | 'stale'; why?: JobError }> {
  const start = env.now();
  let hiddenAt: number | null = null;
  let wait = 0;
  for (;;) {
    await env.sleep(wait);
    if (stop.stopped) return { state: 'stopped' };
    if (!env.alive()) return { state: 'stale' };
    if (env.now() - start >= life) return { state: 'expired' };
    if (!env.hidden()) hiddenAt = null;
    else if (hiddenAt === null) hiddenAt = env.now();
    else if (env.now() - hiddenAt > HIDDEN_MAX) {
      await env.visible(stop);
      hiddenAt = null;
      wait = 0;
      continue;
    }
    const r = await read();
    if (stop.stopped) return { state: 'stopped' };
    if (r.ok) {
      const s = obj(r.body) ? r.body.state : '';
      if ((ends as readonly unknown[]).includes(s)) {
        const named = s === 'error' && obj(r.body) ? r.body.error_code : undefined;
        const why = JOB_ERRORS.find((x) => x === named);
        return { state: s as E, ...(why ? { why } : {}) };
      }
      pending(r.body);
      wait = POLL_STEP;
      continue;
    }
    if (isStale(r)) return { state: 'stale' };
    if (r.err.status === 404) return { state: 'gone' };
    if (r.err.status === 429 || r.err.status === 503) {
      wait = Math.min(10, r.err.retryAfter && r.err.retryAfter > 0 ? r.err.retryAfter : 6) * 1000;
      continue;
    }
    wait = POLL_STEP;
  }
}

/** Polls the job; `on` receives each pending answer's code (the first answer may carry it). A job cancelled elsewhere ends it. */
export function devicePoll(api: Api, env: Env, pid: string, job: string, on: (c: DeviceCode) => void, stop: Stop): Promise<PollResult> {
  return pollJob(() => api.oauthPoll(job, pid), env, stop, ['complete', 'error', 'cancelled'] as const, (b) => on(codeOf(b)), own(CODE_LIFE, pid) ? CODE_LIFE[pid] : LIFE);
}

/** Cancels the current device authorization. */
export async function deviceCancel(api: Api, pid: string, job: string): Promise<{ state: 'cancelled' | 'complete' | 'not_confirmed' | 'stale' }> {
  const r = await api.oauthCancel(job, pid);
  if (isStale(r)) return { state: 'stale' };
  const s = r.ok && obj(r.body) ? r.body.state : '';
  return { state: s === 'cancelled' || s === 'complete' ? s : 'not_confirmed' };
}

/**
 * The job's own end, read after a cancel whose answer was lost or on "Check again": complete means it signed in;
 * cancelled or error means this attempt saved nothing; pending means it still waits; unreadable is still unknown.
 */
export async function jobEnd(api: Api, pid: string, job: string): Promise<{ state: 'complete' | 'signed_out' | 'pending' | 'not_confirmed' | 'stale' }> {
  const r = await api.oauthPoll(job, pid);
  if (isStale(r)) return { state: 'stale' };
  const s = r.ok && obj(r.body) ? r.body.state : '';
  return { state: s === 'complete' ? 'complete' : s === 'cancelled' || s === 'error' ? 'signed_out' : s === 'pending' ? 'pending' : 'not_confirmed' };
}

/**
 * "Check again" while a job is held (its cancel or end never confirmed): that job is read, never dropped. complete: its
 * sign-in is reported; ended (cancelled or error): it saved nothing, and the stored sign-in decides; pending: it is
 * followed again; unreadable: it stays held and not confirmed, and no new attempt is offered. Nothing once `on` is false.
 */
export async function checkHeldJob(api: Api, pid: string, job: string, on: () => boolean, to: { complete: () => void; ended: () => void; pending: () => void; unknown: () => void }): Promise<void> {
  const end = await jobEnd(api, pid, job);
  if (!on() || end.state === 'stale') return;
  if (end.state === 'complete') return to.complete();
  if (end.state === 'signed_out') return to.ended();
  if (end.state === 'pending') return to.pending();
  to.unknown();
}

/** Reads the provider authorization state. */
export async function readAuth(api: Api, pid: string): Promise<{ state: 'ok'; auth: Record<string, unknown> } | { state: 'not_confirmed' | 'stale' }> {
  const r = await api.auth(pid);
  if (isStale(r)) return { state: 'stale' };
  return r.ok && obj(r.body) && obj(r.body.auth) ? { state: 'ok', auth: r.body.auth } : { state: 'not_confirmed' };
}

/** Whether the provider holds a stored sign-in, from its own auth read. A Grok sign-in that has ended, or belongs to another
 *  computer, is still stored but is none: signing in again is then seen as new. */
export async function signedInTo(api: Api, pid: string): Promise<{ state: 'signed_in' | 'signed_out' | 'not_confirmed' | 'stale' }> {
  const a = await readAuth(api, pid);
  if (a.state !== 'ok') return { state: a.state };
  if (pid === XAI && grokSignInProblem(a.auth)) return { state: 'signed_out' };
  return { state: a.auth.oauth_stored === true ? 'signed_in' : a.auth.oauth_stored === false ? 'signed_out' : 'not_confirmed' };
}

/** A provider with both a key and a sign-in (OpenAI): which one it uses. Only a read-back showing the choice is "saved". */
export async function setDefault(api: Api, pid: string, which: 'api_key' | 'oauth', onLost?: () => void): Promise<{ state: 'saved' | 'not_confirmed' | 'stale' } | { state: 'failed'; err: Outcome }> {
  const r = await api.authDefault(which, pid);
  if (isStale(r) || isUnknown(r)) onLost?.();
  if (isStale(r)) return { state: 'stale' };
  if (!r.ok && !isUnknown(r)) return { state: 'failed', err: r.err };
  const a = await readAuth(api, pid);
  if (a.state !== 'ok') return { state: a.state };
  return { state: own(a.auth, 'default') && a.auth.default === which ? 'saved' : 'not_confirmed' };
}

/**
 * Grok: what the person just set up, its key or its sign-in, is what this computer uses from then on. The agent keeps the way used
 * before when the other one is stored beside it, so without this a key saved after a refusal would never be used. `mine`: still the
 * newest choice of the person (claimWay); once it is not, this only reads and changes nothing. False when a read does not show it in
 * use (the caller says so); true at once for every other provider, and where no other one is known to be stored.
 * One after the other: a change already sent for an older choice ends first, so it never overtakes the newer one's.
 */
export function takeWay(api: Api, pid: string, which: 'api_key' | 'oauth', mine: () => boolean): Promise<boolean> {
  if (pid !== XAI) return Promise.resolve(true);
  const now = wayTurn.then(() => useWay(api, pid, which, mine));
  // A change whose answer never comes does not hold the next one for ever.
  let timer: ReturnType<typeof setTimeout> | undefined;
  const late = new Promise<void>((r) => { timer = setTimeout(r, WAY_TURN_MS); });
  wayTurn = Promise.race([now.then(() => undefined, () => undefined), late]).finally(() => clearTimeout(timer));
  return now;
}

/** How long a newer choice waits for an older one's change. */
const WAY_TURN_MS = 30_000;
let wayTurn: Promise<void> = Promise.resolve();
/** The changes sent, by their number, whose end is not known: each may still come into effect, so a read that shows the other way
 *  proves nothing yet. Only a later change seen in effect settles them; one that was refused leaves them as they were. */
const wayOpen = new Map<number, 'api_key' | 'oauth'>();
let waySent = 0;

async function useWay(api: Api, pid: string, which: 'api_key' | 'oauth', mine: () => boolean): Promise<boolean> {
  const a = await readAuth(api, pid);
  if (a.state !== 'ok') return false;
  if (a.auth[which === 'oauth' ? 'api_key_stored' : 'oauth_stored'] !== true) return true;
  const open = [...wayOpen.values()].some((w) => w !== which);
  if (a.auth.default === which && !(open && mine())) return true;
  if (!mine()) return false;
  const n = ++waySent;
  wayOpen.set(n, which);
  let lost = false;
  const r = await setDefault(api, pid, which, () => { lost = true; });
  // With a change to the other way still open, a read shows this one in effect only once this one was answered.
  const used = r.state === 'saved' && !(lost && open);
  // In effect: it settles itself and what was sent before it, never what was sent since.
  if (used) for (const k of [...wayOpen.keys()]) { if (k <= n) wayOpen.delete(k); }
  // Answered: this one is over. A lost answer leaves it open.
  else if (!lost) wayOpen.delete(n);
  return used;
}

let claims = 0;
/** The person begins a sign-in or saves a key: their newest choice in this tab. The answer says whether it still is, so that an older
 *  one that ends later never takes the place of a newer one. */
export function claimWay(): () => boolean {
  const n = ++claims;
  return () => n === claims;
}

// ── A provider's own sign-in by pasted code (OpenRouter) ──────────────────────────────────────────────────────────
// The agent runs the provider's PKCE flow on the computer. OpenRouter sends the browser back to localhost on the
// person's own machine, which never reaches the computer, so the person copies the address of the page they were sent
// to back into the Hub, and the Hub sends the code in it once per job.
//
//   pkceStart    POST {} with one Idempotency-Key per click; a lost answer replays once with the same key (same job).
//   pkceSubmit   the code taken out of the pasted text, sent once; `submitted:false` (already fed, or finished) and a lost
//                answer are left to the poll, never sent again. The caller's text is cleared once it is sent.
//   pkcePoll     as devicePoll, and each pending answer hands over the link and needs_code.
//   pkceCancel   cancelled | complete | not_confirmed, as deviceCancel; pkceJobEnd reads the job after a lost cancel.

/** The provider's sign-in link, shown only for https on its own host (PKCE_HOSTS) with no user or port. */
export function pkceLink(pid: string, uri: string): string | null {
  return onOwnHost(PKCE_HOSTS, pid, uri)?.href ?? null;
}

export type PkceStartResult =
  | { state: 'job'; job: string; uri: string | null }
  | { state: 'busy'; job: string }
  | { state: 'not_confirmed' }
  | { state: 'failed'; err: Outcome }
  | { state: 'stale' };

const uriOf = (b: unknown): string | null => (obj(b) && typeof b.verification_uri === 'string' && b.verification_uri !== '' && b.verification_uri.length <= 2048 ? b.verification_uri : null);

/** Starts the provider's PKCE flow. */
export async function pkceStart(api: Api, pid: string, plan: Plan, live?: () => boolean): Promise<PkceStartResult> {
  const r = await api.pkceStart(pid, plan.idem);
  if (r.ok) return obj(r.body) && str(r.body.job_id) ? { state: 'job', job: r.body.job_id, uri: uriOf(r.body) } : { state: 'not_confirmed' };
  if (isStale(r)) return { state: 'stale' };
  if (r.err.code === 'oauth_in_progress' && str(r.err.details.job_id)) return { state: 'busy', job: r.err.details.job_id };
  if (isUnknown(r)) {
    if (plan.replay || (live && !live())) return { state: 'not_confirmed' };
    plan.replay = true;
    return pkceStart(api, pid, plan, live);
  }
  return { state: 'failed', err: r.err };
}

export type PkceInput = { ok: true; code: string } | { ok: false; why: 'empty' | 'no_code' | 'key' };

const CODE = /^[A-Za-z0-9._~-]{4,512}$/;
// An API key pasted by mistake is never sent as a code (it would leave the computer in the code exchange).
const KEYLIKE = /^sk-/i;

/** The code in what the person pasted: the address they were sent to (its `code` parameter) or a bare code. */
export function pkceInput(text: string): PkceInput {
  const t = text.trim();
  if (t === '') return { ok: false, why: 'empty' };
  if (t.length > 4096 || /\s/.test(t)) return { ok: false, why: 'no_code' };
  let code = t;
  if (t.includes('?') || t.includes('/') || t.includes(':')) {
    let u: URL;
    try {
      u = new URL(/^[a-z][a-z0-9+.-]*:\/\//i.test(t) ? t : `http://${t}`);
    } catch {
      return { ok: false, why: 'no_code' };
    }
    code = u.searchParams.get('code') ?? '';
  }
  if (KEYLIKE.test(code)) return { ok: false, why: 'key' };
  return CODE.test(code) ? { ok: true, code } : { ok: false, why: 'no_code' };
}

export type PkceSubmitResult =
  | { state: 'sent' | 'already' | 'not_confirmed' | 'gone' | 'stale' }
  | { state: 'refused'; why: 'empty' | 'no_code' | 'key' }
  | { state: 'failed'; err: Outcome };

/** Sends the pasted code once. `input.text` is cleared once it is sent (kept while it is refused, to be fixed). */
export async function pkceSubmit(api: Api, pid: string, job: string, input: { text: string }): Promise<PkceSubmitResult> {
  const p = pkceInput(input.text);
  if (!p.ok) return { state: 'refused', why: p.why };
  input.text = '';
  const r = await api.pkceCode(pid, job, { code: p.code });
  if (r.ok) return obj(r.body) && r.body.submitted === true ? { state: 'sent' } : obj(r.body) && r.body.submitted === false ? { state: 'already' } : { state: 'not_confirmed' };
  if (isStale(r)) return { state: 'stale' };
  if (isUnknown(r)) return { state: 'not_confirmed' };
  if (r.err.status === 404) return { state: 'gone' };
  return { state: 'failed', err: r.err };
}

export type PkcePollResult = { state: 'complete' | 'error' | 'cancelled' | 'gone' | 'expired' | 'stopped' | 'stale' };

/** Polls the provider's job; `on` receives each pending answer's link and whether it waits for a code. */
export function pkcePoll(api: Api, env: Env, pid: string, job: string, on: (s: { uri: string | null; needsCode: boolean }) => void, stop: Stop): Promise<PkcePollResult> {
  return pollJob(() => api.pkcePoll(pid, job), env, stop, ['complete', 'error', 'cancelled'] as const, (b) => on({ uri: uriOf(b), needsCode: obj(b) && b.needs_code === true }));
}

/** Cancels the current PKCE flow. */
export async function pkceCancel(api: Api, pid: string, job: string): Promise<{ state: 'cancelled' | 'complete' | 'not_confirmed' | 'stale' }> {
  const r = await api.pkceCancel(pid, job);
  if (isStale(r)) return { state: 'stale' };
  const s = r.ok && obj(r.body) ? r.body.state : '';
  return { state: s === 'cancelled' || s === 'complete' ? s : 'not_confirmed' };
}

/** As jobEnd, for a provider's own sign-in job; `pending` when the job says it is still waiting. */
export async function pkceJobEnd(api: Api, pid: string, job: string): Promise<{ state: 'complete' | 'signed_out' | 'pending' | 'not_confirmed' | 'stale' }> {
  const r = await api.pkcePoll(pid, job);
  if (isStale(r)) return { state: 'stale' };
  const s = r.ok && obj(r.body) ? r.body.state : '';
  return { state: s === 'complete' ? 'complete' : s === 'cancelled' || s === 'error' ? 'signed_out' : s === 'pending' ? 'pending' : 'not_confirmed' };
}
