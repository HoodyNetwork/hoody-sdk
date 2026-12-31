// The projects and servers of the person, also those without a computer, for the search on top to compare a pasted id with. Loaded, and
// read, only while an id stands there that no computer has. Undefined: not read yet. Null: they could not be read.
import { useProjects, useServers } from './data';

/** What one read of the projects holds at most. */
const PAGE = 100;

export function useHolders() {
  const projects = useProjects(), servers = useServers();
  if (projects.data && servers.data) {
    return {
      projects: projects.data.map((p) => ({ id: p.id, name: p.name })),
      servers: servers.data.map((s) => ({ id: s.id, name: s.displayName || s.name, host: s.name })),
      whole: projects.data.length < PAGE,
    };
  }
  return projects.isError || servers.isError ? null : undefined;
}
