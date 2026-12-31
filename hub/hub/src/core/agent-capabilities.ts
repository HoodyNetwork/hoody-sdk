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

/** Share one version read per target. Missing, duplicate and unreadable capabilities stay off. */
export function useCapableComputers(targets: readonly Target[], name: string, enabled = true): Set<string> {
  const caps = capabilities.useQueries<string[], Target>('capabilities', targets, { enabled });
  return new Set(targets.filter((_, i) => !caps[i]?.isError && caps[i]?.data?.includes(name)).map((t) => t.container.id));
}
