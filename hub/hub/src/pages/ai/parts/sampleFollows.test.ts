// The sample's lists follow its chats: one stopped in the chat itself no longer waits or works in any list.
import { agent as agentApi, botsListRoute, fixtureWorld, type FixtureRequest } from '@core';
import { addFixtureAgent, forgetFixtureAgents } from '@core/fixture-seam';
import { afterEach, expect, it } from 'vitest';
import { realClock } from '../../../ask/engine';
import { FakeAgent, scripts } from '../../../ask/fake';
import { chatRoutes } from './data';
import { allComputersWorld, chatRules } from './fixtures.chats';

type Row = Record<string, unknown>;
const ATLAS = fixtureWorld.computers.find((c) => c.name === 'atlas')!.id;
afterEach(() => { forgetFixtureAgents(); });

it('a chat that waited and one that worked, both stopped, leave the lists, their counts and the change tokens', async () => {
  const agent = new FakeAgent({
    account: 'a', pace: 1,
    seed: [
      { sid: 's-wait', turns: [{ text: 'deploy', script: scripts.approval }] },
      { sid: 's-today', turns: [{ text: 'fix', script: [{ k: 'hold' }] }] },
    ],
  }, realClock);
  addFixtureAgent(agent, ATLAS);
  const rules = chatRules({ world: allComputersWorld() });
  const ask = async (route: unknown): Promise<Row> => {
    const rule = rules.find((x) => x.route === route)!;
    const req = { route, method: 'GET', path: '/', query: {}, body: null, target: { container: { id: ATLAS } }, n: 1 } as unknown as FixtureRequest;
    return ((await (rule.answer as (r: FixtureRequest) => unknown)(req)) as { body: Row }).body;
  };
  const row = async (route: unknown, id: string) => ((await ask(route)).items as Row[]).find((x) => (x.id ?? x.session_id) === id);
  const waits = async () => ((await ask(chatRoutes.gates)).items as Row[]).map((g) => g.session_id);
  const tokens = async () => (await ask(chatRoutes.changes)).tokens as Row;

  const before = await tokens();
  expect(await waits()).toContain('s-wait');
  expect(await row(chatRoutes.sessions, 's-today')).toMatchObject({ state: 'running' });
  expect(await row(botsListRoute, 'chief')).toMatchObject({ waiting_delegates: 1 });

  await agent.stop('s-wait', 'k1');
  await agent.stop('s-today', 'k2');

  expect(await waits()).toEqual(['c-approve']);
  expect(await row(chatRoutes.sessions, 's-today')).toMatchObject({ state: 'idle' });
  expect((await row(chatRoutes.sessions, 's-wait'))!.pending_gate).toBeUndefined();
  expect(await row(botsListRoute, 'chief')).toMatchObject({ waiting_delegates: 0 });
  const after = await tokens();
  expect(after.sessions).not.toBe(before.sessions);
  expect(after.gates).not.toBe(before.gates);

  // "Stop everything" names what works or waits now: neither of these two, and a chat written to since.
  await agent.turn('s-today', 'once more', 'k3');
  expect(await row(chatRoutes.sessions, 's-today')).toMatchObject({ state: 'running' });
  const said = ((await ask(agentApi.stopRoutes.stop)).items as Row[]).map((x) => x.id);
  expect(said).toContain('s-today');
  expect(said).not.toContain('s-wait');
  expect(await row(chatRoutes.sessions, 's-today')).toMatchObject({ state: 'idle' });
  expect(await waits()).toEqual([]);
  expect((await ask(agentApi.stopRoutes.stop)).items, 'a second press finds nothing').toEqual([]);

  // A chat that moved still takes a change and can be deleted.
  const to = async (route: unknown, path: string, body: unknown = null) => {
    const rule = rules.find((x) => x.route === route)!;
    return (await (rule.answer as (r: FixtureRequest) => unknown)({ route, method: 'POST', path, query: {}, body, target: { container: { id: ATLAS } }, n: 1 } as unknown as FixtureRequest)) as { status: number };
  };
  await to(agentApi.agentRoutes.effort, '/sessions/s-today/effort', { effort: 'high' });
  await to(agentApi.liveRoutes.model, '/sessions/s-today/model', { model: 'openai/gpt-5' });
  expect(await row(chatRoutes.sessions, 's-today')).toMatchObject({ effort: 'high', model: 'openai/gpt-5' });
  expect((await to(agentApi.sessionRoutes.delete, '/sessions/s-today')).status).toBe(200);
  expect(await row(chatRoutes.sessions, 's-today')).toBeUndefined();
});

it('Stop everything brings the number of waiting agents down, and what is deleted waits no more', async () => {
  for (const how of ['stop', 'delete']) {
    const rules = chatRules({ world: allComputersWorld() });
    const ask = async (route: unknown, path = '/') => (await (rules.find((x) => x.route === route)!.answer as (r: FixtureRequest) => unknown)({ route, method: 'GET', path, query: {}, body: null, target: { container: { id: ATLAS } }, n: 1 } as unknown as FixtureRequest)) as { body: Row };
    const chief = async () => ((await ask(botsListRoute)).body.items as Row[]).find((x) => x.id === 'chief')!;
    expect(await chief()).toMatchObject({ waiting_delegates: 1 });
    await (how === 'stop' ? ask(agentApi.stopRoutes.stop) : ask(agentApi.sessionRoutes.delete, '/sessions/s-wait'));
    expect(await chief(), how).toMatchObject({ waiting_delegates: 0 });
    expect(((await ask(chatRoutes.gates)).body.items as Row[]).some((g) => g.session_id === 's-wait'), how).toBe(false);
  }
});

it('a chat on another computer that was answered waits no more there either', async () => {
  const BOREALIS = fixtureWorld.computers.find((c) => c.name === 'borealis')!.id;
  const agent = new FakeAgent({ account: 'a', pace: 1, seed: [{ sid: 'b-restart', turns: [{ text: 'restart', script: scripts.approval }] }] }, realClock);
  addFixtureAgent(agent, BOREALIS);
  const rules = chatRules({ world: allComputersWorld() });
  const waits = async () => ((((await (rules.find((x) => x.route === chatRoutes.gates)!.answer as (r: FixtureRequest) => unknown)({ route: chatRoutes.gates, method: 'GET', path: '/', query: {}, body: null, target: { container: { id: BOREALIS } }, n: 1 } as unknown as FixtureRequest)) as { body: Row }).body.items) as Row[]).map((g) => g.session_id);
  expect(await waits()).toEqual(['b-restart']);
  await agent.stop('b-restart', 'k1');
  expect(await waits()).toEqual([]);
});
