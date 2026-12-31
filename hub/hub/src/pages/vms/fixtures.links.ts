// Fixture-only entry of the VMs page: the KVM change's route, for the fake answers of the computers page's tests of
// its Features section (hub/page-boundaries allows this file only from a page's fixtures.ts and test/spec files).
import { routes } from './routes';

export const kvmSetRoute = routes.kvmSet;
/** The VMs of a computer, as its lists of computers show them. */
export const vmListRoute = routes.vms;
/** What a computer has in use for its VMs, answered from the same rows as its list: one count per running or paused VM,
 *  each of the sample size (2 GiB plus its 256 MiB, 2 CPUs). */
export const vmCapsRoute = routes.caps;
export async function vmCapsOf(rows: readonly { name: string; state: string }[]): Promise<Record<string, unknown>> {
  const { ready } = (await import('./fixtures')).CAPS;
  const on = rows.filter((v) => v.state === 'Running' || v.state === 'Paused');
  return {
    ...ready,
    memory: { ...ready.memory, admitted: on.map((v) => ({ name: v.name, admitted_bytes: 2304 * 1024 ** 2 })) },
    misc: { ...ready.misc, kvm_vm: { ...ready.misc.kvm_vm, used: on.length }, kvm_vcpu: { ...ready.misc.kvm_vcpu, used: 2 * on.length } },
  };
}
