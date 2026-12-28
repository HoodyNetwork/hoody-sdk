// As seen live: a message is queued while an answer runs, the page is loaded again, the answer ends. The chat then shows every message and
// every answer once, no empty bubble and no line that speaks of a turn still running. The sample agent names its turns in the record, as
// the agent does.
/* eslint-disable @typescript-eslint/no-explicit-any */
import { beforeEach, expect, it } from 'vitest';
import * as C from './conv';
import { AskEngine, resetSignHoldsForTests, type Slot, type StoreIO } from './engine';
import { FakeAgent, manualClock } from './fake';
import type { AskStore } from './logic';
import { blocksOf } from './source';
import strings from './strings.en.json';

beforeEach(() => { resetSignHoldsForTests(); });

const ACCOUNT = '64f0ada00000000000000001', REALM = 'f1f1f1f1f1f1f1f1f1f1f1f1';
const slot: Slot = { account: ACCOUNT, project: '6a0000000000000000000001', computer: 'c0a7150000000000000000a1', realm: REALM, name: 'atlas' };

/** How the chat runs. Through Claude a message sent meanwhile waits for the turn's end and is a turn of its own then. Its record names every
 *  turn but proves none (read on our own computers, 28 December 2026); the agent's next build proves those that ended normally, so a chat that
 *  goes on over the update holds both kinds. */
type Way = 'Hoody Free' | 'Claude' | 'Claude, turns proven' | 'Claude, only the later turns proven';
const WAYS: readonly Way[] = ['Hoody Free', 'Claude', 'Claude, turns proven', 'Claude, only the later turns proven'];
async function setup(way: Way) {
  const claude = way !== 'Hoody Free', proves = (at: number) => way !== 'Claude' && (at > 0 || way !== 'Claude, only the later turns proven');
  let st: AskStore = { v: 1, a: {} };
  const store: StoreIO = { read: () => JSON.parse(JSON.stringify(st)), write: (_a, s) => { if (s) st = JSON.parse(JSON.stringify(s)); } };
  const clock = manualClock();
  const agent = new FakeAgent({ account: ACCOUNT, pace: 200, realms: [REALM], ...(claude ? { commandCapability: 'turn_end' as const, holdQueued: true } : {}) }, clock);
  const plain = agent.transcript.bind(agent);
  // The ids of the ended turns, in the record's order, and which of them it holds as saved.
  (agent as any).transcript = async (sid: string) => {
    // (the sample agent keeps its newest turn first)
    const body = (await plain(sid)) as any, ended = (agent as any).ss.get(sid).turns.filter((t: any) => t.state !== 'running').reverse().slice(0, body.turn_boundaries.length);
    return { ...body, turn_boundary_ids: ended.map((t: any) => t.id), saved_turns: Object.fromEntries(ended.filter((t: any, at: number) => t.state === 'completed' && proves(at)).map((t: any) => [t.id, 1765856000000000])) };
  };
  const page = () => new AskEngine(slot, agent, store, clock);
  const flush = async (ms = 0) => {
    const drain = async () => { for (let i = 0; i < 20; i++) { await Promise.resolve(); clock.run(0); } };
    await drain();
    for (let left = ms; left > 0; left -= 10) { clock.run(Math.min(10, left)); await drain(); }
  };
  const eng = page();
  eng.open();
  await flush();
  return { agent, eng, flush, page };
}
const drawn = (e: AskEngine) => {
  const bs = blocksOf(C.blocks(e.getSnapshot().conv, 0)) as any[];
  return { said: bs.flatMap((b) => (b.k === 'user' ? [b.text || '(empty bubble)'] : [])), replies: bs.flatMap((b) => (b.k === 'reply' ? [b.text] : [])), notes: bs.flatMap((b) => (b.note ? [b.note.text] : [])) };
};

// Seen on hoody.com on 28 December 2026: Ask on Home, one question, no reload and no second message.
for (const way of WAYS) {
  it(`${way}: the first question of a new chat, started by a page: question and answer stand once`, async () => {
    const t = await setup(way);
    t.eng.queueStart('Which files are in my home folder?', () => {});
    await t.flush(60_000);
    const conv = t.eng.getSnapshot().conv, at = drawn(t.eng);
    expect(conv.saved?.turns).toHaveLength(1);
    expect(at.said).toEqual(['Which files are in my home folder?']);
    expect(at.replies).toHaveLength(1);
    expect(C.blocks(conv, 0).some((b) => 'label' in b && b.label === 'ask.visit')).toBe(false);
  });
}

for (const way of WAYS) for (const reload of [true, false]) {
  it(`${way}: a message queued while an answer runs${reload ? ', the page loaded again' : ''}: at the end everything stands once`, async () => {
    const t = await setup(way);
    t.eng.send('Build me a small dashboard');
    await t.flush(250);
    t.eng.send('Also add a README');
    await t.flush(10);
    let eng = t.eng;
    if (reload) { t.eng.end(); eng = t.page(); eng.open(); }
    await t.flush(60_000);
    expect(eng.getSnapshot().status).toBeNull();
    const at = drawn(eng);
    expect(at.said).toEqual(['Build me a small dashboard', 'Also add a README']);
    // (the sample agent answers every turn of its own in the same words, so with Claude the two answers are counted)
    if (way !== 'Hoody Free') expect(at.replies).toHaveLength(2);
    else expect(new Set(at.replies).size, JSON.stringify(at.replies)).toBe(at.replies.length);
    expect(at.replies.length).toBeGreaterThan(0);
    expect(C.blocks(eng.getSnapshot().conv, 0).some((b) => 'label' in b && b.label === 'ask.visit')).toBe(false);
    expect(at.notes).not.toContain(strings['ask.reachedAgent']);
  });
}
