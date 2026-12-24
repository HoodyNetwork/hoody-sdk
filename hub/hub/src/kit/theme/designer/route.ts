// The designer's one route: POST /completions on the agent, the existing tool-free side call the Logs page
// also uses (pages/logs/routes.ts). Its own declaration, so the Logs route is not widened: the guard admits only the
// bodies the designer builds (designerBodyOk), and core refuses anything else unsent.
import { api, defineRoute, type Ctx } from '@core';
import { PROPOSAL_KIND } from '../schema';
import type { CallOutcome } from './loop';

const KIB = 1024;

/** The deadline the agent is given per call; the route's transport timeout is a little longer (as Logs). */
export const DESIGNER_TIMEOUT_MS = 60000;
export const DESIGNER_TRANSPORT_MS = 65000;
/** The request body ceiling: prompt + bounded history. */
export const DESIGNER_MAX_BYTES = 256 * KIB;
/** The output cap ceiling (TEXT_LIMITS.proposal 32 KiB / 2). */
export const DESIGNER_MAX_TOKENS = 16384;
/** The agent's own message cap (protocol MaxCompletionMessages). */
export const DESIGNER_MAX_MESSAGES = 1000;
/** The response_format name the designer sends with json_schema: the proposal kind (written in schema.ts alone). */
export const SCHEMA_NAME = PROPOSAL_KIND;

const SPEC = /^[A-Za-z0-9._-]{1,64}\/[A-Za-z0-9._:/@~+-]{1,200}$/;

type Rec = Record<string, unknown>;
const isRec = (v: unknown): v is Rec => typeof v === 'object' && v !== null && !Array.isArray(v);
const keysAre = (o: unknown, ks: readonly string[]): boolean => isRec(o) && Object.keys(o).sort().join() === [...ks].sort().join();

function formatOk(rf: unknown): boolean {
  if (!isRec(rf)) return false;
  if (rf.type === 'json_object') return keysAre(rf, ['type']);
  if (rf.type === 'json_schema') return keysAre(rf, ['type', 'name', 'schema']) && rf.name === SCHEMA_NAME && isRec(rf.schema);
  return false;
}

function messagesOk(m: unknown): boolean {
  if (!Array.isArray(m) || m.length === 0 || m.length > DESIGNER_MAX_MESSAGES) return false;
  for (const x of m as unknown[]) {
    if (!keysAre(x, ['role', 'content'])) return false;
    const r = x as Rec;
    if (r.role !== 'user' && r.role !== 'assistant') return false;
    if (typeof r.content !== 'string' || r.content === '') return false;
  }
  return (m[m.length - 1] as Rec).role === 'user';
}

/** Only a body the designer builds: model, system, messages (user/assistant, last user, none empty), settings
 *  { max_tokens, response_format? } and a 60 s deadline. Nothing else goes out on this route. */
export function designerBodyOk(body: unknown): boolean {
  if (!keysAre(body, ['model', 'system', 'messages', 'settings', 'timeout_ms'])) return false;
  const b = body as Rec;
  if (typeof b.model !== 'string' || !SPEC.test(b.model)) return false;
  if (typeof b.system !== 'string' || b.system === '') return false;
  if (!messagesOk(b.messages)) return false;
  const s = b.settings;
  if (!isRec(s)) return false;
  const withFormat = 'response_format' in s;
  if (!keysAre(s, withFormat ? ['max_tokens', 'response_format'] : ['max_tokens'])) return false;
  const cap = s.max_tokens;
  if (!(typeof cap === 'number' && Number.isSafeInteger(cap) && cap >= 1 && cap <= DESIGNER_MAX_TOKENS)) return false;
  if (withFormat && !formatOk(s.response_format)) return false;
  return b.timeout_ms === DESIGNER_TIMEOUT_MS;
}

export const designerRoutes = {
  complete: defineRoute({
    method: 'POST', path: '/completions', scope: 'agent', realm: 'none',
    body: ['model', 'system', 'messages', 'settings', 'timeout_ms'], maxBytes: DESIGNER_MAX_BYTES, timeoutMs: DESIGNER_TRANSPORT_MS,
    guard: (req) => designerBodyOk(req.body),
  }),
} as const;

/** What the client sends (designerBodyOk admits exactly these). */
export interface DesignerBody {
  model: string;
  system: string;
  messages: { role: 'user' | 'assistant'; content: string }[];
  settings: { max_tokens: number; response_format?: { type: 'json_object' } | { type: 'json_schema'; name: string; schema: object } };
  timeout_ms: number;
}

/** A core rejection read as the loop's CallOutcome. Only status, code and details.setting are read; never a message. */
export function toCallOutcome(e: unknown): CallOutcome {
  const r = isRec(e) ? e : {};
  if (r.cancelled === true || r.kind === 'aborted') return { k: 'failed', cls: 'cancel' };
  if (r.code === 'TIMEOUT') return { k: 'failed', cls: 'timeout' };
  const status = typeof r.status === 'number' ? r.status : 0;
  // A 502 is an answer (the upstream failed), so the loop can tell it apart; every other unknown outcome is unknown.
  if (status === 502 || (status >= 400 && r.pending !== true && r.kind !== 'pending')) {
    const code = typeof r.code === 'string' ? r.code : undefined;
    const d = isRec(r.details) && typeof r.details.setting === 'string' ? { setting: r.details.setting } : undefined;
    return { k: 'refused', status, ...(code !== undefined ? { code } : {}), ...(d ? { details: d } : {}) };
  }
  if (status === 0 && r.notSent !== true && r.pending !== true) return { k: 'failed', cls: 'transport' };
  return { k: 'failed', cls: 'unknown' };
}

/** The one send: pinned to the message's ctx, abortable, and a recovering call (the designer shows its own outcome). */
export async function sendCompletion(body: DesignerBody, o: { ctx: Ctx; signal: AbortSignal }): Promise<CallOutcome> {
  try {
    const res = await api(designerRoutes.complete as never, { body, ctx: o.ctx, signal: o.signal, recovers: true } as never);
    return { k: 'ok', body: res };
  } catch (e) {
    return toCallOutcome(e);
  }
}
