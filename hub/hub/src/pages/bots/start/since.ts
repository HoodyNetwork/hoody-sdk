// When the person was last on the start of AI & Bots: what finished after that is new to them. Kept in this browser, per account and
// realm, in a part of its own beside the Bots page's last place, and removed at sign-out with it.
import { hostEnv, partitioned, useCore, type Partitioned } from '@core';
import { useEffect, useMemo } from 'react';

const KEY = 'hub_bots_open_row';
/** Away for less than this is the same visit: a reload or a look at another page never empties the list. */
const AWAY_MS = 30 * 60_000;
const BEAT_MS = 60_000;

interface Visit { from: number; seen: number; day?: true }
export interface Since {
  readonly from: number;
  /** No earlier visit is known: it counts from this morning. */
  readonly today: boolean;
}

function store(): Partitioned | undefined {
  try { return partitioned(KEY, { scope: 'account+realm', purge: true }); } catch { return undefined; }
}
const partOf = (realm: string): string => `start.${realm}`;

function read(realm: string): Visit | null {
  const v = store()?.get(partOf(realm)) as Partial<Visit> | null | undefined;
  return v && typeof v.from === 'number' && typeof v.seen === 'number' ? { from: v.from, seen: v.seen, ...(v.day === true ? { day: true } : {}) } : null;
}

/** The visit that begins or goes on now. */
export function visitAt(last: Visit | null, now: number): Visit {
  if (!last || last.seen > now) return { from: new Date(now).setHours(0, 0, 0, 0), seen: now, day: true };
  return now - last.seen > AWAY_MS ? { from: last.seen, seen: now } : { ...last, seen: now };
}

export function useSince(): Since {
  const { account, realm } = useCore();
  // eslint-disable-next-line react-hooks/exhaustive-deps -- the store reads the account shown
  const visit = useMemo(() => visitAt(read(realm), Date.now()), [account, realm]);
  useEffect(() => {
    if (!account) return undefined;
    const keep = () => { store()?.set({ ...visit, seen: Date.now() }, partOf(realm)); };
    keep();
    const beat = setInterval(() => { if (hostEnv().visible()) keep(); }, BEAT_MS);
    return () => clearInterval(beat);
  }, [account, realm, visit]);
  return { from: visit.from, today: visit.day === true };
}
