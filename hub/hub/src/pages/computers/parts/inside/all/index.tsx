// Nothing chosen: all computers, by server, by project or by last use, as screens or as a list: one picture (Picture.tsx). The
// terminal keeps the tables it always had. The windows of a server and of a project belong to their own views.
import { hostEnv } from '@core';
import { usePresentation } from '@kit';
import type { ComponentProps } from 'react';
import { ComputersList, type ComputersListProps } from '../../ComputersList';
import { ProjectDrawer } from '../../ProjectDrawers';
import { ProjectsView } from '../../ProjectsView';
import { ServersView } from '../../ServersView';
import { Picture } from './Picture';
import type { Sort } from './Sorts';

export type { Sort };

export interface AllComputersProps {
  sort: Sort;
  list: ComputersListProps;
  servers: ComponentProps<typeof ServersView>;
  projects: ComponentProps<typeof ProjectsView>;
  /** Opens the New project window; absent where this sign-in may not make one. */
  onNewProject?: (() => void) | undefined;
}

export function AllComputers({ sort, list, servers, projects, onNewProject }: AllComputersProps) {
  // Screens or List, kept on this device for all three orders.
  const [present, setPresent] = usePresentation('computers-wall', 'cards');
  const web = hostEnv().browserPage === true;
  const base = { list, subs: servers.subs?.items, present, onPresent: setPresent };
  // The page's "..." offers New project in every order; by project its window belongs to that view.
  const making = web && sort !== 'project' ? <ProjectDrawer isOpen={projects.newOpen} project={null} projects={projects.projects} onClose={projects.onNewClose} onDone={projects.onRetry} /> : null;
  if (sort === 'server') return <><ServersView {...servers} list={web ? list : undefined} choice={[present, setPresent]} {...(web ? { picture: (server) => <Picture sort="server" {...base} server={server} /> } : {})} />{making}</>;
  if (sort === 'project') return <ProjectsView {...projects} choice={[present, setPresent]} {...(web ? { picture: (project, after) => <Picture sort="project" {...base} project={project} onNewProject={onNewProject} after={after} />, onNew: onNewProject } : {})} />;
  return web ? <><Picture sort="used" {...base} />{making}</> :<ComputersList {...list} />;
}
