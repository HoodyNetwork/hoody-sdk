// A chat's automatic review: its settings (read with the chat, changed with one PUT), "Review now" (one POST under a key) and,
// for Check again, the chat's task list. Declared routes and one settled Api, like session.ts; the readers say only what the
// agent answered. Every change is sent once: a lost answer is `unknown` (the caller reads back, it never sends again).
//   - The settings: getSession's `session.auto_review` (live chats only) is the effective settings, which layer decided
//     `enabled` (`source`), whether this computer allows review at all (`allowed`), the chat's own layer (`session`) and the
//     refusal an enabled review would meet. autoReviewOf checks every member it reads; anything else is unknown (null).
//   - The PUT replaces the chat's own layer with the body, so a switch sends the layer it read with `enabled` changed
//     (withEnabled), never `{enabled}` alone, which would drop a reviewer or limit the chat set at start. `{}` clears the layer
//     and is never sent from here. Only 200 {status:'ok'} is saved. A refusal is definite only as documented: a 4xx, or 503 with
//     session_terminating / admission_write_failed; every other 5xx (a listed code at another status included) is unknown.
//   - Review now answers 202 {task_id, session_id, duplicate?} only when the daemon started the review. A 4xx or 503
//     auto_review_failed says nothing started; anything else is unknown. No read can prove a lost press started: the task list
//     ties no task to a request (an earlier review, another client's, a task that failed before it ran all look alike), and a
//     resend under the same key is no safe way out either (the agent remembers only its newest keys, and a request that never
//     arrived would review whatever turn is last by then). So a lost press offers only the warned Stop tracking.
//   - The chat's settings are read with `read` (getSession, core's one route for it): only an answer whose chat is this chat, in
//     this realm, is a read (autoReviewReadOf), for opening, for Save's fresh read and for Check again alike. The route resolves
//     the body alone (it is shared with every other reader of the chat), so the answer's status is the transport's: a 2xx.
import { defineRoute } from '../routes';
import type { Target } from '../ctx';
import type { CallInput, Route } from '../routes';
import { call } from '../providers/call';
import { agentRoutes } from './routes';
import type { Settled } from '../providers/types';

export type ReviewSeverity = 'low' | 'medium' | 'high' | 'critical';
export const REVIEW_SEVERITIES: readonly ReviewSeverity[] = ['low', 'medium', 'high', 'critical'];

/** One layer of the automatic-review settings, as the agent takes and reports it: every member optional. */
export interface AutoReviewLayer {
  enabled?: boolean;
  reviewer_model?: string;
  verifier_model?: string;
  max_rounds?: number;
  min_severity?: ReviewSeverity;
  verify?: boolean;
  max_cost_usd?: number;
  max_wall_ms?: number;
}
const LAYER_KEYS = ['enabled', 'reviewer_model', 'verifier_model', 'max_rounds', 'min_severity', 'verify', 'max_cost_usd', 'max_wall_ms'] as const;

export type AutoReviewSource = 'default' | 'agent' | 'session' | 'settings';
const SOURCES: readonly AutoReviewSource[] = ['default', 'agent', 'session', 'settings'];

/** A chat's automatic-review settings as its read reports them. */
export interface AutoReviewSettings {
  /** A turn starting now is reviewed. */
  enabled: boolean;
  /** What decided `enabled`. */
  source: AutoReviewSource;
  /** False: review is turned off for this computer, and nothing here turns it on. */
  allowed: boolean;
  /** Review rounds per turn. */
  maxRounds: number;
  /** The models as the chat names them ('' = chosen automatically). Model specs, never shown as a name. */
  reviewerModel: string;
  verifierModel: string;
  /** The lowest severity a finding counts at, whether a second model checks findings, and the caps per review (0 USD: none). */
  minSeverity: ReviewSeverity;
  verify: boolean;
  maxCostUsd: number;
  maxWallMs: number;
  /** The revision of the chat's own layer as read (session_revision), sent as If-Match by the next change; null from an agent that
   *  reports none (its change is then sent without one, and the agent stays the authority). */
  revision: string | null;
  /** The chat's own layer, exactly as the agent holds it; null when the chat sets none. */
  session: AutoReviewLayer | null;
  /** With `enabled`: the code of the refusal this chat's review meets (it will not run); null when none. */
  refusal: string | null;
}

export const autoReviewRoutes = {
  // readsStatus: only a 200 says the layer was saved. cas, optional: the read's revision goes as If-Match when the agent reported
  // one (a stale one is 412 precondition_failed, nothing changed); an agent that reports none gets the change unconditionally.
  set: defineRoute<unknown, AutoReviewLayer>({
    method: 'PUT', path: '/sessions/:id/auto-review', scope: 'agent', body: LAYER_KEYS, readsStatus: true, cas: { via: 'etag', optional: true }, refuses: ['session_terminating', 'admission_write_failed'],
  }),
  // readsStatus: only a 202 says the daemon started it. idem: every press mints its own key, never reused.
  review: defineRoute<unknown, { report_only: boolean }>({
    method: 'POST', path: '/sessions/:id/review', scope: 'agent', body: ['report_only'], idem: true, readsStatus: true, refuses: ['auto_review_failed'],
  }),
  // The largest list the agent keeps: 16 reports of at most 25 findings (five rounds of five), each finding's texts at most
  // 200 + 400 + 2000 + 500 + 600 bytes plus a 3-byte cut mark on each, and a 1000-byte summary. JSON may write a byte as six
  // (\u003c): 16 x (25 x (3715 x 6 + 256) + 1003 x 6 + 8192 for the rest) = 9,245,760 bytes, so 12 MiB, not the 1 MiB default.
  reports: defineRoute({ method: 'GET', path: '/sessions/:id/auto-review/reports', scope: 'agent', query: ['limit', 'turn_id'], timeoutMs: 20000, maxBytes: 12 * 1024 * 1024 }),
  tasks: defineRoute({ method: 'GET', path: '/sessions/:id/tasks', scope: 'agent', timeoutMs: 20000 }),
} as const;

export interface AutoReviewApi {
  /** Replaces the chat's own layer (a change, sent once). `realm`: the chat's own. `revision`: the read's, sent as If-Match. */
  set(id: string, layer: AutoReviewLayer, realm?: string, revision?: string | null): Promise<Settled<unknown>>;
  /** Reviews the chat's last turn now under `key` (a change, sent once). `reportOnly`: send the agent nothing. */
  review(id: string, reportOnly: boolean, key: string, realm?: string): Promise<Settled<unknown>>;
  /** The chat's finished review reports, newest first (a read). */
  reports(id: string, realm?: string, limit?: number): Promise<Settled<unknown>>;
  /** The chat's task list (a read). */
  tasks(id: string, realm?: string): Promise<Settled<unknown>>;
  /** The chat itself (a read): its settings, through autoReviewReadOf. */
  read(id: string, realm?: string): Promise<Settled<unknown>>;
}

/** `target`: the computer every call goes to (default: the context's at each call). */
export function autoReviewApi(target?: Target): AutoReviewApi {
  const input = (id: string, realm: string | undefined, extra: Partial<CallInput> = {}): CallInput =>
    ({ params: { id }, ...(realm ? { realm } : {}), ...(target ? { target } : {}), ...extra }) as CallInput;
  return {
    set: (id, layer, realm, revision) => call(autoReviewRoutes.set as Route, input(id, realm, { body: layer, ...(revision ? { ifMatch: `"${revision}"` } : {}) }), true),
    review: (id, reportOnly, key, realm) => call(autoReviewRoutes.review as Route, input(id, realm, { body: { report_only: reportOnly }, idem: key, recovers: true }), true),
    reports: (id, realm, limit) => call(autoReviewRoutes.reports as Route, input(id, realm, limit ? { query: { limit } } : {}), false),
    tasks: (id, realm) => call(autoReviewRoutes.tasks as Route, input(id, realm), false),
    read: (id, realm) => call(agentRoutes.session as Route, input(id, realm), false),
  };
}

const obj = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object' && !Array.isArray(v);
const int = (v: unknown, lo: number, hi: number): v is number => typeof v === 'number' && Number.isInteger(v) && v >= lo && v <= hi;
const num = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v) && v >= 0;
const MAX_WALL = 3_600_000;
/** A model as the agent names it: '' (automatic) or a spec of printable characters with no space or backslash. */
const MODEL = /^[^\s\\]{1,200}$/;
const model = (v: unknown): v is string => typeof v === 'string' && (v === '' || MODEL.test(v));
/** A settings revision as the agent reports one (session_revision). */
export const REVISION = /^[0-9a-f]{16}$/;
/** A refusal code as the agent's error codes are written. */
const CODE = /^[a-z][a-z0-9_]{0,63}$/;

/** The chat's own layer as the agent reports it, every member checked; null when it is not one. Each member is optional, and
 *  an empty layer is never reported (the agent omits it), so an empty object is not one either. */
export function layerOf(v: unknown): AutoReviewLayer | null {
  if (!obj(v)) return null;
  const out: AutoReviewLayer = {};
  for (const k of Object.keys(v)) if (!(LAYER_KEYS as readonly string[]).includes(k)) return null;
  if ('enabled' in v) { if (typeof v.enabled !== 'boolean') return null; out.enabled = v.enabled; }
  if ('reviewer_model' in v) { if (!model(v.reviewer_model)) return null; out.reviewer_model = v.reviewer_model; }
  if ('verifier_model' in v) { if (!model(v.verifier_model)) return null; out.verifier_model = v.verifier_model; }
  if ('max_rounds' in v) { if (!int(v.max_rounds, 1, 5)) return null; out.max_rounds = v.max_rounds; }
  if ('min_severity' in v) { if (!REVIEW_SEVERITIES.includes(v.min_severity as ReviewSeverity)) return null; out.min_severity = v.min_severity as ReviewSeverity; }
  if ('verify' in v) { if (typeof v.verify !== 'boolean') return null; out.verify = v.verify; }
  if ('max_cost_usd' in v) { if (!num(v.max_cost_usd)) return null; out.max_cost_usd = v.max_cost_usd; }
  if ('max_wall_ms' in v) { if (!int(v.max_wall_ms, 10_000, MAX_WALL)) return null; out.max_wall_ms = v.max_wall_ms; }
  return Object.keys(out).length ? out : null;
}

/**
 * The `auto_review` member of a chat's read (getSession's `session`, or the state read's top level), or null: absent (a chat that
 * is not live reports none), or any member that is not what the contract says. Contradictions are null too: a computer that
 * allows no review with review on, or with a source other than `settings`; `settings` deciding while review is allowed; a refusal
 * while review is off, or a refusal's words without its code; a chat's own `enabled` that is not what decided, while `source` says
 * the chat's layer decided; the agent or the default deciding while the chat's own `enabled` is set.
 */
export function autoReviewOf(row: unknown): AutoReviewSettings | null {
  if (!obj(row)) return null;
  const a = row.auto_review;
  if (!obj(a)) return null;
  const { enabled, source, allowed, max_rounds: rounds, reviewer_model: reviewer, verifier_model: verifier } = a;
  if (typeof enabled !== 'boolean' || typeof allowed !== 'boolean' || !SOURCES.includes(source as AutoReviewSource)) return null;
  if (!int(rounds, 1, 5) || !model(reviewer) || !model(verifier)) return null;
  if (!REVIEW_SEVERITIES.includes(a.min_severity as ReviewSeverity) || typeof a.verify !== 'boolean' || !num(a.max_cost_usd) || !int(a.max_wall_ms, 10_000, MAX_WALL)) return null;
  let session: AutoReviewLayer | null = null;
  if ('session' in a) {
    session = layerOf(a.session);
    if (!session) return null;
  }
  const rev = a.session_revision;
  if (rev !== undefined && !(typeof rev === 'string' && REVISION.test(rev))) return null;
  const refusal = a.refusal;
  if (refusal !== undefined && !(typeof refusal === 'string' && CODE.test(refusal))) return null;
  if (a.refusal_reason !== undefined && (typeof a.refusal_reason !== 'string' || refusal === undefined)) return null;
  if (refusal !== undefined && !enabled) return null;
  if (!allowed && (enabled || source !== 'settings')) return null;
  if (allowed && source === 'settings') return null;
  if (source === 'session' && session?.enabled !== enabled) return null;
  if (source === 'default' && enabled) return null;
  // The chat's own `enabled` wins over the agent's and the default: while it is set, only the computer's switch decides otherwise.
  if ((source === 'agent' || source === 'default') && session?.enabled !== undefined) return null;
  // Every member the chat sets wins over the agent's and the default: the effective value is the chat's own.
  if (session) {
    const eff: Record<string, unknown> = { reviewer_model: reviewer, verifier_model: verifier, max_rounds: rounds, min_severity: a.min_severity, verify: a.verify, max_cost_usd: a.max_cost_usd, max_wall_ms: a.max_wall_ms };
    for (const [k, v] of Object.entries(session)) if (k !== 'enabled' && eff[k] !== v) return null;
  }
  return {
    enabled, source: source as AutoReviewSource, allowed, maxRounds: rounds, reviewerModel: reviewer, verifierModel: verifier, session,
    minSeverity: a.min_severity as ReviewSeverity, verify: a.verify as boolean, maxCostUsd: a.max_cost_usd as number, maxWallMs: a.max_wall_ms as number,
    revision: rev ?? null,
    refusal: refusal ?? null,
  };
}

/** The layer a switch sends: the chat's own layer as read, with `enabled` set. Everything else the chat set is kept. */
export function withEnabled(layer: AutoReviewLayer | null, enabled: boolean): AutoReviewLayer {
  return { ...(layer ?? {}), enabled };
}

/** Two layers set exactly the same members to the same values. */
export function sameLayer(a: AutoReviewLayer | null, b: AutoReviewLayer | null): boolean {
  const x = a ?? {}, y = b ?? {};
  const ka = Object.keys(x).sort(), kb = Object.keys(y).sort();
  return ka.length === kb.length && ka.every((k, i) => k === kb[i] && (x as Record<string, unknown>)[k] === (y as Record<string, unknown>)[k]);
}

export type AutoReviewSetResult =
  | { k: 'done' }
  | { k: 'gone' }
  | { k: 'refused'; status: number; code: string }
  | { k: 'unknown' };

/** The 503 codes each change documents as "nothing changed / nothing started"; any other 5xx is unknown. The chat's settings PUTs
 *  (this one and the parallel-helpers one) document the same two. */
export const SET_NOTHING_503: ReadonlySet<string> = new Set(['session_terminating', 'admission_write_failed']);
const REVIEW_NOTHING_503 = new Set(['auto_review_failed']);
/** A failed change's class: a request never sent, or a 4xx, is definite; a 5xx only with a code its route documents at 503. */
export function failedOf(e: Extract<Settled<unknown>, { ok: false }>['err'], nothing503: ReadonlySet<string>): { k: 'gone' } | { k: 'refused'; status: number; code: string } | { k: 'unknown' } {
  if (e.kind === 'pending' || e.kind === 'stale') return { k: 'unknown' };
  if (e.kind === 'not_sent') return { k: 'refused', status: e.status, code: e.code };
  if (e.status === 404) return { k: 'gone' };
  if (e.status >= 400 && e.status < 500) return { k: 'refused', status: e.status, code: e.code };
  if (e.status === 503 && nothing503.has(e.code)) return { k: 'refused', status: e.status, code: e.code };
  return { k: 'unknown' };
}

/** The documented success is 200 {status:'ok'}: the layer was saved before the answer. Another status, another body or an echo of
 *  another chat is not proof: unknown (the caller reads the chat back). A plain 404 is a chat that is not live (or not this
 *  caller's): nothing changed. Refusals: failedOf. */
export function autoReviewSetOf(r: Settled<unknown>, sid: string): AutoReviewSetResult {
  if (r.ok) {
    const a = obj(r.body) ? r.body : {};
    const b = a.status === 200 && obj(a.body) ? a.body : null;
    if (!b || b.status !== 'ok') return { k: 'unknown' };
    if ('session_id' in b && b.session_id !== sid) return { k: 'unknown' };
    return { k: 'done' };
  }
  return failedOf(r.err, SET_NOTHING_503);
}

/** What a read of chat `sid` (getSession) proves about a switch that sent `layer`: 'shows' when the chat's own layer is exactly
 *  the one sent; 'other' when the read is whole and holds another layer; 'unknown' for anything else (a failed or lost read, a
 *  404 too: the read's 404 also means a realm or login this caller cannot see now, so the change may still have been saved). */
export function autoReviewShows(r: Settled<unknown>, sid: string, layer: AutoReviewLayer, realm?: string): 'shows' | 'other' | 'unknown' {
  const s = autoReviewReadOf(r, sid, realm);
  if (!s) return 'unknown';
  return sameLayer(s.session, layer) ? 'shows' : 'other';
}

/** Chat `sid`'s settings from a read of it (the `read` route, core's one route for the chat), or null: a failed read, another
 *  chat or another realm than `realm` (when both are known), no settings, any member that is not what the contract says. */
export function autoReviewReadOf(r: Settled<unknown>, sid: string, realm?: string): AutoReviewSettings | null {
  if (!r.ok || !obj(r.body) || !obj(r.body.session) || r.body.session.id !== sid) return null;
  const at = r.body.session.realm;
  if (at !== undefined && (typeof at !== 'string' || (realm && at !== realm))) return null;
  return autoReviewOf(r.body.session);
}

export type ReviewNowResult =
  | { k: 'started'; taskId: string; duplicate: boolean }
  | { k: 'gone' }
  | { k: 'refused'; status: number; code: string }
  | { k: 'unknown' };

/** A task id as the daemon mints it. */
const TASK = /^task_[A-Za-z0-9_-]{1,64}$/;

/** Review now's answer for chat `sid`. Only a 202 that names this chat and a task is `started` (with `duplicate` true when the key
 *  named a review an earlier request started); any other success and a lost answer are unknown. 404: the chat is not live
 *  (nothing started). Refusals: failedOf (a 4xx, or 503 auto_review_failed). */
export function reviewNowOf(r: Settled<unknown>, sid: string): ReviewNowResult {
  if (r.ok) {
    const a = obj(r.body) ? r.body : {};
    const b = a.status === 202 && obj(a.body) ? a.body : null;
    if (!b || b.session_id !== sid || typeof b.task_id !== 'string' || !TASK.test(b.task_id)) return { k: 'unknown' };
    if (b.duplicate !== undefined && typeof b.duplicate !== 'boolean') return { k: 'unknown' };
    return { k: 'started', taskId: b.task_id, duplicate: b.duplicate === true };
  }
  return failedOf(r.err, REVIEW_NOTHING_503);
}
