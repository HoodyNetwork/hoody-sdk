// The turn finished while the tab was closed. The transcript and the turn identified by the journal
// have separate places. Repeating the lookup must not add another copy to either one.
/* eslint-disable @typescript-eslint/no-explicit-any */
import { afterEach, describe, expect, it } from 'vitest';
import * as C from './conv';
import { world, type World } from './accept/env';

let w: World | null = null;
afterEach(() => { w?.dispose(); w = null; });

const REPLY = 'Hello! How can I help you today?';
const replies = (c: C.Conv) => C.blocks(c, 0).flatMap(b => b.k === 'reply' ? [[b.area ?? 'saved', b.text]] : []);
const both = [['saved', REPLY], ['recent', REPLY]];

describe('a turn adopted by its key after a lost answer', () => {
  it('shows a saved reply and a single visit reply when the chat opens again', async () => {
    w = world({ turnLost: true, pace: 100, script: [[{ k: 'text', text: REPLY }]] });
    const a = await w.dock();
    expect(a.send('hello!')).toBe(true);
    await w.flush(50);
    const sid = a.record?.s;
    expect(sid).toBeTruthy();
    expect(a.record?.w).toBeTruthy();                    // the turn's answer was lost: its key is still owed
    a.end();
    await w.flush(3000);                                  // the turn runs and ends on the agent while nobody watches
    expect((w.agent as any).ss.get(sid).running).toBeNull();
    const b = w.pinned(sid as string);
    let most = 0;
    b.subscribe(() => { most = Math.max(most, replies(b.getSnapshot().conv).length); });
    b.open();
    await w.flush(3000);
    expect(w.agent.log.filter((x) => x[0] === 'turn')).toHaveLength(1);
    expect(replies(b.getSnapshot().conv)).toEqual(both);
    expect(most).toBe(2);
  });
  it('keeps the identified turn and both replies stable through another lookup', async () => {
    w = world({ turnLost: true, pace: 100, script: [[{ k: 'text', text: REPLY }]] });
    const a = await w.dock();
    a.send('hello!');
    await w.flush(50);
    const sid = a.record!.s as string;
    a.end();
    await w.flush(3000);
    const b = w.pinned(sid, 'B');
    b.open();
    await w.flush(3000);
    expect(replies(b.getSnapshot().conv)).toEqual(both);
    // The adoption the owed row's Check runs (adoptTurn): the key names the turn the transcript above already holds.
    let most = 0;
    b.subscribe(() => { most = Math.max(most, replies(b.getSnapshot().conv).length); });
    (b as any).adoptTurn((b as any).gen);
    await w.flush(3000);
    expect(w.agent.log.filter((x) => x[0] === 'turnByKey').length).toBeGreaterThan(0);
    expect(most).toBe(2);
    expect(replies(b.getSnapshot().conv)).toEqual(both);
    expect(b.getSnapshot().conv.turns, 'one turn block for one prompt (never an empty copy beside the transcript\'s)').toHaveLength(1);
    expect(C.current(b.getSnapshot().conv)?.s.turnId).toBe(b.record?.t);
    expect(w.agent.log.filter((x) => x[0] === 'turn')).toHaveLength(1);
  });
});
