// The two reads that say who a computer lets in: its own access rules, and whether its project has rules too. Apart from data.ts so
// that links.ts, which every page loads, can say who may open a link (linkWho) without the whole page's data: it imports only small files
// (app/home.foreign.test.ts names them).
// One set of declarations: data.ts spreads `accessReads` into the page's table, and the source here has the same page id, so both read
// and refresh the same cache entries.
import { accessRulesRoute, computerRuntimeRoute, coreSource, type AccessRules, type SourceTable } from '@core';
import { useEffect, useState } from 'react';
import { ON_WAY_LATE_MS, onWayAfter, ownRulesFrom, projectRulesOf, type OnWay, type ProjectRules } from './parts/access.own';

const rec = (v: unknown): Record<string, unknown> | undefined => (v && typeof v === 'object' ? (v as Record<string, unknown>) : undefined);
const scopeIn = (raw: unknown): string | undefined => {
  const scope = rec(rec(raw)?.data)?.proxy_permissions_scope;
  return typeof scope === 'string' && scope ? scope : undefined;
};

export const accessReads = {
  // Never the raw answer: rulesFrom keeps no credential (passwords, tokens, JWT secrets stay out of the page).
  accessRules: {
    route: accessRulesRoute,
    input: (p: { id: string }) => ({ params: { id: p.id } }),
    select: (raw: unknown, p: { id: string }) => ({ [p.id]: ownRulesFrom(raw) }),
  },
  // Whether the computer's project has rules too, read fresh with the rules (the list row may be older).
  accessScope: {
    route: computerRuntimeRoute,
    input: (p: { id: string }) => ({ params: { id: p.id } }),
    select: (raw: unknown, p: { id: string }) => ({ [p.id]: projectRulesOf(scopeIn(raw)) }),
  },
} satisfies SourceTable['reads'];

const source = coreSource('computers', { reads: accessReads });

/** How often rules on their way are read again: at first, and once they are late. */
export const ON_WAY_POLL_MS = 2_000;
export const ON_WAY_LATE_POLL_MS = 10_000;
/** The wait before rules that are on their way since `since` (ms) are read again. */
export const onWayPollMs = (since: number): number => (Date.now() - since < ON_WAY_LATE_MS ? ON_WAY_POLL_MS : ON_WAY_LATE_POLL_MS);

/** The computer's access rules, read only while the access drawer is open; null when the answer is not a document. Saved
 *  rules take some seconds to hold at the computer's addresses: until then they are read again by themselves, and `onWay`
 *  says so ('late' after a minute); null: they hold. `again`: the reader waits for a newer answer than the one held, so they
 *  are read again as well. Less often once a read failed. */
export function useAccessRules(id: string | undefined, enabled: boolean, again = false) {
  const [way, setWay] = useState<OnWay | null>(null);
  const [failed, setFailed] = useState(false);
  const q = source.useQuery<Record<string, AccessRules | null>, { id: string }>('accessRules', { id: id ?? '' }, {
    enabled: enabled && !!id, refetchInterval: way || again ? (way?.late || failed ? ON_WAY_LATE_POLL_MS : ON_WAY_POLL_MS) : false,
  });
  useEffect(() => { setFailed(q.isError); }, [q.isError]);
  const data = enabled && id && q.data ? (q.data[id] ?? null) : undefined;
  const at = q.dataUpdatedAt;
  useEffect(() => { setWay((was) => onWayAfter(was, data, at)); }, [data, at]);
  const onWay: 'soon' | 'late' | null = !data?.onWay ? null : way?.version === data.version && way.late ? 'late' : 'soon';
  return { ...q, data, onWay };
}

/** Whether the computer's project has access rules, read fresh while the access drawer is open. */
export function useAccessScope(id: string | undefined, enabled: boolean) {
  const q = source.useQuery<Record<string, ProjectRules>, { id: string }>('accessScope', { id: id ?? '' }, { enabled: enabled && !!id });
  return { ...q, data: enabled && id && q.data ? (q.data[id] ?? 'unknown') : undefined };
}
