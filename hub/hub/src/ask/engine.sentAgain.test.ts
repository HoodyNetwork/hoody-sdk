// A message that failed, was sent again and is answered: the failure never stands below that answer, on the page that sent it and in the chat
// opened again. This takes an agent that names its turns in the saved chat (accept/namesTurns.ts). With an older one, which names none, and in
// a tab that only watched, all stands where it stood before and nothing is lost.
import { beforeEach, describe, expect, it } from 'vitest';
import { namesTurns } from './accept/namesTurns';
import * as C from './conv';
import { AskEngine, resetSignHoldsForTests, type Slot, type StoreIO } from './engine';
import { FakeAgent, manualClock } from './fake';
import type { AskStore } from './logic';

beforeEach(() => { resetSignHoldsForTests(); });

const ACCOUNT = '64f0ada00000000000000001';
const REALM = 'f1f1f1f1f1f1f1f1f1f1f1f1';
const slot: Slot = { account: ACCOUNT, project: '6a0000000000000000000001', computer: 'c0a7150000000000000000a1', realm: REALM, name: 'atlas' };
const ASKED = 'Check the disk';
const ANSWER = 'The disk is 41 % full.';

function memStore(): StoreIO {
  let st: AskStore = { v: 1, a: {} };
  return { read: () => JSON.parse(JSON.stringify(st)), write: (_a, s) => { if (s) st = JSON.parse(JSON.stringify(s)); } };
}
const drawn = (e: AskEngine) => C.blocks(e.getSnapshot().conv, 0);
const failure = (b: C.Block) => b.k === 'outcome' && b.state === 'failed';
const asked = (e: AskEngine): number => drawn(e).filter((b) => b.k === 'user' && b.msg.text === ASKED).length;
/** The answer stands once, as the last thing. */
function answered(e: AskEngine): void {
  const bs = drawn(e);
  expect(bs.filter((b) => b.k === 'reply' && b.text === ANSWER)).toHaveLength(1);
  expect(bs.at(-1)).toMatchObject({ k: 'reply', text: ANSWER });
}

/** The message was sent and failed. `watched`: the chat was begun before, and a second tab has it open before the message is sent. */
async function failedOnce({ names = true, watched = false } = {}) {
  const clock = manualClock(), store = memStore();
  const agent = new FakeAgent({ account: ACCOUNT, pace: 400, realms: [REALM], script: [...(watched ? [[{ k: 'text' as const, text: 'Yes.' }]] : []), [{ k: 'fail', code: 'auth' }], [{ k: 'text', text: ANSWER }]] }, clock);
  if (names) namesTurns(agent);
  const flush = async (ms = 0) => {
    const drain = async () => { for (let i = 0; i < 20; i++) { await Promise.resolve(); clock.run(0); } };
    await drain();
    for (let left = ms; left > 0; left -= 10) { clock.run(Math.min(10, left)); await drain(); }
  };
  const tab = () => { const e = new AskEngine(slot, agent, store, clock); e.open(); return e; };
  const here = tab();
  await flush(100);
  if (watched) { here.send('Are you there?'); await flush(9000); }
  const other = watched ? tab() : null;
  await flush(watched ? 5000 : 0);
  here.send(ASKED);
  await flush(9000);
  const end = drawn(here).find(failure);
  expect(end, 'the failure and its Retry stand there first').toMatchObject({ retry: expect.any(String) });
  if (other) expect(drawn(other).some(failure), 'the second tab saw the failure').toBe(true);
  return { flush, tab, here, other, uid: (end as Extract<C.Block, { k: 'outcome' }>).retry! };
}

describe('a message that failed, was sent again and is answered', () => {
  it('this page: from Send again to the answer, no view shows the failure below the answer', async () => {
    const { flush, here, uid } = await failedOnce();
    const wrong: string[] = [];
    here.subscribe(() => {
      const bs = drawn(here), at = bs.findIndex((b) => b.k === 'reply' && b.text === ANSWER);
      if (at >= 0 && bs.findLastIndex(failure) > at) wrong.push(bs.map((b) => b.k).join(' '));
    });
    void here.retryMsg(uid);
    await flush(9000);
    answered(here);
    expect(asked(here)).toBe(2);
    expect(drawn(here).filter(failure)).toHaveLength(1);
    expect(wrong).toEqual([]);
  });

  it('a second tab that only watched has no message of its own to compare: how it ended stays where it was, and nothing is lost', async () => {
    const { flush, here, other, uid } = await failedOnce({ watched: true });
    void here.retryMsg(uid);
    await flush(9000);
    const bs = drawn(other!), visit = bs.findIndex((b) => b.k === 'notice' && b.label === 'ask.visit');
    expect(visit).toBeGreaterThan(-1);
    expect(bs.slice(visit).some((b) => b.k === 'user')).toBe(false);
    expect(bs.slice(visit).filter(failure)).toHaveLength(1);
    expect(asked(other!)).toBe(2);
    expect(bs.some((b) => b.k === 'reply' && b.text === ANSWER)).toBe(true);
  });

  it('the chat opened again', async () => {
    const { flush, here, uid, tab } = await failedOnce();
    void here.retryMsg(uid);
    await flush(9000);
    here.end();
    const later = tab();
    await flush(5000);
    answered(later);
    expect(asked(later)).toBe(2);
    expect(drawn(later).some(failure)).toBe(false);
  });

  it('an older agent, which names no turns: the failure stays where it was, whole', async () => {
    const { flush, here, uid } = await failedOnce({ names: false });
    void here.retryMsg(uid);
    await flush(9000);
    const bs = drawn(here), visit = bs.findIndex((b) => b.k === 'notice' && b.label === 'ask.visit');
    expect(visit).toBeGreaterThan(-1);
    expect(bs.slice(visit).filter((b) => b.k === 'user' && b.msg.text === ASKED)).toHaveLength(1);
    expect(bs.slice(visit).filter(failure)).toHaveLength(1);
    expect(bs.slice(0, visit).filter((b) => b.k === 'reply' && b.text === ANSWER)).toHaveLength(1);
  });
});
