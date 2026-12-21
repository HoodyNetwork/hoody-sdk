// A recovery read (Check) after the page lost its stream: the replay's coverage is decided against where the page stood before the
// recovery, before any replayed event is applied. A cancelled turn whose refusal error the agent's ring has since dropped (other
// traffic evicted it, the cancelled end it kept) is then unchecked: its last response is withheld, never Copy, /copy or export.
/* eslint-disable @typescript-eslint/no-explicit-any */
import { describe, expect, it } from 'vitest';
import { AskEngine, type Slot, type StoreIO } from './engine';
import { FakeAgent, manualClock, type Beat } from './fake';
import * as C from './conv';
import type { AskStore } from './logic';
import type { StreamHandlers } from './data';

const ACCOUNT = '64f0ada00000000000000001';
const REALM = 'global';
const slot: Slot = { account: ACCOUNT, project: '6a0000000000000000000001', computer: 'c0a7150000000000000000a1', realm: REALM, name: 'atlas' };
const SCRIPT: Beat[][] = [[{ k: 'text', text: 'VERDICT ' }, { k: 'hold' }]];

function store(): StoreIO {
  let st: AskStore = { v: 1, a: {} };
  return { read: () => JSON.parse(JSON.stringify(st)), write: (_a, s) => { if (s) st = JSON.parse(JSON.stringify(s)); } };
}

async function setup() {
  const clock = manualClock();
  // (the agent's ring keeps its last four frames: anything older is gone from a replay)
  const agent = new FakeAgent({ account: ACCOUNT, pace: 10, realms: [REALM], script: SCRIPT, ringMax: 4 }, clock);
  const mute = { on: false };
  /** The open stream's handlers: a test sends the gateway's own frames (lagged) through them. */
  const open: { h: StreamHandlers | null } = { h: null };
  const real = agent.stream.bind(agent);
  (agent as any).stream = (id: string, cursor: any, realm: string, h: StreamHandlers) => {
    open.h = h;
    return real(id, cursor, realm, { ...h, frame: (name: string, raw: string) => { if (!mute.on) h.frame(name, raw); } });
  };
  const run = async (ms: number) => {
    for (let left = ms; left > 0; left -= 10) {
      for (let i = 0; i < 10; i++) { await Promise.resolve(); clock.run(0); }
      clock.run(Math.min(10, left));
    }
    for (let i = 0; i < 20; i++) { await Promise.resolve(); clock.run(0); }
  };
  const eng = new AskEngine(slot, agent, store(), clock, {});
  eng.open();
  await run(50);
  eng.setAuto(false);
  await run(50);
  eng.send('Check the config');
  await run(2000);
  return { agent, eng, run, mute, open };
}

describe('a recovery whose replay holds an event the page missed before frames it did see', () => {
  it("a filtered response's retry, missed, then read back by Check after a later answer arrived: the filtered text goes", async () => {
    const t = await setup();
    const conv = () => t.eng.getSnapshot().conv;
    const sid = conv().sid!, tid = C.current(conv())!.s.turnId!;
    const emit = (type: string, data: Record<string, unknown>) => (t.agent as any).emit(sid, tid, type, data);
    const flush = { input_tokens: 10, output_tokens: 5, cache_read_tokens: 0, cache_creation_tokens: 0 };
    // ('VERDICT ' streamed as the first response: the provider filtered it)
    emit('event.stream_done', flush);
    // (the page lags behind: the retry never reaches it, the gateway says so with a lagged frame, then the next answer streams live)
    t.mute.on = true;
    emit('event.retry', { attempt: 1, max_retries: 1, wait_secs: 0, reason: 'The provider filtered the response; sending the request once more.' });
    t.mute.on = false;
    t.open.h!.frame('lagged', JSON.stringify({ code: 'replay_gap' }));
    emit('event.stream_chunk', { text: 'The real answer.' });
    await t.run(200);
    t.eng.checkNow();
    await t.run(1000);
    emit('event.stream_done', flush);
    const s = (t.agent as any).session(sid), turn = s.turns.find((x: any) => x.id === tid);
    turn.state = 'completed'; s.running = null; s.holding = null;
    emit('event.agent_done', { outcome: 'completed' });
    await t.run(2000);
    const c = conv();
    const finished = C.blocks(c, 1).filter((b): b is Extract<C.Block, { k: 'reply' }> => b.k === 'reply' && !b.key.startsWith('saved-') && !b.streaming && !b.unfinished);
    expect(finished.map((b) => b.text).join(' ')).not.toContain('VERDICT');
    expect(C.current(c)!.s.segs.join('')).toContain('The real answer.');
  });
});

describe('a recovery after a lost stream, whose replay no longer holds the refusal', () => {
  it('the cancelled turn is unchecked: the verdict is withheld, not a finished answer', async () => {
    const t = await setup();
    const conv = () => t.eng.getSnapshot().conv;
    const sid = conv().sid!, tid = C.current(conv())!.s.turnId!;
    expect(conv().turns.at(-1)!.s.segs.join('')).toContain('VERDICT');
    // The page stops hearing the stream; the agent flushes the verdict, refuses it, then other traffic pushes the refusal out of its
    // ring before the stop ends the turn cancelled.
    t.mute.on = true;
    (t.agent as any).emit(sid, tid, 'event.stream_done', {});
    (t.agent as any).emit(sid, tid, 'event.error', { code: 'refusal' });
    for (let i = 0; i < 6; i++) (t.agent as any).emit(sid, undefined, 'event.usage_update', { n: i });
    t.eng.stop();
    await t.run(500);
    t.mute.on = false;
    t.eng.checkNow();
    await t.run(2000);
    const c = conv();
    expect(C.current(c)!.s.terminal?.state ?? C.current(c)!.s.done?.outcome).toBe('cancelled');
    // (this visit's turn: the fake agent's saved transcript keeps the verdict, which the agent's own never does)
    const finished = C.blocks(c, 1).filter((b): b is Extract<C.Block, { k: 'reply' }> => b.k === 'reply' && !b.key.startsWith('saved-') && !b.streaming && !b.unfinished);
    expect(finished.map((b) => b.text).join(' ')).not.toContain('VERDICT');
    expect(C.blocks(c, 1).some((b) => b.k === 'notice' && b.label === 'ask.uncheckedWithheld')).toBe(true);
  });
});
