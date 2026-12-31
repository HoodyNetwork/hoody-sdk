// The window of orders (?order=all, ?order=<id>): every whole machine ordered, being set up, delivered or refunded, and one
// of them with its progress, receipt and terms. It only reads. Refresh stands in the head; from ten orders on a quiet row
// offers search, status and sorting.
import {
  ActionMenu, Band, Button, Drawer, IconButton, InfoTip, RowNote, Skeleton, Stack, followPageLink, formatDate, formatNumber, useDataView, useDrawerParam, useGo, usePageLink,
  useSearchParam, useStrings,
} from '@kit';
import { ListSearch } from '@kit/data/ListSearch';
import { Rows, ThingRow, type ThingState } from '@kit/look';
import { PlainPick } from '@kit/pick';
import { useState } from 'react';
import { links as computersLinks } from '../../../computers/links';
import { links } from '../../links';
import { refusedHere } from '../../logic';
import { money, overdue, type Reservation } from '../../servers/logic';
import { ReservationDetail } from '../../servers/parts/ReservationDetail';
import { reservationPlace } from '../../servers/parts/ReservationRows';
import { readyText } from '../../servers/parts/words';
import marketStrings from '../../servers/strings.en.json';
import { type Orders, useTakes } from './orders.data';
import s from './orders.module.css';
import { SORTS, type Sort, type SortId, sorted } from './orders.sort';
import strings from './strings.en.json';

const NO_COLUMNS: readonly never[] = [];
const STATES = ['all', 'pending', 'fulfilled', 'refunded'] as const;
type StateFilter = (typeof STATES)[number];
const SORT_KEY = {
  name: 'col.res.name', ordered: 'res.fact.ordered', state: 'col.res.state', ready: 'col.res.ready', term: 'col.res.term', paid: 'col.res.paid', specs: 'col.res.specs',
} as const satisfies Record<SortId, string>;

export function OrdersWindow({ orders }: { orders: Orders }) {
  const w = useStrings(strings);
  const m = useStrings(marketStrings);
  const { read, now, all } = orders;
  const [order, , close] = useDrawerParam('order');
  const [, turn] = useSearchParam('order');
  const takes = useTakes(now);
  const go = useGo();
  const one = order && order !== 'all' ? all.find((r) => r.id === order) : undefined;
  const computers = usePageLink('computers');
  const serverId = computers ? one?.serverId : undefined;
  const openServer = (id: string) => (computers?.kind === 'hub' ? go(computersLinks.server(id)) : computers && followPageLink(computers, go));

  const stateWord = (x: Reservation['state']) => (x === 'pending' ? w('coming') : m(`res.state.${x}`));
  const state = (r: Reservation): ThingState => r.state === 'pending'
    ? overdue(r, now) ? { tone: 'wait', label: readyText(m, r.readyBy, now).text } : { tone: 'soon', label: w('coming') }
    : { tone: r.state === 'fulfilled' ? 'on' : 'off', label: stateWord(r.state) };
  const ordered = (r: Reservation) => (r.createdAt ? w('ordered', { date: formatDate(r.createdAt) }) : '');
  const about = (r: Reservation) => (r.state === 'pending' ? overdue(r, now) ? takes(r) : `${w('coming')}. ${takes(r)}`
    : r.createdAt && r.days !== null ? w('ordered.term', { date: formatDate(r.createdAt), term: m('res.days', { n: formatNumber(r.days) }) }) : ordered(r));

  // From ten orders on: search by name, place, state or number, one status alone, and another sorting.
  const [only, setOnly] = useState<StateFilter>('all');
  const [sort, setSort] = useState<Sort | null>(null);
  const many = all.length >= 10 || read.hasMore;
  const view = useDataView<Reservation>({
    rows: all, columns: NO_COLUMNS, getRowId: (r) => r.id, param: 'ord',
    search: (r) => [r.name, r.city, r.country, m(`res.state.${r.state}`), stateWord(r.state), r.id],
  });
  const found = !many ? all : view.matchedRows.filter((r) => only === 'all' || r.state === only);
  const shown = many && sort ? sorted(found, sort) : found;
  const none = all.length === 0;

  return (
    <Drawer
      sign="server"
      size="md"
      resizeKey="billing-orders"
      overlayId="billing-orders"
      isOpen={!!order}
      onOpenChange={(o) => (o ? undefined : close())}
      title={one ? one.name || m('res.unnamed') : w('title')}
      subtitle={one ? about(one) : w('sub')}
      actions={<IconButton icon="reload" label={w('refresh')} busy={read.isPending} onPress={() => void read.refetch()} />}
      cancel={false}
      {...(one ? { onBack: () => turn('all', { replace: true }) } : {})}
      {...(serverId ? { primary: <Button variant="primary" onPress={() => openServer(serverId)}>{w('open')}</Button> } : {})}
    >
      {read.isPending && none ? <Skeleton variant="detail" rows={5} /> : (
        <Stack gap={4}>
          {read.error ? (
            <Band tone="warn" error={read.error} actions={refusedHere(read.error) ? undefined : <Button size="sm" onPress={() => void read.refetch()}>{w('again')}</Button>}>{m('res.error')}</Band>
          ) : null}
          {one ? <ReservationDetail reservation={one} now={now} /> : none ? read.error ? null : (
            <Stack gap={2} align="start">
              <RowNote>{m('res.empty.body')}</RowNote>
              <Button onPress={() => go(links.servers())}>{m('res.empty.action')}</Button>
            </Stack>
          ) : (
            <>
              {order && order !== 'all' && <RowNote>{m('res.notFound')}</RowNote>}
              {many && (
                <div className={s.tools}>
                  <ListSearch view={view} label={m('res.search')} className={s.find} />
                  <div className={s.state}>
                    <PlainPick<StateFilter> label={m('res.filter.state')} value={only} onChange={setOnly}
                      options={STATES.map((x) => ({ value: x, label: x === 'all' ? m('res.all') : stateWord(x) }))} />
                  </div>
                  <ActionMenu icon="chevrons-up-down" size="toolbar" label={m('filter.sort')} items={[
                    ...SORTS.map((id) => {
                      const active = sort?.id === id;
                      return {
                        id, label: m(SORT_KEY[id]),
                        icon: active ? sort.desc ? 'arrow-down' as const : 'arrow-up' as const : undefined,
                        description: active ? m(sort.desc ? 'sort.descending' : 'sort.ascending') : undefined,
                        onAction: () => setSort({ id, desc: active && !sort.desc }),
                      };
                    }),
                    { id: 'reset', label: m('sort.reset'), onAction: () => setSort(null) },
                  ]} />
                </div>
              )}
              {shown.length === 0 ? <RowNote>{m('res.noMatch')}</RowNote> : (
                <Rows label={w('title')}>
                  {shown.map((r) => (
                    <ThingRow key={r.id} sign="server" name={r.name || m('res.unnamed')} line={reservationPlace(r) ?? ordered(r)} state={state(r)}
                      end={r.paidCents === null ? <InfoTip within text={w('amount.why')} subject={m('col.res.paid')}>{m('res.notShown')}</InfoTip> : money(r.paidCents)} onPress={() => turn(r.id)} />
                  ))}
                </Rows>
              )}
            </>
          )}
          {!one && read.moreError ? <Band tone="warn" error={read.moreError}>{m('res.moreFailed')}</Band> : null}
          {!one && read.hasMore && (
            <Stack gap={2} align="start">
              {/* How many are read: a search finds only among these. */}
              {read.data && <RowNote>{w('read', { n: formatNumber(all.length), all: formatNumber(read.data.total) })}</RowNote>}
              <Button busy={read.loadingMore} onPress={read.more}>{w('more')}</Button>
            </Stack>
          )}
        </Stack>
      )}
    </Drawer>
  );
}
