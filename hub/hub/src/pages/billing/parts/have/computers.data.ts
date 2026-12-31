// Every computer of the account, in every realm: which of them live on which server.
import { accountContainersRoute, computersPageOf, defineWholeList, routingNode } from '@core';
import type { Computer } from './room.pure';

const text = (v: unknown): string => (typeof v === 'string' ? v : '');

const everyOne = defineWholeList<Computer>({
  name: 'billing.computers',
  route: accountContainersRoute,
  input: (page) => ({ query: { page, limit: 100 } }),
  rows: (raw) =>
    (computersPageOf(raw).rows as Record<string, unknown>[]).map((c) => ({
      id: text(c.id), name: text(c.name), serverId: c.server_expired === true ? '' : text(c.server_id), color: text(c.color) || undefined, node: routingNode(c) || undefined,
    })),
});

/** `rows` is undefined until the list is whole: a part of it would say a server has room that has none. */
export function useEveryComputer(): { rows: readonly Computer[] | undefined; failed: boolean; retry: () => void } {
  const q = everyOne.use();
  return { rows: q.state === 'whole' ? q.rows : undefined, failed: q.state === 'failed' || q.state === 'part', retry: q.retry };
}
