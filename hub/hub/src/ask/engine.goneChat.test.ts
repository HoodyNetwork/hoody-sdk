// The browser remembers its last chat; the agent may not have it any more (deleted elsewhere, a snapshot restored). The agent is there
// all the same: a page's start (Home's Ask, "Put a website online") and the person's New conversation must go on without that chat.
/* eslint-disable @typescript-eslint/no-explicit-any */
import { beforeEach, describe, expect, it } from 'vitest';
import { AskEngine, resetSignHoldsForTests, type Slot, type StoreIO } from './engine';
import { FakeAgent, manualClock } from './fake';
import type { AskStore } from './logic';

beforeEach(() => { resetSignHoldsForTests(); });

const ACCOUNT = '64f0ada00000000000000001';
const REALM = 'f1f1f1f1f1f1f1f1f1f1f1f1';
const slot: Slot = { account: ACCOUNT, project: '6a0000000000000000000001', computer: 'c0a7150000000000000000a1', realm: REALM, name: 'atlas' };
const said = [{ k: 'text', text: 'ok' }];

function memStore(): StoreIO {
  let st: AskStore = { v: 1, a: {} };
  return { read: () => JSON.parse(JSON.stringify(st)), write: (_a, s) => { if (s) st = JSON.parse(JSON.stringify(s)); } };
}
async function open(store: StoreIO) {
  const clock = manualClock();
  const agent = new FakeAgent({ account: ACCOUNT, pace: 10, realms: [REALM], script: [said] as any }, clock);
  const eng = new AskEngine(slot, agent, store, clock);
  const flush = async (ms = 0) => {
    const drain = async () => { for (let i = 0; i < 20; i++) { await Promise.resolve(); clock.run(0); } };
    await drain();
    for (let left = ms; left > 0; left -= 10) { clock.run(Math.min(10, left)); await drain(); }
  };
  eng.open();
  await flush(200);
  return { agent, eng, flush };
}
/** A chat with one finished answer, then the page loaded again on an agent that has no such chat. */
async function gone() {
  const store = memStore();
  const first = await open(store);
  expect(first.eng.send('hi')).toBe(true);
  await first.flush(2000);
  expect(first.eng.record?.s).toBeTruthy();
  first.eng.end();
  const t = await open(store);
  expect(t.eng.getSnapshot().band).toEqual({ k: 'unreachable', chat: true });
  return t;
}
const turns = (agent: FakeAgent): string[] => agent.log.filter((x) => x[0] === 'turn').map((x) => String(x[1][1]));

describe('the last chat is gone from the agent', () => {
  it('a page\'s start is sent once, as the first message of a new conversation, and the warning goes', async () => {
    const t = await gone();
    const told: string[] = [];
    t.eng.queueStart('Make a website', (o) => { told.push(o); });
    await t.flush(2000);
    expect(told).toEqual(['sent']);
    expect(turns(t.agent)).toEqual(['Make a website']);
    expect(t.eng.getSnapshot().band).toBeNull();
  });

  it('New conversation leaves the warning behind, and a message can be sent there', async () => {
    const t = await gone();
    expect(t.eng.canSend()).toBe(false);
    t.eng.newConversation();
    await t.flush(200);
    expect(t.eng.getSnapshot().band).toBeNull();
    expect(t.eng.send('hello again')).toBe(true);
    await t.flush(2000);
    expect(turns(t.agent)).toEqual(['hello again']);
  });

  it('control: an agent that does not answer at all still sends nothing, and says so', async () => {
    const t = await gone();
    (t.eng as any).bandNow = { k: 'unreachable' };
    const told: string[] = [];
    t.eng.queueStart('Make a website', (o) => { told.push(o); });
    await t.flush(50);
    expect(told).toEqual(['notSent']);
    expect(turns(t.agent)).toEqual([]);
  });
});
