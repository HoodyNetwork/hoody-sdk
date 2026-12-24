import { describe, expect, it } from 'vitest';
import { MAX_TOKENS_COUNT, parseResult, type Pin } from './result';

const pin: Pin = { spec: 'anthropic/claude-x', maxTokens: 16384, format: 'json_schema' };
const good = () => ({
  status: 'ok',
  model: 'anthropic/claude-x',
  text: '{"v":3}',
  stop_reason: 'end_turn',
  usage: { input_tokens: 100, output_tokens: 50, cache_read_tokens: 0, cache_write_tokens: 0 },
  cost_usd: 0.001,
  cost_source: 'provider',
  applied: { thinking: 'provider_default', max_tokens: 16384, response_format: 'json_schema' },
  duration_ms: 1200,
});
type Body = ReturnType<typeof good> & Record<string, unknown>;
const mut = (f: (b: Body) => void): Body => { const b = good() as Body; f(b); return b; };
const field = (b: unknown, p: Pin = pin) => { const r = parseResult(b, p); return r.kind === 'malformed' ? r.field : 'ok'; };

describe('parseResult', () => {
  it('reads a good body', () => {
    const r = parseResult(good(), pin);
    expect(r).toMatchObject({ kind: 'ok', text: '{"v":3}', stop: 'end_turn', cost: { usd: 0.001, source: 'provider' }, applied: { maxTokens: 16384, responseFormat: 'json_schema' }, durationMs: 1200 });
  });
  it.each([null, [], 'x', 1])('refuses a non-object body %j', (b) => expect(field(b)).toBe('body'));
  it('checks status', () => expect(field(mut((b) => { b.status = 'error'; }))).toBe('status'));
  it('checks the model is the pinned spec', () => {
    expect(field(mut((b) => { b.model = 'anthropic/claude-y'; }))).toBe('model');
    expect(field(mut((b) => { delete (b as Record<string, unknown>).model; }))).toBe('model');
  });
  it('checks text is a string', () => expect(field(mut((b) => { (b as Record<string, unknown>).text = 1; }))).toBe('text'));
  it.each(['end_turn', 'max_tokens', 'stop_sequence', 'content_filter', 'refusal', 'pause_turn', 'model_context_window_exceeded', 'other'])('takes stop %s', (s) =>
    expect(field(mut((b) => { b.stop_reason = s; }))).toBe('ok'));
  it('refuses an unknown stop', () => expect(field(mut((b) => { b.stop_reason = 'tool_use'; }))).toBe('stop_reason'));
  it.each(['input_tokens', 'output_tokens', 'cache_read_tokens', 'cache_write_tokens'] as const)('checks usage.%s', (k) => {
    for (const v of [-1, 1.5, '3', null, MAX_TOKENS_COUNT + 1, undefined]) expect(field(mut((b) => { (b.usage as Record<string, unknown>)[k] = v; }))).toBe('usage.' + k);
    expect(field(mut((b) => { (b.usage as Record<string, unknown>)[k] = MAX_TOKENS_COUNT; b.usage.output_tokens = MAX_TOKENS_COUNT; }))).toBe('ok');
  });
  it('checks usage is an object', () => expect(field(mut((b) => { (b as Record<string, unknown>).usage = null; }))).toBe('usage'));
  it('checks reasoning_tokens: an integer, at most output_tokens', () => {
    expect(field(mut((b) => { (b.usage as Record<string, unknown>).reasoning_tokens = 50; }))).toBe('ok');
    expect(field(mut((b) => { (b.usage as Record<string, unknown>).reasoning_tokens = 51; }))).toBe('usage.reasoning_tokens');
    expect(field(mut((b) => { (b.usage as Record<string, unknown>).reasoning_tokens = 1.5; }))).toBe('usage.reasoning_tokens');
    expect(field(mut((b) => { (b.usage as Record<string, unknown>).reasoning_tokens = null; }))).toBe('usage.reasoning_tokens');
  });
  it('checks cost_usd and cost_source agree', () => {
    expect(field(mut((b) => { (b as Record<string, unknown>).cost_usd = null; (b as Record<string, unknown>).cost_source = null; }))).toBe('ok');
    expect(field(mut((b) => { b.cost_usd = 0; b.cost_source = 'estimated'; }))).toBe('ok');
    expect(field(mut((b) => { (b as Record<string, unknown>).cost_usd = null; }))).toBe('cost_source');
    expect(field(mut((b) => { (b as Record<string, unknown>).cost_source = null; }))).toBe('cost_source');
    expect(field(mut((b) => { b.cost_source = 'guess'; }))).toBe('cost_source');
    for (const v of [-0.1, Number.NaN, Number.POSITIVE_INFINITY, '0.1']) expect(field(mut((b) => { (b as Record<string, unknown>).cost_usd = v; }))).toBe('cost_usd');
    expect(field(mut((b) => { delete (b as Record<string, unknown>).cost_usd; }))).toBe('cost_usd');
  });
  it('requires applied, with a positive cap no higher than asked', () => {
    expect(field(mut((b) => { delete (b as Record<string, unknown>).applied; }))).toBe('applied');
    for (const v of [0, -1, 16385, null, 1.5, undefined]) expect(field(mut((b) => { (b.applied as Record<string, unknown>).max_tokens = v; }))).toBe('applied.max_tokens');
    expect(field(mut((b) => { b.applied.max_tokens = 1; }))).toBe('ok');
  });
  it('requires the format that was sent to be the one applied', () => {
    expect(field(mut((b) => { b.applied.response_format = 'json_object'; }))).toBe('applied.response_format');
    expect(field(mut((b) => { delete (b.applied as Record<string, unknown>).response_format; }))).toBe('applied.response_format');
    expect(field(mut((b) => { b.applied.response_format = 'xml'; }))).toBe('applied.response_format');
    const none: Pin = { ...pin, format: 'none' };
    expect(field(mut((b) => { delete (b.applied as Record<string, unknown>).response_format; }), none)).toBe('ok');
    // "" is not absence (the daemon omits the key): refused, with a format sent or not.
    expect(field(mut((b) => { b.applied.response_format = ''; }), none)).toBe('applied.response_format');
    expect(field(mut((b) => { b.applied.response_format = ''; }))).toBe('applied.response_format');
    // None sent: an applied format is one nobody asked for.
    expect(field(mut((b) => { b.applied.response_format = 'json_object'; }), none)).toBe('applied.response_format');
    expect(field(mut((b) => { b.applied.response_format = 'json_schema'; }), none)).toBe('applied.response_format');
    expect(field(mut((b) => { b.applied.response_format = 'json_object'; }), { ...pin, format: 'json_object' })).toBe('ok');
  });
  it('requires duration_ms', () => {
    for (const v of [undefined, -1, 1.5, '1', null]) expect(field(mut((b) => { (b as Record<string, unknown>).duration_ms = v; }))).toBe('duration_ms');
    expect(field(mut((b) => { b.duration_ms = 0; }))).toBe('ok');
  });
});
