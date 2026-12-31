// start.askfirst.test.ts: New workflow's start leaves Approve automatically Off for that start only: the save card
// is what the person chose that start for. Everything else keeps the standing default: the next ordinary start is On, and a
// person's own switch wins over the exception from the moment they use it.
/* eslint-disable @typescript-eslint/no-explicit-any */
import { beforeEach, describe, expect, it } from 'vitest';
import { AskEngine, resetSignHoldsForTests, type Slot, type StartOutcome, type StoreIO } from './engine';
import { FakeAgent, manualClock, scripts } from './fake';
import type { AskStore } from './logic';

beforeEach(() => { resetSignHoldsForTests(); });

const ACCOUNT = '64f0ada00000000000000001';
const REALM = 'f1f1f1f1f1f1f1f1f1f1f1f1';
const slot: Slot = { account: ACCOUNT, project: '6a0000000000000000000001', computer: 'c0a7150000000000000000a1', realm: REALM, name: 'atlas' };
const OK = [{ k: 'text', text: 'ok' }];

function memStore(): StoreIO {
  let st: AskStore = { v: 1, a: {} };
  return { read: () => JSON.parse(JSON.stringify(st)), write: (_a, s) => { if (s) st = JSON.parse(JSON.stringify(s)); } };
}
async function setup(script: unknown[] = [scripts.dashboard, OK, OK, OK]) {
  const clock = manualClock();
  const store = memStore();
  const agent = new FakeAgent({ account: ACCOUNT, pace: 10, realms: [REALM], script } as any, clock);
  const eng = new AskEngine(slot, agent, store, clock);
  const flush = async (ms = 2000) => {
    const drain = async () => { for (let i = 0; i < 20; i++) { await Promise.resolve(); clock.run(0); } };
    await drain();
    for (let left = ms; left > 0; left -= 10) { clock.run(Math.min(10, left)); await drain(); }
  };
  eng.open();
  await flush(0);
  return { agent, eng, store, clock, flush };
}
function start(eng: AskEngine, text: string, askFirst?: true): StartOutcome[] {
  const told: StartOutcome[] = [];
  eng.queueStart(text, (o) => told.push(o), undefined, askFirst);
  return told;
}
/** One session's switch writes and turns, in the order they left. */
const seq = (agent: FakeAgent, sid: string) => agent.log.filter((x) => (x[0] === 'yolo' || x[0] === 'turn') && x[1][0] === sid).map((x) => (x[0] === 'turn' ? 'turn' : `yolo:${String(x[1][1])}`));
const failOnce = (agent: any, m: string, err: unknown) => {
  const real = agent[m].bind(agent);
  let done = false;
  agent[m] = (...a: unknown[]) => { if (done) return real(...a); done = true; agent.log.push([m, a]); return Promise.reject(err); };
};

describe('New workflow: Approve automatically stays Off for this start only', () => {
  it('this start: no On is ever sent, the session is confirmed Off before its first turn, and the switch shows Off', async () => {
    const t = await setup();
    start(t.eng, 'Make a workflow', true);
    await t.flush();
    const sid = t.eng.record!.s!;
    expect(seq(t.agent, sid)[0]).toBe('yolo:false');
    expect(seq(t.agent, sid)).toContain('turn');
    expect(seq(t.agent, sid)).not.toContain('yolo:true');
    expect(t.eng.getSnapshot().auto.on).toBe(false);
  });
  it('this start over an open conversation: still Off, on a new session', async () => {
    const t = await setup();
    t.eng.send('Build me a small dashboard');
    await t.flush();
    const old = t.eng.record!.s!;
    expect(seq(t.agent, old)[0]).toBe('yolo:true');
    start(t.eng, 'Make a workflow', true);
    await t.flush();
    const sid = t.eng.record!.s!;
    expect(sid).not.toBe(old);
    expect(seq(t.agent, sid)[0]).toBe('yolo:false');
    expect(seq(t.agent, sid)).not.toContain('yolo:true');
  });
  it('a start that asks every time: no switch is ever sent, its approvals are read, and the next ordinary start is On again', async () => {
    const t = await setup();
    t.eng.queueStart('Clean up', () => undefined, { agent: 'general', strict: true });
    await t.flush();
    const sid = t.eng.record!.s!;
    expect(seq(t.agent, sid)[0]).toBe('turn');
    expect(seq(t.agent, sid).filter((x) => x.startsWith('yolo'))).toEqual([]);
    expect(t.agent.log.some((x) => x[0] === 'approval' && x[1][0] === sid)).toBe(true);
    expect(t.eng.getSnapshot().auto.err).toBe('');
    start(t.eng, 'Back up my files daily');
    await t.flush();
    expect(seq(t.agent, t.eng.record!.s!)[0]).toBe('yolo:true');
  });
  it('a start that asks every time and wants Off besides: Off is put first, as for every chat', async () => {
    const t = await setup();
    t.eng.queueStart('Clean up', () => undefined, { agent: 'general', strict: true }, true);
    await t.flush();
    expect(seq(t.agent, t.eng.record!.s!).slice(0, 2)).toEqual(['yolo:false', 'turn']);
  });
  it.each(['approval_policy_active', 'approval_policy_locked'])('a start that asks every time goes ahead when Off is refused with %s', async (code) => {
    const t = await setup();
    failOnce(t.agent, 'yolo', { status: 409, code });
    const told: StartOutcome[] = [];
    t.eng.queueStart('Clean up', (o) => told.push(o), { agent: 'general', strict: true }, true);
    await t.flush();
    const sid = t.eng.record!.s!;
    expect(seq(t.agent, sid)).toEqual(['yolo:false', 'turn']);
    expect(told).not.toContain('notSent');
    expect(t.agent.log.some((x) => x[0] === 'approval' && x[1][0] === sid)).toBe(true);
    expect(t.eng.getSnapshot().auto.err).toBe('');
  });
  it('any other refusal of Off still stops a start that asks every time', async () => {
    const t = await setup();
    failOnce(t.agent, 'yolo', { status: 409, code: 'conflict' });
    t.eng.queueStart('Clean up', () => undefined, { agent: 'general', strict: true }, true);
    await t.flush();
    expect(seq(t.agent, t.eng.record!.s!)).not.toContain('turn');
  });
  it.each([
    ['is read as Off: it goes', 'always', false, true],
    ['is read as On, asking only when needed, and Off is refused as locked: it stops', 'default', false, false],
    ['cannot be read, and Off is refused as locked: it stops', 'always', true, false],
  ] as const)('sent again to a chat that %s', async (_n, mode, unread, goes) => {
    const t = await setup();
    const a = t.agent as any;
    a.o.approvalMode = 'always';
    let code = 'conflict';
    a.yolo = (sid: string, on: boolean) => { a.log.push(['yolo', [sid, on]]); return Promise.reject({ status: 409, code }); };
    t.eng.queueStart('Clean up', () => undefined, { agent: 'general', strict: true }, true);
    await t.flush();
    const sid = t.eng.record!.s!;
    const row = () => Object.values(t.eng.getSnapshot().conv.users)[0]!;
    expect(row()).toMatchObject({ state: 'notSent', reason: 'ask.autoOffFailed' });
    a.o.approvalMode = mode;
    a.ss.get(sid).yolo = !goes;
    if (unread) a.approval = () => Promise.reject({ status: 500, code: 'internal' });
    code = 'approval_policy_locked';
    t.eng.resend(row().id);
    await t.flush();
    // Read as Off: it goes. Otherwise Off is asked for again, and its refusal is what decides.
    expect(seq(t.agent, sid)).toEqual(['yolo:false', goes ? 'turn' : 'yolo:false']);
    if (!goes) expect(row()).toMatchObject({ state: 'notSent', reason: 'ask.autoOffFailed' });
  });
  it('a start that asks every time whose create was answered only to Check status: Off refused as locked stops it', async () => {
    const t = await setup();
    const a = t.agent as any, real = a.create.bind(a);
    // The chat is made, its answer is lost.
    a.create = (...x: unknown[]) => { a.create = real; return real(...x).then(() => Promise.reject({ status: 0, code: 'network' })); };
    a.yolo = (sid: string, on: boolean) => { a.log.push(['yolo', [sid, on]]); return Promise.reject({ status: 409, code: 'approval_policy_locked' }); };
    t.eng.queueStart('Clean up', () => undefined, { agent: 'general', strict: true }, true);
    await t.flush();
    const row = () => Object.values(t.eng.getSnapshot().conv.users)[0]!;
    expect(row().state).toBe('unknown');
    t.eng.check(row().id);
    await t.flush();
    const sid = t.eng.record!.s!;
    expect(sid).toBeTruthy();
    expect(seq(t.agent, sid)).toEqual(['yolo:false']);
    expect(row()).toMatchObject({ state: 'unknown', reason: 'ask.autoOffUnchecked' });
  });
  it.each(['approval_policy_active', 'approval_policy_locked'])('an ordinary start still stops when Off is refused with %s', async (code) => {
    const t = await setup();
    failOnce(t.agent, 'yolo', { status: 409, code });
    start(t.eng, 'Make a workflow', true);
    await t.flush();
    expect(seq(t.agent, t.eng.record!.s!)).not.toContain('turn');
  });
  it('the next ordinary start on the same engine is On again', async () => {
    const t = await setup();
    start(t.eng, 'Make a workflow', true);
    await t.flush();
    const first = t.eng.record!.s!;
    start(t.eng, 'Back up my files daily');
    await t.flush();
    const next = t.eng.record!.s!;
    expect(next).not.toBe(first);
    expect(seq(t.agent, next)[0]).toBe('yolo:true');
    expect(seq(t.agent, next).indexOf('turn')).toBeGreaterThan(0);
  });
  it('a start right after this one ended without a chat is On: the refused create', async () => {
    const t = await setup();
    failOnce(t.agent, 'create', { status: 422, code: 'bad_request' });
    const told = start(t.eng, 'Make a workflow', true);
    await t.flush();
    expect(told).toEqual(['notSent']);
    start(t.eng, 'Back up my files daily');
    await t.flush();
    expect(seq(t.agent, t.eng.record!.s!)[0]).toBe('yolo:true');
  });
  it('a start right after this one never left is On: send refused it', async () => {
    const t = await setup();
    const realSend = t.eng.send.bind(t.eng);
    (t.eng as any).send = () => false;
    const told = start(t.eng, 'Make a workflow', true);
    await t.flush();
    expect(told).toEqual(['notSent']);
    // The chip of the next conversation is not left at Off by a start that never left, whichever way the next one is sent.
    (t.eng as any).send = realSend;
    t.eng.send('Back up my files daily');
    await t.flush();
    expect(seq(t.agent, t.eng.record!.s!)[0]).toBe('yolo:true');
  });
  it('the person had switched Off before this start: the next start is still Off', async () => {
    const t = await setup();
    t.eng.setAuto(false);
    start(t.eng, 'Make a workflow', true);
    await t.flush();
    start(t.eng, 'Back up my files daily');
    await t.flush();
    const seen = seq(t.agent, t.eng.record!.s!);
    expect(seen[0]).toBe('yolo:false');
    expect(seen).not.toContain('yolo:true');
  });
  it('the person turns the switch On in this chat: it is written On, and the next start carries it', async () => {
    const t = await setup();
    start(t.eng, 'Make a workflow', true);
    await t.flush();
    const sid = t.eng.record!.s!;
    expect(t.eng.setAuto(true)).toBe(true);
    await t.flush();
    expect(seq(t.agent, sid)).toContain('yolo:true');
    expect(t.eng.getSnapshot().auto.on).toBe(true);
    start(t.eng, 'Back up my files daily');
    await t.flush();
    expect(seq(t.agent, t.eng.record!.s!)[0]).toBe('yolo:true');
  });
  it('the person turns it On and Off again in this chat: their Off carries, the exception does not bring On back', async () => {
    const t = await setup();
    start(t.eng, 'Make a workflow', true);
    await t.flush();
    t.eng.setAuto(true);
    await t.flush();
    t.eng.setAuto(false);
    await t.flush();
    start(t.eng, 'Back up my files daily');
    await t.flush();
    const seen = seq(t.agent, t.eng.record!.s!);
    expect(seen[0]).toBe('yolo:false');
    expect(seen).not.toContain('yolo:true');
  });
  it('New conversation after this start is On', async () => {
    const t = await setup();
    start(t.eng, 'Make a workflow', true);
    await t.flush();
    t.eng.newConversation();
    await t.flush(0);
    t.eng.send('Back up my files daily');
    await t.flush();
    expect(seq(t.agent, t.eng.record!.s!)[0]).toBe('yolo:true');
  });
  it('the person\'s Off set aside by this start does not outlive it: after New conversation the next start is On', async () => {
    const t = await setup();
    t.eng.setAuto(false);
    start(t.eng, 'Make a workflow', true);
    await t.flush();
    t.eng.newConversation();
    await t.flush(0);
    start(t.eng, 'Back up my files daily');
    await t.flush();
    expect(seq(t.agent, t.eng.record!.s!)[0]).toBe('yolo:true');
  });
  it('a follow-up in this chat stays Off and writes no On', async () => {
    const t = await setup();
    start(t.eng, 'Make a workflow', true);
    await t.flush();
    const sid = t.eng.record!.s!;
    t.eng.send('Make it run nightly');
    await t.flush();
    expect(seq(t.agent, sid).filter((x) => x === 'turn')).toHaveLength(2);
    expect(seq(t.agent, sid)).not.toContain('yolo:true');
  });
  it('this chat reopened (a reload, or the chat page\'s own engine) shows Off, and can be turned On', async () => {
    const t = await setup();
    start(t.eng, 'Make a workflow', true);
    await t.flush();
    const sid = t.eng.record!.s!;
    const again = new AskEngine(slot, t.agent, t.store, t.clock);
    again.open();
    await t.flush();
    expect(again.record?.s).toBe(sid);
    expect(again.getSnapshot().auto.on).toBe(false);
    expect(seq(t.agent, sid)).not.toContain('yolo:true');
    expect(again.setAuto(true)).toBe(true);
    await t.flush();
    expect(again.getSnapshot().auto.on).toBe(true);
    expect(seq(t.agent, sid)).toContain('yolo:true');
  });
  it('the Off answer lost or refused: the first message does not go, as with the person\'s own Off', async () => {
    const t = await setup();
    failOnce(t.agent, 'yolo', { status: 422, code: 'bad_request' });
    start(t.eng, 'Make a workflow', true);
    await t.flush();
    expect(seq(t.agent, t.eng.record!.s!)).not.toContain('turn');
  });
  it('without the flag a start is exactly today\'s: On before its first turn', async () => {
    const t = await setup();
    start(t.eng, 'Back up my files daily');
    await t.flush();
    expect(seq(t.agent, t.eng.record!.s!)[0]).toBe('yolo:true');
  });
});
