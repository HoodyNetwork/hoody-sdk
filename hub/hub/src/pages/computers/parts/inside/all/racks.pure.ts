// The servers as racks: which computers stand in each, how many places are left, and what may be said about the rest.
// Every figure is the servers' own answer; a place that is not known to be free is never drawn as free.
import { paidPlaceable } from '@core';
import type { CpuKind } from '../../../logic';
import { serverKey, subServerId, subView } from '../../../logic';
import type { Computer, Server, Subscription } from '../../../types';
import { inventory, planLimit, type Entry } from '../../servers/inventory';

export interface Rack {
  key: string;
  /** The server's id: what its page and Get a computer are asked for. */
  id: string | null;
  name: string;
  /** Its city, when it has no name of its own (its label is then made of kind, city and size). */
  nameless?: string | undefined;
  place: string;
  cc?: string | undefined;
  entry?: Entry | undefined;
  size: { cpu: number | null; ram: number | null; disk: number | null };
  cpuKind: CpuKind;
  computers: Computer[];
  /** Computers on it that this view does not list: they are in other realms. */
  elsewhere: number;
  /** Places left for a computer; null: it takes more, and no answer says how many. */
  left: number | null;
  /** Another computer fits, as far as its answers say. */
  room: boolean;
  full: boolean;
  /** How many computers it holds, in all realms, and how many it takes (null: no fixed number, or not known). */
  used: number;
  max: number | null;
  /** That number is whole: the server's own answer, or every page of the list was read. Else it is only what was read. */
  counted: boolean;
  /** Its time is over. */
  over: boolean;
  /** A whole machine: nothing bigger is sold for it, another one is. */
  whole: boolean;
  /** Ended, and nothing is left on it: shown only when asked for. */
  past: boolean;
}

const ENDED = ['expired', 'terminated'];

function rackOf(e: Entry): Rack {
  const id = e.server?.id || (e.sub && subServerId(e.sub)) || null;
  const computers = e.machines ?? [];
  const state = e.sub && subView(e.sub);
  const over = e.server ? ENDED.includes(e.server.status) : !e.sub || state?.key === 'stEnded' || state?.key === 'stFailed';
  const used = e.cap ? e.cap.used : e.total ?? computers.length;
  const max = e.cap?.max ?? planLimit(e);
  const working = !over && (e.server ? e.server.status === 'active' || !e.server.status : true) && (!e.sub || e.sub.state === 'active' || state?.key === 'stPastDue');
  const counted = !!e.cap || e.total !== undefined;
  // Not every computer was read: there may be fewer places than that, so no number is said. None left stays true.
  const free = max === null ? null : Math.max(0, max - used);
  const left = counted || free === 0 ? free : null;
  return {
    key: e.key, id, name: e.name, nameless: e.shown?.includesCity ? e.place || undefined : undefined, place: e.shown?.includesCity ? '' : e.place, cc: e.cc, entry: e, size: e.size,
    cpuKind: e.kind === 'metal' ? 'dedicated' : e.kind === 'other' ? 'unknown' : 'shared',
    computers,
    elsewhere: Math.max(0, used - computers.length),
    left,
    // A plan whose paid time is over takes no new computer (the API refuses it), however many places it has.
    room: working && !!id && left !== 0 && (!e.sub || paidPlaceable(e.sub)),
    full: working && max !== null && max > 0 && left === 0,
    used, max, counted, over,
    whole: e.kind === 'metal',
    past: over && !computers.length,
  };
}

/** The racks in the servers' own order: what needs a payment first, then those with computers, then the empty ones.
 *  A computer whose server is not among them (its server ended, or the servers are not read yet) keeps a rack of its own. */
export function racksOf(o: {
  servers: readonly Server[]; subs: readonly Subscription[]; computers: readonly Computer[]; placed: readonly Server[] | undefined; everyone: readonly Computer[] | undefined;
  loose: (c: Computer) => { name: string; place: string; cc?: string | undefined };
}): Rack[] {
  const racks = inventory(o.servers, o.subs, o.computers, o.placed, o.everyone).map(rackOf);
  const seen = new Set(racks.flatMap((r) => r.computers.map((c) => c.id)));
  const loose = new Map<string, Rack>();
  for (const c of o.computers) {
    if (seen.has(c.id)) continue;
    const key = `loose-${serverKey(c)}`;
    let r = loose.get(key);
    if (!r) loose.set(key, (r = {
      key, id: c.server_expired ? null : c.server_id || c.server?.id || null, ...o.loose(c), size: { cpu: null, ram: null, disk: null }, cpuKind: 'unknown',
      computers: [], elsewhere: 0, left: null, room: false, full: false, used: 0, max: null, counted: false, over: false, whole: false, past: false,
    }));
    r.computers.push(c);
  }
  const rank = (r: Rack) => (r.past ? 3 : r.entry?.attention ? 0 : r.computers.length ? 1 : 2);
  return [...racks, ...loose.values()].map((r, i) => ({ r, i })).sort((a, b) => rank(a.r) - rank(b.r) || a.i - b.i).map((x) => x.r);
}
