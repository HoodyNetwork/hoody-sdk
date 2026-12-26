// notUsed.term: an answer the agent did not take because its question was already answered. As on the web: one line says so, what
// the person typed stays in its box under it until they close it, and nothing sends it again.
import { afterEach, expect, test } from 'bun:test';
import { drawTest, type TestTerm } from '../../term/prim/testing';
import { Box, FocusRoot } from '../../term/prim';
import { can, type Action, type CapFacts } from './capability';
import type { ActiveSource, Answer, ConvSnapshot, GateRef, SendOutcome } from './source';
import type { GateView } from './GateCard';
import { withGateArm } from './gateArm';
import { SessionView } from './SessionView';
import strings from './Conversation.strings.en.json';
import kitStrings from '../strings.en.json';

const FACTS: CapFacts = {
  mode: 'active', backend: 'native', reach: 'ok', state: 'running', daemonPaused: false, approval: 'default', firstTurnStarted: true,
  turn: true, gate: 'question', gateBlocked: false, decisionPending: false, queued: false, children: false, shells: false, unsettledSends: 0,
  prereq: { journal: true, recovery: true, attachment: true, approver: 'notNeeded' },
};
const PORT = 'Which port?';
// The line fits the 120 columns; counted by its first words, which no wrap can part.
const SAID = strings['agent.d.notUsed'].slice(0, 24);

function chat(gate: GateView): { source: ActiveSource; got: Answer[] } {
  let snap: ConvSnapshot = {
    facts: FACTS, title: 'Chat', blocks: [{ k: 'user', key: 'u1', text: 'Set it up', at: 1 }],
    gates: [{ key: 'g1', ref: { id: 'g1', generation: 1 }, gate, helper: false, addressing: false, held: null, decision: null }],
  };
  const subs = new Set<() => void>();
  const got: Answer[] = [];
  const answer = async (_g: GateRef, a: Answer): Promise<SendOutcome> => {
    got.push(a);
    snap = { ...snap, gates: [], facts: { ...FACTS, gate: 'none' }, blocks: [...snap.blocks, { k: 'decided', key: 'd1', d: { kind: 'notUsed', tool: '', text: PORT } }] };
    subs.forEach((f) => { f(); });
    return { k: 'refused', code: 'decided_elsewhere' };
  };
  const source = {
    kind: 'session', ref: { computer: 'atlas.1234', realm: 'global', sid: 's1' }, snapshot: () => snap,
    subscribe: (f: () => void) => { subs.add(f); return () => { subs.delete(f); }; },
    watch: () => undefined, can: (a: Action) => can(a, snap.facts), send: async () => ({ k: 'done' as const }), stop: () => undefined, decide: async () => undefined, answer,
    check: async () => ({ k: 'done' as const }), dismissDecision: () => undefined, canDismiss: () => false,
  } as unknown as ActiveSource;
  return { source, got };
}

let restore: (() => void) | null = null;
let t: TestTerm | null = null;
afterEach(() => { t?.renderer.destroy(); t = null; restore?.(); restore = null; });
const draw = async (source: ActiveSource): Promise<TestTerm> => {
  restore = withGateArm(0);
  t = await drawTest(<FocusRoot><Box dir="column" width={120} height={30}><SessionView source={source} size="l" /></Box></FocusRoot>, { width: 120, height: 30 });
  return t;
};
const times = (f: string, x: string) => f.split(x).length - 1;

test('typed words stay in their box with the line that says why, until Close; nothing is sent again', async () => {
  const c = chat({ kind: 'question', risk: '', question: PORT, options: [] });
  const term = await draw(c.source);
  await term.settle();
  await term.mockInput.typeText('9090 behind the proxy');
  await term.settle();
  term.mockInput.pressTab();
  await term.settle();
  term.mockInput.pressEnter();
  let f = await term.settle();
  expect(c.got).toEqual(['9090 behind the proxy']);
  expect(f).toContain('9090 behind the proxy');
  expect(times(f, SAID)).toBe(1);
  expect(f).not.toContain(strings['agent.sendAnswer']);
  expect(f).toContain(kitStrings['action.close']);
  // Close: the card folds to the conversation's own line.
  for (let i = 0; i < 6 && f.includes('9090 behind the proxy'); i++) {
    term.mockInput.pressTab();
    await term.settle();
    term.mockInput.pressEnter();
    f = await term.settle();
  }
  expect(f).not.toContain('9090 behind the proxy');
  expect(times(f, SAID)).toBe(1);
  expect(c.got).toHaveLength(1);
});

test('an answer picked from the list is not typed: the line alone', async () => {
  const c = chat({ kind: 'question', risk: '', question: PORT, options: ['8080', '3000'] });
  const term = await draw(c.source);
  await term.settle();
  term.mockInput.pressTab();
  await term.settle();
  term.mockInput.pressKey(' ');
  await term.settle();
  term.mockInput.pressTab();
  await term.settle();
  term.mockInput.pressEnter();
  const f = await term.settle();
  expect(c.got).toEqual(['8080']);
  expect(times(f, SAID)).toBe(1);
  expect(f).not.toContain(kitStrings['action.close']);
});

test('the words typed for a choice stay as well', async () => {
  const c = chat({ kind: 'question', risk: '', question: PORT, options: [], choices: [{ title: 'Accept', description: 'Start', input: false }, { title: 'Modify', description: 'Say what to change', input: true }] });
  const term = await draw(c.source);
  await term.settle();
  term.mockInput.pressTab();
  await term.settle();
  term.mockInput.pressArrow('down');
  await term.settle();
  term.mockInput.pressTab();
  await term.settle();
  await term.mockInput.typeText('Use Postgres');
  await term.settle();
  term.mockInput.pressTab();
  await term.settle();
  term.mockInput.pressEnter();
  const f = await term.settle();
  expect(c.got).toEqual([{ choice: 'Modify', text: 'Use Postgres' }]);
  expect(f).toContain('Use Postgres');
  expect(times(f, SAID)).toBe(1);
});
