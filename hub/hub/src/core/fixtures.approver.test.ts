// The sample world's answers for a chat's approvals, read with the Hub's own readers of the agent's answers.
import { describe, expect, it } from 'vitest';
import { approverGenerationOf, approverGrantsOf, approverRoutes as R } from './agent/approver';
import { approverFixtures } from './fixtures.approver';
import type { FixtureRequest, FixtureRule } from './transport';

const ask = async (rules: readonly FixtureRule[], route: FixtureRule['route'], sid: string) => {
  const rule = rules.find((r) => r.route === route)!;
  const req: FixtureRequest = { route, method: route.method, path: route.path.replace(':id', sid), query: {}, body: {}, target: null, n: 1 };
  return (typeof rule.answer === 'function' ? await (rule.answer as (r: FixtureRequest) => unknown)(req) : rule.answer) as { status?: number; body?: Record<string, unknown> };
};

describe('the approvals of a sample chat', () => {
  it('are this page’s to take, extend and give back; an unknown chat has none', async () => {
    const rules = approverFixtures((s) => s === 's1');
    expect((await ask(rules, R.acquire, 'nope')).status).toBe(404);
    const a = await ask(rules, R.acquire, 's1');
    expect(a.status).toBe(201);
    expect(approverGrantsOf(a.body)).toHaveLength(1);
    expect(approverGenerationOf(a.body)).toBe(1);
    expect((await ask(rules, R.renew, 's1')).body).toMatchObject({ held: true, generation: 1 });
    expect((await ask(rules, R.release, 's1')).body).toMatchObject({ held: false });
    expect(await ask(rules, R.renew, 's1')).toMatchObject({ status: 409, body: { error: 'approver_lease_invalid' } });
  });
  it('held by another window are refused as the agent refuses them', async () => {
    expect(await ask(approverFixtures(() => true, () => true), R.acquire, 's1')).toMatchObject({ status: 409, body: { error: 'approver_lease_held' } });
  });
});
