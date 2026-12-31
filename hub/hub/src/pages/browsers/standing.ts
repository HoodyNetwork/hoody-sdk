// Which computers count as listed. Core drops them all while the list is read again (useComputersAll `listed`: proof, for a change).
// For what the page shows, the ones of the last good answer stand until the next one is in: else the wall goes and comes with every
// read, and one failed read says that no computer runs.
import { useEffect, useMemo, useRef } from 'react';
import type { ComputersAll } from '@core';

export function useStanding({ listed, refreshing, failed, more, rows }: Pick<ComputersAll, 'listed' | 'refreshing' | 'failed' | 'more' | 'rows'>): ReadonlySet<string> {
  /** The last good answer this page saw; null: opened before one was in. The rows are the answer before it then. */
  const last = useRef<ReadonlySet<string> | null>(null);
  const open = refreshing || failed || more;
  const known = useMemo(() => new Set((rows ?? []).flatMap((r) => (typeof r.id === 'string' ? [r.id] : []))), [rows]);
  useEffect(() => { if (!open) last.current = listed; }, [open, listed]);
  // A long list comes in pages: what the first ones say already counts beside what stood before.
  return useMemo(() => (open ? new Set([...(last.current ?? known), ...listed]) : listed), [open, known, listed]);
}
