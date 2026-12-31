// The sample's "Stop everything": it names what its own lists show as working or waiting, and those lists show none of it afterwards.
import { agent, botsListRoute, fixtureWorld, type FixtureRequest } from '@core';
import { describe, expect, it } from 'vitest';
import { chatRoutes } from './data';
import { allComputersWorld, chatRules } from './fixtures.chats';

type Row = Record<string, unknown>;
const ATLAS = fixtureWorld.computers.find((c) => c.name === 'atlas')!.id;
const BOREALIS = fixtureWorld.computers.find((c) => c.name === 'borealis')!.id;

describe('Stop everything in the sample', () => {
  it('stops what the lists show, says each once, and the lists follow; the other computer runs on', async () => {
    const rules = chatRules({ world: allComputersWorld() });
    const ask = async (route: unknown, computer: string): Promise<Row> => {
      const rule = rules.find((x) => x.route === route)!;
      const req = { route, method: 'GET', path: '/', query: {}, body: null, target: { container: { id: computer } }, n: 1 } as unknown as FixtureRequest;
      const answer = typeof rule.answer === 'function' ? await (rule.answer as (r: FixtureRequest) => unknown)(req) : rule.answer;
      return (answer as { body: Row }).body;
    };
    const items = (b: Row) => b.items as Row[];
    const busy = async (computer: string) => [
      ...items(await ask(chatRoutes.sessions, computer)).filter((x) => x.state === 'running' || x.pending_gate === true),
      ...items(await ask(botsListRoute, computer)).filter((x) => x.turn_running === true || x.pending_gate),
    ].map((x) => String(x.id));

    const before = await busy(ATLAS), there = await busy(BOREALIS);
    expect(before.length).toBeGreaterThan(3);
    expect(there.length).toBeGreaterThan(0);

    const said = items(await ask(agent.stopRoutes.stop, ATLAS));
    expect(said.every((x) => x.outcome === 'stopped')).toBe(true);
    expect(said.map((x) => x.id).sort()).toEqual([...before].sort());
    expect(await busy(ATLAS)).toEqual([]);
    expect(await busy(BOREALIS)).toEqual(there);
    expect(items(await ask(agent.stopRoutes.stop, ATLAS)), 'a second press finds nothing').toEqual([]);
  });
});
