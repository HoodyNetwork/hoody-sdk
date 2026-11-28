// A chat opened by its reference (the AI tab's pinned engine) that this browser's journal holds no record of: a chat started on
// another device, or one whose record was evicted. Its session and turns are on the agent; the page's journal knows nothing of it.
// A message the person sends is journaled and sent once, like any later turn: it is never refused as a missing chat.
/* eslint-disable @typescript-eslint/no-explicit-any */
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { resetApproversForTests } from '@kit/agent/approver-live';
import * as C from '../conv';
import type { AskEngine } from '../engine';
import { ACCOUNT, HANDLE, JOURNAL, REALM, slot, storedEntries, users, world, type World } from './env';
import { recordsForTests } from '../journal/testing';
import * as L from '../logic';

let w: World | null = null;
beforeEach(() => { resetApproversForTests(); });
afterEach(() => { w?.dispose(); w = null; resetApproversForTests(); });

const count = (names: string[]) => w!.agent.log.filter((x) => names.includes(x[0])).length;
const flush = (n = 900) => w!.flush(n);
const lastUser = (e: AskEngine) => users(e.getSnapshot(), C).at(-1);
const recs = (): Record<string, any> => { try { return JSON.parse(w!.fs.peek(JOURNAL)!)?.a?.[ACCOUNT] ?? {}; } catch { return {}; } };

describe('a pinned chat the journal holds no record of', () => {
  it('opens from the agent and sends a message once, journaled', async () => {
    w = world();
    // The chat is made and answered by a dock, which then lets go; its record leaves the journal (another device's chat looks the same).
    const a = await w.dock();
    a.send('Build me a dashboard');
    await flush(3000);
    const sid = a.record!.s!;
    expect(sid).toBeTruthy();
    a.end();
    await flush(100);
    w.fs.seed(JOURNAL, JSON.stringify({ v: 1, a: { [ACCOUNT]: {} } }));
    expect(Object.keys(recs())).toEqual([]);
    const turns = count(['turn']);

    const p = w.pinned(sid, 'B');
    p.open();
    await flush(2000);
    expect(p.getSnapshot().phase).toBe('ready');
    expect(p.session()).toBe(sid);
    expect(p.send('and a chart')).toBe(true);
    await flush(3000);
    expect(lastUser(p), 'the message was refused as a missing chat: ' + JSON.stringify(lastUser(p))).toMatchObject({ text: 'and a chart', state: 'sent' });
    expect(count(['turn']) - turns, 'sent exactly once').toBe(1);
    // It is the journal's now: its record names the session and the turn it admitted.
    const rec = recs()[`${HANDLE}|${REALM}|${sid}`];
    expect(rec?.t, 'no record keeps the turn').toBeTruthy();
  });

  it('a record of the chat stored under another create key after the open: the message goes once as a later turn, and that record (not a second one) keeps the turn', async () => {
    w = world();
    const a = await w.dock();
    a.send('Build me a dashboard');
    await flush(3000);
    const sid = a.record!.s!;
    a.end();
    await flush(100);
    const id = `${HANDLE}|${REALM}|${sid}`;
    const theirs = recs()[id];
    expect(theirs?.k1).toBeTruthy();
    w.fs.seed(JOURNAL, JSON.stringify({ v: 1, a: { [ACCOUNT]: {} } }));
    const p = w.pinned(sid, 'B');
    p.open();
    await flush(2000);
    expect(p.getSnapshot().phase).toBe('ready');
    // Another tab's create of this session lands its move now: its record, at the session, under its own create key, no turn known yet.
    const owed = 'hx-' + 'a'.repeat(32);
    w.fs.seed(JOURNAL, JSON.stringify({ v: 1, a: { [ACCOUNT]: { [id]: { ...theirs, t: null, k2: owed, ph: 'completed' } } } }));
    expect(p.send('and a chart')).toBe(true);
    await flush(3000);
    expect(lastUser(p)).toMatchObject({ text: 'and a chart', state: 'sent' });
    const rec = recs()[id];
    expect(rec?.k1, 'the other create key\'s record was replaced').toBe(theirs.k1);
    expect(rec?.t, 'the turn went past the record of the session: it still owes a first message').toBeTruthy();
    expect(Object.keys(recs()).filter((k) => k.includes(sid)), 'a second record of the session').toEqual([id]);
  });

  /** A chat made and answered by a dock that then lets go, its record gone from the journal: what another device's chat looks like. */
  async function unrecorded(): Promise<string> {
    w = world();
    const a = await w.dock();
    a.send('Build me a dashboard');
    await flush(3000);
    const sid = a.record!.s!;
    a.end();
    await flush(100);
    w.fs.seed(JOURNAL, JSON.stringify({ v: 1, a: { [ACCOUNT]: {} } }));
    return sid;
  }

  it('a lost reply to its first message is still found after a reload: shown unknown, and Send again is not offered as a fresh send', async () => {
    const sid = await unrecorded();
    (w!.agent as any).o.turnLost = true;
    (w!.agent as any).lost.turn = false;
    const turns = count(['turn']);
    const p = w!.pinned(sid);
    p.open();
    await flush(2000);
    expect(p.send('and a chart')).toBe(true);
    await flush(3000);
    expect(count(['turn']) - turns).toBe(1);
    expect(lastUser(p)?.state, 'the reply was lost: its outcome is unknown').not.toBe('sent');
    p.end();
    await flush(100);
    // The reload: a new pinned engine over the same storage finds the send that may have reached the agent.
    const q = w!.pinned(sid);
    q.open();
    await flush(3000);
    const pend = storedEntries(w!.fs).filter((e) => e.s === sid && e.kind === 'turn');
    expect(pend.length, 'the turn entry is kept while its outcome is unknown').toBeGreaterThan(0);
    // The reopened chat's create key is the one the entry names: its evidence is reachable from the chat.
    expect((q as any).rec?.k1, 'the reopened chat cannot reach its pending entry').toBe(pend[0]!.c);
    // It reopens as the chat's own waiting turn under that entry's key (Check status reads it by key), never as another tab's row.
    const newest = [...pend].sort((x, y) => y.at - x.at)[0]!;
    expect((q as any).rec?.k2, 'the waiting turn is not the entry the send left').toBe(newest.k);
    // (Its key read then finds the turn the agent admitted, so the waiting mark is settled: the turn is the record's.)
    expect(users(q.getSnapshot(), C).filter((u: any) => u.reason === 'ask.otherTab'), 'its own lost send reads as another tab\'s').toEqual([]);
    q.end();
  });

  it('a refused turn of a chat with no record (neither at its session nor at its create address) is fenced: its entry can go', async () => {
    const sid = await unrecorded();
    const k1 = L.pinKey(ACCOUNT, slot.computer, REALM, sid);
    const kept = await recordsForTests(w!.j).turnFenced(HANDLE, REALM, sid, k1, 'hx-' + 'f'.repeat(32));
    expect(kept, 'no proof: the refused entry is owed again at every sweep, forever').not.toBeNull();
  });

  it('two tabs that opened it before either stored a record both send (one chat, one record, never refused as another chat)', async () => {
    const sid = await unrecorded();
    const turns = count(['turn']);
    const a = w!.pinned(sid, 'A');
    const b = w!.pinned(sid, 'B');
    a.open(); b.open();
    await flush(2000);
    expect(a.send('first from A')).toBe(true);
    await flush(3000);
    expect(lastUser(a)).toMatchObject({ state: 'sent' });
    expect(b.send('then from B')).toBe(true);
    await flush(3000);
    expect(lastUser(b), JSON.stringify(lastUser(b))).toMatchObject({ text: 'then from B', state: 'sent' });
    expect(count(['turn']) - turns).toBe(2);
    expect(Object.values(recs()).filter((r: any) => r.s === sid)).toHaveLength(1);
    a.end(); b.end();
  });
});
