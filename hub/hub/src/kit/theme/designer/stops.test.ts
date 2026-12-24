import { describe, expect, it } from 'vitest';
import type { Parsed, Stop } from './result';
import { classify } from './stops';

const p = (stop: Stop, text: string): Parsed => ({
  kind: 'ok', text, stop,
  usage: { input: 1, output: 1, cacheRead: 0, cacheWrite: 0, reasoning: null },
  cost: { usd: null, source: null }, applied: { maxTokens: 10, responseFormat: null }, durationMs: 1,
});

describe('classify', () => {
  it.each([
    ['end_turn', '{}', { k: 'read', text: '{}' }],
    ['stop_sequence', '{}', { k: 'read', text: '{}' }],
    ['end_turn', '', { k: 'end', key: 'blank' }],
    ['end_turn', ' \n\t', { k: 'end', key: 'blank' }],
    ['stop_sequence', '', { k: 'end', key: 'blank' }],
    ['max_tokens', '{"v":3,', { k: 'repair-truncated' }],
    ['max_tokens', '', { k: 'end', key: 'usedUp' }],
    ['model_context_window_exceeded', '{}', { k: 'end', key: 'tooLong' }],
    ['model_context_window_exceeded', '', { k: 'end', key: 'tooLong' }],
    ['pause_turn', '{}', { k: 'end', key: 'stoppedEarly' }],
    ['other', '{}', { k: 'end', key: 'stoppedEarly' }],
    ['refusal', '', { k: 'end', key: 'refused' }],
    ['content_filter', '', { k: 'end', key: 'refused' }],
  ] as const)('%s with %j', (stop, text, want) => {
    expect(classify(p(stop, text))).toEqual(want);
  });
});
