// The VMs of one computer for the left menu, under the computer they run on. Read once when that computer is opened there.
import type { ReactNode } from 'react';
import type { Target } from '@core';
import { useCopyEntry, useGo, useStrings, type IconName, type MenuEntry } from '@kit';
import { vmCopies } from './copies';
import { vmsQ } from './data';
import { links } from './links';
import type { VmState } from './logic';
import strings from './strings.en.json';

export interface MenuVm { name: string; href: string; state: 'running' | 'stopped' | 'paused' | 'failed' | 'soon' | 'unsure'; menu: MenuEntry[] }
const STATE = { Running: 'running', Stopped: 'stopped', Paused: 'paused', Failed: 'failed', Orphaned: 'failed', Creating: 'soon', Starting: 'soon', Stopping: 'soon' } as const satisfies Record<VmState, MenuVm['state']>;
/** The parts of a VM's page. Starting and stopping stand there: they need the VM's own read, which the menu does not make. */
const PLACES = [['screen', 'computer'], ['ports', 'globe'], ['snapshots', 'clock'], ['logs', 'hoody-logs'], ['settings', 'settings']] as const satisfies readonly (readonly [string, IconName])[];

/** `draw` gets null until the VM program has answered: then nothing is said about VMs, and nothing is offered. `choose`: makes the
 *  computer they run on the one in use, which the VMs page is about. */
export function VmsOf({ target, choose, draw }: { target: Target; choose: () => void; draw: (vms: readonly MenuVm[] | null) => ReactNode }) {
  const t = useStrings(strings);
  const copyEntry = useCopyEntry();
  const go = useGo();
  const q = vmsQ.use(target);
  const menuOf = (name: string, vmId: string | null, runs: boolean): MenuEntry[] => [
    ...PLACES.filter(([tab]) => runs || tab !== 'screen')
      .map(([tab, icon]) => ({ id: tab, label: t(`tab.${tab}`), icon, onAction: () => { choose(); go(`${links.item(name)}?tab=${tab}`); } })),
    ...copyEntry(vmCopies({ name, vmId }, target.container.id)),
  ];
  return <>{draw(q.data && !q.isError ? q.data.map((v) => {
    const state = v.phase === 'creating' ? 'soon' : v.state === null ? 'unsure' : STATE[v.state];
    return { name: v.name, href: links.item(v.name), state, menu: v.phase === 'creating' ? [] : menuOf(v.name, v.vmId, state === 'running' || state === 'paused') };
  }) : null)}</>;
}
