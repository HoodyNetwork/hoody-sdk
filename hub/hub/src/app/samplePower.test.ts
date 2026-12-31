import { describe, expect, it } from 'vitest';
import { answers, computerLifecycleRoute, containersRoute, reply, versionRoute, type FixtureAnswer, type FixtureRequest, type FixtureRule } from '@core';
import { SAMPLE_START_MS, samplePower } from './samplePower';

const ask = async (rules: readonly FixtureRule[], i: number, req: Partial<FixtureRequest> = {}): Promise<FixtureAnswer> => {
  const a = rules[i]!.answer;
  return typeof a === 'function' ? a(req as FixtureRequest) : a;
};

describe('samplePower', () => {
  const sample = (start: FixtureAnswer = answers.ok({ data: {} })) => {
    let at = 1_000;
    const rules = samplePower([
      reply(computerLifecycleRoute, start),
      reply(containersRoute, answers.ok({ data: { computers: [{ id: 'a', status: 'stopped' }, { id: 'b', status: 'stopped' }] } })),
      reply(versionRoute, answers.ok({ api_version: '1' })),
    ], () => at);
    const states = async () => ((await ask(rules, 1)).body as { data: { computers: { status: string }[] } }).data.computers.map((c) => c.status);
    const version = async () => (await ask(rules, 2, { target: { project: { id: 'p' }, container: { id: 'a' } } })).status ?? 200;
    return { rules, states, version, wait: (ms: number) => { at += ms; } };
  };

  it('a started computer is starting, then runs; the others stay as they are', async () => {
    const s = sample();
    expect(await s.states()).toEqual(['stopped', 'stopped']);
    await ask(s.rules, 0, { path: '/computers/a/start' });
    expect(await s.states()).toEqual(['starting', 'stopped']);
    expect(await s.version()).toBe(502);
    s.wait(SAMPLE_START_MS);
    expect(await s.states()).toEqual(['running', 'stopped']);
    expect(await s.version()).toBe(200);
  });

  it('a refused start and a later stop change nothing back to running', async () => {
    const no = sample(answers.refused(409, 'INVALID_STATE'));
    await ask(no.rules, 0, { path: '/computers/a/start' });
    expect(await no.states()).toEqual(['stopped', 'stopped']);
    const s = sample();
    await ask(s.rules, 0, { path: '/computers/a/start' });
    await ask(s.rules, 0, { path: '/computers/a/stop' });
    expect(await s.states()).toEqual(['stopped', 'stopped']);
  });
});
