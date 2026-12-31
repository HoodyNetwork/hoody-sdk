// The VMs by the computer they run on, for the lists of computers: the VMs page's own list read, asked of each computer that can
// have any. An unanswered read shows nothing, never "none".
import { useEach, type Target } from '@core';
import { useMemo } from 'react';
import { vmsQ } from './data';
import { rowKind, type RowKind } from './logic';

export interface VmOn { name: string; kind: RowKind }

/** By the computer's id. `on`: the running computers whose KVM is on. */
export function useVmsOn(on: readonly Target[]): ReadonlyMap<string, readonly VmOn[]> {
  const reads = useEach(vmsQ, on);
  const at = reads.map((r, i) => `${on[i]?.container.id}:${r.isError ? 'x' : r.dataUpdatedAt}`).join();
  return useMemo(
    () => new Map(reads.flatMap((r, i): [string, readonly VmOn[]][] => {
      const id = on[i]?.container.id;
      return id && r.data && !r.isError ? [[id, r.data.map((v) => ({ name: v.name, kind: rowKind(v) }))]] : [];
    })),
    [at], // eslint-disable-line react-hooks/exhaustive-deps -- `at` says which answers these are
  );
}
