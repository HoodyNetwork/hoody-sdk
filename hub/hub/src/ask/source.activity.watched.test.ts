// A turn this page watched live is not caught up on: the history read its end makes owed (and one a follow-up it takes makes owed)
// only files what the page showed, so the view never says "Catching up" for it. Before, every reply was followed by the working
// bar coming back as "Catching up… Checking what happened while this chat was closed." for the length of that read. A chat
// reopened after its turn ended unseen still catches up (source.activity.test.ts). And "Reconnecting" is said only after a
// stream that was open broke (loadPhase, as source.ts showsReconnecting).
/* eslint-disable @typescript-eslint/no-explicit-any */
import { beforeEach, describe, expect, it } from 'vitest';
import * as C from './conv';
import { AskEngine, resetSignHoldsForTests, type Slot, type Snapshot, type StoreIO } from './engine';
import { FakeAgent, manualClock, type FakeOptions } from './fake';
import { loadPhase, type LoadView } from './loadPhase';
import type { AskStore } from './logic';
import { convSnapshot, type Host } from './source';

beforeEach(() => { resetSignHoldsForTests(); });

const ACCOUNT = '64f0ada00000000000000001';
const REALM = 'f1f1f1f1f1f1f1f1f1f1f1f1';
const slot: Slot = { account: ACCOUNT, project: '6a0000000000000000000001', computer: 'c0a7150000000000000000a1', realm: REALM, name: 'atlas' };
const HOST: Host = { computer: 'atlas', realm: 'Personal' };

function memStore(): StoreIO {
  let st: AskStore = { v: 1, a: {} };
  return { read: () => JSON.parse(JSON.stringify(st)), write: (_a, s) => { if (s) st = JSON.parse(JSON.stringify(s)); } };
}
async function setup(o: Partial<FakeOptions> = {}) {
  const clock = manualClock();
  const agent = new FakeAgent({ account: ACCOUNT, pace: 100, realms: [REALM], ...o }, clock);
  const eng = new AskEngine(slot, agent, memStore(), clock);
  const flush = async (ms = 0) => {
    const drain = async () => { for (let i = 0; i < 20; i++) { await Promise.resolve(); clock.run(0); } };
    await drain();
    for (let left = ms; left > 0; left -= 10) { clock.run(Math.min(10, left)); await drain(); }
  };
  eng.open();
  await flush();
  return { clock, agent, eng, flush };
}
const view = (s: Snapshot) => convSnapshot(s, HOST, 0);
function record(eng: AskEngine) {
  const out: { s: Snapshot; v: ReturnType<typeof view> }[] = [];
  eng.subscribe(() => { const s = eng.getSnapshot(); out.push({ s, v: view(s) }); });
  return out;
}

describe('a turn watched live is never caught up on', () => {
  it('two turns in a row, with steps and text: no view says catching up, and the history read after each one still happens', async () => {
    const t = await setup();
    const seen = record(t.eng);
    const reads = (t.agent as any).transcript.bind(t.agent);
    let n = 0;
    (t.agent as any).transcript = (...a: unknown[]) => { n += 1; return reads(...a); };
    t.eng.send('Build a small dashboard');
    await t.flush(3000);
    const after1 = n;
    t.eng.send('Add the realm name');
    await t.flush(3000);
    expect(seen.some((x) => x.v.facts.turn)).toBe(true);
    expect(seen.filter((x) => x.v.activity?.phase === 'catching_up')).toEqual([]);
    expect(seen.filter((x) => x.v.activity?.phase === 'reconnecting')).toEqual([]);
    // The reads that file each turn still go out (the fix changes only what the view says while they are out).
    expect(after1).toBeGreaterThan(0);
    expect(n).toBeGreaterThan(after1);
    expect(view(t.eng.getSnapshot()).activity).toBeUndefined();
  });

  it('a follow-up the running turn takes (a history read made owed mid-turn): the turn stays working, never catching up', async () => {
    const t = await setup({ pace: 200 });
    const seen = record(t.eng);
    t.eng.send('Build a small dashboard');
    await t.flush(450);
    t.eng.send('And sort them');
    await t.flush(4000);
    expect(seen.filter((x) => x.v.activity?.phase === 'catching_up')).toEqual([]);
  });
});

describe('loadPhase: Reconnecting only after a stream that was open broke', () => {
  const u: C.UserMsg = { id: 'u1', text: 'hello', at: 1, key: 'k-u1', via: 'turn', state: 'sent', turnId: null, commandId: null, reason: '' };
  const conv = C.addTurn(C.addUser(C.emptyConv('sess-1'), u), { turnId: 'turn-1', user: u.id, now: 1 });
  const base: LoadView = { phase: 'ready', band: null, status: C.statusOf(conv, { lost: false, reconnecting: true }), conv };
  it('a broken stream (or one not known to be whole) is "reconnecting"', () => {
    expect(base.status).toBe('reconnecting');
    expect(loadPhase({ ...base, streamBroke: true })).toBe('reconnecting');
    expect(loadPhase(base)).toBe('reconnecting');
  });
  it('a connection opened again for another reason (the turn found at an open, the chat moved to this engine) is the catch-up', () => {
    expect(loadPhase({ ...base, streamBroke: false })).toBe('catching_up');
  });
});
