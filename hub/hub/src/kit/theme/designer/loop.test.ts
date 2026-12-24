import { describe, expect, it } from 'vitest';
import type { Format } from './result';
import { MAX_ADMITTED, MAX_DOWNGRADES, PLACEHOLDER, repairLine, runMessage, TRUNCATED_LINE, type CallOutcome, type Msg, type RunOptions } from './loop';

const SPEC = 'anthropic/claude-x';
const GOOD = '{"good":true}';
const body = (text: string, format: Format, stop = 'end_turn') => ({
  status: 'ok', model: SPEC, text, stop_reason: stop,
  usage: { input_tokens: 10, output_tokens: 5, cache_read_tokens: 0, cache_write_tokens: 0 },
  cost_usd: null, cost_source: null,
  applied: { thinking: 'provider_default', max_tokens: 1000, ...(format === 'none' ? {} : { response_format: format }) },
  duration_ms: 5,
});
const formatRefusal: CallOutcome = { k: 'refused', status: 400, code: 'unsupported_setting', details: { setting: 'response_format' } };
const capRefusal: CallOutcome = { k: 'refused', status: 400, code: 'unsupported_setting', details: { setting: 'max_tokens' } };
type Step = (req: { messages: Msg[]; format: Format }) => CallOutcome | Promise<CallOutcome>;

function harness(steps: Step[], extra: Partial<RunOptions<string>> = {}) {
  const sent: { messages: Msg[]; format: Format }[] = [];
  let current = true;
  const o: RunOptions<string> = {
    spec: SPEC, maxTokens: 1000, echoLimitBytes: 64,
    history: [{ role: 'user', content: 'a dark hub' }],
    memory: new Map(),
    call: async (req) => {
      sent.push(req);
      const s = steps[sent.length - 1];
      if (!s) throw new Error('unexpected request #' + sent.length);
      return s(req);
    },
    read: (t) => (t === GOOD ? { ok: true, doc: 'DOC' } : { ok: false, code: 'shape', path: '/nav' }),
    isCurrent: () => current,
    ...extra,
  };
  return { o, sent, stop: () => { current = false; } };
}
const reply = (text: string, stop = 'end_turn'): Step => (req) => ({ k: 'ok', body: body(text, req.format, stop) });
const refuseFormat: Step = () => formatRefusal;

describe('runMessage', () => {
  it('pins the bounds', () => {
    expect(MAX_ADMITTED).toBe(2);
    expect(MAX_DOWNGRADES).toBe(2);
  });

  it('reads a good first reply into a card', async () => {
    const h = harness([reply(GOOD)]);
    const r = await runMessage(h.o);
    expect(r).toMatchObject({ k: 'card', doc: 'DOC', admitted: 1, downgrades: 0 });
    expect(h.sent.map((s) => s.format)).toEqual(['json_schema']);
  });

  it('strips one fence before reading', async () => {
    const h = harness([reply('```json\n' + GOOD + '\n```')]);
    expect((await runMessage(h.o)).k).toBe('card');
  });

  it('third admitted attempt: a model that keeps sending refused documents gets exactly 2 calls', async () => {
    const h = harness([reply('{"bad":1}'), reply('{"bad":2}'), reply(GOOD)]);
    const r = await runMessage(h.o);
    expect(r).toMatchObject({ k: 'end', why: 'refusedTwice', admitted: 2 });
    expect(h.sent).toHaveLength(2);
  });

  it('third downgrade attempt: a 4-format chain refused at every step stops after 2 downgrades', async () => {
    const chain: Format[] = ['json_schema', 'json_object', 'none', 'none'];
    const h = harness([refuseFormat, refuseFormat, refuseFormat, refuseFormat], { chain });
    const r = await runMessage(h.o);
    expect(r).toMatchObject({ k: 'end', why: 'formatLimit', admitted: 0, downgrades: 2 });
    expect(h.sent).toHaveLength(3);
  });

  it('the default chain ends at plain text after 2 downgrades', async () => {
    const h = harness([refuseFormat, refuseFormat, reply(GOOD)]);
    const r = await runMessage(h.o);
    expect(r).toMatchObject({ k: 'card', admitted: 1, downgrades: 2 });
    expect(h.sent.map((s) => s.format)).toEqual(['json_schema', 'json_object', 'none']);
    expect(h.o.memory.get(SPEC)).toBe('none');
  });

  it('mixed: a downgrade is not admitted (downgrade, refused, repair refused = 3 requests)', async () => {
    const h = harness([refuseFormat, reply('{"bad":1}'), reply('{"bad":2}'), reply(GOOD)]);
    const r = await runMessage(h.o);
    expect(r).toMatchObject({ k: 'end', why: 'refusedTwice', admitted: 2, downgrades: 1 });
    expect(h.sent).toHaveLength(3);
  });

  it('mixed: an admitted call is not a downgrade (refused, downgrade, repair refused = 3 requests)', async () => {
    const h = harness([reply('{"bad":1}'), refuseFormat, reply('{"bad":2}'), reply(GOOD)]);
    const r = await runMessage(h.o);
    expect(r).toMatchObject({ k: 'end', why: 'refusedTwice', admitted: 2, downgrades: 1 });
    expect(h.sent).toHaveLength(3);
    expect(h.sent.map((s) => s.format)).toEqual(['json_schema', 'json_schema', 'json_object']);
  });

  it('builds the repair: history, the raw reply, then the refusal line', async () => {
    const h = harness([reply('{"bad":1}'), reply(GOOD)]);
    expect((await runMessage(h.o)).k).toBe('card');
    expect(h.sent[1]?.messages).toEqual([
      { role: 'user', content: 'a dark hub' },
      { role: 'assistant', content: '{"bad":1}' },
      { role: 'user', content: repairLine('shape', '/nav') },
    ]);
  });

  it('a cut reply is never echoed: the placeholder wins even when the text is small', async () => {
    const h = harness([reply('{"v":3,', 'max_tokens'), reply(GOOD)]);
    expect((await runMessage(h.o)).k).toBe('card');
    expect(h.sent[1]?.messages.slice(1)).toEqual([{ role: 'assistant', content: PLACEHOLDER }, { role: 'user', content: TRUNCATED_LINE }]);
  });

  it('a reply over the echo limit is replaced by the placeholder', async () => {
    const big = '{"x":"' + 'y'.repeat(100) + '"}';
    const h = harness([reply(big), reply(GOOD)]);
    await runMessage(h.o);
    expect(h.sent[1]?.messages[1]).toEqual({ role: 'assistant', content: PLACEHOLDER });
  });

  it('the echo limit counts the reply as the body carries it, JSON-escaped', async () => {
    // 40 quotes and backslashes: 40 bytes as text, 80 escaped, over the 64-byte limit.
    const escaped = '"\\'.repeat(20);
    const h = harness([reply(escaped), reply(GOOD)]);
    await runMessage(h.o);
    expect(h.sent[1]?.messages[1]).toEqual({ role: 'assistant', content: PLACEHOLDER });
    // The same length in plain letters fits and is echoed.
    const plain = 'q'.repeat(40);
    const h2 = harness([reply(plain), reply(GOOD)]);
    await runMessage(h2.o);
    expect(h2.sent[1]?.messages[1]).toEqual({ role: 'assistant', content: plain });
  });

  it.each([
    ['', 'end_turn', 'blank'],
    ['', 'max_tokens', 'usedUp'],
    ['{}', 'model_context_window_exceeded', 'tooLong'],
    ['{}', 'pause_turn', 'stoppedEarly'],
    ['{}', 'other', 'stoppedEarly'],
    ['', 'refusal', 'refused'],
    ['', 'content_filter', 'refused'],
  ])('no repair for %j with %s', async (text, stop, why) => {
    const h = harness([reply(text, stop)]);
    expect(await runMessage(h.o)).toMatchObject({ k: 'end', why, admitted: 1 });
    expect(h.sent).toHaveLength(1);
  });

  it('a malformed body ends the message, admitted', async () => {
    const h = harness([() => ({ k: 'ok', body: { status: 'ok', model: 'other/model' } })]);
    expect(await runMessage(h.o)).toMatchObject({ k: 'end', why: 'malformed', admitted: 1 });
  });

  it('an ambiguous 502 after a format sets the model to no format next time, with no retry now', async () => {
    const h = harness([() => ({ k: 'refused', status: 502, code: 'upstream_error' })]);
    expect(await runMessage(h.o)).toMatchObject({ k: 'end', why: 'ambiguous', admitted: 1 });
    expect(h.sent).toHaveLength(1);
    expect(h.o.memory.get(SPEC)).toBe('none');
    const next = harness([reply(GOOD)], { memory: h.o.memory });
    await runMessage(next.o);
    expect(next.sent[0]?.format).toBe('none');
  });

  it('other refusals and failures end the message, admitted, never retried', async () => {
    for (const out of [
      { k: 'refused', status: 400, code: 'unsupported_setting', details: { setting: 'thinking' } },
      { k: 'refused', status: 400, code: 'model_unavailable' },
      { k: 'refused', status: 502, code: 'upstream_error' },
      { k: 'failed', cls: 'timeout' },
      { k: 'failed', cls: 'transport' },
    ] as CallOutcome[]) {
      const h = harness([() => out], { memory: new Map([[SPEC, 'none']]) });
      const r = await runMessage(h.o);
      expect(r.k).toBe('end');
      expect(r.admitted).toBe(1);
      expect(h.sent).toHaveLength(1);
    }
  });

  it('a pre-call max_tokens refusal is not admitted and ends uncapped, with no retry', async () => {
    const h = harness([() => capRefusal, reply(GOOD)]);
    expect(await runMessage(h.o)).toMatchObject({ k: 'end', why: 'uncapped', admitted: 0, downgrades: 0, results: [] });
    expect(h.sent).toHaveLength(1);
    expect(h.o.memory.has(SPEC)).toBe(false);
  });

  it('a max_tokens refusal after a downgrade: the downgrade stays counted, nothing admitted', async () => {
    const h = harness([refuseFormat, () => capRefusal, reply(GOOD)]);
    expect(await runMessage(h.o)).toMatchObject({ k: 'end', why: 'uncapped', admitted: 0, downgrades: 1 });
    expect(h.sent.map((s) => s.format)).toEqual(['json_schema', 'json_object']);
  });

  it('a max_tokens refusal on the repair call: the first try stays the only admitted one', async () => {
    const h = harness([reply('{"bad":1}'), () => capRefusal, reply(GOOD)]);
    expect(await runMessage(h.o)).toMatchObject({ k: 'end', why: 'uncapped', admitted: 1, downgrades: 0 });
    expect(h.sent).toHaveLength(2);
  });

  it('a max_tokens refusal on another status or code is an ordinary admitted refusal', async () => {
    for (const out of [
      { k: 'refused', status: 422, code: 'unsupported_setting', details: { setting: 'max_tokens' } },
      { k: 'refused', status: 400, code: 'invalid_setting', details: { setting: 'max_tokens' } },
    ] as CallOutcome[]) {
      const h = harness([() => out]);
      expect(await runMessage(h.o)).toMatchObject({ k: 'end', why: 'rejected', admitted: 1 });
    }
  });

  it('a late max_tokens refusal after the context changed is dropped and not admitted', async () => {
    const h: ReturnType<typeof harness> = harness([() => { h.stop(); return capRefusal; }]);
    expect(await runMessage(h.o)).toMatchObject({ k: 'stale', admitted: 0, downgrades: 0 });
  });

  it('abort during call 1: no card, no further request', async () => {
    const h: ReturnType<typeof harness> = harness([() => { h.stop(); return { k: 'ok', body: body(GOOD, 'json_schema') }; }]);
    // The dropped call reached the model, so it is still counted (it may be charged).
    expect(await runMessage(h.o)).toMatchObject({ k: 'stale', admitted: 1 });
    expect(h.sent).toHaveLength(1);
  });

  it('abort during call 2: no late card, no third request', async () => {
    const h: ReturnType<typeof harness> = harness([reply('{"bad":1}'), (req) => { h.stop(); return { k: 'ok', body: body(GOOD, req.format) }; }, reply(GOOD)]);
    expect(await runMessage(h.o)).toMatchObject({ k: 'stale', admitted: 2 });
    expect(h.sent).toHaveLength(2);
  });

  it('a late downgrade refusal after the context changed sends nothing more', async () => {
    const h: ReturnType<typeof harness> = harness([() => { h.stop(); return formatRefusal; }, reply(GOOD)]);
    expect(await runMessage(h.o)).toMatchObject({ k: 'stale', downgrades: 0 });
    expect(h.sent).toHaveLength(1);
  });

  it('nothing is sent when the context is already gone', async () => {
    const h = harness([reply(GOOD)]);
    h.stop();
    expect((await runMessage(h.o)).k).toBe('stale');
    expect(h.sent).toHaveLength(0);
  });

  it('close and reopen: the closed run drops its late answer, the reopened run is independent', async () => {
    let release!: (o: CallOutcome) => void;
    const pending = new Promise<CallOutcome>((r) => { release = r; });
    const first = harness([() => pending]);
    const running = runMessage(first.o);
    first.stop(); // panel closed
    const second = harness([reply(GOOD)]); // panel reopened: a new run
    expect((await runMessage(second.o)).k).toBe('card');
    release({ k: 'ok', body: body(GOOD, 'json_schema') });
    expect((await running).k).toBe('stale');
    expect(first.sent).toHaveLength(1);
  });
});
