// How many addresses of their own the computers of one server have, and how many it may have. They are counted for each server, not for
// the account (free addresses are: addresses/limits.ts). The API says both beside the list (`servers`), whatever the plan is, and leaves
// the count out (null) where it would tell of addresses one can't see. An API that does not say it yet: only what the plan allows, and
// nothing for a server without a plan of its own. A number that is not known is never guessed.
import { useStrings } from '@kit/strings';
import { aliasRoutes, defineQuery, recordOrEmpty, recordOrUndefined, stringOrEmpty, subsListRoute, useCan, computerPresentation, serverDisplay } from '@core';
import words from './aliasRoom.strings.en.json';

const isCount = (n: unknown): n is number => typeof n === 'number' && Number.isInteger(n) && n >= 0;

interface Told { readonly used?: number; readonly max: number }
/** By server id; null: this API does not say it. */
const told = defineQuery<unknown, ReadonlyMap<string, Told> | null, void>(aliasRoutes.list, {
  select: (raw) => {
    const servers = recordOrUndefined(recordOrUndefined(raw)?.data)?.servers;
    if (!Array.isArray(servers)) return null;
    const out = new Map<string, Told>();
    for (const x of servers) {
      const { server_id, used, limit } = recordOrEmpty(x);
      if (typeof server_id === 'string' && isCount(limit)) out.set(server_id, { max: limit, ...(isCount(used) ? { used } : {}) });
    }
    return out;
  },
  // Read at every opening: a done delete refreshes the page's own list, not this read of it, and "none left" would stand on.
  staleTime: 0, keepFailed: true,
});

const SUBS = 100;
const plans = defineQuery<unknown, ReadonlyMap<string, number>, void>(subsListRoute, {
  input: () => ({ query: { limit: SUBS, offset: 0 } }),
  select: (raw) => {
    const rows = recordOrUndefined(raw)?.data, out = new Map<string, number>();
    for (const x of Array.isArray(rows) ? rows : []) {
      const r = recordOrEmpty(x), max = recordOrUndefined(r.plan)?.max_proxy_aliases;
      if (r.state !== 'terminated' && typeof r.server_id === 'string' && isCount(max)) out.set(r.server_id, max);
    }
    return out;
  },
  staleTime: 60_000, keepFailed: true,
});

export interface AliasRoom { readonly used?: number; readonly max?: number; readonly full: boolean }

/** `computer`: one on the server that is asked about. */
export function useAliasRoom(computer: object | undefined): AliasRoom {
  const server = stringOrEmpty(recordOrEmpty(computer).server_id);
  const may = useCan('resources.proxy_aliases') && server !== '';
  const q = told.use(undefined, { enabled: may });
  const byPlan = plans.use(undefined, { enabled: may && (q.data === null || q.isError) }).data?.get(server);
  const { used, max } = q.data ? q.data.get(server) ?? {} : { max: byPlan };
  return { ...(used === undefined ? {} : { used }), ...(max === undefined ? {} : { max }), full: max !== undefined && (used ?? 0) >= max };
}

/** The same in words. `limit`: "2 of 5 used on Swift Otter", or as much of it as is known; `what`: what such an address is, or that none is left. */
export function useAliasRoomWords(computer: (Parameters<typeof computerPresentation>[0] & object) | undefined, name: string | undefined): { readonly limit?: string; readonly what?: string; readonly full: boolean } {
  const t = useStrings(words);
  const { used, max, full } = useAliasRoom(computer);
  if (!computer) return { full: false };
  const server = serverDisplay(computerPresentation(computer)).label;
  const limit = used !== undefined && max !== undefined ? t('room.serverOf', { used, max, server }) : max !== undefined ? t('room.serverMax', { max, server }) : undefined;
  return { full, ...(limit ? { limit } : {}), ...(full ? { what: t('room.serverFull', { server }) } : name ? { what: t('room.on', { name }) } : {}) };
}
