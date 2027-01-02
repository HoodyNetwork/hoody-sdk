import type { Target } from './ctx';
import { versionRoute } from './kit-io';
import { isPlainRecord } from './shape';
import { coreSource } from './source';

const capabilities = coreSource('agent', { reads: {
  capabilities: {
    route: versionRoute,
    input: (target: Target) => ({ target }),
    select: (raw: unknown) => {
      const rows = isPlainRecord(raw) ? raw.capabilities : undefined;
      const names = new Map<string, boolean>();
      if (Array.isArray(rows)) for (const row of rows) {
        if (!isPlainRecord(row) || typeof row.name !== 'string') continue;
        names.set(row.name, !names.has(row.name) && row.supported === true && row.available === true);
      }
      return [...names].filter(([, on]) => on).map(([name]) => name);
    },
    staleTime: 300_000,
    refetchMs: 300_000,
  },
} });

/** Whether the agent of one computer can do something: its answer, never a guess. 'unread': it did not answer, which is no "no"; `again` asks once more. */
export function useAgentCan(target: Target | null, name: string): { can: 'reading' | 'yes' | 'no' | 'unread'; again: () => void } {
  const q = capabilities.useQuery<string[], Target>('capabilities', target ?? undefined, { enabled: target !== null });
  const can = q.isError ? 'unread' : q.data === undefined ? 'reading' : q.data.includes(name) ? 'yes' : 'no';
  return { can, again: () => void q.refetch() };
}

/** Share one version read per target. Missing, duplicate and unreadable capabilities stay off. */
export function useCapableComputers(targets: readonly Target[], name: string, enabled = true): Set<string> {
  const caps = capabilities.useQueries<string[], Target>('capabilities', targets, { enabled });
  return new Set(targets.filter((_, i) => !caps[i]?.isError && caps[i]?.data?.includes(name)).map((t) => t.container.id));
}
