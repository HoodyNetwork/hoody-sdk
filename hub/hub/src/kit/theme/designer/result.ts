// The one parser of a POST /completions 200 body for the designer (the agent's CompletionResult). Every field the designer reads is checked here, so a body that is not exactly
// what the designer asked for is "malformed" (no card, no repair) rather than half read.
export type Format = 'json_schema' | 'json_object' | 'none';

export const STOPS = ['end_turn', 'max_tokens', 'stop_sequence', 'content_filter', 'refusal', 'pause_turn', 'model_context_window_exceeded', 'other'] as const;
export type Stop = (typeof STOPS)[number];

/** The usage counters' ceiling, as the agent bounds provider counts. */
export const MAX_TOKENS_COUNT = 2 ** 40;

export interface Usage { input: number; output: number; cacheRead: number; cacheWrite: number; reasoning: number | null }
export interface Parsed {
  kind: 'ok';
  text: string;
  stop: Stop;
  usage: Usage;
  cost: { usd: number | null; source: 'provider' | 'estimated' | null };
  applied: { maxTokens: number; responseFormat: Format | null };
  durationMs: number;
}
export type Malformed = { kind: 'malformed'; field: string };
export type ResultRead = Parsed | Malformed;

export interface Pin { spec: string; maxTokens: number; format: Format }

type Rec = Record<string, unknown>;
const isRec = (v: unknown): v is Rec => typeof v === 'object' && v !== null && !Array.isArray(v);
const count = (v: unknown): v is number => typeof v === 'number' && Number.isSafeInteger(v) && v >= 0 && v <= MAX_TOKENS_COUNT;
const bad = (field: string): Malformed => ({ kind: 'malformed', field });

export function parseResult(body: unknown, pin: Pin): ResultRead {
  if (!isRec(body)) return bad('body');
  if (body.status !== 'ok') return bad('status');
  if (body.model !== pin.spec) return bad('model');
  if (typeof body.text !== 'string') return bad('text');
  const stop = body.stop_reason;
  if (typeof stop !== 'string' || !(STOPS as readonly string[]).includes(stop)) return bad('stop_reason');

  const u = body.usage;
  if (!isRec(u)) return bad('usage');
  for (const k of ['input_tokens', 'output_tokens', 'cache_read_tokens', 'cache_write_tokens'] as const) if (!count(u[k])) return bad('usage.' + k);
  const output = u.output_tokens as number;
  let reasoning: number | null = null;
  if (u.reasoning_tokens !== undefined) {
    if (!count(u.reasoning_tokens) || u.reasoning_tokens > output) return bad('usage.reasoning_tokens');
    reasoning = u.reasoning_tokens;
  }

  const usd = body.cost_usd;
  const src = body.cost_source;
  if (usd !== null && !(typeof usd === 'number' && Number.isFinite(usd) && usd >= 0)) return bad('cost_usd');
  if (src !== null && src !== 'provider' && src !== 'estimated') return bad('cost_source');
  if ((usd === null) !== (src === null)) return bad('cost_source');

  const a = body.applied;
  if (!isRec(a)) return bad('applied');
  const cap = a.max_tokens;
  if (!(typeof cap === 'number' && Number.isSafeInteger(cap) && cap > 0 && cap <= pin.maxTokens)) return bad('applied.max_tokens');
  const rf = a.response_format;
  let applied: Format | null;
  // None applied is the key absent (the daemon's AppliedSettings.ResponseFormat is `omitempty`, so "" never comes).
  if (rf === undefined) applied = null;
  else if (rf === 'json_schema' || rf === 'json_object') applied = rf;
  else return bad('applied.response_format');
  // The format applied is the one sent, and none when none was sent: an applied format nobody asked for is a reply
  // this call did not make.
  if (applied !== (pin.format === 'none' ? null : pin.format)) return bad('applied.response_format');

  const d = body.duration_ms;
  if (!(typeof d === 'number' && Number.isSafeInteger(d) && d >= 0)) return bad('duration_ms');

  return {
    kind: 'ok',
    text: body.text,
    stop: stop as Stop,
    usage: { input: u.input_tokens as number, output, cacheRead: u.cache_read_tokens as number, cacheWrite: u.cache_write_tokens as number, reasoning },
    cost: { usd, source: src },
    applied: { maxTokens: cap, responseFormat: applied },
    durationMs: d,
  };
}
