// Finding one order among many: the search, the status filter and the seven orders of the old "Your reservations" list.
import type { Reservation } from '../../servers/logic';

export const SORTS = ['name', 'ordered', 'state', 'ready', 'term', 'paid', 'specs'] as const;
export type SortId = (typeof SORTS)[number];
export interface Sort {
  id: SortId;
  desc: boolean;
}

const VALUE: Record<SortId, (r: Reservation) => string | number | null> = {
  name: (r) => r.name || null,
  ordered: (r) => r.createdAt || null,
  state: (r) => r.state,
  ready: (r) => r.readyBy,
  term: (r) => r.days,
  paid: (r) => r.paidCents,
  specs: (r) => (r.cores === null && r.ramGb === null && r.diskGb === null ? null : `${r.cores ?? 0} ${r.ramGb ?? 0} ${r.diskGb ?? 0}`),
};

/** The orders in the order picked; one without that value stands last both ways. */
export function sorted(rows: readonly Reservation[], { id, desc }: Sort): Reservation[] {
  const of = VALUE[id];
  return [...rows].sort((a, b) => {
    const x = of(a);
    const y = of(b);
    if (x === null || y === null) return x === y ? 0 : x === null ? 1 : -1;
    const d = typeof x === 'number' && typeof y === 'number' ? x - y : String(x).localeCompare(String(y), undefined, { numeric: true });
    return desc ? -d : d;
  });
}

/** Without a pick: what is still being set up on top, below it the newest first. */
export const usual = (rows: readonly Reservation[]): Reservation[] => {
  const newest = sorted(rows, { id: 'ordered', desc: true });
  return [...newest.filter((r) => r.state === 'pending'), ...newest.filter((r) => r.state !== 'pending')];
};
