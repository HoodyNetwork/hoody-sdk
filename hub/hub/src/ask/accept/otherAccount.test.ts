// Acceptance: an open chat whose agent refuses a message as signed out, and whose sign-in then says that the agent is signed in to
// another account. What the status said before (ready) no longer counts: Send again reads the status first, and nothing goes to the
// agent until it is this account's again.
/* eslint-disable @typescript-eslint/no-explicit-any */
import { afterEach, beforeEach, expect, it } from 'vitest';
import { resetApproversForTests } from '@kit/agent/approver-live';
import * as C from '../conv';
import { resetSignHoldsForTests } from '../engine';
import { posts, settleReal, users, world, type World } from './env';

let w: World | null = null;
beforeEach(() => { resetApproversForTests(); resetSignHoldsForTests(); });
afterEach(() => { w?.dispose(); w = null; resetApproversForTests(); resetSignHoldsForTests(); });

const wait = async (ms = 1500) => { await w!.flush(ms); await settleReal(5); await w!.flush(ms); };

it('another account\'s agent: Send again sends nothing until the status says this account', async () => {
  w = world({ script: Array.from({ length: 4 }, () => [{ k: 'text' as const, text: 'ok' }]) } as any);
  const e = await w.dock();
  const agent = w.agent as any;
  let asked = 0;
  agent.signIn = () => { asked++; return Promise.resolve({ kind: 'notAllowed', reason: 'otherAccount' }); };
  const row = () => (users(e.getSnapshot(), C) as any[]).find((u) => u.text === 'and the logs');
  e.send('list the files');
  await wait();
  agent.o.signedOut = 1;
  agent.o.signedOutCause = 'login_refused';
  e.send('and the logs');
  await wait();
  expect(row()).toMatchObject({ state: 'notSent', reason: 'ask.agentOut' });
  const turns = posts(w.agent, 'turn').length;
  agent.o.auth = 'other';
  // One sign-in is tried and told whose agent it is. After that the status alone answers: each sign-in could ask for a code.
  for (let n = 0; n < 3; n++) {
    e.resend(row().id);
    await wait();
    expect(row()).toMatchObject({ state: 'notSent', reason: 'ask.otherAccount' });
    expect(asked).toBe(1);
  }
  expect(posts(w.agent, 'turn')).toHaveLength(turns);
  agent.o.auth = 'ready';
  e.resend(row().id);
  await wait();
  expect(row()).toMatchObject({ state: 'sent' });
  expect(asked).toBe(1);
});

it('another account once, then "not from the Hub": what the status said before stays forgotten, and nothing goes unchecked', async () => {
  w = world({ script: Array.from({ length: 4 }, () => [{ k: 'text' as const, text: 'ok' }]) } as any);
  const e = await w.dock();
  const agent = w.agent as any;
  let answer: object = { kind: 'notAllowed', reason: 'otherAccount' };
  agent.signIn = () => Promise.resolve(answer);
  const row = () => (users(e.getSnapshot(), C) as any[]).find((u) => u.text === 'and the logs');
  e.send('list the files');
  await wait();
  agent.o.signedOut = 1;
  agent.o.signedOutCause = 'login_refused';
  e.send('and the logs');
  await wait();
  const turns = posts(w.agent, 'turn').length;
  agent.o.auth = 'other';
  e.resend(row().id);
  await wait();
  expect(row()).toMatchObject({ state: 'notSent', reason: 'ask.otherAccount' });
  // The box does not promise that sending signs this agent in: it can't.
  expect(e.getSnapshot().needLogin).toBe(false);
  // The status can't be read at the next tries, and the sign-in is refused with another answer, which does not say whose agent it is.
  agent.authStatus = () => Promise.reject({ status: 500 });
  answer = { kind: 'refused', reason: 'disabled' };
  for (let n = 0; n < 2; n++) {
    e.resend(row().id);
    await wait();
    expect(row()).toMatchObject({ state: 'notSent' });
    expect(posts(w.agent, 'turn')).toHaveLength(turns);
  }
});
