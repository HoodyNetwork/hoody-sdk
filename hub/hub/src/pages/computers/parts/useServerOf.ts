// The computer's server, from the servers the page can place a computer on (usePlaceServers): the servers list plus the
// server of each live paid plan (Plus, Pro), which that list never holds. The page already holds both reads.
import { usePlaceServers, useServers } from '../data';
import type { Computer, Server } from '../types';
import { serverOf } from './upgrade';

/** Undefined until the servers load, or when neither the servers list nor a live paid plan carries this computer's
 *  server. The merged list once it is known, the servers list until then. */
export function useServerOf(c: Computer): Server | undefined {
  const place = usePlaceServers();
  const list = useServers();
  return serverOf(c, place.data ?? list.data);
}
