// A pending fork of one computer, looked at from another one with the same name and last four characters (so the same handle, under which the
// journal keeps both). Only the computer the fork was asked of knows its create key; the other one answers "never seen", its retire
// "never made", and the record was then dropped though the new chat exists. The record's own computer id decides.
/* eslint-disable @typescript-eslint/no-explicit-any */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { resetApproversForTests } from '@kit/agent/approver-live';
import { destOf, withDest } from '../data';
import { ForkRecovery } from '../forkRecovery';
import { installTryLocks } from './try-locks';
import { ACCOUNT, HANDLE, JOURNAL, REALM, world, type World } from './env';

let w: World | null = null;
let restoreLocks: () => void = () => {};
beforeEach(() => { resetApproversForTests(); restoreLocks = installTryLocks(); });
afterEach(() => { vi.restoreAllMocks(); w?.dispose(); w = null; restoreLocks(); resetApproversForTests(); });

const flush = (n = 900) => w!.flush(n);
const agent = (): any => w!.agent as any;
const doc = (): Record<string, any> => JSON.parse(w!.fs.peek(JOURNAL) ?? 'null')?.a?.[ACCOUNT] ?? {};

async function pendingFork() {
  w = world();
  const a = await w.dock();
  a.send('first');
  await flush(1500);
  const p = w.pinned(a.record!.s!);
  p.open();
  await flush(900);
  const bounds = (await p.turnPins())!;
  agent().o.createLost = true;
  const out = (await p.fork({ turn: 0, pin: bounds[0] as number })) as any;
  agent().o.createLost = false;
  expect(out).toMatchObject({ k: 'unknown', reason: 'lost' });
  return { p, k1: out.k1 as string, sid: agent().createdByKey.get(out.k1) as string };
}
/** The other computer's connection: it never saw the key. */
function other() {
  const own = destOf(agent())!;
  const calls: string[] = [];
  const io = withDest({
    createKeyGet: async (k: string) => { calls.push(`read ${k}`); throw Object.assign(new Error('missing'), { status: 404, code: 'not_found' }); },
    createKeyRetire: async (k: string) => { calls.push(`retire ${k}`); return { state: 'retired' }; },
  }, { project: { id: 'p-other' }, container: { id: `${'d'.repeat(20)}${own.slice(-4)}` } });
  return { calls, recovery: new ForkRecovery({ io: io as any, j: w!.j, handle: HANDLE, realm: REALM, acct: ACCOUNT, alive: () => true }) };
}

describe('a pending fork, seen from another computer with the same handle', () => {
  it('is not in that computer\'s list, is counted as elsewhere, and cannot be hidden from there', async () => {
    const { p, k1 } = await pendingFork();
    const { recovery } = other();
    expect(p.forkRows()!.map((x) => x.k1), 'its own computer lists it').toEqual([k1]);
    expect(recovery.pending()).toEqual([]);
    expect(recovery.pendingElsewhere()!.map((x) => x.n)).toEqual([1]);
    const before = JSON.stringify(doc());
    expect(await recovery.hide(k1)).toBe(false);
    expect(JSON.stringify(doc())).toBe(before);
  });

  it('a Check there asks nothing, retires nothing and keeps the record; the right computer then opens the new chat', async () => {
    const { p, k1, sid } = await pendingFork();
    const { recovery, calls } = other();
    const id = `${HANDLE}|${REALM}|create:${k1}`;
    expect(await recovery.check(k1)).toMatchObject({ k: 'unknown', reason: 'pending' });
    expect(calls).toEqual([]);
    expect(doc()[id], 'the record stays').toBeTruthy();
    expect(await p.checkFork(k1)).toMatchObject({ k: 'opened', sid });
  });
});
