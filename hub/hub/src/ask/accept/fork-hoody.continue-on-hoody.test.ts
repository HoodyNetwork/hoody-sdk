// Acceptance: Continue on Hoody. The whole chat copied onto a Hoody model is a fork with `backend: "llm"`: the same journaled record, lock
// and Check as a plain fork, and a target of its own, so neither is ever taken for the other. An agent that does not name the option
// (fork.ts ON_HOODY_CAP) is told apart before anything is reopened or sent.
/* eslint-disable @typescript-eslint/no-explicit-any */
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { resetApproversForTests } from '@kit/agent/approver-live';
import * as F from '../fork';
import * as L from '../logic';
import { routes } from '../data';
import { forkLockName, sameFk } from '../journal';
import { ACCOUNT, HANDLE, JOURNAL, REALM, world, type World } from './env';
import { installTryLocks } from './try-locks';

const CAPS = ['turn_idempotency', 'session_state', 'gate_envelope', 'computer_binding', 'approval_policy', 'decline_gate_id'];
let w: World | null = null;
let restoreLocks: () => void = () => {};
beforeEach(() => { resetApproversForTests(); restoreLocks = installTryLocks(); });
afterEach(() => { w?.dispose(); w = null; restoreLocks(); resetApproversForTests(); });

const flush = (n = 900) => w!.flush(n);
const agent = (): any => w!.agent as any;
const calls = (m: string): any[][] => w!.agent.log.filter((x) => x[0] === m).map((x) => x[1] as any[]);
const forkCreates = () => calls('create').filter((a) => 'fork' in a[0]);
const forkRecs = (): any[] => { try { return Object.values(JSON.parse(w!.fs.peek(JOURNAL)!)?.a?.[ACCOUNT] ?? {}).filter((r: any) => r.fk); } catch { return []; } };

async function chat(o: Parameters<typeof world>[0] = { caps: [...CAPS, F.ON_HOODY_CAP] }) {
  w = world(o);
  const a = await w.dock();
  a.send('first');
  await flush(1500);
  const sid = a.record!.s!;
  const p = w.pinned(sid);
  p.open();
  await flush(900);
  p.send('second');
  await flush(1500);
  expect((await p.turnPins())!.length).toBe(2);
  return { p, sid };
}

describe('Continue on Hoody', () => {
  it('sends a fork of the whole chat with backend "llm" and opens the new chat, which holds the old conversation', async () => {
    const { p, sid } = await chat();
    const out = await p.fork(null, 'llm');
    expect(out).toMatchObject({ k: 'opened' });
    expect(forkCreates()).toHaveLength(1);
    const body = forkCreates()[0]![0];
    expect(Object.keys(body).sort()).toEqual(['backend', 'computer', 'expected_binding', 'fork', 'realm']);
    expect(body).toMatchObject({ fork: sid, backend: 'llm' });
    for (const k of Object.keys(body)) expect(routes.create.body, k).toContain(k);
    const made = (out as { sid: string }).sid;
    expect(made).not.toBe(sid);
    const texts = (s: string) => JSON.stringify(agent().ss.get(s).msgs);
    expect(texts(made)).toBe(texts(sid));
    expect(texts(made)).toContain('second');
  });

  it('a lost answer makes no second chat: it stays unknown, a second press joins it, and Check opens the one that was made', async () => {
    const { p, sid } = await chat();
    agent().o.createLost = true;
    const lost = await p.fork(null, 'llm');
    expect(lost).toMatchObject({ k: 'unknown', reason: 'lost' });
    expect(forkRecs().map((r) => r.fk)).toEqual([{ s: sid, i: null, on: 'llm' }]);
    expect(p.forkRows()).toMatchObject([{ parent: sid, turn: null, hoody: true, bad: false }]);
    expect(await p.fork(null, 'llm')).toMatchObject({ k: 'unknown', k1: (lost as { k1: string }).k1 });
    expect(forkCreates(), 'asked for once').toHaveLength(1);
    const checked = p.checkFork((lost as { k1: string }).k1);
    await flush(1500);
    const at = await checked;
    expect(at).toMatchObject({ k: 'opened' });
    expect(agent().ss.has((at as { sid: string }).sid)).toBe(true);
    expect(forkCreates()).toHaveLength(1);
  });

  it('is another target than a plain fork of the same chat: an unconfirmed one neither blocks nor answers the other', async () => {
    const { p, sid } = await chat();
    agent().o.createLost = true;
    expect((await p.fork(null, 'llm')).k).toBe('unknown');
    const plain = await p.fork(null);
    expect(plain).toMatchObject({ k: 'opened' });
    expect('backend' in forkCreates()[1]![0]).toBe(false);
    const whole = { s: sid, i: null }, hoody = { s: sid, i: null, on: 'llm' as const };
    expect(forkLockName(ACCOUNT, HANDLE, REALM, whole)).not.toBe(forkLockName(ACCOUNT, HANDLE, REALM, hoody));
    expect(sameFk(whole, hoody)).toBe(false);
    expect(F.sameForkOrigin(whole, hoody)).toBe(false);
  });

  it('an ended chat is reopened first, without a message, then continued', async () => {
    const { p, sid } = await chat();
    agent().setDormant(sid, true);
    await flush(900);
    const turns = calls('turn').length;
    const f = p.fork(null, 'llm');
    await flush(900);
    expect(await f).toMatchObject({ k: 'opened' });
    const log = w!.agent.log.map((x) => x[0]);
    expect(calls('attach').map((a) => a[0].attach)).toEqual([sid]);
    expect(log.indexOf('attach')).toBeLessThan(log.lastIndexOf('create'));
    expect(calls('turn'), 'reopening starts no turn').toHaveLength(turns);
  });

  it('an agent without the option: says it needs an update, reopens nothing, sends nothing, keeps no record', async () => {
    const { p, sid } = await chat({ caps: CAPS });
    agent().setDormant(sid, true);
    await flush(900);
    expect(await p.fork(null, 'llm')).toMatchObject({ k: 'refused', key: 'ask.forkAgentOld', reason: 'refused' });
    expect(calls('attach')).toHaveLength(0);
    expect(forkCreates()).toHaveLength(0);
    expect(forkRecs()).toHaveLength(0);
  });

  it('an agent updated while the page was open is asked again and then used', async () => {
    const { p } = await chat({ caps: CAPS });
    agent().o.caps = [...CAPS, F.ON_HOODY_CAP];
    expect(await p.fork(null, 'llm')).toMatchObject({ k: 'opened' });
  });

  it('another 400 of an agent that has the option is not called an old agent', async () => {
    const { p } = await chat();
    agent().o.createRefuse = { status: 400, code: 'bad_request' };
    agent().lost.refuse = false;
    const out = await p.fork(null, 'llm');
    expect(out.k).toBe('refused');
    expect((out as { key: string }).key).not.toBe('ask.forkAgentOld');
  });

  it('never from one reply, and a stored record it cannot read is kept as unreadable, never as a plain fork', () => {
    expect(F.forkBody(REALM, 'c0a7150000000000000000a1', 'sess-1', 0, 'llm')).toBeNull();
    const rec = (fk: unknown): any => L.validRec({
      p: 'p', c: 'c0a7150000000000000000a1', r: REALM, s: null, t: null, rc: 'custom', n: null, at: 1, i: null, q: 0, ph: 'completed', l: 'en',
      k1: 'hx-' + '1'.repeat(32), k2: 'hx-' + '2'.repeat(32), fk,
    });
    expect(rec({ s: 'sess-1', i: null, on: 'llm' }).fk).toEqual({ s: 'sess-1', i: null, on: 'llm' });
    expect(rec({ s: 'sess-1', i: null, on: 'other' }).fk).toEqual({ s: '', i: null, bad: true });
    expect(rec({ s: 'sess-1', i: 0, on: 'llm' }).fk).toEqual({ s: '', i: null, bad: true });
  });
});
