import { describe, expect, it } from 'vitest';
import { designerBodyOk, designerRoutes, DESIGNER_MAX_BYTES, DESIGNER_MAX_MESSAGES, DESIGNER_TIMEOUT_MS, DESIGNER_TRANSPORT_MS, SCHEMA_NAME, toCallOutcome } from './route';

const base = () => ({
  model: 'anthropic/claude-sonnet-4-5',
  system: 'You design themes.',
  messages: [{ role: 'user', content: 'a dark hub' }] as { role: string; content: unknown }[],
  settings: { max_tokens: 16384 } as Record<string, unknown>,
  timeout_ms: DESIGNER_TIMEOUT_MS as unknown,
});

describe('the designer route', () => {
  it('is its own agent POST /completions: realm none, 65 s, 256 KiB', () => {
    const r = designerRoutes.complete as unknown as Record<string, unknown>;
    expect(r.method).toBe('POST');
    expect(r.path).toBe('/completions');
    expect(r.scope).toBe('agent');
    expect(r.realm).toBe('none');
    expect(r.timeoutMs).toBe(DESIGNER_TRANSPORT_MS);
    expect(DESIGNER_TRANSPORT_MS).toBe(65000);
    expect(r.maxBytes).toBe(DESIGNER_MAX_BYTES);
    expect(DESIGNER_MAX_BYTES).toBe(256 * 1024);
    expect((r.guard as (q: { body: unknown }) => boolean)({ body: base() })).toBe(true);
    expect((r.guard as (q: { body: unknown }) => boolean)({ body: { ...base(), timeout_ms: 1 } })).toBe(false);
  });
});

describe('designerBodyOk admits every designer shape', () => {
  it('no format, json_object, json_schema', () => {
    expect(designerBodyOk(base())).toBe(true);
    expect(designerBodyOk({ ...base(), settings: { max_tokens: 100, response_format: { type: 'json_object' } } })).toBe(true);
    expect(designerBodyOk({ ...base(), settings: { max_tokens: 100, response_format: { type: 'json_schema', name: SCHEMA_NAME, schema: { type: 'object' } } } })).toBe(true);
  });
  it('a repair: user, assistant, user', () => {
    const b = base();
    b.messages = [{ role: 'user', content: 'a' }, { role: 'assistant', content: '(answer cut off)' }, { role: 'user', content: 'refused: x at /; send the whole document again.' }];
    expect(designerBodyOk(b)).toBe(true);
  });
});

describe('designerBodyOk refuses everything else', () => {
  const cases: [string, (b: ReturnType<typeof base>) => unknown][] = [
    ['an extra top-level key', (b) => ({ ...b, tools: [] })],
    ['a missing key', (b) => { const { system: _s, ...rest } = b; return rest; }],
    ['an extra settings key', (b) => ({ ...b, settings: { max_tokens: 100, temperature: 1 } })],
    ['no max_tokens (uncapped)', (b) => ({ ...b, settings: { response_format: { type: 'json_object' } } })],
    ['max_tokens 0', (b) => ({ ...b, settings: { max_tokens: 0 } })],
    ['max_tokens over 16384', (b) => ({ ...b, settings: { max_tokens: 16385 } })],
    ['max_tokens not an integer', (b) => ({ ...b, settings: { max_tokens: 10.5 } })],
    ['the wrong timeout', (b) => ({ ...b, timeout_ms: 30000 })],
    ['a string timeout', (b) => ({ ...b, timeout_ms: '60000' })],
    ['a trailing assistant turn', (b) => ({ ...b, messages: [{ role: 'user', content: 'a' }, { role: 'assistant', content: 'b' }] })],
    ['a system role in messages', (b) => ({ ...b, messages: [{ role: 'system', content: 'a' }, { role: 'user', content: 'b' }] })],
    ['a tool role', (b) => ({ ...b, messages: [{ role: 'tool', content: 'a' }] })],
    ['empty content', (b) => ({ ...b, messages: [{ role: 'user', content: '' }] })],
    ['non-string content', (b) => ({ ...b, messages: [{ role: 'user', content: [{ type: 'text', text: 'a' }] }] })],
    ['an extra message key', (b) => ({ ...b, messages: [{ role: 'user', content: 'a', name: 'x' }] })],
    ['no messages', (b) => ({ ...b, messages: [] })],
    ['too many messages', (b) => ({ ...b, messages: Array.from({ length: DESIGNER_MAX_MESSAGES + 1 }, () => ({ role: 'user', content: 'a' })) })],
    ['an empty system', (b) => ({ ...b, system: '' })],
    ['a model with no provider', (b) => ({ ...b, model: 'claude' })],
    ['a json_schema with another name', (b) => ({ ...b, settings: { max_tokens: 1, response_format: { type: 'json_schema', name: 'x', schema: {} } } })],
    ['a json_schema with strict', (b) => ({ ...b, settings: { max_tokens: 1, response_format: { type: 'json_schema', name: SCHEMA_NAME, schema: {}, strict: true } } })],
    ['a json_schema with no schema', (b) => ({ ...b, settings: { max_tokens: 1, response_format: { type: 'json_schema', name: SCHEMA_NAME } } })],
    ['a json_object with extra keys', (b) => ({ ...b, settings: { max_tokens: 1, response_format: { type: 'json_object', schema: {} } } })],
    ['a text format', (b) => ({ ...b, settings: { max_tokens: 1, response_format: { type: 'text' } } })],
    ['a null response_format', (b) => ({ ...b, settings: { max_tokens: 1, response_format: null } })],
    ['an array body', () => []],
    ['null', () => null],
  ];
  for (const [name, mk] of cases) it(name, () => expect(designerBodyOk(mk(base()))).toBe(false));
});

describe('toCallOutcome', () => {
  it('reads cancel, timeout, refusals, 502 and unknowns', () => {
    expect(toCallOutcome({ cancelled: true })).toEqual({ k: 'failed', cls: 'cancel' });
    expect(toCallOutcome({ kind: 'aborted', status: 0 })).toEqual({ k: 'failed', cls: 'cancel' });
    expect(toCallOutcome({ kind: 'unreachable', status: 0, code: 'TIMEOUT' })).toEqual({ k: 'failed', cls: 'timeout' });
    expect(toCallOutcome({ status: 400, code: 'unsupported_setting', details: { setting: 'max_tokens', extra: 'x' }, message: 'm' }))
      .toEqual({ k: 'refused', status: 400, code: 'unsupported_setting', details: { setting: 'max_tokens' } });
    expect(toCallOutcome({ status: 502, kind: 'pending', pending: true, code: 'x' })).toEqual({ k: 'refused', status: 502, code: 'x' });
    expect(toCallOutcome({ status: 500, kind: 'pending', pending: true })).toEqual({ k: 'failed', cls: 'unknown' });
    expect(toCallOutcome({ status: 0, kind: 'unreachable' })).toEqual({ k: 'failed', cls: 'transport' });
    expect(toCallOutcome('boom')).toEqual({ k: 'failed', cls: 'transport' });
  });
});
