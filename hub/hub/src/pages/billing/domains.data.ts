// The one read of the account's domains for the wallet's forecast (the route of the page Domains). It only reads.
import { coreSource, defineRoute, type SourceTable } from '@core';
import { type DomainsRead, parseDomains } from './domains.pure';

export const domainsRoute = defineRoute({ method: 'GET', path: '/domains', scope: 'base', baseOnly: true, query: ['limit', 'cursor', 'status'], codes: ['ACCOUNT_BANNED', 'INSUFFICIENT_PERMISSIONS', 'DOMAINS_TEMPORARILY_UNAVAILABLE'] });

const table: SourceTable = {
  reads: {
    ownDomains: {
      route: domainsRoute,
      input: () => ({ query: { limit: 200, status: 'active' } }),
      select: (raw): DomainsRead => {
        const read = parseDomains((raw as { data?: unknown } | null)?.data);
        // A malformed answer is a failed read, never "no domains".
        if (!read) throw new Error('BAD_SHAPE');
        return read;
      },
    },
  },
  changes: {},
};
const source = coreSource('billing', table);

const NONE: DomainsRead = { rows: [], more: false };
/** Not this sign-in's to read, or an API without domains: then the forecast speaks of servers only, as before. */
const NOT_HERE = new Set([401, 403, 404, 501]);

export function useOwnDomains(enabled: boolean): { rows: DomainsRead['rows']; reading: boolean; unread: boolean; refetch: () => void } {
  const q = source.useQuery<DomainsRead>('ownDomains', undefined, { enabled });
  const none = q.isError && (q.error.kind === 'forbidden' || q.error.kind === 'not_found' || NOT_HERE.has(q.error.status ?? 0));
  const { rows, more } = q.data ?? NONE;
  return { rows, reading: enabled && q.isPending, unread: enabled && ((q.isError && !none) || more), refetch: () => void q.refetch() };
}
