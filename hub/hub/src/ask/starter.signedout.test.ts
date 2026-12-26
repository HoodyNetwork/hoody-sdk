// A new chat sent while the computer's agent is signed out, through the kit's Starter on a real journaled engine.
/* eslint-disable @typescript-eslint/no-explicit-any */
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { Target } from '@core';
import { resetApproversForTests } from '@kit/agent/approver-live';
import type { StartAt, StartOpts } from '@kit/agent/conversationsActive';
import { resetStartersForTests, starterOf } from './active';
import type { Slot } from './engine';
import { ACCOUNT, REALM, settleReal, slot, world, type World } from './accept/env';
import en from './strings.en.json';

let w: World | null = null;
beforeEach(() => { resetApproversForTests(); resetStartersForTests(); });
afterEach(() => { resetStartersForTests(); w?.dispose(); w = null; resetApproversForTests(); });

const AT: StartAt = { computer: { project: slot.project, id: slot.computer, name: slot.name }, realm: REALM };
const HOODY: StartOpts = { agent: 'chat', model: 'hoody-ai/hoody-free', strict: true };
const calls = () => (w!.agent.log as any[]).map((x) => x[0]).filter((x) => x === 'create' || x === 'signIn');

/** The stand's agent refuses the first create only. */
async function sent(refuse: { status: number; code: string; details?: Record<string, unknown> }, o: { sharedAccess?: boolean } = {}) {
  w = world({ createRefuse: refuse, ...o });
  // Signing in works here (the stand's own always refuses).
  (w.agent as any).signIn = () => { (w!.agent.log as any[]).push(['signIn', []]); return Promise.resolve({ kind: 'signedIn' }); };
  const eng = await w.dock();
  const s = starterOf(ACCOUNT, AT, {
    engine: (_: Slot, __: Target) => eng,
    onEngines: () => () => {},
    onPending: (fn) => w!.j.subscribe(() => fn()),
  })!;
  const send = async () => {
    expect(s.start('What runs on atlas?', HOODY)).toBe(true);
    await w!.flush(2000); await settleReal(5); await w!.flush(100);
    return s.state().phase;
  };
  return { send, phase: await send() };
}

describe('a new chat while the agent is signed out', () => {
  // Named as signed out, and an older agent that names no cause: then "signed out" is not said as a fact.
  it.each([
    [{ status: 503, code: 'restriction_unknown', details: { cause: 'login_refused' } }, 'ask.agentOut'],
    [{ status: 503, code: 'restriction_unknown' }, 'ask.agentUnsure'],
  ] as const)('%j says so, never that the message may have gone through; sending again signs the agent in first, then starts the chat', async (refuse, why) => {
    const r = await sent(refuse);
    expect(r.phase).toEqual({ k: 'notSent', why: en[why] });
    expect(calls()).toEqual(['create']);
    const again = await r.send();
    expect(again.k).toBe('opened');
    expect(calls()).toEqual(['create', 'signIn', 'create']);
  });

  it('a refusal that the agent does not name for a new chat proves nothing: it may have gone through, and nothing sends it again', async () => {
    const r = await sent({ status: 409, code: 'hoody_auth_expired' });
    expect(r.phase).toEqual({ k: 'unknown' });
    expect(calls()).toEqual(['create']);
  });

  it('Hoody could not be asked: that is said, and sending again starts the chat without a sign-in', async () => {
    const r = await sent({ status: 503, code: 'restriction_unknown', details: { cause: 'platform_unavailable' } });
    expect(r.phase).toEqual({ k: 'notSent', why: en['ask.hoodyAway'] });
    const again = await r.send();
    expect(again.k).toBe('opened');
    expect(calls()).toEqual(['create', 'create']);
  });

  it('with an access key, an agent that can’t say whether it is signed in: try again in a moment, never that a key can’t sign it in', async () => {
    const r = await sent({ status: 503, code: 'restriction_unknown' }, { sharedAccess: true });
    expect(r.phase).toEqual({ k: 'notSent', why: en['ask.signSharedUnsure'] });
    expect((await r.send()).k).toBe('opened');
    expect(calls()).toEqual(['create', 'create']);
  });

  it('an access key can sign no agent in: that is said at once, and once its owner has, the next message starts the chat', async () => {
    const r = await sent({ status: 503, code: 'restriction_unknown', details: { cause: 'login_refused' } }, { sharedAccess: true });
    expect(r.phase).toEqual({ k: 'notSent', why: en['ask.signShared'] });
    const again = await r.send();
    expect(again.k).toBe('opened');
    expect(calls()).toEqual(['create', 'create']);
  });

  it('the top bar shows another computer: the sentence asks to pick this one, and the page is told to offer that', async () => {
    const r = await sent({ status: 503, code: 'restriction_unknown', details: { cause: 'login_refused' } });
    (w!.agent as any).signIn = () => Promise.resolve({ kind: 'stale' });
    expect(await r.send()).toEqual({ k: 'notSent', why: en['ask.signMoved'], pick: true });
  });

  it('a sign-in the Hub can never make here: said once, then the next message asks the agent itself again', async () => {
    const r = await sent({ status: 503, code: 'restriction_unknown', details: { cause: 'login_refused' } });
    (w!.agent as any).signIn = () => { (w!.agent.log as any[]).push(['signIn', []]); return Promise.resolve({ kind: 'notAllowed', reason: 'notOwner' }); };
    expect(await r.send()).toEqual({ k: 'notSent', why: en['ask.signNotOwner'] });
    const third = await r.send();
    expect(third.k).toBe('opened');
    expect(calls()).toEqual(['create', 'signIn', 'create']);
  });

  it('another refusal keeps its own words and signs nothing in', async () => {
    const r = await sent({ status: 403, code: 'forbidden' });
    expect(r.phase).toEqual({ k: 'notSent', why: en['ask.accessRefused'] });
    const again = await r.send();
    expect(calls()).toEqual(['create', 'create']);
    expect(again.k).toBe('opened');
  });
});
