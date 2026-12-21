// A chat's parallel helpers: whether the helpers it starts run at the same time, and how many at once. Read on the chat's state
// (GET /sessions/{id}/state, `helper_concurrency`, live chats only), changed with one PUT that replaces the chat's own layer.
// The same state read carries the chat's automatic-review settings (`auto_review`, the same object the chat read reports), so
// Details reads both of the chat's own settings with one request (chatStateOf).
//   - The effective setting: `parallel_helpers` auto or off, `max_parallel_helpers` 0 (no limit of its own) to 16, `limit` (1 under
//     off, else the max), `source` (the highest layer that set a member: default, agent, session) and the chat's own layer
//     (`session`, omitted when it sets nothing). helpersOf checks every member and the contradictions; anything else is no read.
//   - The PUT replaces the chat's own layer with the body: a change sends the layer it read with its members changed (withHelpers),
//     `{}` removes the chat's setting so the agent's applies again. Its answers are the automatic-review PUT's: only 200
//     {status:'ok'} is saved; a refusal is a 4xx or 503 session_terminating / admission_write_failed; every other 5xx (503
//     admission_unconfirmed included) and a lost answer are unknown, read back with Check again (helpersShows), never resent.
import { defineRoute } from '../routes';
import type { Target } from '../ctx';
import type { CallInput, Route } from '../routes';
import { call } from '../providers/call';
import type { Settled } from '../providers/types';
import { agentRoutes } from './routes';
import { autoReviewOf, autoReviewSetOf, REVISION, type AutoReviewSettings, type AutoReviewSetResult } from './autoReview';

export type HelpersMode = 'auto' | 'off';
export const HELPERS_MODES: readonly HelpersMode[] = ['auto', 'off'];
/** The most helpers a chat may run at once (0: no limit of its own). */
export const MAX_PARALLEL_HELPERS = 16;

/** The chat's own layer: each member optional. */
export interface HelpersLayer {
  parallel_helpers?: HelpersMode;
  max_parallel_helpers?: number;
}
const LAYER_KEYS = ['parallel_helpers', 'max_parallel_helpers'] as const;

export type HelpersSource = 'default' | 'agent' | 'session';
const SOURCES: readonly HelpersSource[] = ['default', 'agent', 'session'];

/** The effective setting the next helper launch runs under. */
export interface HelpersSettings {
  mode: HelpersMode;
  max: number;
  /** How many run at once (the agent's `limit`): 1 under off, else `max`; 0 is no limit. */
  atOnce: number;
  source: HelpersSource;
  session: HelpersLayer | null;
  /** The revision of the chat's own layer as read (session_revision), the If-Match of the next change; null when none. */
  revision: string | null;
}

/** A chat's state read, for its own settings: `live` false is a chat asleep on the computer (it reports neither setting). */
export interface ChatSettingsState {
  live: boolean;
  helpers: HelpersSettings | null;
  review: AutoReviewSettings | null;
}

export const parallelHelpersRoutes = {
  // readsStatus: only a 200 says the layer was saved.
  set: defineRoute<unknown, HelpersLayer>({
    method: 'PUT', path: '/sessions/:id/parallel-helpers', scope: 'agent', body: LAYER_KEYS, readsStatus: true, cas: { via: 'etag', optional: true }, refuses: ['session_terminating', 'admission_write_failed'],
  }),
} as const;

export interface ParallelHelpersApi {
  /** Replaces the chat's own layer (a change, sent once). `realm`: the chat's own. `revision`: the read's, sent as If-Match. */
  set(id: string, layer: HelpersLayer, realm?: string, revision?: string | null): Promise<Settled<unknown>>;
  /** The chat's state (a read): chatStateOf. */
  state(id: string, realm?: string): Promise<Settled<unknown>>;
}

/** `target`: the computer every call goes to (default: the context's at each call). */
export function parallelHelpersApi(target?: Target): ParallelHelpersApi {
  const input = (id: string, realm: string | undefined, extra: Partial<CallInput> = {}): CallInput =>
    ({ params: { id }, ...(realm ? { realm } : {}), ...(target ? { target } : {}), ...extra }) as CallInput;
  return {
    set: (id, layer, realm, revision) => call(parallelHelpersRoutes.set as Route, input(id, realm, { body: layer, ...(revision ? { ifMatch: `"${revision}"` } : {}) }), true),
    state: (id, realm) => call(agentRoutes.state as Route, input(id, realm), false),
  };
}

const obj = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object' && !Array.isArray(v);
const count = (v: unknown): v is number => typeof v === 'number' && Number.isInteger(v) && v >= 0 && v <= MAX_PARALLEL_HELPERS;
const mode = (v: unknown): v is HelpersMode => HELPERS_MODES.includes(v as HelpersMode);

/** The chat's own layer as the agent reports it, every member checked; null when it is not one (an empty layer is never reported). */
export function helpersLayerOf(v: unknown): HelpersLayer | null {
  if (!obj(v)) return null;
  for (const k of Object.keys(v)) if (!(LAYER_KEYS as readonly string[]).includes(k)) return null;
  const out: HelpersLayer = {};
  if ('parallel_helpers' in v) { if (!mode(v.parallel_helpers)) return null; out.parallel_helpers = v.parallel_helpers; }
  if ('max_parallel_helpers' in v) { if (!count(v.max_parallel_helpers)) return null; out.max_parallel_helpers = v.max_parallel_helpers; }
  return Object.keys(out).length ? out : null;
}

/** The effective setting from `helper_concurrency`, or null: a member that is not what the contract says, or a contradiction. */
export function helpersOf(v: unknown): HelpersSettings | null {
  if (!obj(v)) return null;
  const { parallel_helpers: m, max_parallel_helpers: max, source } = v;
  const atOnce = v['limit'];
  if (!mode(m) || !count(max) || !count(atOnce) || !SOURCES.includes(source as HelpersSource)) return null;
  if (atOnce !== (m === 'off' ? 1 : max)) return null;
  let session: HelpersLayer | null = null;
  if ('session' in v) {
    session = helpersLayerOf(v.session);
    if (!session) return null;
  }
  // The chat's own layer is the highest: set, it is the source, and every member it sets is the effective one.
  if ((session !== null) !== (source === 'session')) return null;
  if (session?.parallel_helpers !== undefined && session.parallel_helpers !== m) return null;
  if (session?.max_parallel_helpers !== undefined && session.max_parallel_helpers !== max) return null;
  const rev = v.session_revision;
  if (rev !== undefined && !(typeof rev === 'string' && REVISION.test(rev))) return null;
  return { mode: m, max, atOnce, source: source as HelpersSource, session, revision: rev ?? null };
}

/** Chat `sid`'s own settings from its state read (core's `state` route), or null: a failed read, another chat, or a live chat
 *  whose either setting is missing or not what the contract says. A chat that is not live reports neither (live false). */
export function chatStateOf(r: Settled<unknown>, sid: string): ChatSettingsState | null {
  if (!r.ok) return null;
  const b = r.body;
  if (!obj(b) || b.session_id !== sid || typeof b.live !== 'boolean') return null;
  if (!b.live) return { live: false, helpers: null, review: null };
  const helpers = helpersOf(b.helper_concurrency);
  const review = autoReviewOf({ auto_review: b.auto_review });
  return helpers && review ? { live: true, helpers, review } : null;
}

/** The layer a change sends: the chat's own layer as read, with each member in `change` set (null removes it). */
export function withHelpers(layer: HelpersLayer | null, change: { [K in keyof HelpersLayer]?: HelpersLayer[K] | null }): HelpersLayer {
  const out: Record<string, unknown> = { ...(layer ?? {}) };
  for (const [k, v] of Object.entries(change)) {
    if (v === null) delete out[k];
    else if (v !== undefined) out[k] = v;
  }
  return out as HelpersLayer;
}

/** Two layers set exactly the same members to the same values (no layer is the empty one). */
export function sameHelpers(a: HelpersLayer | null, b: HelpersLayer | null): boolean {
  const x = a ?? {}, y = b ?? {};
  return x.parallel_helpers === y.parallel_helpers && x.max_parallel_helpers === y.max_parallel_helpers;
}

/** The PUT's answer for chat `sid`: the same documented answers as the automatic-review PUT. */
export function helpersSetOf(r: Settled<unknown>, sid: string): AutoReviewSetResult {
  return autoReviewSetOf(r, sid);
}

/** What a state read proves about a change that sent `layer`: 'shows' when the chat's own layer is exactly the one sent; 'other'
 *  when the read is whole and holds another; 'unknown' for anything else (a failed read, a 404, a chat that is not live). */
export function helpersShows(r: Settled<unknown>, sid: string, layer: HelpersLayer): 'shows' | 'other' | 'unknown' {
  const s = chatStateOf(r, sid);
  if (!s?.helpers) return 'unknown';
  return sameHelpers(s.helpers.session, layer) ? 'shows' : 'other';
}
