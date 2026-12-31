// Wallet > Money in and out: one sentence about this month, the months before it side by side, then every payment.
import { Button, CellLines, DataTable, ErrorState, Link, MarkCell, PixelSign, RowNote, Skeleton, StatusPill, type PixelSignName, byLocale, createColumnHelper, formatDate, useDataView, useGo, useIsPhone, useNow, useSearch, useStrings, useWindowTitleDetail } from '@kit';
import { Area, EmptyScene } from '@kit/look';
import { useEffect, useMemo, useState } from 'react';
import { useBalance } from '../data';
import { links } from '../links';
import { cents, spendOf } from '../logic';
import { useMovements, useNewest } from './data';
import { KINDS, LIMIT, STATES, type Month, type Movement, monthKey, monthsIn, movementsQuery } from './logic.pure';
import s from './Movements.module.css';
import { OpenDocument } from './OpenDocument';
import strings from './strings.en.json';

type W = ReturnType<typeof useStrings<typeof strings>>;
const PAGE = 20;
/** The months that stand side by side. */
const SHOWN = 6;
const BAR = 88;

const long = byLocale((l) => new Intl.DateTimeFormat(l, { month: 'long', timeZone: 'UTC' }));
const heading = byLocale((l) => new Intl.DateTimeFormat(l, { month: 'long', year: 'numeric', timeZone: 'UTC' }));
const first = (id: string) => new Date(`${id}-01T00:00:00Z`);

export function Movements({ banned }: { banned: boolean }) {
  const w = useStrings(strings);
  useWindowTitleDetail(w('title'));
  const newest = useNewest();
  // One failed read is said once, above.
  const none = (newest.data?.total === 0 && !newest.isError) || (newest.isError && !newest.data);
  return (
    <>
      <Sheet w={w} />
      {none ? null : <List w={w} />}
      <OpenDocument banned={banned} />
    </>
  );
}

function Sheet({ w }: { w: W }) {
  const newest = useNewest();
  const balance = useBalance();
  const go = useGo();
  const now = useNow(true, 60_000);
  const months = useMemo(() => (newest.data ? monthsIn(newest.data, now) : []), [newest.data, now]);
  const holds = spendOf(balance.isError ? null : balance.data).spendableCents;
  const m = months[0], month = long().format(now);
  const said = m && { month, in: cents(m.in), out: cents(m.out) };
  return (
    <Area title={w('title')} className={s.sheet}>
      {newest.isPending ? <div className={s.wait}><Skeleton variant="text" rows={3} /></div>
        : !newest.data ? <ErrorState size="sm" title={w('failed')} error={newest.error} onRetry={() => void newest.refetch()} retrying={newest.isFetching} />
          : newest.data.total === 0 ? <EmptyScene scene="billing" title={w('empty.title')} why={w('empty.why')} action={<Button icon="plus" onPress={() => go(links.funds(links.movements))}>{w('empty.add')}</Button>} />
            : (
              <>
                <p className={s.sentence}>
                  <bdi>{!said ? w('many', { count: LIMIT, month }) : w(m.in && m.out ? 'both' : m.in ? 'onlyIn' : m.out ? 'onlyOut' : 'still', said)}</bdi>
                  {holds !== null && <bdi className={s.then}>{w('holds', { amount: cents(holds) })}</bdi>}
                </p>
                {months.length > 1 && <Months w={w} months={months.slice(0, SHOWN).reverse()} />}
              </>
            )}
    </Area>
  );
}

/** Two bars for each month: blue is what came in, black what went out. */
function Months({ w, months }: { w: W; months: readonly Month[] }) {
  const top = Math.max(1, ...months.flatMap((m) => [m.in, m.out]));
  const high = (c: number) => (c ? Math.max(3, Math.round((c / top) * BAR)) : 0);
  return (
    <ol className={s.months} aria-label={w('months')} style={{ gridTemplateColumns: `repeat(${months.length}, minmax(0, 1fr))` }}>
      {months.map((m) => (
        <li key={m.id}>
          <span className={s.bars} aria-hidden="true" style={{ blockSize: BAR }}><i style={{ blockSize: high(m.in) }} /><i data-out="" style={{ blockSize: high(m.out) }} /></span>
          <strong>{long().format(first(m.id))}</strong>
          <span className={s.in}>{w('in', { amount: cents(m.in) })}</span>
          <span className={s.out}>{w('out', { amount: cents(m.out) })}</span>
        </li>
      ))}
    </ol>
  );
}

const SIGN: Readonly<Record<Movement['kind'], PixelSignName>> = { payment: 'wallet', debit: 'server', refund: 'wallet', credit: 'wallet', adjustment: 'wallet' };
const signOf = (r: Movement): PixelSignName => (r.bought === 'AI balance' || r.pot === 'ai' ? 'ai' : r.bought?.startsWith('Domain') ? 'web' : r.bought === 'Computer image' ? 'disk' : SIGN[r.kind]);

/** What it was, in one line: the API's own words name the server or the domain, so they lead. */
const nameOf = (w: W, r: Movement): string => (r.by ? w(`by.${r.by}`) : r.bought === 'AI balance' ? w('ai') : (r.about ?? r.bought ?? w(`kind.${r.kind}`)));
const noteOf = (w: W, r: Movement): string | null =>
  r.pot === 'ai' ? w('pot.ai') : r.pot === 'referral' ? w('pot.referral') : r.referral > 0 ? w('partly', { amount: cents(r.referral) }) : null;

/** Opens the document over this list, as it is searched, filtered and paged now. */
function DocLink({ w, id, number }: { w: W; id: string; number: string }) {
  const q = new URLSearchParams(useSearch());
  q.set('docsel', id);
  return <Link href={`/billing?${q}`} aria-label={w('openDoc', { number })}>{number}</Link>;
}

function useColumns(w: W, phone: boolean) {
  return useMemo(() => {
    const col = createColumnHelper<Movement>();
    return [
      col.accessor((r) => nameOf(w, r), {
        id: 'what', header: w('col.what'), enableSorting: false,
        meta: { pinned: true, priority: 1, list: 'primary', wraps: true, listWraps: true, minWidth: 200 },
        cell: ({ row: { original: r } }) => {
          const note = noteOf(w, r), open = r.state !== 'completed';
          return (
            <MarkCell mark={<PixelSign name={signOf(r)} />}>
              <CellLines>
                <strong className={s.what}><bdi>{nameOf(w, r)}</bdi></strong>
                {note && <RowNote>{note}</RowNote>}
                {phone && open && <StateWord w={w} r={r} />}
                {phone && r.at && <RowNote>{formatDate(r.at)}</RowNote>}
                {phone && r.document && <RowNote><DocLink w={w} id={r.document.id} number={r.document.number} /></RowNote>}
              </CellLines>
            </MarkCell>
          );
        },
      }),
      col.accessor('state', {
        id: 'state', header: w('filter.state'), enableSorting: false,
        meta: { width: '116px', priority: 1, list: false },
        // What went through needs no word; the others do.
        cell: ({ row: { original: r } }) => (r.state === 'completed' ? null : <StateWord w={w} r={r} />),
      }),
      // On a phone the day and the document stand right under the name, so every row is equally close.
      col.accessor('at', { id: 'date', header: w('col.date'), meta: { width: '128px', priority: 1, list: phone ? false : 'meta' }, cell: (c) => (c.getValue() ? formatDate(c.getValue()!) : null) }),
      col.accessor((r) => r.document?.number ?? '', {
        id: 'doc', header: w('col.doc'), enableSorting: false,
        meta: { width: '216px', priority: 2, list: phone ? false : 'meta' },
        cell: ({ row: { original: r } }) => (r.document ? <DocLink w={w} id={r.document.id} number={r.document.number} /> : null),
      }),
      col.accessor('cents', {
        id: 'amount', header: w('col.amount'),
        meta: { width: '120px', align: 'end', priority: 1, list: 'status' },
        cell: ({ row: { original: r } }) => <MarkCell gutter={false} weight="strong"><span className={s.amount} {...(r.state === 'completed' ? {} : { 'data-off': '', title: offWords(w, r) })}>{`${r.cents < 0 ? '\u2212' : '+'}${cents(Math.abs(r.cents))}`}</span></MarkCell>,
      }),
    ];
  }, [w, phone]);
}

/** Why a gray amount is in none of the sums. */
const offWords = (w: W, r: Movement): string => w(r.state === 'pending' ? 'off.pending' : 'off.failed');

function StateWord({ w, r }: { w: W; r: Movement }) {
  return <StatusPill dot tip={offWords(w, r)} tone={r.state === 'failed' ? 'danger' : r.state === 'pending' ? 'info' : 'neutral'}>{w(`state.${r.state}`)}</StatusPill>;
}

function List({ w }: { w: W }) {
  const columns = useColumns(w, useIsPhone());
  const [ask, setAsk] = useState<Record<string, string> | null>(null);
  const read = useMovements(ask ?? {}, { enabled: ask !== null });
  const view = useDataView<Movement>({
    rows: ask ? read.data?.rows : undefined,
    columns,
    getRowId: (r) => r.id,
    search: ['what'],
    filters: [
      { id: 'kind', label: w('filter.kind'), value: (r) => r.kind, options: KINDS.map((k) => ({ value: k, label: w(`kind.${k}`) })), apply: false },
      { id: 'state', label: w('filter.state'), value: (r) => r.state, options: STATES.map((k) => ({ value: k, label: w(`state.${k}`) })), apply: false },
    ],
    sort: '-date',
    pageSize: PAGE,
    param: 'mv',
    server: { total: read.data?.total, isLoading: !ask || read.isPending, error: read.error },
  });
  const { query, setPage } = view;
  const want = movementsQuery({ q: query.q, page: query.page, pageSize: PAGE, sort: query.sort, kind: query.filters.kind, state: query.filters.state });
  if (JSON.stringify(want) !== JSON.stringify(ask)) setAsk(want);
  // The list became shorter than the page one is on.
  const last = read.isSuccess && !read.isFetching && !read.isPlaceholderData ? Math.max(1, Math.ceil(read.data.total / PAGE)) : null;
  useEffect(() => { if (last !== null && query.page > last) setPage(last); }, [last, query.page, setPage]);
  const byDay = !query.sort || query.sort.replace(/^-/, '') === 'date';
  const ids = [...new Set((read.data?.rows ?? []).map((r) => monthKey(r.at)).filter((x): x is string => !!x))];
  return (
    <Area sign="list" title={w('list')}>
      <DataTable<Movement>
        label={w('list')}
        view={view}
        columns={columns}
        search={w('search')}
        onRetry={() => void read.refetch()}
        onRefresh={() => void read.refetch()}
        noViewMenu
        fill={false}
        countLabel={(n) => w('count', { count: n })}
        {...(byDay ? { groupBy: (r: Movement) => monthKey(r.at), groups: ids.map((id) => ({ id, label: heading().format(first(id)), level: 3 as const, countLabel: '' })), groupHeader: 'plain' as const } : {})}
        noMatch={w('noMatch')}
        emptySpec={{ icon: 'wallet', title: w('empty.title'), body: w('empty.why') }}
      />
    </Area>
  );
}
