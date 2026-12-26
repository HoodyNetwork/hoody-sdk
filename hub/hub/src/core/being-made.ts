// being-made.ts: how long a new computer has been in the making, for the one sentence every page says about a long wait: its
// server is still being prepared. Most run within a minute; a server that has to be set up first takes several.
//   - beingMadeSince(row): when it began, or null for a computer that is not being made. The API's own time (owned_since, else
//     created_at), so a page opened late says it at once. A computer taken from the ready-made pool has the pool's time until it is
//     handed over, and a copy waits for its files, not for its server: those count from when this tab first saw them, a copy never
//     as long.
//   - useLongMaking(rows): the ids that have been in the making for longer than LONG_MAKING_MS; it renders again by itself when the
//     next one passes that mark (a list that answers the same rows again changes nothing on the page).
import { useEffect, useMemo, useState } from 'react';
import { computerBeingMade } from './computer';
import { isoTime } from './shape';

/** After this a new computer's wait is worth a word. */
export const LONG_MAKING_MS = 60_000;

export interface MakingRow { readonly id: string; readonly status?: unknown; readonly owned_since?: unknown; readonly created_at?: unknown }

const firstSeen = new Map<string, number>();

/** When this computer began to be made (ms since the epoch, never ahead of now); null when it is not being made. */
export function beingMadeSince(row: MakingRow): number | null {
  if (!computerBeingMade(row.status)) { firstSeen.delete(row.id); return null; }
  const now = Date.now();
  const seen = firstSeen.get(row.id) ?? now;
  firstSeen.set(row.id, seen);
  // A zero stamp (1970) is no time.
  const said = (isoTime(row.owned_since) || undefined) ?? (String(row.status).toLowerCase() === 'claiming' ? undefined : isoTime(row.created_at) || undefined);
  return Math.min(now, said ?? seen);
}

/** The computers among `rows` whose making takes long (see the contract). */
export function useLongMaking(rows: readonly MakingRow[] | undefined): ReadonlySet<string> {
  const [, again] = useState(0);
  const now = Date.now();
  const waits = (rows ?? []).flatMap((r) => {
    const since = String(r.status).toLowerCase() === 'copying' ? null : beingMadeSince(r);
    return since === null ? [] : [{ id: r.id, left: since + LONG_MAKING_MS - now }];
  });
  const key = waits.filter((w) => w.left <= 0).map((w) => w.id).sort().join(' ');
  const next = Math.min(...waits.filter((w) => w.left > 0).map((w) => w.left));
  // Bound to the moment, not to the time left, which is another number on every render.
  const due = Number.isFinite(next) ? Math.round((now + next) / 1000) : 0;
  useEffect(() => {
    if (!due) return undefined;
    const timer = setTimeout(() => again((n) => n + 1), Math.max(0, due * 1000 - Date.now()) + 600);
    return () => clearTimeout(timer);
  }, [due]);
  return useMemo(() => new Set(key ? key.split(' ') : []), [key]);
}
