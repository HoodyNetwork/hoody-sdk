import { describe, expect, it } from 'vitest';
import { daemonAnswer, FORMAT_MATRIX, FORMAT_REFUSAL } from './formats';
import { runMessage, type CallOutcome, type Msg } from './loop';
import type { Format } from './result';

const GOOD = '{"good":true}';
const okBody = (spec: string, format: Format) => ({
  status: 'ok', model: spec, text: GOOD, stop_reason: 'end_turn',
  usage: { input_tokens: 10, output_tokens: 5, cache_read_tokens: 0, cache_write_tokens: 0 },
  cost_usd: null, cost_source: null,
  applied: { thinking: 'provider_default', max_tokens: 1000, ...(format === 'none' ? {} : { response_format: format }) },
  duration_ms: 5,
});

describe('format matrix', () => {
  it('covers every row, Claude 4/4.1 included', () => {
    expect(FORMAT_MATRIX.map((r) => r.row)).toEqual([
      'anthropic-messages', 'claude-4-5 (manual)', 'claude-4-early', 'xiaomi-mimo', 'minimax-m3.1', 'openai (direct)', 'other',
    ]);
  });

  it.each(FORMAT_MATRIX.map((r) => [r.row, r] as const))('%s: the designer walks the chain to the first format the daemon takes', async (_name, row) => {
    const sent: Format[] = [];
    const memory = new Map<string, Format>();
    const r = await runMessage<string>({
      spec: row.spec, maxTokens: 1000, echoLimitBytes: 64, memory,
      history: [{ role: 'user', content: 'a dark hub' }],
      call: async (req: { messages: Msg[]; format: Format }): Promise<CallOutcome> => {
        sent.push(req.format);
        return daemonAnswer(row, req.format) ?? { k: 'ok', body: okBody(row.spec, req.format) };
      },
      read: (t) => (t === GOOD ? { ok: true, doc: 'DOC' } : { ok: false, code: 'shape', path: '/' }),
      isCurrent: () => true,
    });
    expect(sent).toEqual(row.path);
    expect(r).toMatchObject({ k: 'card', admitted: 1, downgrades: row.path.length - 1 });
    expect(memory.get(row.spec)).toBe(row.path[row.path.length - 1]);
  });

  it('a remembered format starts the next message there, with no downgrade', async () => {
    const row = FORMAT_MATRIX.find((x) => x.row === 'minimax-m3.1')!;
    const sent: Format[] = [];
    const r = await runMessage<string>({
      spec: row.spec, maxTokens: 1000, echoLimitBytes: 64, memory: new Map([[row.spec, 'none']]),
      history: [{ role: 'user', content: 'again' }],
      call: async (req) => { sent.push(req.format); return daemonAnswer(row, req.format) ?? { k: 'ok', body: okBody(row.spec, req.format) }; },
      read: (t) => (t === GOOD ? { ok: true, doc: 'DOC' } : { ok: false, code: 'shape', path: '/' }),
      isCurrent: () => true,
    });
    expect(sent).toEqual(['none']);
    expect(r).toMatchObject({ k: 'card', downgrades: 0 });
  });

  it('a refusal is the pre-call unsupported_setting naming response_format; none always goes to the model', () => {
    for (const row of FORMAT_MATRIX) {
      expect(daemonAnswer(row, 'none')).toBeNull();
      expect(daemonAnswer(row, 'json_schema')).toBe(row.schema === 'send' ? null : FORMAT_REFUSAL);
      expect(daemonAnswer(row, 'json_object')).toBe(row.object === 'send' ? null : FORMAT_REFUSAL);
    }
    expect(FORMAT_REFUSAL).toEqual({ k: 'refused', status: 400, code: 'unsupported_setting', details: { setting: 'response_format' } });
  });
});
