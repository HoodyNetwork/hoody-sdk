// Prices: every domain ending Hoody offers, with the first year (and the list price while a first-year discount runs),
// every year after, renewing after expiry and restoring, and the terms allowed.
// The header leads on to Find a domain.
import { hostEnv } from '@core';
import { AnatomySection, Button, CellLines, DataTable, EmptyState, Row, RowNote, StatusPill, Switch, createColumnHelper, formatDate, statusPillMetrics, useContainerNarrow, useDataView, useGo, useSearchParam, useStrings, type DataViewOptions, type ViewFilter } from '@kit';
import { createContext, useContext, useMemo } from 'react';
import { Frame, Surface } from './Frame';
import { useBuyable } from '../buying';
import { useLimits, useTlds } from '../data';
import { cents, firstYearCents, longestOrder, lowestFirstYear, noLateRenewal, popularEndings, priceWords, renewJumps, type Tld } from '../logic';
import strings from '../strings.en.json';
import { Amount, ListSort, LowestPrice, NAME_METRICS, Name, POPULAR, RenewalNote } from './Collection';
import { useViews, type T } from './common';

const col = createColumnHelper<Tld>();
/** What the price list's search reads of an ending ("dev" and ".dev"): one function for every render. */
const searchTld = (r: Tld): string[] => [r.tld, `.${r.tld}`];

/** The px a pill's check needs beyond the dot its metrics count, the words drawn a little larger than measured included. */
const CHECK_ROOM = 18;
/** The px a long ending (".accountants") needs beyond its measured width, for the same reason: it never breaks inside. */
const NAME_ROOM = 18;

// The columns define the view's sort keys. Read its filtered comparison only when drawing the cells.
const LowestEnding = createContext<Tld | undefined>(undefined);

function Ending({ offer }: { offer: Tld }) {
  const lowest = useContext(LowestEnding);
  return (
    <CellLines>
      <Name name={`.${offer.tld}`} />
      {offer === lowest && <LowestPrice />}
    </CellLines>
  );
}

/** How many years one order takes. */
const termWords = (t: T, r: Tld, perOrder: Parameters<typeof longestOrder>[1]): string => {
  if (r.minYears === null) return t('notYet');
  const max = longestOrder(r, perOrder);
  if (max === null) return t('find.minimum', { count: r.minYears });
  // While a first-year discount runs, only the shortest term is sold (checkout and the API take no more).
  return r.minYears === max || r.discount ? t('quote.years', { count: r.minYears }) : t('price.years', { min: r.minYears, max });
};

/** An ending's first-year words: the price, or a running discount's price with its list price and end date. */
const firstWords = (t: T, r: Tld): string => {
  const p = priceWords(r);
  if (!p.first) return t('notYet');
  return p.list && p.discountEnds ? t('price.discountedShort', { price: p.first, list: p.list, date: formatDate(p.discountEnds) }) : p.first;
};

/** The price list as a page of its own (a terminal; on the web it stands under the search of Find a domain). */
export function Prices() {
  const t = useStrings(strings);
  const go = useGo();
  const views = useViews('prices');
  const buyable = useBuyable();
  return (
    <Frame title={t('prices.title')} why={t('prices.subtitle')} primary={{ label: t(buyable ? 'buy.domain' : 'find.go'), icon: 'search', onPress: () => go('/domains/new') }} views={views}>
      <PriceList />
    </Frame>
  );
}

/** Every ending with its prices. `param` keeps its address keys apart from another table's on the same page; `calm` puts
 *  the two fees after expiry and the terms behind the table's own view menu. */
export function PriceList({ param = '', calm = false }: { param?: string; calm?: boolean }) {
  const t = useStrings(strings);
  const tlds = useTlds();
  const perOrder = useLimits().data?.yearsPerOrder;
  const [sort] = useSearchParam(`${param}sort`);
  // The WHOIS privacy column, once the catalogue says it for an ending (an older one says nothing: no column).
  const privacyKnown = (tlds.data ?? []).some((r) => r.whoisPrivacy !== null);
  const compact = useContainerNarrow(privacyKnown ? 1140 : 990);
  const columns = useMemo(
    () => [
      // Measured in the name's own type, with room for the lowest-price tag on any row (a filter can move it), so
      // ".studio" never breaks and the tag is never cut.
      col.accessor((r) => `.${r.tld}`, { id: 'tld', header: t('col.ending'), meta: calm ? { pinned: true, minWidth: 180, grow: 1, wraps: true, listWraps: true } : { pinned: true, size: 'fit', fitText: (r: Tld) => `.${r.tld}`, fitMetrics: NAME_METRICS, fitPad: NAME_ROOM, fitTag: () => t('price.lowest'), minWidth: 72, maxWidth: 116, wraps: true, listWraps: true }, cell: (c) => <Ending offer={c.row.original} /> }),
      col.accessor(firstYearCents, {
        id: 'first',
        header: t(calm ? 'col.firstYear' : 'prices.register'),
        // Shares room evenly with the other columns so Ending never leaves a wide gap before Register.
        meta: { priority: 1, align: 'end', wraps: true, listLabel: true, listWraps: true, ...(calm ? { width: '280px' } : { minWidth: 190, grow: 1 }), cut: 'never', fitText: (r: Tld) => firstWords(t, r) },
        cell: (c) => {
          const p = priceWords(c.row.original);
          const min = c.row.original.minYears;
          return (
            <CellLines>
              <Amount value={p.first ?? t('notYet')} />
              {p.first && p.then !== p.first && !c.table.getColumn('then')?.getIsVisible() && <RenewalNote price={p.then} />}
              {min && min > 1 && !c.table.getColumn('years')?.getIsVisible() ? <RowNote>{t('find.minimum', { count: min })}</RowNote> : null}
              {p.list && p.discountEnds ? <RowNote>{t('prices.off', { price: p.list, date: formatDate(p.discountEnds) })}</RowNote> : null}
            </CellLines>
          );
        },
      }),
      col.accessor((r) => r.renewCents ?? null, {
        id: 'then', header: t(calm ? 'col.thenYear' : 'prices.renew'), meta: { ...(calm ? { width: '180px' } : { minWidth: 110, grow: 1 }), priority: 1, align: 'end', listLabel: true, listWraps: true },
        // Louder when it is at least twice the first year's price (a cheap first year that renews dear).
        cell: (c) => {
          const r = c.row.original;
          const p = cents(r.renewCents);
          return p && renewJumps(firstYearCents(r), r.renewCents) ? <CellLines><Amount value={p} /><RowNote>{t('price.renewJump')}</RowNote></CellLines> : <Amount value={p ?? t('notYet')} />;
        },
      }),
      ...(privacyKnown
        ? [col.accessor((r) => (r.whoisPrivacy === true ? 1 : 0), {
            // As wide as its words in every language, with the check before them: never cut.
            id: 'privacy', header: t('col.privacy'), meta: { size: 'fit' as const, minWidth: 160, priority: 2, list: 'status' as const, fitMetrics: statusPillMetrics(true), fitPad: CHECK_ROOM, fitText: (r: Tld) => (r.whoisPrivacy === true ? t('price.privacyIncluded') : '') },
            cell: (c) => (c.row.original.whoisPrivacy === true ? <StatusPill plain icon="check" tone="ok">{t('price.privacyIncluded')}</StatusPill> : ''),
          })]
        : []),
      // An ending with no grace period offers no renewal after expiry, and no restore price means no restore can be made:
      // both "Not offered" (never "not available yet").
      col.accessor((r) => r.postExpiryCents ?? null, { id: 'late', header: t('col.lateRenew'), meta: { defaultHidden: calm, minWidth: 150, grow: 1, priority: 3, align: 'end', listLabel: t('price.lateLabel'), listWraps: true, tip: t('price.lateTip') }, cell: (c) => <RowNote>{noLateRenewal(c.row.original) ? t('price.notOffered') : cents(c.row.original.postExpiryCents) ?? t('notYet')}</RowNote> }),
      col.accessor((r) => r.restoreCents ?? null, { id: 'restore', header: t('col.restore'), meta: { defaultHidden: calm, minWidth: 120, grow: 1, priority: 4, align: 'end', listLabel: true, listWraps: true, tip: t('price.restoreTip') }, cell: (c) => <RowNote>{cents(c.row.original.restoreCents) ?? t('price.notOffered')}</RowNote> }),
      // What one order takes, as checkout offers it (an ending's own 10 years would promise more than can be bought).
      col.accessor((r) => (r.minYears !== null ? longestOrder(r, perOrder) : null), {
        id: 'years',
        header: t('col.years'),
        meta: { defaultHidden: calm, minWidth: 124, grow: 1, priority: 3, wraps: true, list: 'tail', listWraps: true },
        cell: (c) => termWords(t, c.row.original, perOrder),
      }),
      // The everyday prices on one line, the recovery fees quiet under them; what those two fees are is said once, under the list.
      col.display({
        id: 'costs', meta: { table: false, list: 'meta', listWraps: true },
        cell: ({ row: { original: r } }) => {
          const p = priceWords(r);
          const late = `${t('price.lateLabel')}: ${noLateRenewal(r) ? t('price.notOffered') : cents(r.postExpiryCents) ?? t('notYet')}`;
          // The calm list names a fee only where there is one: "Not offered" on every ending says nothing.
          const fees = [
            calm && noLateRenewal(r) ? '' : late,
            calm && cents(r.restoreCents) === null ? '' : `${t('price.restoreLabel')}: ${cents(r.restoreCents) ?? t('price.notOffered')}`,
          ].filter(Boolean).join(' · ');
          return (
            <CellLines>
              <Row gap={4} wrap>
                <Row gap={1}><RowNote>{t(calm ? 'col.firstYear' : 'prices.register')}</RowNote><Amount value={p.first ?? t('notYet')} /></Row>
                <Row gap={1}>
                  <RowNote>{t(calm ? 'col.thenYear' : 'prices.renew')}</RowNote>
                  {p.then && renewJumps(firstYearCents(r), r.renewCents)
                    ? <StatusPill plain icon="warn" tone="warn" tip={t('price.renewJumpTip')}>{p.then}</StatusPill>
                    : <Amount value={p.then ?? t('notYet')} />}
                </Row>
              </Row>
              {p.list && p.discountEnds ? <RowNote>{t('prices.off', { price: p.list, date: formatDate(p.discountEnds) })}</RowNote> : null}
              {fees ? <RowNote>{fees}</RowNote> : null}
              {/* A list has no columns to switch on: the calm list says the term here. */}
              {calm ? <RowNote>{termWords(t, r, perOrder)}</RowNote> : null}
            </CellLines>
          );
        },
      }),
    ],
    [t, privacyKnown, perOrder, calm],
  );
  // The popular endings, as Find a domain shows them: the catalogue's ranked endings, else the page's own list.
  const popular = useMemo(() => new Set(popularEndings(tlds.data, POPULAR)), [tlds.data]);
  // The filters and the grouping, stable between renders (the kit's contract): the view recounts only when they change.
  const filters = useMemo<readonly ViewFilter<Tld>[]>(() => [
    { id: 'offer', label: t('filter.offer'), value: (r) => (r.discount ? 'yes' : 'no'), options: [{ value: 'yes', label: t('price.withDiscount') }, { value: 'no', label: t('price.noDiscount') }] },
  ], [t]);
  // Group before paging so popular endings are on the first page even in a long catalogue.
  const group = useMemo<DataViewOptions<Tld>['group']>(() => (sort ? undefined : {
    // Only an ending on sale is popular (an unpriced one of the page's own list is not, as on Find).
    key: (r) => (r.registerCents !== null && popular.has(r.tld.toLowerCase()) ? 'popular' : 'rest'),
    order: ['popular', 'rest'],
    label: (key) => t(key === 'popular' ? 'prices.popular' : 'prices.all'),
  }), [sort, popular, t]);
  const view = useDataView<Tld>({
    rows: tlds.data,
    columns,
    getRowId: (r) => r.tld,
    search: searchTld,
    filters,
    group,
    pageSize: calm ? 12 : 50,
    ...(param && { param }),
    isLoading: tlds.isPending,
    error: tlds.error ?? undefined,
  });
  const lowest = lowestFirstYear(view.matchedRows, (r) => r);
  const web = hostEnv().browserPage === true;
  const cheapest = view.sort?.id === 'first' && !view.sort.desc;
  const cheapestFirst = (on: boolean) => view.setSort(on ? { id: 'first', desc: false } : undefined);
  return (
      <Surface title={t('prices.listTitle')} sign="wallet">
      <LowestEnding.Provider value={lowest}>
        <AnatomySection id="domains-prices" headless title={t('prices.listTitle')} note={compact ? `${t('prices.note')} ${t('prices.lateNote')}` : t('prices.note')} state={{ kind: 'ready' }} flush>
          <DataTable
            label={t('prices.listTitle')}
            columns={columns}
            view={view}
            toolbarSize="32"
            presentation={compact ? 'list' : 'auto'}
            railLayout={{ standalone: compact }}
            toolbarEnd={
              <Row gap={2} wrap>
                {/* One button with its words in it: a loose switch beside the sort sign read as one without a name. */}
                {web ? <Button size="sm" chip={false} {...(cheapest ? { icon: 'check' as const } : {})} pressed={cheapest} onPress={() => cheapestFirst(!cheapest)}>{t('prices.cheapest')}</Button>
                  : <Switch label={t('prices.cheapest')} isSelected={cheapest} onChange={cheapestFirst} />}
                {compact && <ListSort view={view} fields={{
                  tld: t('col.ending'), first: t('prices.register'), then: t('prices.renew'),
                  ...(privacyKnown ? { privacy: t('col.privacy') } : {}),
                  late: t('col.lateRenew'), restore: t('col.restore'), years: t('col.years'),
                }} />}
              </Row>
            }
            onRetry={() => void tlds.refetch()}
            onRefresh={() => void tlds.refetch()}
            noMatch={t('noMatch')}
            countLabel={(n) => t('prices.count', { count: n })}
            storageKey={calm ? 'domains-prices-calm' : 'domains-prices'}
            empty={<EmptyState icon="globe" title={t('prices.empty.title')} body={t('prices.empty.body')} />}
          />
        </AnatomySection>
      </LowestEnding.Provider>
      </Surface>
  );
}
