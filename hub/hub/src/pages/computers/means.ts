// What a typed id or a pasted link names in this page's lists, beside what is found by words (the views' `means`). One meaning for the
// whole Hub: core whatText.
import { computerFinder, idFits, whatHere, type FindableComputer } from '@core';
import type { Computer, Project } from './types';

const findable = (c: Computer): FindableComputer => ({
  id: c.id, name: c.name, project: c.project_id, ssh: c.ssh_hostname,
  server: { name: c.server_display_name ?? c.server?.name ?? '', host: c.server_name, city: c.server?.city ?? undefined, id: c.server_id },
});

/** Computers: their own id, that of their project or server, every address they have, and as words the name of their server too, its
 *  own and the technical one ("fra-7"), which no row of the list need show. */
export const computerMeans = (q: string): ((c: Computer) => boolean) | null => {
  const m = whatHere(q);
  if (!m.text.trim()) return null;
  const fits = computerFinder(m);
  return (c) => fits(findable(c));
};

/** The id a text says for a project or a server, whatever it is written in. */
const idOf = (q: string, kind: 'project' | 'server'): ((id: string | undefined, name?: string) => boolean) | null => {
  const m = whatHere(q);
  if (m.kind === 'id') return (id) => idFits(id, m);
  if (m.kind === 'api') { const x = m.things.findLast((y) => y.kind === kind); return x ? (id) => id === x.id : null; }
  if (m.kind === 'program') {
    const [start = '', end = start] = m.project.split('…');
    return kind === 'project' ? (id) => idFits(id, { start, end }) : (_, name) => !!m.server && name === m.server;
  }
  if (m.kind === 'hub') {
    const at = new URLSearchParams(m.to.split('?')[1] ?? ''), said = at.get(kind === 'project' ? 'psel' : 'server');
    if (!said) return null;
    return kind === 'project' ? (id) => !!id && id.endsWith(said.slice(said.lastIndexOf('.') + 1)) : (id, name) => id === said || name === said;
  }
  return null;
};

export const projectMeans = (q: string): ((p: Project) => boolean) | null => {
  const fits = idOf(q, 'project');
  return fits && ((p) => fits(p.id));
};

export const serverMeans = (q: string): ((r: { readonly server?: { readonly id: string; readonly name: string } | undefined }) => boolean) | null => {
  const fits = idOf(q, 'server');
  return fits && ((r) => fits(r.server?.id, r.server?.name));
};
