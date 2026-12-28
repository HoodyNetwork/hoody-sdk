// Only the saved history of the open chat answers 404 (after the agent's first sign-in, until the next turn is saved); the session itself is there.
// Then the chat goes on as it is: no lasting warning, a message goes into the SAME chat, and a page's start is never told "not sent".
/* eslint-disable @typescript-eslint/no-explicit-any */
import { beforeEach, describe, expect, it } from 'vitest';
import { AskEngine, resetSignHoldsForTests, type Slot, type StoreIO } from './engine';
import { FakeAgent, manualClock } from './fake';
import type { AskStore } from './logic';

beforeEach(() => { resetSignHoldsForTests(); });

const ACCOUNT = '64f0ada00000000000000001';
const REALM = 'f1f1f1f1f1f1f1f1f1f1f1f1';
const slot: Slot = { account: ACCOUNT, project: '6a0000000000000000000001', computer: 'c0a7150000000000000000a1', realm: REALM, name: 'atlas' };

function world() {
  let st: AskStore = { v: 1, a: {} };
  const store: StoreIO = { read: () => JSON.parse(JSON.stringify(st)), write: (_a, s) => { if (s) st = JSON.parse(JSON.stringify(s)); } };
  const clock = manualClock();
  const agent = new FakeAgent({ account: ACCOUNT, pace: 10, realms: [REALM], script: [[{ k: 'text', text: 'ok' }]] as any }, clock);
  const flush = async (ms = 0) => {
    const drain = async () => { for (let i = 0; i < 20; i++) { await Promise.resolve(); clock.run(0); } };
    await drain();
    for (let left = ms; left > 0; left -= 10) { clock.run(Math.min(10, left)); await drain(); }
  };
  const page = (sid?: string) => new AskEngine(slot, agent, store, clock, sid ? { sid } : {});
  const forget = () => { st = { v: 1, a: {} }; };
  const hide = () => { (agent as any).transcript = () => Promise.reject({ status: 404, code: 'not_found', message: 'session transcript not found' }); };
  const turns = () => agent.log.filter((x) => x[0] === 'turn').map((x) => [String(x[1][0]), String(x[1][1])]);
  return { agent, flush, page, hide, turns, forget };
}
/** A chat with one finished answer on this page. */
async function chat() {
  const w = world(), eng = w.page();
  eng.open();
  await w.flush(200);
  expect(eng.send('hi')).toBe(true);
  await w.flush(2000);
  const sid = eng.record?.s as string;
  expect(sid).toBeTruthy();
  return { ...w, eng, sid };
}

describe('only the saved history answers 404', () => {
  it('while the page is open: no warning, and the next message goes into the same chat', async () => {
    const t = await chat();
    t.hide();
    t.eng.wake();
    await t.flush(3000);
    expect(t.eng.getSnapshot().band).toBeNull();
    expect(t.eng.send('go on')).toBe(true);
    await t.flush(2000);
    expect(t.turns().at(-1)).toEqual([t.sid, 'go on']);
  });

  it('after a reload: the warning goes with the session\'s own answer, and the next message goes into the same chat', async () => {
    const t = await chat();
    t.eng.end();
    t.hide();
    const again = t.page();
    again.open();
    await t.flush(500);
    expect(again.getSnapshot().band).toBeNull();
    expect(again.record?.s).toBe(t.sid);
    expect(again.send('go on')).toBe(true);
    await t.flush(2000);
    expect(t.turns().at(-1)).toEqual([t.sid, 'go on']);
  });

  it('after a reload the warning is never shown before the session itself was asked', async () => {
    const t = await chat();
    t.eng.end();
    t.hide();
    const again = t.page(), bands: string[] = [];
    again.subscribe(() => { bands.push(again.getSnapshot().band?.k ?? '-'); });
    again.open();
    await t.flush(500);
    expect(bands).not.toContain('unreachable');
  });

  it('control: a chat opened from the list whose session is gone as well still says so', async () => {
    const t = await chat();
    t.eng.end();
    t.forget();
    const opened = t.page('sess-missing');
    opened.open();
    await t.flush(500);
    expect(opened.getSnapshot().blocked).toMatchObject({ key: 'ask.goneOrUnreachable' });
  });

  it('a chat that is really gone, a message sent before the session itself has answered: not sent, its words stay, nothing is tried again by itself', async () => {
    const t = await chat(), NONE = { status: 404, code: 'not_found', message: 'session not found' };
    t.eng.end();
    t.hide();
    const waiting: (() => void)[] = [];
    let open = false;
    (t.agent as any).state = () => (open ? Promise.reject(NONE) : new Promise((_, no) => { waiting.push(() => { no(NONE); }); }));
    const again = t.page();
    again.open();
    await t.flush(100);
    expect(again.getSnapshot().band, 'the history alone says nothing').toBeNull();
    (t.agent as any).ss.delete(t.sid);
    const asked = t.turns().length, made = t.agent.log.filter((x) => x[0] === 'create').length;
    expect(again.send('go on')).toBe(true);
    await t.flush(200);
    open = true;
    for (const say of waiting) say();
    await t.flush(60_000);
    expect(again.getSnapshot().band).toEqual({ k: 'unreachable', chat: true });
    expect(Object.values(again.getSnapshot().conv.users).map((u) => [u.text, u.state])).toEqual([['go on', 'notSent']]);
    expect(t.turns().length - asked, 'asked once at most').toBeLessThanOrEqual(1);
    expect(t.agent.log.filter((x) => x[0] === 'create')).toHaveLength(made);
  });

  it('the agent starts and answers 404 for everything for a moment: the chat comes back by itself, and stays in the list meanwhile', async () => {
    const t = await chat();
    t.eng.end();
    const real = { transcript: (t.agent as any).transcript, state: (t.agent as any).state };
    const none = () => Promise.reject({ status: 404, code: 'not_found', message: 'session not found' });
    t.hide();
    (t.agent as any).state = none;
    const again = t.page();
    again.open();
    await t.flush(300);
    expect(again.getSnapshot().band).toEqual({ k: 'unreachable', chat: true });
    again.loadRecent();
    await t.flush(50);
    expect(again.getSnapshot().recent?.map((r) => r.k1)).toEqual([again.record?.k1]);
    Object.assign(t.agent as any, { transcript: real.transcript.bind(t.agent), state: real.state.bind(t.agent) });
    await t.flush(8000);
    expect(again.getSnapshot().band).toBeNull();
    expect(again.getSnapshot().conv.saved?.body.messages.length).toBeGreaterThan(0);
    expect(again.send('go on')).toBe(true);
    await t.flush(2000);
    expect(t.turns().at(-1)).toEqual([t.sid, 'go on']);
  });

  it('a new chat started in that moment leaves the old one in the list, and it opens again once the agent has it', async () => {
    const t = await chat();
    t.eng.end();
    const real = { transcript: (t.agent as any).transcript, state: (t.agent as any).state };
    const none = () => Promise.reject({ status: 404, code: 'not_found', message: 'session not found' });
    Object.assign(t.agent as any, { transcript: none, state: none });
    const again = t.page(), told: string[] = [];
    again.open();
    await t.flush(300);
    const old = again.record?.k1 as string;
    again.queueStart('Make a website', (o) => { told.push(o); });
    await t.flush(2000);
    expect(told).toEqual(['sent']);
    expect(again.record?.k1).not.toBe(old);
    again.loadRecent();
    await t.flush(50);
    expect(again.getSnapshot().recent?.map((r) => r.k1)).toContain(old);
    Object.assign(t.agent as any, { transcript: real.transcript.bind(t.agent), state: real.state.bind(t.agent) });
    expect(again.openConversation(old)).toBe(true);
    await t.flush(2000);
    expect(again.record?.s).toBe(t.sid);
    expect(again.getSnapshot().band).toBeNull();
  });

  it('a page\'s start pressed while the page still loads is sent, not told "not sent"', async () => {
    const t = await chat();
    t.eng.end();
    t.hide();
    const again = t.page(), told: string[] = [];
    again.open();
    again.queueStart('Make a website', (o) => { told.push(o); });
    await t.flush(2000);
    expect(told).toEqual(['sent']);
    expect(t.turns().at(-1)?.[1]).toBe('Make a website');
  });
});
