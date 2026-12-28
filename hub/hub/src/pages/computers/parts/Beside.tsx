// Get a computer and New project over a form of another page (beside.ts). They are the page's own forms with the page's own reads,
// so neither knows less than the one on the Computers page.
import { refreshComputerLists, useCan, useCore } from '@core';
import { useEffect, useState } from 'react';
import { placeWait, useAllProjects, useComputers, useEveryComputer, usePlaceServers, useProjects, useRealms, useShownRealm } from '../data';
import { CreateDrawer } from './CreateDrawer';
import { ProjectDrawer } from './ProjectDrawers';

export function NewComputer({ onClose, onMade }: { onClose: () => void; onMade: (id: string) => void }) {
  const account = useCan('account');
  const who = useCore().account;
  const projects = useProjects();
  const { rows, more } = useAllProjects(projects.data, true);
  const computers = useComputers();
  const every = useEveryComputer(useShownRealm() !== 'all' && account);
  const realms = useRealms();
  const place = usePlaceServers();
  const refresh = place.refetch;
  const [ready, setReady] = useState(false);
  // As on the Computers tab, refresh availability before suggesting a server.
  useEffect(() => {
    let live = true;
    const done = () => { if (live) setReady(true); };
    const late = setTimeout(done, placeWait.ms);
    void refresh().finally(done);
    return () => { live = false; clearTimeout(late); };
  }, [refresh]);
  return (
    <CreateDrawer
      isOpen
      projects={rows}
      projectsMore={more}
      projectsBusy={projects.isFetching}
      projectsError={projects.isError ? (projects.error ?? true) : undefined}
      onProjectsRetry={() => projects.refetch({ cancelRefetch: false })}
      servers={ready ? place.data : undefined}
      serversError={place.isError}
      serverError={place.error}
      onServersRetry={refresh}
      computers={computers.data}
      counted={every.rows}
      canCopy={account}
      realms={realms}
      onClose={onClose}
      onDone={() => {
        void computers.refetch();
        void refresh();
        // The page that asked may hold a list of its own (Bots, realms, scripts): each list on screen is read again.
        void refreshComputerLists(who, Date.now());
      }}
      onMade={onMade}
    />
  );
}

export function NewProjectBeside({ onClose, onMade }: { onClose: () => void; onMade: (id: string) => void }) {
  const projects = useProjects();
  return <ProjectDrawer isOpen project={null} projects={projects.data} onClose={onClose} onDone={() => void projects.refetch()} onMade={onMade} />;
}
