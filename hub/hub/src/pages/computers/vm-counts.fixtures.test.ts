// The whole-Hub sample: "Running or paused VMs" and "VM CPUs in use" count the VMs the same computer lists.
import { beforeAll, expect, it } from 'vitest';
import { fixtureWorld as W, type FixtureRequest, type FixtureRule } from '@core';
import { loadCoreRules, loadFixtures } from '@app/fixtures';
import { FX } from '../vms/fixtures';
import { routes } from '../vms/routes';

const ids = ['computers', 'vms'];
let rules: FixtureRule[] = [];
beforeAll(async () => {
  await Promise.all(ids.map((id) => loadFixtures(id)));
  rules = await loadCoreRules(ids, 'world'); // the state the joined sample starts in, where the Computers page answers first
}, 120_000);

async function ask(route: unknown, name: string): Promise<unknown> {
  const container = W.computers.find((c) => c.name === name)!;
  const req = { path: '', target: { container } } as unknown as FixtureRequest;
  const rule = rules.find((r) => (r.route as unknown) === route && (!r.when || r.when(req)))!;
  const a = typeof rule.answer === 'function' ? await rule.answer(req) : rule.answer;
  return a.body;
}

it.each([['atlas', 2, 1], ['granite', 1, 1], ['harbor', 0, 0]] as const)('%s: %i listed, %i in use', async (name, listed, on) => {
  const list = (await ask(routes.vms, name)) as { state: string }[];
  const caps = (await ask(routes.caps, name)) as { misc: { kvm_vm: { used: number }; kvm_vcpu: { used: number } }; memory: { admitted: unknown[] } };
  expect(list).toHaveLength(listed);
  expect(caps.misc.kvm_vm.used).toBe(on);
  expect(caps.misc.kvm_vcpu.used).toBe(on * 2);
  expect(caps.memory.admitted).toHaveLength(on);
});

it('a state of the VMs page itself keeps its own answer', async () => {
  rules = await loadCoreRules(ids, 'unidentified-run');
  const caps = (await ask(routes.caps, 'atlas')) as { memory: { admitted: { unidentified_run?: string }[] } };
  expect(caps.memory.admitted.some((a) => a.unidentified_run)).toBe(true);
});

it('the sample size is the one web-1 shows on its own page', () => {
  expect(FX.VMS.detail('web-1')?.spec).toMatchObject({ vcpus: 2, memory_mib: 2048 });
});
