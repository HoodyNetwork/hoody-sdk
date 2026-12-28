// start.pick.test.tsx: a page may name the AI of the conversation it starts (Schedules' New schedule shows it and lets the person
// change it): that AI and how hard it thinks go with the start from the page through the dock to the create, for this
// conversation only. A start that names none is made as before.
// drawn: the page's start reaches the dock through its hook, so the way from the page to the create needs one mounted
import { act, renderHook } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { chooseComputer, fixtureWorld } from '@core';
import { setAskForFixtures, startAgentConversation, useAskDock } from '@kit';
import { AskEngine, resetSignHoldsForTests, type Slot, type StartOutcome, type StoreIO } from './engine';
import { FakeAgent, manualClock, scripts, type FakeOptions } from './fake';
import type { AskStore } from './logic';

beforeEach(() => { resetSignHoldsForTests(); setAskForFixtures(true); });
afterEach(() => { renderHook(() => useAskDock()).result.current.takeDraft(); setAskForFixtures(false); });

const REALM = 'f1f1f1f1f1f1f1f1f1f1f1f1';
const slot: Slot = { account: '64f0ada00000000000000001', project: '6a0000000000000000000001', computer: 'c0a7150000000000000000a1', realm: REALM, name: 'atlas' };

/** An agent that takes no level with a new conversation. */
const NO_LEVEL = ['turn_idempotency', 'session_state', 'gate_envelope', 'computer_binding', 'approval_policy', 'decline_gate_id'];
async function engine(caps?: string[]) {
  let st: AskStore = { v: 1, a: {} };
  const store: StoreIO = { read: () => JSON.parse(JSON.stringify(st)) as AskStore, write: (_a, s) => { if (s) st = JSON.parse(JSON.stringify(s)) as AskStore; } };
  const clock = manualClock();
  const agent = new FakeAgent({ account: slot.account, pace: 10, realms: [REALM], script: [scripts.dashboard, scripts.dashboard], ...(caps ? { caps } : {}) } satisfies FakeOptions, clock);
  const eng = new AskEngine(slot, agent, store, clock);
  const flush = async (ms = 2000) => {
    for (let left = ms; left >= 0; left -= 10) { clock.run(10); for (let i = 0; i < 20; i++) { await Promise.resolve(); clock.run(0); } }
  };
  eng.open();
  await flush(100);
  const creates = () => agent.log.filter((x) => x[0] === 'create').map((x) => (x[1] as unknown[])[0] as Record<string, unknown>);
  return { eng, flush, creates };
}
async function started(pick?: { spec: string; level: string }, caps?: string[]) {
  const e = await engine(caps);
  const told: StartOutcome[] = [];
  e.eng.queueStart('Check my backups', (o) => told.push(o), undefined, undefined, pick);
  await e.flush();
  expect(told).toEqual(['sent']);
  return { ...e, body: e.creates().at(-1)! };
}

describe('a start with its own AI', () => {
  it('is made on that AI, with that level', async () => {
    expect((await started({ spec: 'openai/gpt-5', level: 'high' })).body).toMatchObject({ model: 'openai/gpt-5', effort: 'high' });
  });
  it('on a plan runs that plan\'s own agent', async () => {
    const { body } = await started({ spec: 'claude-code/claude-opus-5-6', level: '' });
    expect(body).toMatchObject({ delegated_agent: 'claude' });
    expect(body).not.toHaveProperty('effort');
  });
  it('says no level to an agent that would drop it', async () => {
    expect((await started({ spec: 'openai/gpt-5', level: 'high' }, NO_LEVEL)).body).not.toHaveProperty('effort');
  });
  it('is for this conversation only: the next start without one is made as before', async () => {
    const t = await started({ spec: 'openai/gpt-5', level: 'high' });
    t.eng.queueStart('Hello', () => undefined);
    await t.flush();
    expect(t.creates()).toHaveLength(2);
    expect(t.creates()[1]).not.toHaveProperty('model');
  });
});

it('the page\'s choice reaches the panel with the start', async () => {
  act(() => { chooseComputer(fixtureWorld.computers[0]!); });
  act(() => { startAgentConversation({ text: 'Check my backups', source: 'Schedules', model: 'openai/gpt-5', level: 'low' }); });
  expect(renderHook(() => useAskDock()).result.current.draft).toMatchObject({ start: true, text: 'Check my backups', model: 'openai/gpt-5', level: 'low' });
});
