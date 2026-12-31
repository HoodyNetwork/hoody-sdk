// The terminal Hub's words when a message is refused because the turn in its way waits for the person (409 turn_in_flight with
// details.pending_gate), drawn by the chat's own view. The rules and the web: busyWaits.test.tsx.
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

const GATE = { type: 'question', question: 'Which port?', options: ['80', '443'], question_id: 3 };

// Core reads who is signed in from the stored session: here nobody.
beforeAll(() => installShared(Object.fromEntries([...SHARED_NAMES, 'readAccessToken'].map((n) => [n, () => null])) as unknown as Parameters<typeof installShared>[0]));
afterAll(() => installShared(null));

test.each([
  ['the refusal names the question', { details: { pending_gate: GATE } }, strings['ask.busyWaits'], strings['ask.busy']],
  ['an older agent', {}, strings['ask.busy'], strings['ask.busyWaits']],
] as const)('%s', async (_name, extra, says, never) => {
  const account = '64f0ada00000000000000001', realm = 'f1f1f1f1f1f1f1f1f1f1f1f1';
  const slot = { account, project: '6a0000000000000000000001', computer: 'c0a7150000000000000000a1', realm, name: 'atlas' };
  const clock = manualClock();
  const io: AgentIO = new FakeAgent({ account, pace: 10, realms: [realm] }, clock);
  io.turn = () => Promise.reject({ status: 409, code: 'turn_in_flight', ...extra });
  const engine = new AskEngine(slot, io, { read: () => ({ v: 1, a: {} }), write() {} }, clock);
  const source = engineSource({ current: () => engine, release: () => engine.end() }, { computer: 'atlas.tlas', realm, sid: '' }, () => ({ computer: 'atlas', realm: 'Personal' }));
  const flush = async () => { for (let i = 0; i < 60; i++) { await Promise.resolve(); clock.run(2); } };
  engine.open();
  await flush();
  engine.send('and the ports?');
  await flush();
  const view = source.snapshot();
  const t = await drawTest(<FocusRoot><Box dir="column" width={70} height={30}>
    <SessionView source={{ ...source, snapshot: () => view }} size="s" typing={false} />
  </Box></FocusRoot>, { width: 70, height: 30 });
  try {
    const f = await t.settle();
    expect(f).toContain(says);
    expect(f).not.toContain(never);
    expect(f).toContain('and the ports?');
  } finally { t.renderer.destroy(); source.release(); }
});
