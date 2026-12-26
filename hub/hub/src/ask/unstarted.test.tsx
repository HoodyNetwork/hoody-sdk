// A message the agent took in and never began to work on (it stopped before): the turn's receipt says "interrupted", names when it was
// accepted and never when it was handed on. Then the chat says that it was not started, and never "Earlier steps may have run". Every
// doubt keeps the old sentence. The terminal's words: unstarted.term.test.tsx.
import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { Column } from './Column';
import * as C from './conv';
import capture from './daemon.test.json';
import type { AgentIO } from './data';
import { AskEngine, type Snapshot } from './engine';
import { FakeAgent, manualClock } from './fake';
import * as L from './logic';
import { blocksOf, engineSource } from './source';
import strings from './strings.en.json';

const NOT_STARTED = strings['ask.o.unstarted'], MAYBE = strings['ask.o.interrupted'];
const AT = '2026-12-12T23:10:22.055295801Z';
type Wire = Record<string, unknown>;
const receipt = (extra: Wire = {}): Wire => ({ turn_id: 'T1', state: 'interrupted', outcome: 'interrupted', source: 'input', job_id: null, accepted_at: AT, ...extra });
const frame = (type: string, data: Wire) => ({ type: 'frame' as const, name: type.slice(6), data: { seq: 1, incarnation: 'i1', turn_id: 'T1', event: { type, data } } });

/** One typed message whose turn ended with this receipt, after these frames. */
function conv(body: Wire, frames: ReturnType<typeof frame>[] = [], typed = true): C.Conv {
  let c = C.emptyConv('s1');
  if (typed) c = C.addUser(c, { id: 'u1', text: 'Check the disk', at: 1, key: 'k1', via: 'turn', state: 'sent', turnId: 'T1', commandId: null, reason: '' });
  c = C.addTurn(c, { turnId: 'T1', user: typed ? 'u1' : null, now: 1 });
  for (const f of frames) c = C.onTurn(c, f, 2);
  return C.onTurn(c, { type: 'receipt', body }, 3);
}
const line = (c: C.Conv): string => {
  const lines = blocksOf(C.blocks(c, 5)).flatMap((b) => (b.k === 'line' && b.end ? [b.text] : []));
  expect(lines).toHaveLength(1);
  return lines[0]!;
};

describe('the words of an interrupted message', () => {
  it.each<[string, Wire]>([
    ['accepted, never handed on', {}],
    ['and the agent says nothing may have happened', { effects_may_have_occurred: false }],
    ['and it does not go on with it', { continuation: 'none' }],
  ])('%s: it was not started', (_name, extra) => {
    expect(line(conv(receipt(extra)))).toBe(NOT_STARTED);
  });

  it.each<[string, Wire]>([
    ['handed on', { dispatched_at: AT }],
    ['a handing on that cannot be read', { dispatched_at: 7 }],
    ['no word of when it was accepted', { accepted_at: undefined }],
    ['an acceptance that cannot be read', { accepted_at: 'yesterday' }],
    ['something may have happened', { effects_may_have_occurred: true }],
    ['a word about effects that cannot be read', { effects_may_have_occurred: 'no' }],
    ['the agent goes on with it by itself', { continuation: 'owed' }],
    ['the agent went on with it', { continuation: 'spent', continued_by: 'T2' }],
    ['another turn went on with it', { continued_by: 'T2' }],
  ])('%s: earlier steps may have run', (_name, extra) => {
    expect(line(conv(receipt(extra)))).toBe(MAYBE);
  });

  it.each<[string, ReturnType<typeof frame>]>([
    ['a step', frame('event.tool_call', { tool_id: 'r1', name: 'bash', summary: 'df' })],
    ['text', frame('event.stream_chunk', { text: 'Let me look.' })],
  ])('%s that reached this page contradicts the receipt: earlier steps may have run', (_name, f) => {
    expect(line(conv(receipt(), [f]))).toBe(MAYBE);
  });

  it('a turn nobody typed a message for keeps the old sentence', () => {
    expect(line(conv(receipt(), [], false))).toBe(MAYBE);
  });

  it('stopped, or an end frame alone (no receipt yet), says what it said', () => {
    expect(line(conv(receipt({ state: 'cancelled', outcome: 'cancelled' })))).toBe(strings['ask.o.cancelled']);
    const ended = C.onTurn(C.addTurn(C.emptyConv('s1'), { turnId: 'T1', now: 1 }), frame('event.agent_done', { outcome: 'interrupted' }), 2);
    expect(line(ended)).toBe(MAYBE);
  });

  it('the typed text stays in the chat, and the dock\'s column says the same', () => {
    const c = conv(receipt());
    expect(C.blocks(c, 5).filter((b) => b.k === 'user').map((b) => b.msg.text)).toEqual(['Check the disk']);
    const snap = { phase: 'ready', conv: c, status: null, dormant: false, gates: [] } as unknown as Snapshot;
    render(<Column eng={{ getSnapshot: () => snap } as unknown as AskEngine} snap={snap} typing empty={null} />);
    expect(screen.getByText(NOT_STARTED)).toBeInTheDocument();
    expect(screen.getByText('Check the disk')).toBeInTheDocument();
    expect(screen.queryByText(MAYBE)).toBeNull();
  });
});

describe('through the engine', () => {
  it.each<[string, Wire, string]>([
    ['never handed on', {}, NOT_STARTED],
    ['handed on', { dispatched_at: AT, effects_may_have_occurred: true }, MAYBE],
  ])('the agent takes the message in and stops, %s', async (_name, extra, says) => {
    const account = '64f0ada00000000000000001', realm = 'f1f1f1f1f1f1f1f1f1f1f1f1';
    const clock = manualClock();
    const io: AgentIO = new FakeAgent({ account, pace: 10, realms: [realm] }, clock);
    io.turn = async () => ({ turn_id: 'turn-1', state: 'accepted', accepted_at: AT });
    io.receipt = async () => receipt({ turn_id: 'turn-1', ...extra });
    const engine = new AskEngine({ account, project: '6a0000000000000000000001', computer: 'c0a7150000000000000000a1', realm, name: 'atlas' }, io, { read: () => ({ v: 1, a: {} }), write: () => undefined }, clock);
    const source = engineSource({ current: () => engine, release: () => engine.end() }, { computer: 'atlas.tlas', realm, sid: '' }, () => ({ computer: 'atlas', realm: 'Personal' }));
    const flush = async (ms: number) => { for (let left = ms; left > 0; left -= 10) { for (let k = 0; k < 10; k++) await Promise.resolve(); clock.run(10); } };
    engine.open();
    await flush(200);
    engine.send('Check the disk');
    // No frame of the turn ever comes: the quiet stream has the session's state read, which names no turn, then the turn's receipt.
    await flush(40_000);
    const { blocks } = source.snapshot();
    expect(blocks.flatMap((b) => (b.k === 'line' && b.end ? [b.text] : []))).toEqual([says]);
    expect(blocks.flatMap((b) => (b.k === 'user' ? [b.text] : []))).toEqual(['Check the disk']);
    source.release();
  });
});

describe('what a real agent sends', () => {
  it('every recorded turn that ran names when it was handed on, the interrupted one too: that one keeps the old sentence', () => {
    const rows = Object.values(capture as unknown as Record<string, { turns?: { turns: Wire[] }; receipt?: Wire }>).flatMap((x) => [...(x.turns?.turns ?? []), ...(x.receipt ? [x.receipt] : [])]);
    expect(rows.length).toBeGreaterThan(5);
    for (const r of rows) expect(r, String(r.state)).toHaveProperty('dispatched_at');
    expect(L.isTerminalState(capture.interrupted.receipt.state)).toBe(true);
    expect(line(conv({ ...capture.interrupted.receipt, turn_id: 'T1' }))).toBe(MAYBE);
  });
});
