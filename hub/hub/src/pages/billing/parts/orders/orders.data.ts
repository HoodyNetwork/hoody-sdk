// The whole machines a person ordered, read once for the block "Your servers" and the window of orders:
//   const orders = useOrders();        in the block: orders.pending are the machines being set up
//   <OrdersWindow orders={orders} />   once, beside it; opens by the address (ordersHref(), ordersHref(id))
import { formatDate, useNow, useStrings } from '@kit';
import { useCore } from '@core';
import { useEffect, useMemo, useState } from 'react';
import { useReservations } from '../../servers/data';
import { overdue, type Reservation } from '../../servers/logic';
import { readyText } from '../../servers/parts/words';
import marketStrings from '../../servers/strings.en.json';
import { usual } from './orders.sort';
import strings from './strings.en.json';

/** One machine ordered and not here yet. */
export interface PendingOrder {
  id: string;
  name: string;
  /** Known only when the order says so. */
  country: string | null;
  city: string | null;
  /** Epoch ms of the promised delivery; null when none was given. */
  readyBy: number | null;
  /** The promised time has passed. */
  late: boolean;
  /** How long it takes, one sentence for the hover: "Ready in 3 days, Jan 1, 2027." */
  takes: string;
}

export interface Orders {
  read: ReturnType<typeof useReservations>;
  now: number;
  /** Every order read so far: those being set up on top, below them the newest first. */
  all: readonly Reservation[];
  pending: readonly PendingOrder[];
}

/** When an order arrives, or was due, in one sentence. */
export function useTakes(now: number): (r: Reservation) => string {
  const w = useStrings(strings);
  const m = useStrings(marketStrings);
  return (r) => {
    if (r.readyBy === null) return w('takes.unknown');
    const v = { time: readyText(m, r.readyBy, now).text, date: formatDate(r.readyBy) };
    return overdue(r, now) ? w('takes.late', v) : w('takes', v);
  };
}

export function useOrders(): Orders {
  const m = useStrings(marketStrings);
  const read = useReservations();
  const now = useNow(true, 60_000);
  const takes = useTakes(now);
  // Refresh starts the read again from nothing: what was read last stays in sight until the answer is there. It belongs to
  // the account and realm it was read for, never to another one.
  const core = useCore();
  const ctx = `${core.account ?? ''}|${core.realm}|${core.gen}`;
  const fresh = read.data?.rows;
  const [last, setLast] = useState<{ ctx: string; rows: readonly Reservation[] } | null>(null);
  useEffect(() => {
    if (fresh) setLast({ ctx, rows: fresh });
  }, [fresh, ctx]);
  const rows = fresh ?? (last?.ctx === ctx ? last.rows : undefined);
  const all = useMemo(() => usual(rows ?? []), [rows]);
  const pending = all.filter((r) => r.state === 'pending').map((r): PendingOrder => ({
    id: r.id, name: r.name || m('res.unnamed'), country: r.country ?? null, city: r.city ?? null, readyBy: r.readyBy, late: overdue(r, now), takes: takes(r),
  }));
  return { read, now, all, pending };
}

/** The address that opens the window over the page one is on: every order, or one. `here` is that page's own address. */
export function ordersHref(here: string, id = 'all'): string {
  const [path = '', search = ''] = here.split('?');
  const q = new URLSearchParams(search);
  q.set('order', id);
  return `${path}?${q.toString()}`;
}
