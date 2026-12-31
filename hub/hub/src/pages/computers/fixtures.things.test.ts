// The sample's other computers: a chat stopped in its own page no longer waits in the lists the Computers page answers for.
import '@app/fixtures';
import { chatListRoutes, fixtureWorld, type FixtureRequest } from '@core';
import { addFixtureAgent, forgetFixtureAgents } from '@core/fixture-seam';
import { afterEach, expect, it } from 'vitest';
import { realClock } from '../../ask/engine';
import { FakeAgent, scripts } from '../../ask/fake';
import { thingRules } from './fixtures.things';

const BOREALIS = fixtureWorld.computers.find((c) => c.name === 'borealis')!.id;
afterEach(() => { forgetFixtureAgents(); });

it('a chat that waited on another computer waits no more once it was stopped there', async () => {
  const read = async (route: unknown) => {
    const rule = thingRules().find((x) => x.route === route)!;
    const answer = await (rule.answer as (r: FixtureRequest) => unknown)({ route, method: 'GET', path: '/', query: {}, body: null, target: { container: { id: BOREALIS } }, n: 1 } as unknown as FixtureRequest);
    return (answer as { body: { items: Record<string, unknown>[] } }).body.items;
  };
  expect((await read(chatListRoutes.gates)).map((g) => g.session_id)).toEqual(['b-restart']);
  const agent = new FakeAgent({ account: 'a', pace: 1, seed: [{ sid: 'b-restart', turns: [{ text: 'restart', script: scripts.approval }] }] }, realClock);
  addFixtureAgent(agent, BOREALIS);
  expect((await read(chatListRoutes.gates)).length, 'nothing happened in it yet').toBe(1);
  await agent.stop('b-restart', 'k1');
  expect(await read(chatListRoutes.gates)).toEqual([]);
  const rows = await read(chatListRoutes.sessions);
  expect(rows.find((x) => x.id === 'b-restart')!.pending_gate).toBeUndefined();
  expect(rows.find((x) => x.id === 'b-banner')).toMatchObject({ state: 'running' });
});
