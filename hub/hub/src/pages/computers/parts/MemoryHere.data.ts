// Does this computer keep the agents' memory? Asked of its own agent when the dialog that deletes it opens, once per
// realm it is in and once for Global (each has a memory of its own). The agents' memory of a realm lies on one computer
// and is deleted with it, for good: so the dialog says it goes too when it is here, says "if it is kept here" while that
// is not known (the computer is off, or an answer does not come or does not say), and says nothing only when every
// answer names another computer. Its button never waits for this.
import { useEffect, useState } from 'react';
import { coreSource, defineRoute, realmSetOf, type SourceTable } from '@core';
import { subjectOf, targetOf, type Subject } from '../data';
import type { Computer } from '../types';

export const memoryHereRoute = defineRoute({ method: 'GET', path: '/memory/datahost', scope: 'agent', realm: 'realm' });

type At = Subject & { realm: string };
export type MemoryHere = 'yes' | 'no' | 'unknown';

/** How long an answer may be on its way before the dialog says that it is not known: a line that comes and goes again
 *  within a moment would only be noise. */
export const MEMORY_ANSWER_MS = 1500;

/** Yes only for the asked realm, and only when the memory is on this computer's own disk: `leader` naming this computer
 *  as the host, the same host behind an access rule that keeps its own agent out, or `local` (a store of its own). No only when it names another computer that serves it. Anything else
 *  (still being chosen, not served, another realm, no such answer) says nothing about this disk. */
export function memoryIsHere(raw: unknown, at: { id: string; realm: string }): MemoryHere {
  const d = (raw as { datahost?: unknown } | null | undefined)?.datahost as { realm?: unknown; state?: unknown; host?: unknown; reason_code?: unknown } | null | undefined;
  if (!d || typeof d !== 'object' || !at.id || d.realm !== at.realm) return 'unknown';
  if (d.state === 'local' || ((d.state === 'leader' || d.reason_code === 'access_rule') && d.host === at.id)) return 'yes';
  const other = typeof d.host === 'string' && d.host !== '' && d.host !== at.id;
  return other && (d.state === 'leader' || d.state === 'follower') ? 'no' : 'unknown';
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

/** `ask`: the computer runs, so its agent can answer; one that is off is not asked, and nothing is known about it. A
 *  computer whose server or realms are not known is not known either. No computer: no. */
export function useMemoryHere(c: Computer | null, ask: boolean): MemoryHere {
  const at = c && ask ? subjectOf(c) : null;
  const own = realmSetOf(c?.realm_ids);
  const realms = at?.id && at.project && at.server ? [...(own ?? []), 'global'] : [];
  const answers = source.useQueries<MemoryHere, At>('memoryHere', realms.map((realm) => ({ ...at!, realm })));
  // The wait of this opening, for this computer: over once the time has passed.
  const id = realms.length > 0 ? at!.id : null;
  const [waited, setWaited] = useState<string | null>(null);
  useEffect(() => {
    setWaited(null);
    if (id === null) return;
    const timer = setTimeout(() => setWaited(id), MEMORY_ANSWER_MS);
    return () => clearTimeout(timer);
  }, [id]);
  if (c === null) return 'no';
  if (answers.some((a) => a.isSuccess && a.data === 'yes')) return 'yes';
  if (realms.length === 0) return 'unknown';
  if (answers.some((a) => a.isPending) && waited !== id) return 'no';
  return own && answers.every((a) => a.isSuccess && a.data === 'no') ? 'no' : 'unknown';
}
