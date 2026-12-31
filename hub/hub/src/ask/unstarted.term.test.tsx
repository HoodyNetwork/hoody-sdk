// The terminal Hub's words under a message whose work never began (the turn's receipt: interrupted, accepted, never handed on), drawn
// by the chat's own view. The rules and the web: unstarted.test.tsx.
import { afterAll, beforeAll, expect, test } from 'bun:test';
import { SessionView } from '@kit/agent/SessionView';
import { installShared, SHARED_NAMES } from '../core/session';
import { Box, FocusRoot } from '../term/prim';
import { drawTest } from '../term/prim/testing';
import type { AgentIO } from './data';
import { AskEngine } from './engine';
import { FakeAgent, manualClock } from './fake';
import { engineSource } from './source';
import strings from './strings.en.json';

const AT = '2026-12-12T23:10:22Z';

// Core reads who is signed in from the stored session: here nobody.
beforeAll(() => installShared(Object.fromEntries([...SHARED_NAMES, 'readAccessToken'].map((n) => [n, () => null])) as unknown as Parameters<typeof installShared>[0]));
afterAll(() => installShared(null));

test.each([
  ['never handed on', {}, strings['ask.o.unstarted'], strings['ask.o.interrupted']],
  ['handed on', { dispatched_at: AT, effects_may_have_occurred: true }, strings['ask.o.interrupted'], strings['ask.o.unstarted']],
] as const)('%s', async (_name, extra, says, never) => {
  const account = '64f0ada00000000000000001', realm = 'f1f1f1f1f1f1f1f1f1f1f1f1';
  const slot = { account, project: '6a0000000000000000000001', computer: 'c0a7150000000000000000a1', realm, name: 'atlas' };
  const clock = manualClock();
  const agent = new FakeAgent({ account, pace: 10, realms: [realm] }, clock);
  const io: AgentIO = agent;
  // The agent takes the message in and stops: no frame of the turn ever comes, and its receipt says how it ended.
  io.turn = async () => ({ turn_id: 'turn-1', state: 'accepted', accepted_at: AT });
  io.receipt = async () => ({ turn_id: 'turn-1', state: 'interrupted', outcome: 'interrupted', accepted_at: AT, ...extra });
  const engine = new AskEngine(slot, io, { read: () => ({ v: 1, a: {} }), write() {} }, clock);
  const source = engineSource({ current: () => engine, release: () => engine.end() }, { computer: 'atlas.tlas', realm, sid: '' }, () => ({ computer: 'atlas', realm: 'Personal' }));
  const flush = async (ms: number) => { for (let left = ms; left > 0; left -= 10) { for (let k = 0; k < 10; k++) await Promise.resolve(); clock.run(10); } };
  engine.open();
  await flush(200);
  engine.send('Check the disk');
  await flush(40_000);
  const view = source.snapshot();
  const t = await drawTest(<FocusRoot><Box dir="column" width={70} height={30}>
    <SessionView source={{ ...source, snapshot: () => view }} size="s" typing={false} />
  </Box></FocusRoot>, { width: 70, height: 30 });
  try {
    const f = await t.settle();
    expect(f).toContain(says);
    expect(f).not.toContain(never);
    expect(f).toContain('Check the disk');
  } finally { t.renderer.destroy(); source.release(); }
});
