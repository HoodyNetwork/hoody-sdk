// One chat, one turn, one piece of its answer that never reached the page: the agent dropped it before anything kept it, so no frame, no
// replay and no later connection has it. Only the saved conversation does. The real engine over the FakeAgent, for the engine's and the
// views' tests (web and terminal).
/* eslint-disable @typescript-eslint/no-explicit-any */
import * as C from './conv';
import { AskEngine, type Slot, type StoreIO } from './engine';
import { FakeAgent, manualClock, type Beat } from './fake';
import type { AskStore } from './logic';
import { engineSource } from './source';

const ACCOUNT = '64f0ada00000000000000001';
const REALM = 'global';
const slot: Slot = { account: ACCOUNT, project: '6a0000000000000000000001', computer: 'c0a7150000000000000000a1', realm: REALM, name: 'atlas' };
const PIECES = ['The build is green. ', 'All 41 tests ', 'passed, ', 'and the new page is live.'];
export const WHOLE = PIECES.join('');
export const HOLED = [PIECES[0], PIECES[2], PIECES[3]].join('');
// The approval keeps the turn in this visit: saved history does not show decisions.
const SCRIPT: Beat[][] = [[{ k: 'confirm', tool: 'edit_file', params: { path: '/home/ada/x' } }, ...PIECES.map((x) => ({ k: 'text' as const, text: x })), { k: 'hold' }]];

function store(): StoreIO {
  let st: AskStore = { v: 1, a: {} };
  return { read: () => JSON.parse(JSON.stringify(st)), write: (_a, s) => { if (s) st = JSON.parse(JSON.stringify(s)); } };
}

/** The chat with its approval waiting. `mark`: the agent says that output is missing where it dropped the piece. `unnamed`: without the
 *  turn's id, as it does for a page that had only just joined. `save`: what its end frame says about keeping the turn. */
export async function holedChat(mark: boolean, o: { unnamed?: true; save?: 'saved' | 'failed' } = {}) {
  const clock = manualClock();
  const agent = new FakeAgent({ account: ACCOUNT, pace: 10, realms: [REALM], script: SCRIPT }, clock);
  const raw = agent as any;
  const emit = raw.emit.bind(agent);
  raw.emit = (sid: string, tid: string | undefined, type: string, data: Record<string, unknown>, gate?: unknown) => {
    if (type === 'event.agent_done' && o.save) emit(sid, tid, type, { ...data, history_save: o.save }, gate);
    else if (type !== 'event.stream_chunk' || data.text !== PIECES[1]) emit(sid, tid, type, data, gate);
    else if (mark) emit(sid, o.unnamed ? undefined : tid, 'event.replay_gap', {});
  };
  // The agent names each closed turn, and what it saved of it (nothing of one it could not save).
  const read = agent.transcript.bind(agent);
  let reads = 0;
  raw.transcript = async (sid: string) => {
    reads++;
    const b = await read(sid);
    if (o.save === 'failed') return { ...b, turns_total: 0, turns_returned: 0, turn_boundaries: [], messages: [] };
    const ids: string[] = raw.session(sid).turns.filter((x: any) => x.state !== 'dispatched').map((x: any) => x.id).reverse();
    return { ...b, turn_boundary_ids: ids, saved_turns: Object.fromEntries(ids.map((id) => [id, 1])) };
  };
  const run = async (ms: number) => {
    for (let left = ms; left > 0; left -= 10) {
      for (let i = 0; i < 10; i++) { await Promise.resolve(); clock.run(0); }
      clock.run(Math.min(10, left));
    }
    for (let i = 0; i < 20; i++) { await Promise.resolve(); clock.run(0); }
  };
  const eng = new AskEngine(slot, agent, store(), clock);
  eng.open();
  await run(50);
  eng.setAuto(false);
  await run(50);
  eng.send('Check the build');
  await run(1000);
  const conv = () => eng.getSnapshot().conv;
  const sid = conv().sid!;
  /** The turn completes; the page reads the saved conversation, as after every turn. */
  const end = async () => {
    const turn = raw.session(sid).turns[0];
    raw.endTurn(sid, turn, 'completed', turn.id, turn.flush);
    await run(3000);
  };
  /** The agent says once more that output of the running turn is missing. */
  const missed = () => emit(sid, raw.session(sid).turns[0].id, 'event.replay_gap', {});
  /** What this page draws of the turn itself: no saved turns, and none of the lines that part the thread. */
  const mine = () => C.blocks(conv(), 1).filter((b) => !b.key.startsWith('saved-') && b.k !== 'notice');
  const answer = () => mine().filter((b): b is Extract<C.Block, { k: 'reply' }> => b.k === 'reply').at(-1);
  const gapSaid = () => C.blocks(conv(), 1).some((b) => b.k === 'notice' && b.label === 'ask.missedPart');
  const source = () => engineSource({ current: () => eng, release: () => undefined }, { computer: 'atlas.00a1', realm: REALM, sid }, () => ({ computer: 'atlas', realm: 'All realms' }));
  return { agent, eng, run, conv, end, missed, mine, answer, gapSaid, source, reads: () => reads };
}
