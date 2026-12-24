// The Agents index's one read: GET /agents on the computer's agent, in the context's realm unless the caller names one
// (read only). `listOn` is the same read on a computer the caller names (an open chat on another computer than the top bar's).
import { coreSource, type Target } from '@core';
import { routes } from '../routes';
import { agentsOf, type AgentRow } from './logic';
import { agentCreateChange } from './create';
import { toolsChange } from './toolsApi';

/** The agents list on a named computer, in `realm` when it is given. */
interface OnIn { target: Target; realm?: string }

const source = coreSource('ai-agents', {
  // A caller may name the realm (New chat under All realms reads the computer's own realm, which the top bar does not show).
  reads: {
    list: { route: routes.agents, input: (realm?: string) => (realm ? { realm } : {}) },
    // The input is read for the key even while the read is off (no computer named yet): it then names none.
    listOn: { route: routes.agents, input: (p?: OnIn) => (p ? { target: p.target, ...(p.realm ? { realm: p.realm } : {}) } : {}) },
  },
  changes: { tools: toolsChange, create: agentCreateChange },
});
/** The agents list's source: the tools editor saves through its change, so the save's read-back is this list. */
export const agentsSource = source;

export interface AgentsRead {
  /** undefined while the first read runs or after it failed; never [] for a failed read. */
  rows: AgentRow[] | undefined;
  pending: boolean;
  failed: boolean;
  retrying: boolean;
  /** The rejection, for the error state's details (null for an answer that is not a list). */
  error: unknown;
  retry: () => void;
}

/** The agents of the selected computer, read while `enabled` (a computer is chosen): in `realm` when it is given, else in
 *  the context's realm. */
export function useAgents(enabled: boolean, realm?: string): AgentsRead {
  return readOf(source.useQuery<unknown, string | undefined>('list', realm, { enabled }), enabled);
}

/** The agents of the computer `target` names (null: nothing is read), in `realm` when it is given, else in the context's realm. */
export function useAgentsOn(target: Target | null, enabled: boolean, realm?: string): AgentsRead {
  const on = enabled && target !== null;
  const input = target ? { target, ...(realm ? { realm } : {}) } : undefined;
  const read = readOf(source.useQuery<unknown, OnIn | undefined>('listOn', input, { enabled: on }), on);
  // A refetch runs even on a read that is off, and with no computer named it would ask the top bar's: retry does nothing then.
  return on ? read : { ...read, retry: () => {} };
}

function readOf(q: { data: unknown; error: unknown; isPending: boolean; isFetching: boolean; refetch: () => unknown }, enabled: boolean): AgentsRead {
  const rows = q.data === undefined ? undefined : (agentsOf(q.data) ?? undefined);
  return {
    rows,
    pending: enabled && q.isPending,
    // An answer that is not a list is a failed read, not "no agents".
    failed: !!q.error || (q.data !== undefined && rows === undefined),
    retrying: q.isFetching,
    error: q.error ?? null,
    retry: () => void q.refetch(),
  };
}
