// A follow-up's commit names the turn it reached. A late one (a delayed receipt, a replayed frame) that names an EARLIER turn after
// another one started is never put into the turn shown now, nor given its id: it is sent, under the turn it names.
/* eslint-disable @typescript-eslint/no-explicit-any */
import { beforeEach, describe, expect, it } from 'vitest';
import * as C from './conv';
import { AskEngine, resetSignHoldsForTests, type Slot, type StoreIO } from './engine';
import { FakeAgent, manualClock } from './fake';
import type { AskStore } from './logic';

beforeEach(() => { resetSignHoldsForTests(); });

const ACCOUNT = '64f0ada00000000000000001';
const REALM = 'f1f1f1f1f1f1f1f1f1f1f1f1';
const slot: Slot = { account: ACCOUNT, project: '6a0000000000000000000001', computer: 'c0a7150000000000000000a1', realm: REALM, name: 'atlas' };

function memStore(): StoreIO {
  let st: AskStore = { v: 1, a: {} };
  return { read: () => JSON.parse(JSON.stringify(st)), write: (_a, s) => { if (s) st = JSON.parse(JSON.stringify(s)); } };
}
async function withSession() {
  const clock = manualClock();
  const agent = new FakeAgent({ account: ACCOUNT, pace: 10, realms: [REALM] }, clock);
  const eng = new AskEngine(slot, agent, memStore(), clock);
  const flush = async (ms = 0) => {
    const drain = async () => { for (let i = 0; i < 20; i++) { await Promise.resolve(); clock.run(0); } };
    await drain();
    for (let left = ms; left > 0; left -= 10) { clock.run(Math.min(10, left)); await drain(); }
  };
  eng.open();
  await flush();
  expect(eng.send('Build me a small dashboard')).toBe(true);
  await flush(2000);
  expect(eng.record?.s).toBeTruthy();
  return { eng, flush };
}
const conv = (eng: AskEngine): C.Conv => (eng as any).conv;

describe("a follow-up's commit learned from its request's receipt after the turn ended", () => {
  it('through the store: the final answer stays the last part, finished; the follow-up is shown before it', async () => {
    const { eng, flush } = await withSession();
    await flush(2000);
    const a = C.current(conv(eng))!.s.turnId!;
    const finals = () => C.blocks(conv(eng), 1).filter((b): b is Extract<C.Block, { k: 'reply' }> => b.k === 'reply' && !b.key.startsWith('saved-'));
    const before = finals().map((b) => [b.text, b.final]);
    expect(before.at(-1)?.[1], 'the turn ended with a finished answer').toBe(true);
    // A queued follow-up with its command id: its commit frame was missed; the request's receipt says it went into this turn.
    const u: C.UserMsg = { id: 'u-q', text: 'and a chart', at: 0, key: 'hx-' + '9a'.repeat(16), via: 'command', state: 'queued', turnId: null, commandId: 'cmd-q', reason: '' };
    (eng as any).conv = C.addUser(conv(eng), u);
    (eng as any).commandCommitted('u-q', 'next_step', a);
    expect(conv(eng).users['u-q']).toMatchObject({ state: 'sent', turnId: a });
    expect(finals().map((b) => [b.text, b.final])).toEqual(before);
    expect(C.current(conv(eng))!.s.segs.at(-1)).not.toBe('');
    expect(C.blocks(conv(eng), 1).some((b) => b.k === 'user' && b.msg.id === 'u-q')).toBe(true);
  });
});

describe('a late commit for an earlier turn', () => {
  it('names turn A after turn B started: the row is sent under A, never into B', async () => {
    const { eng } = await withSession();
    const a = C.current(conv(eng))!.s.turnId!;
    expect(a).toBeTruthy();
    // Turn B is the one shown now (running); a follow-up for A is still unresolved here.
    (eng as any).conv = C.addTurn(conv(eng), { turnId: 'turn-b', now: 0 });
    const u: C.UserMsg = { id: 'u-late', text: 'and a chart', at: 0, key: 'hx-' + 'ab'.repeat(16), via: 'command', state: 'unknown', turnId: null, commandId: 'cmd-a', reason: '' };
    (eng as any).conv = C.addUser(conv(eng), u);
    (eng as any).commandCommitted('u-late', 'next_step', a);
    const c = conv(eng);
    expect(c.users['u-late']).toMatchObject({ state: 'sent', turnId: a });
    const b = c.turns.find((t) => t.s.turnId === 'turn-b')!;
    expect(b.users, 'the late follow-up was put into the turn shown now').not.toContain('u-late');
    expect(b.marks.map((m) => m.user)).not.toContain('u-late');
    expect(c.turns.find(t => t.s.turnId === a)?.users).toContain('u-late');
    expect(c.loose).not.toContain('u-late');
  });
  it('names an earlier turn while nothing runs: the history is read at once (it shows the message in place)', async () => {
    const { eng, flush } = await withSession();
    const a = C.current(conv(eng))!.s.turnId!;
    await flush(2000);
    expect(C.running(C.current(conv(eng)))).toBe(false);
    // A later turn B, ended, is the one shown now.
    const b0 = C.addTurn(conv(eng), { turnId: 'turn-b', now: 0 });
    const tb = C.current(b0)!;
    (eng as any).conv = { ...b0, turns: [...b0.turns.slice(0, -1), { ...tb, s: { ...tb.s, terminal: { state: 'completed', code: '', retryAt: null, effects: false } } }] };
    expect(C.running(C.current(conv(eng)))).toBe(false);
    const u: C.UserMsg = { id: 'u-late', text: 'and a chart', at: 0, key: 'hx-' + 'ef'.repeat(16), via: 'command', state: 'unknown', turnId: null, commandId: 'cmd-a', reason: '' };
    (eng as any).conv = C.addUser(conv(eng), u);
    const reads = () => eng.conversation().request;
    const before = reads();
    (eng as any).commandCommitted('u-late', 'next_step', a);
    expect(reads(), 'no history read was asked for the late follow-up').toBe(before + 1);
  });
  it('names the turn shown now: it joins that turn where it stands', async () => {
    const { eng } = await withSession();
    (eng as any).conv = C.addTurn(conv(eng), { turnId: 'turn-b', now: 0 });
    const u: C.UserMsg = { id: 'u-now', text: 'and a chart', at: 0, key: 'hx-' + 'cd'.repeat(16), via: 'command', state: 'queued', turnId: null, commandId: 'cmd-b', reason: '' };
    (eng as any).conv = C.addUser(conv(eng), u);
    (eng as any).commandCommitted('u-now', 'next_step', 'turn-b');
    const c = conv(eng);
    expect(c.users['u-now']).toMatchObject({ state: 'sent', turnId: 'turn-b' });
    expect(C.current(c)!.users).toContain('u-now');
  });
});
