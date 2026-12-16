// Checks terminal scrolling during a long conversation visit.
import { expect, test } from 'bun:test';
import { SessionView } from '@kit/agent/SessionView';
import { Box, FocusRoot } from '../term/prim';
import { drawTest } from '../term/prim/testing';
import type { AgentIO, StreamHandlers } from './data';
import capture from './daemon.test.json';
import { AskEngine } from './engine';
import { FakeAgent, manualClock } from './fake';
import { engineSource } from './source';

test('a long visit stays in the scroll window after saved history and a gap', async () => {
  const account = '64f0ada00000000000000001', realm = 'f1f1f1f1f1f1f1f1f1f1f1f1';
  const slot = { account, project: '6a0000000000000000000001', computer: 'c0a7150000000000000000a1', realm, name: 'atlas' };
  const clock = manualClock();
  const io: AgentIO = new FakeAgent({ account, pace: 10, realms: [realm] }, clock);
  const { first, second } = capture;
  const sid = first.state.session_id;
  let stream!: StreamHandlers;
  io.stream = (_id, _cursor, _realm, h) => {
    stream = h;
    clock.set(() => { h.open(); h.frame('replay_boundary', JSON.stringify(first.stream.at(-1)!.body)); }, 0);
    return { close() {} };
  };
  io.state = async () => first.state;
  io.replay = async () => first.replay;
  io.approval = async () => ({ mode: 'default', locked: false, yolo: false });
  io.turns = async () => second.turns;
  io.transcript = async () => first.transcript;
  const text = Array.from({ length: 100 }, (_, i) => 'Line ' + (i + 1)).join('\n');
  const engine = new AskEngine(slot, io, { read: () => ({ v: 1, a: {} }), write() {} }, clock, { sid });
  const source = engineSource({ current: () => engine, release: () => engine.end() },
    { computer: 'atlas.tlas', realm, sid }, () => ({ computer: 'atlas', realm: 'Personal' }));
  const flush = async () => {
    for (let i = 0; i < 120; i++) { await Promise.resolve(); clock.run(2); }
  };
  engine.open();
  source.watch('stream');
  await flush();
  expect(engine.getSnapshot().phase).toBe('ready');
  const events = second.stream.filter(f => 'seq' in f.body && Number(f.body.seq) > first.state.seq);
  expect(events).toHaveLength(4);
  for (const f of events) {
    const body = f.name === 'stream_chunk' ? { ...f.body, event: { type: 'event.stream_chunk',
      data: { text } } } : f.body;
    stream.frame(f.name, JSON.stringify(body));
  }
  await flush();
  // A copy appears on disk. Later the computer serves the shorter record again.
  io.transcript = async () => ({ ...second.transcript, messages: [...second.transcript.messages.slice(0, 3),
    { role: 'assistant', blocks: [{ kind: 'text', text }] }] });
  engine.checkOutcome();
  await flush();
  expect(source.snapshot().blocks.filter(b => b.k === 'reply' && b.key.startsWith('saved-') && b.text === text)).toHaveLength(1);
  io.transcript = async () => first.transcript;
  engine.checkOutcome();
  await flush();
  const snap = source.snapshot();
  expect(snap.blocks.filter(b => b.k === 'user' && b.key.startsWith('saved-'))).toHaveLength(1);
  expect(snap.blocks.some(b => b.k === 'line' && b.text === 'Updated from the computer.')).toBe(true);
  const view = { ...snap, gapTop: true };
  const t = await drawTest(<FocusRoot><Box dir="column" width={60} height={19}>
    <SessionView source={{ ...source, snapshot: () => view }} size="s" typing={false} />
  </Box></FocusRoot>, { width: 60, height: 19 });
  try {
    expect(await t.settle()).toContain('Line 100');
    for (let i = 0; i < 15; i++) t.mockInput.pressKey('\x1b[5~' as never);
    const top = await t.settle();
    expect(top).toContain('First');
    expect(top).toContain('Done successfully');
    for (let i = 0; i < 15; i++) t.mockInput.pressKey('\x1b[6~' as never);
    expect(await t.settle()).toContain('Line 100');
  } finally { t.renderer.destroy(); source.release(); }
});
