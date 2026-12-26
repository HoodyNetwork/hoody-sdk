import { describe, expect, it } from 'vitest';
import { chainFor, createDesignerSession, maxTokensFor, MESSAGES_SCHEMA_LIVE_CHECKED, userTurn, WISHES_KEPT, type DesignerDeps, type ModelRow } from './client';
import { fixtureContract } from './fixtures/contract-v3';
import { forWire, fullSchema } from './jsonSchema';
import type { CallOutcome } from './loop';
import type { Format } from './result';
import { designerBodyOk, SCHEMA_NAME, type DesignerBody } from './route';
import type { ComputerChoice, MessageOutcome } from './session';

const SPEC = 'anthropic/claude-x';
const OTHER = 'mistral/large';
const GOOD = '{"good":true}';
const dc = fixtureContract();
const CAP = maxTokensFor(dc);

const reply = (text: string, format: Format, o: { stop?: string; usd?: number | null; cap?: number } = {}) => ({
  status: 'ok', model: SPEC, text, stop_reason: o.stop ?? 'end_turn',
  usage: { input_tokens: 10, output_tokens: 5, cache_read_tokens: 0, cache_write_tokens: 0 },
  cost_usd: o.usd === undefined ? 0.01 : o.usd, cost_source: o.usd === null ? null : 'provider',
  applied: { thinking: 'provider_default', max_tokens: o.cap ?? CAP, ...(format === 'none' ? {} : { response_format: format }) },
  duration_ms: 5,
});
const ok = (text: string, format: Format = 'json_schema', o = {}): CallOutcome => ({ k: 'ok', body: reply(text, format, o) });
const formatRefusal: CallOutcome = { k: 'refused', status: 400, code: 'unsupported_setting', details: { setting: 'response_format' } };
const capRefusal: CallOutcome = { k: 'refused', status: 400, code: 'unsupported_setting', details: { setting: 'max_tokens' } };

interface Pending { body: DesignerBody; signal: AbortSignal; ctx: number; resolve(o: CallOutcome): void }

/** A world: the account shown, the ctx generation, the catalogue, the computer; every call waits for the test. */
function world(rows: ModelRow[] = [{ spec: SPEC, label: 'X', price: { in: 3, out: 15 } }]) {
  const w = {
    epoch: 0, gen: 0, aliveGen: 0, rows, computer: { id: 'c1', name: 'Box', running: true } as ComputerChoice | null,
    calls: [] as Pending[], listReads: 0, watchers: new Set<() => void>(),
  };
  const deps: DesignerDeps<string, number> = {
    call: (body, o) => new Promise<CallOutcome>((resolve) => { w.calls.push({ body, signal: o.signal, ctx: o.ctx, resolve }); }),
    captureCtx: () => w.gen,
    alive: (ctx) => ctx === w.aliveGen,
    identityEpoch: () => w.epoch,
    explainModels: async () => { w.listReads++; return w.rows; },
    nowComputer: () => w.computer,
    contract: () => dc,
    current: () => null,
    today: () => '2026-12-21',
    read: (t) => (t === GOOD ? { ok: true, doc: 'DOC' } : { ok: false, code: 'shape', path: '/nav' }),
    summarize: () => ({ name: 'Dark', reason: 'asked', summary: [{ key: 'x' }] }),
    conform: () => [{ code: 'empty-nav', path: '/nav' }],
    watch: (f) => { w.watchers.add(f); return () => w.watchers.delete(f); },
  };
  return { w, deps, s: createDesignerSession(deps) };
}

const tick = () => new Promise((r) => setTimeout(r, 0));
async function nextCall(w: { calls: Pending[] }, n: number): Promise<Pending> {
  for (let i = 0; i < 50 && w.calls.length < n; i++) await tick();
  const c = w.calls[n - 1];
  if (!c) throw new Error('call #' + n + ' was never sent');
  return c;
}
/** Every request settles; no further one appears. */
async function settledWith(w: { calls: Pending[] }, p: Promise<MessageOutcome>, n: number): Promise<MessageOutcome> {
  const out = await p;
  for (let i = 0; i < 10; i++) await tick();
  expect(w.calls.length).toBe(n);
  return out;
}

describe('a message', () => {
  it('sends a guarded body and returns a card with usage and notes', async () => {
    const { w, s } = world();
    const p = s.send('a dark hub', SPEC);
    const c1 = await nextCall(w, 1);
    expect(designerBodyOk(c1.body)).toBe(true);
    expect(c1.body.settings).toEqual({ max_tokens: CAP, response_format: { type: 'json_schema', name: SCHEMA_NAME, schema: forWire(fullSchema(dc), 'default') } });
    expect(c1.body.timeout_ms).toBe(60000);
    expect(c1.body.system).toContain('Today is 2026-12-21.');
    c1.resolve(ok(GOOD));
    const out = await settledWith(w, p, 1);
    expect(out.k).toBe('card');
    if (out.k !== 'card') return;
    expect(out.doc).toBe('DOC');
    expect(out.notes).toEqual([{ code: 'empty-nav', path: '/nav' }]);
    expect(out.usage.lines[0]).toEqual({ key: 'cost.provider', vars: { amount: '$0.01' } });
  });

  it('maxTokens = min(16384, ceil(proposalBytes/2))', () => {
    expect(maxTokensFor({ ...dc, proposalBytes: 32768 })).toBe(16384);
    expect(maxTokensFor({ ...dc, proposalBytes: 40000 })).toBe(16384);
    expect(maxTokensFor({ ...dc, proposalBytes: 1001 })).toBe(501);
  });

  it('until the live schema check passes, a Messages model gets plain text: no response_format, no downgrade', async () => {
    expect(MESSAGES_SCHEMA_LIVE_CHECKED).toBe(false);
    expect(chainFor('messages')).toEqual(['none']);
    expect(chainFor('default')).toEqual(['json_schema', 'json_object', 'none']);
    expect(chainFor('messages', true)).toEqual(['json_schema', 'json_object', 'none']);
    const { w, s } = world([{ spec: SPEC, label: 'X', price: null, wire: 'messages' }]);
    const p = s.send('a', SPEC);
    const c1 = await nextCall(w, 1);
    expect(c1.body.settings.response_format).toBeUndefined();
    c1.resolve(ok(GOOD, 'none'));
    await settledWith(w, p, 1);
  });

  it('the Messages wire sends the trimmed schema once the live check has passed', async () => {
    const { w, deps } = world([{ spec: SPEC, label: 'X', price: null, wire: 'messages' }]);
    const s = createDesignerSession({ ...deps, messagesChecked: true });
    const p = s.send('a', SPEC);
    const c1 = await nextCall(w, 1);
    expect(c1.body.settings.response_format).toEqual({ type: 'json_schema', name: SCHEMA_NAME, schema: forWire(fullSchema(dc), 'messages') });
    c1.resolve(ok(GOOD));
    await settledWith(w, p, 1);
  });

  it('remembers the working format per spec for the session', async () => {
    const { w, s } = world();
    const p = s.send('a', SPEC);
    (await nextCall(w, 1)).resolve(formatRefusal);
    const c2 = await nextCall(w, 2);
    expect(c2.body.settings.response_format).toEqual({ type: 'json_object' });
    c2.resolve(ok(GOOD, 'json_object'));
    await settledWith(w, p, 2);
    const p2 = s.send('b', SPEC);
    const c3 = await nextCall(w, 3);
    expect(c3.body.settings.response_format).toEqual({ type: 'json_object' });
    c3.resolve(ok(GOOD, 'json_object'));
    await settledWith(w, p2, 3);
  });

  it('carries the last wishes in one user turn', async () => {
    const { w, s } = world();
    for (let i = 0; i < WISHES_KEPT + 1; i++) {
      const p = s.send('wish ' + i, SPEC);
      const c = await nextCall(w, i + 1);
      c.resolve(ok(GOOD));
      await p;
    }
    const last = w.calls[WISHES_KEPT] as Pending;
    expect(last.body.messages).toEqual([{ role: 'user', content: userTurn(['wish 1', 'wish 2', 'wish 3', 'wish 4']) }]);
  });

  it('a wish joins the history only once the model answered it: a failed, refused or cancelled message is not repeated', async () => {
    const { w, s } = world();
    const turn = async (n: number) => (await nextCall(w, n)).body.messages[0]?.content;
    // Failed (the call never answered): the resend carries the wish once.
    const p1 = s.send('x', SPEC);
    expect(await turn(1)).toBe('x');
    (w.calls[0] as Pending).resolve({ k: 'failed', cls: 'transport' });
    expect(await p1).toMatchObject({ k: 'end', why: 'failed' });
    // Refused by the route (no reply read): still not in the history.
    const p2 = s.send('x', SPEC);
    expect(await turn(2)).toBe('x');
    (w.calls[1] as Pending).resolve({ k: 'refused', status: 400, code: 'bad_request' });
    expect(await p2).toMatchObject({ k: 'end', why: 'rejected' });
    // Cancelled while in flight, and its late answer dropped: not in the history.
    const p3 = s.send('x', SPEC);
    expect(await turn(3)).toBe('x');
    s.cancel();
    (w.calls[2] as Pending).resolve(ok(GOOD));
    expect(await p3).toEqual({ k: 'stale' });
    // Answered (a card): the next message carries it as an earlier wish.
    const p4 = s.send('x', SPEC);
    expect(await turn(4)).toBe('x');
    (w.calls[3] as Pending).resolve(ok(GOOD));
    expect(await p4).toMatchObject({ k: 'card' });
    const p5 = s.send('y', SPEC);
    expect(await turn(5)).toBe(userTurn(['x', 'y']));
    (w.calls[4] as Pending).resolve(ok(GOOD));
    await settledWith(w, p5, 5);
  });
});

describe('no computer, no model', () => {
  it('no computer: noComputer, no call', async () => {
    const { w, s } = world();
    w.computer = null;
    expect(await settledWith(w, s.send('a', SPEC), 0)).toMatchObject({ k: 'end', why: 'noComputer', text: { key: 'end.noComputer' } });
  });
  it('a stopped computer: noComputer, no call', async () => {
    const { w, s } = world();
    w.computer = { id: 'c1', name: 'Box', running: false };
    expect(await settledWith(w, s.send('a', SPEC), 0)).toMatchObject({ k: 'end', why: 'noComputer' });
  });
  it('hoody-ai is hidden from the list and never sent', async () => {
    const { w, s } = world([{ spec: 'hoody-ai/hoody-free', label: 'Free', price: { in: 0, out: 0 } }, { spec: SPEC, label: 'X', price: null }]);
    expect((await s.models()).map((m) => m.spec)).toEqual([SPEC]);
    expect(await settledWith(w, s.send('a', 'hoody-ai/hoody-free'), 0)).toMatchObject({ k: 'end', why: 'noModel' });
  });
  it('the catalogue is read again at submission: a model that left the list is not sent', async () => {
    const { w, s } = world();
    expect((await s.models()).map((m) => m.spec)).toEqual([SPEC]);
    w.rows = [{ spec: OTHER, label: 'Y', price: null }];
    const reads = w.listReads;
    expect(await settledWith(w, s.send('a', SPEC), 0)).toMatchObject({ k: 'end', why: 'noModel', text: { key: 'end.noModel' } });
    expect(w.listReads).toBe(reads + 1);
  });
});

describe('the uncapped refusal', () => {
  it('marks the model, ends uncapped, and it is never offered or sent again', async () => {
    const { w, s } = world();
    const p = s.send('a', SPEC);
    (await nextCall(w, 1)).resolve(capRefusal);
    const out = await settledWith(w, p, 1);
    expect(out).toMatchObject({ k: 'end', why: 'uncapped', text: { key: 'end.uncapped' } });
    // Refused before the model ran: not a try that may be charged.
    if (out.k === 'end') expect(out.usage.lines).toEqual([]);
    expect(await s.models()).toEqual([]);
    expect(await settledWith(w, s.send('b', SPEC), 1)).toMatchObject({ k: 'end', why: 'uncapped' });
  });
  it('every body sent carries max_tokens', async () => {
    const { w, s } = world();
    const p = s.send('a', SPEC);
    (await nextCall(w, 1)).resolve(formatRefusal);
    (await nextCall(w, 2)).resolve(ok('nope', 'json_object'));
    (await nextCall(w, 3)).resolve(ok(GOOD, 'json_object'));
    await settledWith(w, p, 3);
    for (const c of w.calls) expect(c.body.settings.max_tokens).toBe(CAP);
  });
});

describe('the attempt check: abort, no card, no further request', () => {
  const expectStale = async (w: { calls: Pending[] }, p: Promise<MessageOutcome>, n: number, aborted: Pending) => {
    expect(aborted.signal.aborted).toBe(true);
    expect(await settledWith(w, p, n)).toEqual({ k: 'stale' });
  };

  it('Cancel during call 1', async () => {
    const { w, s } = world();
    const p = s.send('a', SPEC);
    const c1 = await nextCall(w, 1);
    s.cancel();
    expect(c1.signal.aborted).toBe(true);
    c1.resolve(ok(GOOD));
    await expectStale(w, p, 1, c1);
  });

  it('Cancel during call 2 (the repair)', async () => {
    const { w, s } = world();
    const p = s.send('a', SPEC);
    (await nextCall(w, 1)).resolve(ok('bad'));
    const c2 = await nextCall(w, 2);
    s.cancel();
    expect(c2.signal.aborted).toBe(true);
    c2.resolve(ok(GOOD));
    await expectStale(w, p, 2, c2);
  });

  it('a model change mid-call', async () => {
    const { w, s } = world();
    const p = s.send('a', SPEC);
    const c1 = await nextCall(w, 1);
    s.changed();
    expect(c1.signal.aborted).toBe(true);
    c1.resolve(ok(GOOD));
    await expectStale(w, p, 1, c1);
  });

  it('a target or realm change seen through the core store, during call 2', async () => {
    const { w, s } = world();
    const p = s.send('a', SPEC);
    (await nextCall(w, 1)).resolve(ok('bad'));
    const c2 = await nextCall(w, 2);
    for (const f of w.watchers) f();
    expect(c2.signal.aborted).toBe(true);
    c2.resolve(ok(GOOD));
    await expectStale(w, p, 2, c2);
  });

  for (const during of [1, 2] as const) {
    it(`account switch-back A→B→A during call ${during}: the epoch moved twice, alive is true again, the late result is dropped`, async () => {
      const { w, s } = world();
      const p = s.send('a', SPEC);
      let c = await nextCall(w, 1);
      if (during === 2) {
        c.resolve(ok('bad'));
        c = await nextCall(w, 2);
      }
      w.epoch++; // A → B
      w.epoch++; // B → A: alive(ctx) is true again (same gen, same account)
      expect(w.epoch).toBe(2);
      c.resolve(ok(GOOD));
      expect(await settledWith(w, p, during)).toEqual({ k: 'stale' });
    });
  }

  it('account switch-back between the calls: no repair is sent', async () => {
    const { w, deps } = world();
    // The switch happens while call 1's answer is being read: before the repair is sent.
    const s = createDesignerSession({ ...deps, read: (t) => { w.epoch += 2; return deps.read(t); } });
    const p = s.send('a', SPEC);
    (await nextCall(w, 1)).resolve(ok('bad'));
    expect(await settledWith(w, p, 1)).toEqual({ k: 'stale' });
  });

  it('a dead ctx (sign-out, session change) drops the result', async () => {
    const { w, s } = world();
    const p = s.send('a', SPEC);
    const c1 = await nextCall(w, 1);
    w.aliveGen = 99;
    c1.resolve(ok(GOOD));
    expect(await settledWith(w, p, 1)).toEqual({ k: 'stale' });
  });

  it('a late downgrade refusal after Cancel: no downgrade request follows, nothing remembered', async () => {
    const { w, s } = world();
    const p = s.send('a', SPEC);
    const c1 = await nextCall(w, 1);
    s.cancel();
    c1.resolve(formatRefusal);
    expect(await settledWith(w, p, 1)).toEqual({ k: 'stale' });
    // The next message still starts at json_schema: the stale refusal did not move the format memory.
    const p2 = s.send('b', SPEC);
    const c2 = await nextCall(w, 2);
    expect(c2.body.settings.response_format).toMatchObject({ type: 'json_schema' });
    c2.resolve(ok(GOOD));
    await settledWith(w, p2, 2);
  });

  it('a late downgrade refusal after a switch-back: no downgrade request follows', async () => {
    const { w, s } = world();
    const p = s.send('a', SPEC);
    const c1 = await nextCall(w, 1);
    w.epoch += 2;
    c1.resolve(formatRefusal);
    expect(await settledWith(w, p, 1)).toEqual({ k: 'stale' });
  });

  it('a late uncapped refusal after Cancel does not mark the model', async () => {
    const { w, s } = world();
    const p = s.send('a', SPEC);
    const c1 = await nextCall(w, 1);
    s.cancel();
    c1.resolve(capRefusal);
    expect(await settledWith(w, p, 1)).toEqual({ k: 'stale' });
    expect((await s.models()).map((m) => m.spec)).toEqual([SPEC]);
  });

  it('panel close, then reopen before the old result arrives: no old card, the new send is a fresh call 1', async () => {
    const { w, deps, s } = world();
    const p = s.send('a', SPEC);
    const c1 = await nextCall(w, 1);
    s.close();
    expect(c1.signal.aborted).toBe(true);
    expect(w.watchers.size).toBe(0);
    const reopened = createDesignerSession(deps);
    const p2 = reopened.send('b', SPEC);
    const c2 = await nextCall(w, 2);
    expect(c2.body.settings.response_format).toMatchObject({ type: 'json_schema' });
    expect(c2.body.messages).toEqual([{ role: 'user', content: 'b' }]);
    c1.resolve(ok(GOOD));
    expect(await p).toEqual({ k: 'stale' });
    c2.resolve(ok(GOOD));
    expect((await settledWith(w, p2, 2)).k).toBe('card');
  });

  it('startOver: the message in flight is dropped, and the next one carries no earlier wish and no earlier draft', async () => {
    const { w, s } = world();
    const p1 = s.send('a', SPEC);
    (await nextCall(w, 1)).resolve(ok(GOOD));
    expect((await p1).k).toBe('card');
    const p2 = s.send('b', SPEC);
    const c2 = await nextCall(w, 2);
    // Without it the conversation goes on: the second message carries more than its own wish.
    expect(c2.body.messages).not.toEqual([{ role: 'user', content: 'b' }]);
    s.startOver();
    expect(c2.signal.aborted).toBe(true);
    c2.resolve(ok(GOOD));
    expect(await p2).toEqual({ k: 'stale' });
    const p3 = s.send('c', SPEC);
    const c3 = await nextCall(w, 3);
    expect(c3.body.messages).toEqual([{ role: 'user', content: 'c' }]);
    c3.resolve(ok(GOOD));
    expect((await settledWith(w, p3, 3)).k).toBe('card');
  });

  it('a new message supersedes the one in flight', async () => {
    const { w, s } = world();
    const p1 = s.send('a', SPEC);
    const c1 = await nextCall(w, 1);
    const p2 = s.send('b', SPEC);
    expect(c1.signal.aborted).toBe(true);
    const c2 = await nextCall(w, 2);
    c1.resolve(ok(GOOD));
    c2.resolve(ok(GOOD));
    expect(await p1).toEqual({ k: 'stale' });
    expect((await settledWith(w, p2, 2)).k).toBe('card');
  });

  it('a change while the catalogue is re-read: nothing is sent', async () => {
    const { w, deps } = world();
    const s = createDesignerSession({ ...deps, explainModels: async () => { w.epoch++; return w.rows; } });
    expect(await settledWith(w, s.send('a', SPEC), 0)).toEqual({ k: 'stale' });
  });
});

describe('estimate', () => {
  it('Estimate: about $X from the listed price, the applied cap once known; Price not listed when unpriced', async () => {
    const { w, s } = world([{ spec: SPEC, label: 'X', price: { in: 3, out: 15 } }, { spec: OTHER, label: 'Y', price: null }]);
    await s.models();
    const before = s.estimate(SPEC, 'a');
    expect(before.key).toBe('estimate.price');
    expect(s.estimate(OTHER, 'a')).toEqual({ key: 'estimate.unlisted' });
    expect(s.estimate('nobody/none', 'a')).toEqual({ key: 'estimate.unlisted' });
    const p = s.send('a', SPEC);
    (await nextCall(w, 1)).resolve(ok(GOOD, 'json_schema', { cap: 1000 }));
    await p;
    const after = s.estimate(SPEC, 'b');
    expect(Number(after.vars?.amount?.slice(1))).toBeLessThan(Number(before.vars?.amount?.slice(1)));
  });
});

describe('the scope (target, realm, account) and what the session keeps', () => {
  const withDocText = () => {
    const { w, deps } = world();
    return { w, s: createDesignerSession({ ...deps, docText: (d: string) => `{"doc":"${d}"}` }) };
  };
  const systemOf = (c: Pending): string => c.body.system;

  it('the last accepted document is the document being edited in the next message', async () => {
    const { w, s } = withDocText();
    const p1 = s.send('dark', SPEC);
    const c1 = await nextCall(w, 1);
    expect(systemOf(c1)).not.toContain('The current theme document:');
    c1.resolve(ok(GOOD));
    expect(await p1).toMatchObject({ k: 'card' });
    const p2 = s.send('darker', SPEC);
    const c2 = await nextCall(w, 2);
    expect(systemOf(c2)).toContain('The current theme document:\n{"doc":"DOC"}');
    c2.resolve(ok(GOOD));
    await settledWith(w, p2, 2);
  });

  it('the card summary compares with the last accepted document of the scope, and none after a scope change', async () => {
    const { w, deps } = world();
    const bases: (string | null)[] = [];
    let n = 0;
    const s = createDesignerSession({
      ...deps,
      read: (t) => (t === GOOD ? { ok: true, doc: `DOC${++n}` } : { ok: false, code: 'shape', path: '/nav' }),
      summarize: (_d, base) => { bases.push(base); return { name: 'Dark', reason: 'asked', summary: [] }; },
    });
    for (const i of [1, 2]) {
      const p = s.send('wish', SPEC);
      (await nextCall(w, i)).resolve(ok(GOOD));
      expect(await p).toMatchObject({ k: 'card' });
    }
    for (const f of [...w.watchers]) f();
    const p3 = s.send('again', SPEC);
    (await nextCall(w, 3)).resolve(ok(GOOD));
    expect(await p3).toMatchObject({ k: 'card' });
    expect(bases).toEqual([null, 'DOC1', null]);
  });

  it('startOver drops the accepted document too: the next message starts from none', async () => {
    const { w, s } = withDocText();
    const p1 = s.send('dark', SPEC);
    (await nextCall(w, 1)).resolve(ok(GOOD));
    expect(await p1).toMatchObject({ k: 'card' });
    s.startOver();
    const p2 = s.send('bright', SPEC);
    const c2 = await nextCall(w, 2);
    expect(systemOf(c2)).not.toContain('The current theme document:');
    expect(c2.body.messages).toEqual([{ role: 'user', content: 'bright' }]);
    c2.resolve(ok(GOOD));
    await settledWith(w, p2, 2);
  });

  it('a scope change drops the wishes, the accepted document and the model memory, and tells the panel', async () => {
    const { w, s } = withDocText();
    const heard: number[] = [];
    s.onScope?.(() => heard.push(1));
    const p1 = s.send('private wish', SPEC);
    (await nextCall(w, 1)).resolve(ok(GOOD));
    expect(await p1).toMatchObject({ k: 'card' });
    for (const f of [...w.watchers]) f();
    expect(heard).toEqual([1]);
    const p2 = s.send('next', SPEC);
    const c2 = await nextCall(w, 2);
    expect(c2.body.messages).toEqual([{ role: 'user', content: 'next' }]);
    expect(systemOf(c2)).not.toContain('The current theme document:');
    expect(JSON.stringify(c2.body)).not.toContain('private wish');
    c2.resolve(ok(GOOD));
    await settledWith(w, p2, 2);
  });

  it('a scope change at any microtask after the answer: nothing of the old scope reaches the next message', async () => {
    for (let depth = 0; depth <= 12; depth++) {
      const { w, s } = withDocText();
      const p1 = s.send('private wish', SPEC);
      (await nextCall(w, 1)).resolve(ok(GOOD));
      for (let i = 0; i < depth; i++) await Promise.resolve();
      for (const f of [...w.watchers]) f();
      const out = await p1;
      expect(['card', 'stale'], `depth ${depth}`).toContain(out.k);
      const p2 = s.send('next', SPEC);
      const c2 = await nextCall(w, 2);
      expect(JSON.stringify(c2.body), `depth ${depth}`).not.toContain('private wish');
      expect(systemOf(c2), `depth ${depth}`).not.toContain('The current theme document:');
      c2.resolve(ok(GOOD));
      await settledWith(w, p2, 2);
    }
  });

  it('a catalogue read begun before a scope change answers nothing and leaves no price behind', async () => {
    const { w, deps } = world();
    let answer!: (rows: ModelRow[]) => void;
    const s = createDesignerSession({ ...deps, explainModels: () => new Promise<readonly ModelRow[]>((r) => { answer = r; }) });
    const read = s.models();
    for (const f of [...w.watchers]) f();
    answer([{ spec: SPEC, label: 'Old', price: { in: 300, out: 1500 } }]);
    expect(await read).toEqual([]);
    expect(s.estimate(SPEC, 'x')).toEqual({ key: 'estimate.unlisted' });
  });

  it('a scope change or close aborts the catalogue reads of that scope; after close nothing is read', async () => {
    const { w, deps } = world();
    const signals: AbortSignal[] = [];
    const s = createDesignerSession({ ...deps, explainModels: (signal) => { signals.push(signal!); return new Promise<readonly ModelRow[]>((_r, rej) => signal!.addEventListener('abort', () => rej(new Error('aborted')))); } });
    const r1 = s.models();
    for (const f of [...w.watchers]) f();
    expect(signals[0]!.aborted).toBe(true);
    expect(await r1).toEqual([]);
    const r2 = s.models();
    expect(signals[1]!.aborted).toBe(false);
    s.close();
    expect(signals[1]!.aborted).toBe(true);
    expect(await r2).toEqual([]);
    expect(await s.models()).toEqual([]);
    expect(signals).toHaveLength(2);
  });

  it('a catalogue read that fails in its own scope still says so', async () => {
    const { deps } = world();
    const s = createDesignerSession({ ...deps, explainModels: () => Promise.reject(new Error('unread')) });
    await expect(s.models()).rejects.toThrow('unread');
  });

  it('close drops the scope listeners', async () => {
    const { w, s } = withDocText();
    const heard: number[] = [];
    s.onScope?.(() => heard.push(1));
    s.close();
    for (const f of [...w.watchers]) f();
    expect(heard).toEqual([]);
  });
});
