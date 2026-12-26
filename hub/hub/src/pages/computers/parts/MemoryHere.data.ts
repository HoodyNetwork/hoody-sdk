// Does this computer keep the agents' memory? Asked of its own agent when the dialog that deletes it opens, once per
// realm it is in and once for Global (each has a memory of its own). The agents' memory of a realm lies on one computer
// and is deleted with it. An answer that does not come, or says anything else, is no: the dialog then says nothing
// about it, and its button never waits for this.
import { coreSource, defineRoute, realmSetOf, type SourceTable } from '@core';
import { subjectOf, targetOf, type Subject } from '../data';
import type { Computer } from '../types';

export const memoryHereRoute = defineRoute({ method: 'GET', path: '/memory/datahost', scope: 'agent', realm: 'realm' });

type At = Subject & { realm: string };

/** Yes only for the asked realm, and only when the computer serves it from its own disk: `leader` naming this computer
 *  as the host, or `local` (a store of its own). */
export function memoryIsHere(raw: unknown, at: { id: string; realm: string }): boolean {
  const d = (raw as { datahost?: unknown } | null | undefined)?.datahost as { realm?: unknown; state?: unknown; host?: unknown } | null | undefined;
  if (!d || typeof d !== 'object' || !at.id || d.realm !== at.realm) return false;
  return d.state === 'local' || (d.state === 'leader' && d.host === at.id);
}

const table: SourceTable = {
  reads: {
    memoryHere: {
      route: memoryHereRoute,
      staleTime: 0,
      input: (p: At) => (p.id && p.project && p.server ? { target: targetOf(p), realm: p.realm } : {}),
      select: (raw, p: At) => memoryIsHere(raw, p),
    },
  },
};
const source = coreSource('computers', table);

/** `ask`: the dialog is open on a computer that can still answer. A computer whose server is not known is not asked. */
export function useMemoryHere(c: Computer | null, ask: boolean): boolean {
  const at = c && ask ? subjectOf(c) : null;
  const realms = at?.id && at.project && at.server ? [...(realmSetOf(c?.realm_ids) ?? []), 'global'] : [];
  const answers = source.useQueries<boolean, At>('memoryHere', realms.map((realm) => ({ ...at!, realm })));
  return answers.some((a) => a.isSuccess && a.data === true);
}
