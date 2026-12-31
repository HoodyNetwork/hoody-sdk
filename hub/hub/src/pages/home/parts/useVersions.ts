// The computers a new version waits for, for Needs you: every running one of the shown realm, not only the one in use.
import { restartView, routingNode, subscribeRestart, useCan, useComputersAll, useNewVersions } from '@core';
import { useMemo, useRef, useSyncExternalStore } from 'react';
import { inRealm, toRows } from '../data';
import type { NewVersion } from '../logic';
import { useLater } from './useLater';

/** A restart that was pressed keeps its line until it is done, also after Later: how far it is, and the way out when it waits, was
 *  refused or did not come back. */
const GOES_ON: ReadonlySet<string> = new Set(['working', 'slow', 'notSent', 'refused']);

/** Read after the first look, and what is known already is not asked for again (core/newVersion.ts). None without the right to restart:
 *  there is nothing such a person could do about it. The same list as long as it says the same. */
export function useVersions(realm: string): readonly NewVersion[] {
  const may = useCan('computers.actions.restart');
  const on = useLater(true) && may;
  const all = useComputersAll({ enabled: on });
  // A list that is still being read would ask server after server twice.
  const wire = on && all.rows && (!all.more || all.paused) ? all.rows : undefined;
  const list = useMemo(() => {
    if (!wire) return undefined;
    const raw = new Map<unknown, { server_name?: unknown; server_expired?: unknown }>(wire.map((c) => [c.id, c]));
    return inRealm(toRows(wire), realm).map((r) => ({
      id: r.id, name: r.name, handle: r.handle, project_id: r.projectId, status: String(r.status ?? ''), server_expired: raw.get(r.id)?.server_expired === true,
      target: { project: { id: r.projectId }, container: { id: r.id, server_name: routingNode(raw.get(r.id)) } },
    }));
  }, [wire, realm]);
  const facts = useNewVersions(list);
  const offered = useRef(new Map<string, NewVersion['fact']>());
  const going = () => (list ?? []).filter((c) => offered.current.has(c.id) && GOES_ON.has(restartView(c.id).at)).map((c) => c.id).join();
  const goes = useSyncExternalStore(subscribeRestart, going, going).split(',');
  const waits = (list ?? []).flatMap((c): NewVersion[] => {
    const fact = facts.get(c.id);
    const ready = fact?.programs?.ready === true;
    if (ready) offered.current.set(c.id, fact);
    const kept = ready && !fact.later ? fact : goes.includes(c.id) ? offered.current.get(c.id) : undefined;
    return kept ? [{ id: c.id, name: c.name, handle: c.handle, target: c.target, fact: kept }] : [];
  });
  const same = useRef<{ key: string; waits: readonly NewVersion[] }>({ key: '[]', waits: [] });
  const key = JSON.stringify(waits);
  if (same.current.key !== key) same.current = { key, waits };
  return same.current.waits;
}
