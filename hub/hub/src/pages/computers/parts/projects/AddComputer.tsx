import { useEffect, useMemo, useState } from 'react';
import { useCan, useCore } from '@core';
import { placeWait, useAllProjects, useComputers, usePlaceServers, useProjects } from '../../data';
import type { Computer, Project, Realm } from '../../types';
import { CreateDrawer } from '../CreateDrawer';
import { sharedWithMe } from '../projectPerms.logic';

/** Open the usual Get a computer form with the pressed project selected. Its opening effect picks from
 *  the supplied list once. After that first render the same picker has the realm's full, live list.
 *  Never let a missing target silently fall back to another project. */
export function AddComputer({ project, computers, counted, realms, onClose }: {
  project: Project;
  computers: Computer[] | undefined;
  /** Every computer of the account, from a list read to its end (CreateDrawer's `counted`). */
  counted: readonly Computer[] | undefined;
  realms: Realm[] | undefined;
  onClose: () => void;
}) {
  const account = useCan('account');
  const uid = useCore().account;
  const projects = useProjects();
  // While the list is not known whole, the pressed project may be further down it: it stands as it was pressed, first.
  const { rows, more } = useAllProjects(projects.data, true);
  const target = rows?.find((p) => p.id === project.id) ?? (more ? project : undefined);
  const offered = useMemo(() => (rows && target && !rows.includes(target) ? [target, ...rows] : rows), [rows, target]);
  const available = account && target && !sharedWithMe(target, uid);
  const machines = useComputers();
  const place = usePlaceServers();
  const refresh = place.refetch;
  const [opening, setOpening] = useState(true);
  const [ready, setReady] = useState(false);
  useEffect(() => {
    if (!available) onClose();
    else setOpening(false);
  }, [available, onClose]);
  // As on the Computers tab, refresh availability before suggesting a server.
  useEffect(() => {
    let live = true;
    const done = () => { if (live) setReady(true); };
    const late = setTimeout(done, placeWait.ms);
    void refresh().finally(done);
    return () => { live = false; clearTimeout(late); };
  }, [refresh]);
  if (!available) return null;
  return (
    <CreateDrawer
      isOpen
      startProject={project.id}
      projects={opening ? [target] : offered}
      projectsMore={more}
      projectsBusy={projects.isFetching}
      projectsError={projects.isError ? (projects.error ?? true) : undefined}
      onProjectsRetry={() => projects.refetch({ cancelRefetch: false })}
      servers={ready ? place.data : undefined}
      serversError={place.isError}
      serverError={place.error}
      onServersRetry={refresh}
      computers={computers}
      counted={counted}
      canCopy={account}
      realms={realms}
      onClose={onClose}
      onDone={() => { void machines.refetch(); void refresh(); }}
    />
  );
}
