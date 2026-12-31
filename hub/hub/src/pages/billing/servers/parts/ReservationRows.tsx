// Reservation rows and the delivery information shared with the order inspector.
import { useMemo } from 'react';
import { commerce, listingRules } from '@core';
import {
  CellLines, CountryFlag, MarkCell, PixelSign, RowNote, StatusPill, When,
  createColumnHelper, formatDate, formatMemory, formatNumber, formatStorage, keepUnits, useDataView, useStrings,
} from '@kit';
import type { useReservations } from '../data';
import { money, overdue, type Reservation } from '../logic';
import strings from '../strings.en.json';
import { localCountryName, readyText, type T } from './words';
import { OVERVIEW_FIRST } from './overviewOrder';

const col = createColumnHelper<Reservation>();
const states = ['pending', 'fulfilled', 'refunded'] as const;

function place(r: Reservation) {
  const country = r.country && localCountryName(r.country);
  return [r.city, country !== r.city && country].filter(Boolean).join(', ');
}

/** Use only the place in the order snapshot. A server name alone cannot establish its country. */
export function reservationPlace(r: Reservation) {
  const placeName = place(r);
  return placeName ? <CountryFlag code={r.country}>{placeName}</CountryFlag> : null;
}

/** The order's original hardware, when the snapshot contains the complete specification. */
export function reservationSpecs(t: T, r: Reservation) {
  return r.cores === null || r.ramGb === null || r.diskGb === null
    ? null
    : [keepUnits(t('res.specs', { cores: r.cores, ram: formatMemory(r.ramGb), disk: formatStorage(r.diskGb) })), r.bandwidthMbps ? listingRules.bandwidthLine(r.bandwidthMbps) : ''].filter(Boolean).join(' · ');
}

/** A missed deadline replaces the pending label until the order reaches a final state. */
export function reservationStatus(t: T, r: Reservation, now: number) {
  if (overdue(r, now)) return <StatusPill tone="warn" icon="warn" wrap>{readyText(t, r.readyBy, now).text}</StatusPill>;
  return (
    <StatusPill tone={r.state === 'fulfilled' ? 'ok' : 'neutral'} icon={r.state === 'pending' ? 'hourglass' : undefined} wrap>
      {t(`res.state.${r.state}`)}
    </StatusPill>
  );
}

/** Label the deadline as a promise even on a completed order. The snapshot has no completion time. */
export function reservationDeadline(t: T, r: Reservation, now: number, date: string) {
  if (r.state !== 'pending') return t('res.target', { date });
  if (overdue(r, now)) return t('res.dueOn', { date });
  // The countdown rounds to the nearest hour. Below half an hour its words already describe an arrival.
  if (r.readyBy !== null && r.readyBy - now < 30 * 60_000) return t('res.readyOn', { date });
  return t('res.arrival', { time: readyText(t, r.readyBy, now).text, date });
}

/** The status filter, search and sort all run over the same order snapshots, including the pages read so far. */
export function useReservationView(res: ReturnType<typeof useReservations>, wide: boolean, now: number) {
  const t = useStrings(strings);
  const resColumns = useMemo(() => {
    const missing = wide || !OVERVIEW_FIRST ? t('res.dash') : null;
    // The API leaves every amount out for a caller who may not read financials, so a missing amount is hidden from this
    // reader, not absent from the order: said quietly in words, as the inspector's Payment section says it. The term is
    // always sent, so a missing one is an unreadable answer and gets the plain dash.
    const hidden = wide || !OVERVIEW_FIRST ? <RowNote>{t('res.notShown')}</RowNote> : null;
    return [
      col.accessor('name', {
        header: t('col.res.name'),
        meta: { pinned: true, priority: 1, list: 'primary', wraps: true, listWraps: true, minWidth: 184 },
        cell: ({ row: { original: r } }) => {
          const placeLabel = reservationPlace(r);
          return (
            <CellLines>
              <MarkCell gutter={OVERVIEW_FIRST} mark={OVERVIEW_FIRST ? <PixelSign name="server" /> : undefined} weight="strong">
                {r.name || t('res.unnamed')}
              </MarkCell>
              {placeLabel && <RowNote>{placeLabel}</RowNote>}
            </CellLines>
          );
        },
      }),
      col.accessor((r) => r.createdAt || null, {
        id: 'ordered',
        header: t('res.fact.ordered'),
        meta: { size: 'fit', fitText: (r) => r.createdAt ? formatDate(r.createdAt) : '', minWidth: 144, priority: 3, wraps: true, list: false },
        cell: ({ row: { original: r } }) => r.createdAt ? <When at={r.createdAt} text={formatDate(r.createdAt)} /> : missing,
      }),
      // The desktop web table pairs status and deadline in one cell. State remains a separate sort in the menu.
      col.accessor('state', {
        header: t('col.res.state'),
        meta: { defaultHidden: OVERVIEW_FIRST, priority: 1, list: false, wraps: true },
        cell: (c) => reservationStatus(t, c.row.original, now),
      }),
      col.display({
        id: 'status',
        enableSorting: false,
        meta: { table: false, list: 'status' },
        cell: (c) => reservationStatus(t, c.row.original, now),
      }),
      col.accessor('readyBy', {
        id: 'ready',
        header: t('col.delivery'),
        meta: { minWidth: 206, grow: 2, priority: 1, list: 'meta', wraps: true, listWraps: true },
        cell: ({ row: { original: r } }) => {
          const when = r.readyBy !== null
            ? <When at={r.readyBy} text={reservationDeadline(t, r, now, formatDate(r.readyBy))} />
            : r.state === 'pending' ? t('res.waiting') : null;
          if (!wide) return when ?? (OVERVIEW_FIRST && r.createdAt
            ? <When at={r.createdAt} text={t('res.orderedOn', { date: formatDate(r.createdAt) })} />
            : missing);
          return (
            <CellLines>
              {reservationStatus(t, r, now)}
              {when && <RowNote>{when}</RowNote>}
            </CellLines>
          );
        },
      }),
      col.accessor('days', {
        id: 'term',
        header: t('col.res.term'),
        meta: { align: 'end', minWidth: 96, priority: 1, list: 'meta', wraps: true, listWraps: true },
        cell: ({ row: { original: r } }) => r.days === null ? missing : <MarkCell gutter={false} weight="strong">{t('res.days', { n: formatNumber(r.days) })}</MarkCell>,
      }),
      col.accessor('paidCents', {
        id: 'paid',
        header: t('col.res.paid'),
        meta: { align: 'end', minWidth: 96, priority: 1, list: 'meta', wraps: true, listWraps: true },
        cell: ({ row: { original: r } }) => r.paidCents === null ? hidden : <MarkCell gutter={false} weight="strong">{money(r.paidCents)}</MarkCell>,
      }),
      col.accessor((r) => `${r.cores ?? ''} ${r.ramGb ?? ''} ${r.diskGb ?? ''}`, {
        id: 'specs',
        header: t('col.res.specs'),
        meta: { defaultHidden: OVERVIEW_FIRST, width: '272px', priority: 4, list: false, wraps: true },
        cell: (c) => reservationSpecs(t, c.row.original) ?? missing,
      }),
    ];
  }, [t, now, wide]);
  const filters = useMemo(() => [{
    id: 'state',
    label: t('res.filter.state'),
    anyLabel: t('res.all'),
    display: 'segmented' as const,
    value: (r: Reservation) => r.state,
    options: states.map((value) => ({ value, label: t(`res.state.${value}`) })),
  }], [t]);
  const search = useMemo(() => (r: Reservation) => [r.name, r.state, t(`res.state.${r.state}`), r.id, place(r)], [t]);
  // Page a complete walk locally. Longer histories keep the server's Load more, including on an empty search.
  const localPages = OVERVIEW_FIRST && !res.hasMore && (res.data?.total ?? 0) <= commerce.RES.page * commerce.RES.maxAuto;
  const resView = useDataView<Reservation>({
    rows: res.data?.rows,
    columns: resColumns,
    getRowId: (r) => r.id,
    search,
    filters,
    param: 'r',
    sort: '-ready',
    ...(localPages ? { pageSize: 10, more: true } : {}),
    isLoading: res.isPending,
    error: res.error,
  });
  return { resColumns, resView };
}
