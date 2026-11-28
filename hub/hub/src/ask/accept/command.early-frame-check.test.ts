// A follow-up whose answer was lost is read back by Check again. When the agent's frame settling it (event.command_committed) arrives
// while that read is out, no row holds its command id yet: the engine keeps the frame (early). The read then names the id (queued):
// the kept frame settles the row at once, as a POST receipt's does, and the journal's entry goes; nothing waits for a reconnect or a
// second Check.
/* eslint-disable @typescript-eslint/no-explicit-any */
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { resetApproversForTests } from '@kit/agent/approver-live';
import * as C from '../conv';
import type { AskEngine } from '../engine';
import { storedEntries, users, world, type World } from './env';

let w: World | null = null;
beforeEach(() => { resetApproversForTests(); });
afterEach(() => { w?.dispose(); w = null; resetApproversForTests(); });

const row = (e: AskEngine, text: string) => users(e.getSnapshot(), C).find((u: C.UserMsg) => u.text === text);

describe('a commit frame that arrives during Check again', () => {
  it('is applied once the read names the command id: the row is sent and its entry settles', async () => {
    w = world({ pace: 200, commandLost: true });
    const a = await w.dock();
    a.send('Build me a small dashboard');
    await w.flush(250);
    a.send('Also add a README');
    await w.flush(10);
    const u = row(a, 'Also add a README')!;
    expect(u.state).toBe('unknown');
    // The read by key answers what the agent held when it was asked (queued), but only after the commit frame went by.
    const held: Array<() => void> = [];
    const real = (w.agent as any).commandByKey.bind(w.agent);
    (w.agent as any).commandByKey = (sid: string, key: string) => {
      const p = real(sid, key);
      return new Promise((res, rej) => { held.push(() => { p.then(res, rej); }); });
    };
    a.check(u.id);
    await w.flush(50);
    expect(held.length, 'Check read by key').toBe(1);
    // The turn reaches its next step and the follow-up is committed into it: its frame names a command id no row holds yet.
    await w.flush(600);
    expect(row(a, 'Also add a README')!.state, 'settled before the read answered').toBe('unknown');
    held[0]!();
    await w.flush(300);
    expect(row(a, 'Also add a README')!.state, 'the kept frame was never applied').toBe('sent');
    expect(storedEntries(w.fs).filter((e) => e.kind === 'command'), 'the journal entry stayed').toEqual([]);
  });
});
