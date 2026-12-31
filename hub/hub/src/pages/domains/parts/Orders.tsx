// A domain's orders (its registration and its renewals), newest first: what each was, where it is, what it charged and
// whether it was refunded. A row opens the order. The API lists this domain row's orders (`?domain=<id>`, data useOrders).
// A list for one row of a name: an earlier registration of the same name is its own row, with its own orders.
import { AnatomySection, artReceipt, Band, DataTable, Drawing, EmptyState, IconMark, StatusPill, createColumnHelper, formatDate, statusPillMetrics, useDataView, useGo, useStrings } from '@kit';
import { hostEnv } from '@core';
import { useMemo } from 'react';
import { useOrders } from '../data';
import { links } from '../links';
import { cents, type Domain, type Order } from '../logic';
import strings from '../strings.en.json';
import { ListSort } from './Collection';
import { Card, signedTitle } from './Frame';
import { ORDER_TONE, orderWhat, orderWord, refundWords } from './Order';

const col = createColumnHelper<Order>();

/** Show one registration’s charges, refunds and pending orders. */
export function DomainOrders({ d }: { d: Domain }) {
  const t = useStrings(strings);
  const go = useGo();
  const list = useOrders(d.id);
  // The API's answer is this row's own; an order naming another row (never expected) is not shown here.
  const rows = useMemo(() => list.data?.filter((o) => o.domainId === d.id || o.domainId === null), [list.data, d.id]);
  const money = rows?.some((o) => o.totalCents !== null) ?? true;
  const columns = useMemo(
    () => [
      col.display({ id: 'mark', meta: { list: 'lead', table: false }, cell: () => <IconMark icon="wallet" /> }),
      col.accessor((o) => orderWhat(t, o), {
        id: 'what', header: t('orders.col.what'), meta: { pinned: true, list: 'primary', listWraps: true },
      }),
      col.accessor((o) => (o.outcomePending ? 'confirming' : o.status), {
        id: 'status',
        header: t('orders.col.status'),
        meta: { size: 'fit', cut: 'never', fitMetrics: statusPillMetrics(true), fitText: (o: Order) => orderWord(t, o), priority: 1, list: 'status' },
        cell: (c) => <StatusPill plain wrap tone={c.row.original.outcomePending ? 'info' : ORDER_TONE[c.row.original.status]} dot>{orderWord(t, c.row.original)}</StatusPill>,
      }),
      ...(money
        ? [
            col.accessor((o) => o.totalCents, {
              id: 'amount',
              header: t('orders.col.amount'),
              meta: { width: '110px', align: 'end', priority: 2, listLabel: true },
              cell: (c) => cents(c.getValue()) ?? t('notYet'),
            }),
            col.accessor((o) => refundWords(t, o) ?? '', {
              id: 'refund',
              header: t('orders.col.refund'),
              meta: { priority: 4, listLabel: true, listWraps: true, minWidth: 150 },
            }),
          ]
        : []),
      col.accessor((o) => o.createdAt ?? '', {
        id: 'placed',
        header: t('orders.col.placed'),
        meta: { width: '140px', priority: 3, listLabel: true },
        cell: (c) => (c.row.original.createdAt ? formatDate(c.row.original.createdAt) : t('notYet')),
      }),
    ],
    [t, money],
  );
  const view = useDataView<Order>({
    rows,
    columns,
    getRowId: (o) => o.id,
    search: false,
    sort: '-placed',
    pageSize: 6,
    more: true,
    isLoading: list.isPending,
    error: list.error ?? undefined,
  });
  return (
    <Card><AnatomySection
      id="domains-orders"
      title={t('orders.title')}
      signed={signedTitle('wallet', t('orders.title'))}
      description={t('orders.note')}
      state={{ kind: 'ready' }}
      notices={list.capped ? <Band tone="neutral" icon="info">{t('orders.more')}</Band> : undefined}
      flush={hostEnv().browserPage !== true}
    >
      <DataTable
        label={t('orders.title')}
        columns={columns}
        view={view}
        presentation="list"
        fill={false}
        toolbarSize="32"
        toolbarEnd={<ListSort view={view} fields={{
          placed: t('orders.col.placed'), what: t('orders.col.what'), status: t('orders.col.status'),
          ...(money ? { amount: t('orders.col.amount'), refund: t('orders.col.refund') } : {}),
        }} />}
        onRetry={() => void list.refetch()}
        onRefresh={() => void list.refetch()}
        noMatch={t('noMatch')}
        countLabel={(n) => t('orders.count', { count: n })}
        actions={(o) => [{ id: 'open', label: t('orders.open', { what: orderWhat(t, o) }), rowOpen: true, onAction: () => go(links.order(o.id)) }]}
        storageKey="domains-orders"
        empty={<EmptyState size="sm" icon="wallet" picture={<Drawing art={artReceipt} />} title={t('orders.empty.title')} body={t('orders.empty.body', { name: d.name })} />}
      />
    </AnatomySection></Card>
  );
}
