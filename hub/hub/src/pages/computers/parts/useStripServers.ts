// The summary strip's servers (StatStrip, web and terminal).
import { useMemo } from 'react';
import { usePlaceServers, useServers } from '../data';
import type { Server } from '../types';

/**
 * The rows the strip is given (the servers list) and each live paid plan's server that list does not hold (Plus, Pro:
 * the servers list never holds one), with the room its own read gave. Until the paid servers are known, the rows given.
 */
export function useStripServers(servers: Server[] | undefined): Server[] | undefined {
  const place = usePlaceServers();
  const list = useServers();
  return useMemo(() => {
    if (!servers || !place.data) return servers;
    const have = new Set([...(list.data ?? []), ...servers].map((x) => x.id));
    const paid = place.data.filter((x) => x.id !== '' && !have.has(x.id));
    return paid.length ? [...servers, ...paid] : servers;
  }, [servers, place.data, list.data]);
}
