// The terminal chat view keeps what a person has written on a waiting question and not sent, as the web's (SessionView.gatewords.test.tsx):
// it is there again when the same chat is drawn again, and never on another chat's question.
import { afterEach, expect, test } from 'bun:test';
import { drawTest, type TestTerm } from '../../term/prim/testing';
import { Box, FocusRoot } from '../../term/prim';
import type { CapFacts } from './capability';
import { withGateArm } from './gateArm';
import { SessionView } from './SessionView';
import type { ActiveSource, ConvSnapshot, GateEntry } from './source';

const facts: CapFacts = {
  mode: 'active', backend: 'native', reach: 'ok', state: 'running', daemonPaused: false, approval: 'default', firstTurnStarted: true,
  turn: true, gate: 'question', gateBlocked: false, decisionPending: false, queued: false, children: false, shells: false, unsettledSends: 0,
  prereq: { journal: true, recovery: true, attachment: true, approver: 'notNeeded' },
};
const question = {
  key: 'g1', ref: { id: 'g1', generation: 1 }, gate: { kind: 'question', risk: '', question: 'Which port should the site use?', options: [] },
  helper: false, addressing: false, held: null, decision: null,
} as unknown as GateEntry;
const snap: ConvSnapshot = { facts, title: 'Site', gates: [question], blocks: [{ k: 'user', key: 'u1', text: 'Put the site online', at: 1 }], turnConfirmed: true };
const done = async () => ({ k: 'done' as const });
const chat = (sid: string): ActiveSource => ({
  kind: 'session', ref: { computer: 'atlas.1234', realm: 'global', sid }, snapshot: () => snap, subscribe: () => () => undefined, watch: () => undefined,
  can: () => ({ ok: true }), send: done, stop: done, decide: done, answer: done, check: done, dismissDecision: () => undefined, canDismiss: () => false,
}) as unknown as ActiveSource;

let t: TestTerm | null = null;
let restore: (() => void) | null = null;
afterEach(() => { t?.renderer.destroy(); t = null; restore?.(); restore = null; });
const draw = async (sid: string): Promise<string> => {
  t?.renderer.destroy();
  restore ??= withGateArm(0);
  t = await drawTest(<FocusRoot><Box dir="column" width={80} height={24}><SessionView source={chat(sid)} size="l" /></Box></FocusRoot>, { width: 80, height: 24 });
  return await t.settle();
};

test('an answer not sent is there again when the chat is drawn again, and not in another chat', async () => {
  await draw('s1');
  await t!.mockInput.typeText('8080, behind the proxy');
  expect(await t!.settle()).toContain('8080, behind the proxy');
  expect(await draw('s2')).not.toContain('8080, behind the proxy');
  expect(await draw('s1')).toContain('8080, behind the proxy');
});
