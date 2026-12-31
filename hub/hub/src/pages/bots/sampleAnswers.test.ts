// The sample's Bots: one whose question was decided, whose agent was answered, or that was written to waits no longer in any list.
import '@app/fixtures';
import { botsListRoute, fixtureWorld, type FixtureRequest, type FixtureRule } from '@core';
import { addFixtureAgent, forgetFixtureAgents } from '@core/fixture-seam';
import { afterEach, expect, it } from 'vitest';
import { realClock } from '../../ask/engine';
import { FakeAgent, scripts } from '../../ask/fake';
import type { BotRow, BotView, Delegate } from './data';
import fixtures from './fixtures';
import { sampleDecides, sampleHears } from './ready/sampleSeam';

const ATLAS = fixtureWorld.computers.find((c) => c.name === 'atlas')!.id;
interface Hub { view: { data: Record<string, BotView> }; bots: { data: BotRow[] }; delegates: { data: Record<string, Delegate[]> }; rules: FixtureRule[] }
const hub = () => (fixtures.states as unknown as Record<string, Hub>).wholeHub!;
const row = (id: string) => hub().bots.data.find((r) => r.id === id)!;
const onWire = async (id: string) => {
  const rule = hub().rules.find((x) => x.route === botsListRoute)!;
  const answer = await (rule.answer as (r: FixtureRequest) => unknown)({ route: botsListRoute, method: 'GET', path: '/bots', query: {}, body: null, target: { container: { id: ATLAS } }, n: 1 } as unknown as FixtureRequest);
  return (answer as { body: { items: Record<string, unknown>[] } }).body.items.find((x) => x.id === id)!;
};
afterEach(() => { forgetFixtureAgents(); });

it('an agent of a Bot, stopped in its own chat, no longer waits among the Bot\'s tasks nor in its number', async () => {
  const agent = new FakeAgent({ account: 'a', pace: 1, seed: [{ sid: 's-wait', turns: [{ text: 'deploy', script: scripts.approval }] }] }, realClock);
  addFixtureAgent(agent, ATLAS);
  const task = () => hub().delegates.data[row('chief').key]!.find((d) => d.sessionId === 's-wait')!;
  expect(task().state).toBe('waiting');
  expect(await onWire('chief')).toMatchObject({ waiting_delegates: 1 });
  await agent.stop('s-wait', 'k1');
  expect(task()).toMatchObject({ state: 'idle', waitingOn: null, asks: [] });
  expect(await onWire('chief')).toMatchObject({ waiting_delegates: 0 });
});

it('a decision on the question a Bot had from the start ends it everywhere', async () => {
  const { key } = row('chief');
  expect(row('chief').status).toBe('waiting');
  expect((await onWire('chief')).pending_gate).not.toBeNull();
  sampleDecides(key, true);
  expect(row('chief').status).not.toBe('waiting');
  expect(hub().view.data[key]!.gate).toBeNull();
  expect((await onWire('chief')).pending_gate).toBeNull();
});

it('one that had used up its turns goes on once it is written to', async () => {
  const { key } = row('ledger');
  expect(row('ledger').status).toBe('paused');
  sampleHears(key, 'Go on');
  expect(row('ledger').status).not.toBe('paused');
  expect(hub().view.data[key]).toMatchObject({ pausedAtLimit: false });
  expect(await onWire('ledger')).toMatchObject({ autonomy: { used: 1 } });
});

it('the sample with many agents follows in the same way', async () => {
  const many = () => (fixtures.states as unknown as Record<string, Hub>).manyAgents!;
  const wire = async () => {
    const rule = many().rules.find((x) => x.route === botsListRoute)!;
    const answer = await (rule.answer as (r: FixtureRequest) => unknown)({ route: botsListRoute, method: 'GET', path: '/bots', query: {}, body: null, target: { container: { id: ATLAS } }, n: 1 } as unknown as FixtureRequest);
    return (answer as { body: { items: Record<string, unknown>[] } }).body.items.find((x) => x.id === 'chief')! as { waiting_delegates: number; working_delegates: number };
  };
  const before = await wire();
  const agent = new FakeAgent({ account: 'a', pace: 1, seed: [{ sid: 's-wait', turns: [{ text: 'deploy', script: scripts.approval }] }] }, realClock);
  addFixtureAgent(agent, ATLAS);
  await agent.stop('s-wait', 'k1');
  expect(await wire()).toMatchObject({ waiting_delegates: before.waiting_delegates - 1, working_delegates: before.working_delegates - 1 });
});
