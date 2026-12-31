// engine.onStays.test.ts: a chat keeps the "Allow everything" its box shows. Moving to its own engine (the AI page opens a chat begun in the
// panel or by its own start), a page load and opening an older chat are no choice of the person's: no message turns it off. And the other
// way round: an Off, wherever it was chosen, never comes back On by itself. Every test counts what the page wrote, not only what it shows.
/* eslint-disable @typescript-eslint/no-explicit-any */
import { beforeEach, describe, expect, it } from 'vitest';
import { AskEngine, resetSignHoldsForTests, type Slot, type StoreIO } from './engine';
import { FakeAgent, manualClock, type Beat } from './fake';
import type { AskStore } from './logic';
import { world } from './accept/env';

beforeEach(() => { resetSignHoldsForTests(); });

const ACCOUNT = '64f0ada00000000000000001';
const REALM = 'f1f1f1f1f1f1f1f1f1f1f1f1';
const slot: Slot = { account: ACCOUNT, project: '6a0000000000000000000001', computer: 'c0a7150000000000000000a1', realm: REALM, name: 'atlas' };
const OK: Beat[] = [{ k: 'text', text: 'ok' }];
/** What an agent lists here. `timer_look` came in the same build as its card for each purchase; the older one has all but that. */
const OLDER = ['turn_idempotency', 'session_state', 'gate_envelope', 'computer_binding', 'approval_policy', 'decline_gate_id', 'session_effort'];
const NEWER = [...OLDER, 'timer_look'];

function memStore(): StoreIO {
  let st: AskStore = { v: 1, a: {} };
  return { read: () => JSON.parse(JSON.stringify(st)), write: (_a, s) => { if (s) st = JSON.parse(JSON.stringify(s)); } };
}
async function setup(script: unknown[] = [OK, OK, OK, OK, OK, OK], caps: string[] = NEWER) {
  const clock = manualClock();
  const store = memStore();
  const agent = new FakeAgent({ account: ACCOUNT, pace: 10, realms: [REALM], script, caps } as any, clock);
  const flush = async (ms = 2000) => {
    const drain = async () => { for (let i = 0; i < 20; i++) { await Promise.resolve(); clock.run(0); } };
    await drain();
    for (let left = ms; left > 0; left -= 10) { clock.run(Math.min(10, left)); await drain(); }
  };
  const eng = new AskEngine(slot, agent, store, clock);
  eng.open();
  await flush(0);
  return { agent, eng, store, clock, flush };
}
type T = Awaited<ReturnType<typeof setup>>;
/** The switch writes and turns of one session, in the order they left. */
const seq = (t: T, sid: string) => t.agent.log.filter((x) => (x[0] === 'yolo' || x[0] === 'turn') && x[1][0] === sid).map((x) => (x[0] === 'turn' ? 'turn' : `yolo:${String(x[1][1])}`));
const stored = (t: T, sid: string): boolean => t.agent.peek(sid).yolo;
/** The mode changes on the computer without a word to this page (another window whose event is lost, a restart of the agent). */
const unseen = (t: T, sid: string, on: boolean): void => { (t.agent as any).ss.get(sid).yolo = on; };
/** The same, and the session's own event reaches this page. */
const heard = (t: T, eng: AskEngine, sid: string, on: boolean): void => { unseen(t, sid, on); (eng as any).autoFrame({ event: { data: { enabled: on } } }); };
const answerOnce = (t: T, m: string, answer: () => Promise<unknown>): void => {
  const a = t.agent as any, real = a[m].bind(a);
  a[m] = (...x: unknown[]) => { a[m] = real; a.log.push([m, x]); return answer(); };
};
/** A chat begun here with its first message answered; it runs as a new chat does (On), or Off when the person chose so. */
async function begun(t: T, off = false): Promise<string> {
  if (off) t.eng.setAuto(false);
  t.eng.send('One');
  await t.flush();
  return t.eng.record!.s!;
}
/** The chat of the panel's engine moves to an engine of its own, as the AI page opens it. */
async function moved(t: T): Promise<AskEngine> {
  const sid = t.eng.record!.s!;
  const own = new AskEngine(slot, t.agent, t.store, t.clock, { sid });
  t.eng.newConversation();
  own.open();
  await t.flush();
  expect(own.record?.s).toBe(sid);
  return own;
}
/** A page load, or another window: a new engine over the same browser's store. */
async function loaded(t: T): Promise<AskEngine> {
  const again = new AskEngine(slot, t.agent, t.store, t.clock);
  again.open();
  await t.flush();
  return again;
}
/** A page load caught before the stored chat is picked up: the engine has read the agent's version (it takes a press), the rest waits for go(). */
async function early(t: T): Promise<{ again: AskEngine; go: () => void }> {
  const again = new AskEngine(slot, t.agent, t.store, t.clock);
  const real = (again as any).proceed.bind(again);
  let held: (() => void) | null = null;
  (again as any).proceed = (g: number) => { held = () => real(g); };
  again.open();
  await t.flush();
  expect(held).not.toBeNull();
  expect((again as any).auto.cap).toBe(true);
  expect(again.record).toBeNull();
  return { again, go: () => { delete (again as any).proceed; held!(); } };
}
async function say(t: T, eng: AskEngine, text: string): Promise<void> { expect(eng.send(text)).toBe(true); await t.flush(); }

describe('Allow everything stays on', () => {
  it('in the panel, one engine: the first message writes On once, no later one writes anything', async () => {
    const t = await setup();
    const sid = await begun(t);
    await say(t, t.eng, 'Two');
    await say(t, t.eng, 'Three');
    expect(seq(t, sid)).toEqual(['yolo:true', 'turn', 'turn', 'turn']);
  });
  it('when the chat moves to its own engine (the AI page): the second and the third message write nothing', async () => {
    const t = await setup();
    const sid = await begun(t);
    const own = await moved(t);
    expect(own.autoShown()).toBe(true);
    await say(t, own, 'Two');
    await say(t, own, 'Three');
    expect(seq(t, sid)).toEqual(['yolo:true', 'turn', 'turn', 'turn']);
    expect(own.autoShown()).toBe(true);
    expect(stored(t, sid)).toBe(true);
  });
  it('when the second message goes before the new engine has read the mode', async () => {
    const t = await setup();
    const sid = await begun(t);
    const own = new AskEngine(slot, t.agent, t.store, t.clock, { sid });
    t.eng.newConversation();
    own.open();
    let sent = false;
    for (let i = 0; i < 400 && !sent; i++) { sent = own.send('Two'); if (!sent) await t.flush(10); }
    expect(sent).toBe(true);
    await t.flush();
    expect(seq(t, sid)).toEqual(['yolo:true', 'turn', 'turn']);
  });
  it('after a page load', async () => {
    const t = await setup();
    const sid = await begun(t);
    const again = await loaded(t);
    expect(again.autoShown()).toBe(true);
    await say(t, again, 'Two');
    await say(t, again, 'Three');
    expect(seq(t, sid)).toEqual(['yolo:true', 'turn', 'turn', 'turn']);
    expect(again.autoShown()).toBe(true);
  });
  it('after a page load, a message sent before the first read has answered: nothing is written, and the box says On', async () => {
    const t = await setup();
    const sid = await begun(t);
    const again = new AskEngine(slot, t.agent, t.store, t.clock);
    const reads: Array<() => void> = [];
    const a = t.agent as any, real = a.approval.bind(a);
    a.approval = (...x: unknown[]) => new Promise((res, rej) => { reads.push(() => { real(...x).then(res, rej); }); });
    again.open();
    let sent = false;
    for (let i = 0; i < 400 && !sent; i++) { sent = again.send('Two'); if (!sent) await t.flush(10); }
    expect(sent).toBe(true);
    await t.flush(100);
    expect(again.autoShown()).toBeNull();
    a.approval = real;
    for (const f of reads.splice(0)) f();
    await t.flush();
    expect(seq(t, sid)).toEqual(['yolo:true', 'turn', 'turn']);
    expect(again.autoShown()).toBe(true);
  });
  it('in an older chat opened again from Recent, also when the one open before was Off', async () => {
    const t = await setup();
    const sid = await begun(t);
    const k1 = t.eng.record!.k1;
    t.eng.newConversation();
    await begun(t, true);
    expect(t.eng.openConversation(k1)).toBe(true);
    await t.flush();
    expect(t.eng.autoShown()).toBe(true);
    await say(t, t.eng, 'Two');
    expect(seq(t, sid)).toEqual(['yolo:true', 'turn', 'turn']);
  });
  it('when another window turned it on and the box here shows it', async () => {
    const t = await setup();
    const sid = await begun(t, true);
    const again = await loaded(t);
    expect(again.autoShown()).toBe(false);
    heard(t, again, sid, true);
    expect(again.autoShown()).toBe(true);
    await say(t, again, 'Two');
    expect(seq(t, sid)).toEqual(['yolo:false', 'turn', 'turn']);
    expect(stored(t, sid)).toBe(true);
  });
  it('when one read fails while the box shows On: the message goes and nothing is written', async () => {
    const t = await setup();
    const sid = await begun(t);
    const own = await moved(t);
    answerOnce(t, 'approval', () => Promise.reject({ status: 503 }));
    await say(t, own, 'Two');
    expect(seq(t, sid)).toEqual(['yolo:true', 'turn', 'turn']);
    expect(own.autoShown()).toBe(true);
  });
  it('when the read at the opening failed: what the computer has stored counts', async () => {
    const t = await setup();
    const sid = await begun(t);
    const own = new AskEngine(slot, t.agent, t.store, t.clock, { sid });
    t.eng.newConversation();
    answerOnce(t, 'approval', () => Promise.reject({ status: 503 }));
    own.open();
    await t.flush();
    expect(own.autoShown()).toBeNull();
    await say(t, own, 'Two');
    expect(seq(t, sid)).toEqual(['yolo:true', 'turn', 'turn']);
    expect(own.autoShown()).toBe(true);
  });
});

describe('an Off never comes back On by itself', () => {
  /** No message of `sid` was ever sent under an On that nobody pressed: the page wrote none, and the session ends Off. */
  const staysOff = (t: T, sid: string, writes: string[]): void => {
    expect(seq(t, sid).filter((x) => x !== 'turn')).toEqual(writes);
    expect(stored(t, sid)).toBe(false);
  };
  it('chosen before the first message: also in its own engine, after a page load and from Recent', async () => {
    const t = await setup();
    const sid = await begun(t, true);
    const k1 = t.eng.record!.k1;
    const own = await moved(t);
    expect(own.autoShown()).toBe(false);
    await say(t, own, 'Two');
    own.end();
    const again = await loaded(t);
    again.openConversation(k1);
    await t.flush();
    expect(again.autoShown()).toBe(false);
    await say(t, again, 'Three');
    expect(seq(t, sid)).toEqual(['yolo:false', 'turn', 'turn', 'turn']);
    staysOff(t, sid, ['yolo:false']);
  });
  it('pressed after a page load: Off goes out once, and stays', async () => {
    const t = await setup();
    const sid = await begun(t);
    const again = await loaded(t);
    again.setAuto(false);
    await t.flush();
    await say(t, again, 'Two');
    await say(t, again, 'Three');
    expect(seq(t, sid)).toEqual(['yolo:true', 'turn', 'yolo:false', 'turn', 'turn']);
    expect(again.autoShown()).toBe(false);
    staysOff(t, sid, ['yolo:true', 'yolo:false']);
  });
  it('pressed in another window, and heard here: the box says Off, and a message writes nothing', async () => {
    const t = await setup();
    const sid = await begun(t);
    const one = await moved(t);
    expect(one.autoShown()).toBe(true);
    heard(t, one, sid, false);
    expect(one.autoShown()).toBe(false);
    await say(t, one, 'Two');
    staysOff(t, sid, ['yolo:true']);
  });
  it('pressed in another window or on another device, and its event is lost: the read before the message shows it, and nothing is written', async () => {
    const t = await setup();
    const sid = await begun(t);
    const one = await moved(t);
    unseen(t, sid, false);
    expect(one.autoShown()).toBe(true);
    await say(t, one, 'Two');
    expect(one.autoShown()).toBe(false);
    expect(seq(t, sid)).toEqual(['yolo:true', 'turn', 'turn']);
    staysOff(t, sid, ['yolo:true']);
  });
  it('after a restart of the agent, which forgets the switch: the box says Off with the next message, and nothing is put back', async () => {
    const t = await setup();
    const sid = await begun(t);
    const again = await loaded(t);
    await say(t, again, 'Two');
    unseen(t, sid, false);
    await say(t, again, 'Three');
    await say(t, again, 'Four');
    expect(again.autoShown()).toBe(false);
    staysOff(t, sid, ['yolo:true']);
  });
  it('two windows, one after the other: the Off of the second stands in the first, whatever the first showed', async () => {
    const t = await setup();
    const sid = await begun(t);
    const one = await loaded(t), two = await loaded(t);
    expect([one.autoShown(), two.autoShown()]).toEqual([true, true]);
    two.setAuto(false);
    await t.flush();
    await say(t, one, 'Two');
    expect(one.autoShown()).toBe(false);
    await say(t, two, 'Three');
    staysOff(t, sid, ['yolo:true', 'yolo:false']);
  });
  it('an On found only by the read before a message, where the box said Off, is put Off first', async () => {
    const t = await setup();
    const sid = await begun(t, true);
    const again = await loaded(t);
    unseen(t, sid, true);
    await say(t, again, 'Two');
    expect(seq(t, sid)).toEqual(['yolo:false', 'turn', 'yolo:false', 'turn']);
    staysOff(t, sid, ['yolo:false', 'yolo:false']);
  });
  it('the Off of that is refused: the message does not go, and Send again asks for Off again', async () => {
    const t = await setup();
    const sid = await begun(t, true);
    const again = await loaded(t);
    unseen(t, sid, true);
    answerOnce(t, 'yolo', () => Promise.reject({ status: 422, code: 'bad_request' }));
    again.send('Two');
    await t.flush();
    expect(seq(t, sid).filter((x) => x === 'turn')).toHaveLength(1);
    await say(t, again, 'Two');
    expect(seq(t, sid).filter((x) => x === 'yolo:true')).toEqual([]);
    expect(seq(t, sid).at(-2)).toBe('yolo:false');
    expect(stored(t, sid)).toBe(false);
  });
  // A start that goes Off by itself: its first Off is not confirmed, then the chat is put On elsewhere.
  const OFF_FAILS = { refused: () => Promise.reject({ status: 422, code: 'bad_request' }), lost: () => Promise.reject({ status: 0, code: 'network' }) };
  it.each([
    ['refused', 'unseen', undefined], ['refused', 'heard', undefined], ['lost', 'unseen', undefined],
    ['refused', 'unseen', { agent: 'general', strict: true }],
  ] as const)('a start that wants Off, its Off %s, then On elsewhere (%s): Send again puts Off first', async (how, seen, opts) => {
    const t = await setup();
    if (how === 'lost') answerOnce(t, 'approval', OFF_FAILS.lost);
    answerOnce(t, 'yolo', OFF_FAILS[how]);
    t.eng.queueStart('One', () => undefined, opts, true);
    await t.flush();
    const sid = t.eng.record!.s!, row = Object.values(t.eng.getSnapshot().conv.users)[0]!;
    expect(row.state).toBe('notSent');
    if (seen === 'heard') heard(t, t.eng, sid, true); else unseen(t, sid, true);
    t.eng.resend(row.id);
    await t.flush();
    expect(seq(t, sid)).toEqual(['yolo:false', 'yolo:false', 'turn']);
    expect(stored(t, sid)).toBe(false);
  });
  it('the same in another panel of the page that has no record of the chat: its first message puts Off first', async () => {
    const t = await setup();
    answerOnce(t, 'yolo', OFF_FAILS.refused);
    t.eng.queueStart('One', () => undefined, undefined, true);
    await t.flush();
    const sid = t.eng.record!.s!;
    unseen(t, sid, true);
    const own = new AskEngine(slot, t.agent, memStore(), t.clock, { sid });
    own.open();
    await t.flush();
    expect(own.record?.s).toBe(sid);
    await say(t, own, 'Two');
    expect(seq(t, sid)).toEqual(['yolo:false', 'yolo:false', 'turn']);
    expect(stored(t, sid)).toBe(false);
  });
  it('the same with a journal, where the first message goes through its gate', async () => {
    const w = world({ script: [OK, OK], caps: NEWER });
    try {
      const a = w.agent as any, eng = await w.dock();
      const real = a.yolo.bind(a);
      a.yolo = (...x: unknown[]) => { a.yolo = real; a.log.push(['yolo', x]); return OFF_FAILS.refused(); };
      eng.queueStart('One', () => undefined, undefined, true);
      await w.flush(3000);
      const sid = eng.record!.s!, row = Object.values(eng.getSnapshot().conv.users)[0]!;
      expect(row.state).toBe('notSent');
      a.ss.get(sid).yolo = true;
      eng.resend(row.id);
      await w.flush(3000);
      expect(a.log.filter((x: any) => (x[0] === 'yolo' || x[0] === 'turn') && x[1][0] === sid).map((x: any) => (x[0] === 'turn' ? 'turn' : x[1][1]))).toEqual([false, false, 'turn']);
    } finally { w.dispose(); }
  });
  it('an On chat whose mode cannot be read and whose Off fails too: once both work again its On stays', async () => {
    const t = await setup();
    const sid = await begun(t);
    const again = await loaded(t);
    (again as any).auto.on = null;
    answerOnce(t, 'approval', () => Promise.reject({ status: 503, code: 'unavailable' }));
    answerOnce(t, 'yolo', () => Promise.reject({ status: 422, code: 'bad_request' }));
    again.send('Two');
    await t.flush();
    expect(seq(t, sid)).toEqual(['yolo:true', 'turn', 'yolo:false']);
    const row = Object.values(again.getSnapshot().conv.users).find((x) => x.state === 'notSent')!;
    again.resend(row.id);
    await t.flush();
    expect(seq(t, sid)).toEqual(['yolo:true', 'turn', 'yolo:false', 'turn']);
    expect(stored(t, sid)).toBe(true);
  });
  it('the same start, then the person presses On here: that On stays, also after the chat is opened again', async () => {
    const t = await setup();
    answerOnce(t, 'yolo', OFF_FAILS.refused);
    t.eng.queueStart('One', () => undefined, undefined, true);
    await t.flush();
    const sid = t.eng.record!.s!, row = Object.values(t.eng.getSnapshot().conv.users)[0]!;
    t.eng.setAuto(true);
    await t.flush();
    t.eng.resend(row.id);
    await t.flush();
    await say(t, await loaded(t), 'Two');
    expect(seq(t, sid)).toEqual(['yolo:false', 'yolo:true', 'turn', 'turn']);
  });
  it('an Off pressed here and confirmed, then On pressed in another window: the box shows that On, and it stays', async () => {
    const t = await setup();
    const sid = await begun(t);
    const again = await loaded(t);
    again.setAuto(false);
    await t.flush();
    heard(t, again, sid, true);
    expect(again.autoShown()).toBe(true);
    await say(t, again, 'Two');
    expect(seq(t, sid)).toEqual(['yolo:true', 'turn', 'yolo:false', 'turn']);
    expect(again.autoShown()).toBe(true);
  });
  it('an Off pressed here whose answer is lost: another chat, back again, the read says On: Off is written before the message', async () => {
    const t = await setup();
    const sid = await begun(t);
    const k1 = t.eng.record!.k1;
    answerOnce(t, 'yolo', () => Promise.reject({ status: 502, pending: true }));   // it never reached the agent
    t.eng.setAuto(false);
    await t.flush();
    expect(stored(t, sid)).toBe(true);
    t.eng.newConversation();
    await begun(t);
    expect(t.eng.openConversation(k1)).toBe(true);
    await t.flush();
    await say(t, t.eng, 'Two');
    expect(seq(t, sid).filter((x) => x !== 'turn')).toEqual(['yolo:true', 'yolo:false', 'yolo:false']);
    expect(seq(t, sid).slice(-2)).toEqual(['yolo:false', 'turn']);
    expect(t.eng.autoShown()).toBe(false);
    expect(stored(t, sid)).toBe(false);
  });
  it('the same when the chat moves to its own engine, and when the Off was refused', async () => {
    const t = await setup();
    const sid = await begun(t);
    answerOnce(t, 'yolo', () => Promise.reject({ status: 422, code: 'bad_request' }));
    t.eng.setAuto(false);
    await t.flush();
    expect(stored(t, sid)).toBe(true);
    const own = await moved(t);
    await say(t, own, 'Two');
    expect(seq(t, sid).slice(-2)).toEqual(['yolo:false', 'turn']);
    expect(stored(t, sid)).toBe(false);
  });
  it('a message sent while the Off is still on its way: Off is confirmed before the message goes', async () => {
    const t = await setup();
    const sid = await begun(t);
    const again = await loaded(t);
    let late = (): void => {};
    answerOnce(t, 'yolo', () => new Promise((res) => { late = () => { unseen(t, sid, false); res({ yolo: false }); }; }));
    again.setAuto(false);
    await t.flush(20);
    again.send('Two');
    await t.flush();
    late();
    await t.flush();
    expect(seq(t, sid).filter((x) => x === 'turn')).toHaveLength(2);
    const at = t.agent.log.map((x) => (x[1]?.[0] === sid ? String(x[0]) : ''));
    expect(at.lastIndexOf('turn')).toBeGreaterThan(at.lastIndexOf('yolo'));
    staysOff(t, sid, ['yolo:true', 'yolo:false', 'yolo:false']);
  });
  it('an Off pressed while the stored chat is not picked up yet: it is that chat\'s, and Off is written before the message', async () => {
    const t = await setup();
    const sid = await begun(t);
    const { again, go } = await early(t);
    expect(again.setAuto(false)).toBe(false);   // no session here yet: nothing goes out now
    go();
    await t.flush();
    expect(again.record?.s).toBe(sid);
    await say(t, again, 'Two');
    expect(seq(t, sid)).toEqual(['yolo:true', 'turn', 'yolo:false', 'turn']);
    staysOff(t, sid, ['yolo:true', 'yolo:false']);
  });
  it('that Off is the new conversation\'s when there is no stored chat, and an older chat opened after it keeps its On', async () => {
    const t = await setup();
    const sid = await begun(t);
    const k1 = t.eng.record!.k1;
    t.eng.newConversation();
    t.eng.setAuto(false);                       // in a loaded, empty chat
    expect(t.eng.openConversation(k1)).toBe(true);
    await t.flush();
    expect(t.eng.autoShown()).toBe(true);
    await say(t, t.eng, 'Two');
    expect(seq(t, sid)).toEqual(['yolo:true', 'turn', 'turn']);
  });
  it('the box says Off and an On from another window is heard while the message reads: Off goes out first', async () => {
    const t = await setup();
    const sid = await begun(t, true);
    const again = await loaded(t);
    let answer = (): void => {};
    answerOnce(t, 'approval', () => new Promise((res) => { answer = () => res({ yolo: true, mode: 'default', locked: false }); }));
    expect(again.autoShown()).toBe(false);
    again.send('Two');
    await t.flush(50);
    heard(t, again, sid, true);
    answer();
    await t.flush();
    expect(seq(t, sid)).toEqual(['yolo:false', 'turn', 'yolo:false', 'turn']);
    staysOff(t, sid, ['yolo:false', 'yolo:false']);
  });
  it('the same engine opened again (Try again) whose box still says Off, and the opening read fails: an unseen On is put Off first', async () => {
    const t = await setup();
    const sid = await begun(t, true);
    const again = await loaded(t);
    unseen(t, sid, true);
    answerOnce(t, 'approval', () => Promise.reject({ status: 503 }));
    again.open();
    await t.flush();
    expect(again.autoShown()).toBe(false);
    await say(t, again, 'Two');
    expect(seq(t, sid).slice(-2)).toEqual(['yolo:false', 'turn']);
    expect(stored(t, sid)).toBe(false);
  });
  it('the same, and that Off is refused: Send again asks for Off again (what the box last said is kept over the opening)', async () => {
    const t = await setup();
    const sid = await begun(t, true);
    const again = await loaded(t);
    unseen(t, sid, true);
    answerOnce(t, 'approval', () => Promise.reject({ status: 503 }));
    again.open();
    await t.flush();
    expect(again.autoShown()).toBe(false);
    answerOnce(t, 'yolo', () => Promise.reject({ status: 422, code: 'bad_request' }));
    again.send('Two');
    await t.flush();
    expect(seq(t, sid).filter((x) => x === 'turn')).toHaveLength(1);
    await say(t, again, 'Two');
    expect(seq(t, sid).slice(-2)).toEqual(['yolo:false', 'turn']);
    expect(stored(t, sid)).toBe(false);
  });
  it('the owed Off ends with a press of On', async () => {
    const t = await setup();
    const sid = await begun(t);
    const again = await loaded(t);
    answerOnce(t, 'yolo', () => Promise.reject({ status: 422, code: 'bad_request' }));
    again.setAuto(false);
    await t.flush();
    again.setAuto(true);
    await t.flush();
    const third = await loaded(t);
    await say(t, third, 'Two');
    expect(seq(t, sid)).toEqual(['yolo:true', 'turn', 'yolo:false', 'yolo:true', 'turn']);
    expect(stored(t, sid)).toBe(true);
  });
  it('an answer without the switch is not known, never On: Off is confirmed before the message goes', async () => {
    const t = await setup();
    const sid = await begun(t);
    const own = await moved(t);
    answerOnce(t, 'approval', () => Promise.resolve({ mode: 'default', locked: false, revision: 1 }));
    await say(t, own, 'Two');
    expect(seq(t, sid)).toEqual(['yolo:true', 'turn', 'yolo:false', 'turn']);
    expect(own.autoShown()).toBe(false);
  });
  it('no press, no On: over all of these ways the only On ever written is the one of a new chat', async () => {
    const t = await setup();
    const sid = await begun(t);
    const own = await moved(t);
    await say(t, own, 'Two');
    own.end();
    const again = await loaded(t);
    again.openConversation(C1(t, sid));
    await t.flush();
    await say(t, again, 'Three');
    unseen(t, sid, false);
    await say(t, again, 'Four');
    expect(seq(t, sid).filter((x) => x === 'yolo:true')).toHaveLength(1);
  });
});
/** The key of a stored chat by its session. */
function C1(t: T, sid: string): string {
  const all = Object.values(t.store.read(ACCOUNT).a).flat() as Array<{ k1: string; s: string | null }>;
  return all.find((r) => r.s === sid)!.k1;
}

describe('an older agent, which buys without asking: exactly as before, a message puts Off first', () => {
  const older = () => setup(undefined, OLDER);
  it('when the chat moves to its own engine, and after a page load', async () => {
    const t = await older();
    const sid = await begun(t);
    const own = await moved(t);
    expect(own.autoShown()).toBe(true);
    await say(t, own, 'Two');
    expect(seq(t, sid)).toEqual(['yolo:true', 'turn', 'yolo:false', 'turn']);
    const u = await older();
    const sid2 = await begun(u);
    await say(u, await loaded(u), 'Two');
    expect(seq(u, sid2)).toEqual(['yolo:true', 'turn', 'yolo:false', 'turn']);
  });
  it('an On heard from another window is not kept either', async () => {
    const t = await older();
    const sid = await begun(t, true);
    const again = await loaded(t);
    heard(t, again, sid, true);
    await say(t, again, 'Two');
    expect(seq(t, sid)).toEqual(['yolo:false', 'turn', 'yolo:false', 'turn']);
  });
  it('the list of a newer agent that is not read (yet) counts as an older one', async () => {
    const t = await setup();
    const sid = await begun(t);
    const own = await moved(t);
    (own as any).version = null;
    await say(t, own, 'Two');
    expect(seq(t, sid)).toEqual(['yolo:true', 'turn', 'yolo:false', 'turn']);
  });
  /** The same chat after a page load, with an agent that gives this list from then on. */
  const listed = async (capabilities: unknown) => {
    const t = await setup();
    const sid = await begun(t);
    (t.agent as any).version = () => Promise.resolve({ api_version: '1', session_protocol_version: 3, capabilities });
    return { t, sid, again: await loaded(t) };
  };
  it('a list that names it as not available: Off first', async () => {
    const { t, sid, again } = await listed(NEWER.map((name) => ({ name, supported: true, available: name !== 'timer_look' })));
    await say(t, again, 'Two');
    expect(seq(t, sid)).toEqual(['yolo:true', 'turn', 'yolo:false', 'turn']);
  });
  it('a list that cannot be read: the page sends nothing to this agent, no message and no switch, as before', async () => {
    const { t, sid, again } = await listed('x');
    expect(again.getSnapshot().phase).toBe('blocked');
    expect(again.send('Two')).toBe(false);
    await t.flush();
    expect(seq(t, sid)).toEqual(['yolo:true', 'turn']);
  });
  it('a switch that fell in one chat is not carried on: the next new chat starts On', async () => {
    const t = await older();
    await begun(t);
    const again = await loaded(t);
    await say(t, again, 'Two');
    expect(again.autoShown()).toBe(false);
    again.queueStart('A new one', () => {});
    await t.flush();
    const next = again.record!.s!;
    expect(seq(t, next)[0]).toBe('yolo:true');
  });
});

describe('a card still waits for the person', () => {
  it('in a chat that stays on Allow everything, a card the agent sends all the same stands open: the page answers none by itself', async () => {
    const t = await setup([OK, [{ k: 'question', question: 'Buy the domain example.com for $12?', options: ['Yes', 'No'] }, { k: 'text', text: 'Done.' }]]);
    const sid = await begun(t);
    const own = await moved(t);
    own.send('Two');
    await t.flush(4000);
    expect(own.autoShown()).toBe(true);
    expect(own.getSnapshot().gates).toHaveLength(1);
    expect(t.agent.log.filter((x) => ['confirm', 'answer', 'decide'].includes(String(x[0])))).toEqual([]);
    expect(seq(t, sid)).toEqual(['yolo:true', 'turn', 'turn']);
  });
});
