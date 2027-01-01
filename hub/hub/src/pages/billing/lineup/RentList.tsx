// Bare metal for rent: every machine as an object on a row of one height. A row says only what differs; what all of them have stands
// once above. A press on the row opens it in place, its button goes to the Get a server window.
import { Button, CountryFlag, Disclosure, FilterChips, Icon, SR_ONLY, TextButton, createColumnHelper, formatMemory, formatStorage, formatNumber, keepUnits, useDataView, useIsPhone, useSearch, useStrings, type ViewFilter } from '@kit';
import { listingRules } from '@core';
import { ListSearch } from '@kit/data/ListSearch';
import { Illustration } from '@kit/illus/Illustration';
import { Area } from '@kit/look';
import { PlainPick } from '@kit/pick';
import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { openHref } from '../getserver/offers.pure';
import { useOpensWindow } from '../late';
import { BANDWIDTH_RANGE, CORES_RANGE, DISK_RANGE, DISK_TYPES, PRICE_RANGE, RAM_RANGE, TRAFFIC_RANGE, factsOf, money, ramTypeKey, rowOf, saleEnds, searchWords, trafficValue } from '../servers/logic';
import { countryName, localCountryName } from '../servers/parts/words';
import marketStrings from '../servers/strings.en.json';
import { useMayBuy } from './MayBuy';
import { MakerMark, Rack, splitMaker } from './Rack';
import { RentHead } from './RentHead';
import { drivesOf, few, machineCount, type Offer } from './offers.pure';
import { codeLine, drivesLine, isInstant, notForLine, payLine, readyWords, setupLine, spotName, type W } from './words';
import page from './lineup.module.css';
import s from './rent.module.css';

const FIRST_FILTERS = 6;
/** On a phone the list starts with its first machines, under one button that shows all of them. */
const FIRST_ON_PHONE = 3;
const BLOCKS = 10;
const col = createColumnHelper<Offer>();
const readyHours = (o: Offer): number => (o.ready.k === 'now' ? 0 : o.ready.k === 'hours' ? o.ready.n : o.ready.k === 'days' ? o.ready.n * 24 : Number.MAX_SAFE_INTEGER);
const COLUMNS = [
  col.accessor((o) => o.monthCents ?? Number.MAX_SAFE_INTEGER, { id: 'from' }),
  col.accessor((o) => o.cores, { id: 'cores' }),
  col.accessor((o) => o.ramGb, { id: 'ram' }),
  col.accessor((o) => o.diskGb, { id: 'disk' }),
  col.accessor((o) => o.netMbps, { id: 'bandwidth' }),
  col.accessor(readyHours, { id: 'delivery' }),
  col.accessor((o) => (o.places[0] ? spotName(o.places[0]) : ''), { id: 'location' }),
  col.accessor('name', { id: 'cpu' }),
];
/** Each order the way one looks for it: the cheapest, the largest, the soonest first. */
/** The dropdown's entries: name, the column it sorts by, falling or rising. */
const ORDERS = [
  ['from', 'from', false], ['dear', 'from', true], ['cores', 'cores', true], ['ram', 'ram', true], ['disk', 'disk', true], ['bandwidth', 'bandwidth', true],
  ['delivery', 'delivery', false], ['location', 'location', false], ['cpu', 'cpu', false],
] as const;
type Order = (typeof ORDERS)[number][0];
/** The entry of a sorting; one that an old link turned round shows its column's entry. */
const orderOf = (sort: { id: string; desc: boolean } | null | undefined): Order =>
  (ORDERS.find((x) => x[1] === sort?.id && x[2] === sort.desc) ?? ORDERS.find((x) => x[1] === sort?.id) ?? ORDERS[0])[0];

/** So many more are drawn at a press. */
const PAGE = 50;

export interface RentListProps {
  w: W;
  offers: readonly Offer[];
  banned: boolean;
  /** This page's own address, which the window returns to. */
  from: string;
  /** What a row shows when it is opened. */
  detail: (o: Offer) => ReactNode;
  onAsk: (() => void) | null;
  /** The term chosen over the cards, which the prices here follow; null: there is no switch. */
  months: number | null;
  /** The largest shared plan, whose numbers the head puts beside a machine's. */
  plan: Offer | null;
}

export function RentList({ w, offers, banned, from, detail, onAsk, months, plan }: RentListProps) {
  const m = useStrings(marketStrings);
  const sale = useMemo(() => offers.filter((o) => o.onSale), [offers]);
  const gone = useMemo(() => offers.filter((o) => !o.onSale), [offers]);
  const countries = useMemo(() => [...new Set(sale.flatMap((o) => o.places.map((p) => p.country)).filter(Boolean))].sort(), [sale]);
  const ramKinds = useMemo(() => [...new Set(sale.map((o) => o.ramType && ramTypeKey(o.ramType)).filter(Boolean))].sort(), [sale]);
  const filters = useMemo<readonly ViewFilter<Offer>[]>(() => [
    { id: 'country', label: w('filter.country'), value: (o) => o.places.map((p) => p.country), options: countries.map((c) => ({ value: c, label: localCountryName(c), flag: c })) },
    { id: 'price', label: w('filter.price'), kind: 'range', value: (o) => (o.monthCents === null ? Number.MAX_SAFE_INTEGER : o.monthCents / 100), range: { ...PRICE_RANGE, format: (n) => w('filter.months', { n }) } },
    { id: 'cores', label: w('filter.cores'), kind: 'range', value: (o) => o.cores, range: { ...CORES_RANGE, format: (n) => keepUnits(w('filter.nCores', { n })) } },
    { id: 'ram', label: w('filter.memory'), kind: 'range', value: (o) => o.ramGb, range: { ...RAM_RANGE, format: (n) => formatMemory(n) } },
    { id: 'bandwidth', label: m('filter.bandwidth'), kind: 'range', value: (o) => o.netMbps, range: { ...BANDWIDTH_RANGE, format: (n) => listingRules.bandwidthLine(n) } },
    { id: 'kind', label: w('filter.ready'), value: (o) => (o.listing?.kind === 'offer' ? 'offer' : 'stock'), options: [...(sale.some(isInstant) ? [{ value: 'stock', label: w('filter.ready.now') }] : []), { value: 'offer', label: w('filter.ready.later') }] },
    // An old link may spell a kind in lower case: both spellings find it.
    { id: 'diskType', label: w('filter.diskKind'), kind: 'multi', value: (o) => o.listing?.diskTypes.flatMap((d) => [d, d.toLowerCase()]) ?? null, options: DISK_TYPES.map((d) => ({ value: d, label: d })) },
    { id: 'disk', label: w('filter.disk'), kind: 'range', value: (o) => o.diskGb, range: { ...DISK_RANGE, format: (n) => formatStorage(n) } },
    { id: 'ramType', label: w('filter.ramKind'), kind: 'multi', value: (o) => (o.ramType ? [ramTypeKey(o.ramType), ramTypeKey(o.ramType).toLowerCase()] : null), options: ramKinds.map((r) => ({ value: r, label: r })) },
    { id: 'traffic', label: w('filter.traffic.month'), kind: 'range', value: (o) => (o.listing ? trafficValue(o.listing) : null), range: { ...TRAFFIC_RANGE, format: (n) => keepUnits(w('filter.nTraffic', { n })) } },
    { id: 'unlimited', label: w('filter.traffic'), value: (o) => (o.listing?.trafficUnlimited ? 'yes' : 'no'), options: [{ value: 'yes', label: w('filter.traffic.free') }] },
  ], [w, m, countries, ramKinds, sale]);
  // The sold ones take part, so an old link to one still opens it; they stand folded at the end.
  const view = useDataView<Offer>({
    rows: offers, columns: COLUMNS, getRowId: (o) => o.key, sort: 'from', pageSize: PAGE, more: true,
    search: (o) => (o.listing ? searchWords(o.listing, countryName(o.listing.country)) : [o.name]), filters,
  });
  const asId = view.activeId && !view.activeId.includes(':') ? `machine:${view.activeId}` : view.activeId;
  // A link to one of several equal machines opens the row they share.
  const shared = asId && rowOf(offers.flatMap((o) => o.listing ?? []), asId.replace(/^machine:/, ''));
  const open = shared ? `machine:${shared.id}` : asId;
  useEffect(() => {
    if (open) document.getElementById(`row-${open}`)?.scrollIntoView({ block: 'start' });
  }, [open]);
  const q = useSearch();
  const [every, setEvery] = useState(false);
  const all = every || filters.slice(FIRST_FILTERS).some((f) => q[f.id]);
  const shown = view.rows.filter((o) => o.onSale);
  // Not rented for the term chosen in the switch: below the ones that are, under one line that says so.
  const others = shown.filter((o) => o.notFor !== null);
  const found = view.matchedRows.filter((o) => o.onSale);
  const matched = found.length;
  // On a phone the filters stand behind one button, and the list is cut until the person asks for more: by the button, a
  // search, a filter or a link to one machine.
  const phone = useIsPhone();
  const [asked, setAsked] = useState({ filters: false, rows: false });
  const filtered = filters.some((f) => q[f.id]);
  const tools = !phone || asked.filters || filtered;
  const inTerm = shown.filter((o) => o.notFor === null);
  const cut = phone && !asked.rows && !open && !filtered && !view.q && shown.length > FIRST_ON_PHONE + 1;
  const most = { cores: Math.max(1, ...sale.map((o) => o.cores ?? 0)), ram: Math.max(1, ...sale.map((o) => o.ramGb ?? 0)), disk: Math.max(1, ...sale.map((o) => o.diskGb ?? 0)) };
  const raid = sale.some((o) => o.listing && listingRules.diskLayout(factsOf(o.listing)));
  // Promised over the list only while a machine in stock can be rented; a pre-order's row says its own days.
  const instant = sale.some(isInstant);
  // The switch over the plans rules these prices too: another term than the month is named here.
  const ahead = months === null || months === 1 ? '' : months === 12 ? w('ahead.year') : w('ahead', { count: months });
  const row = (o: Offer) => <Row key={o.key} w={w} o={o} most={most} banned={banned} from={from} isOpen={open === o.key} onOpen={() => view.open(open === o.key ? undefined : o.key, { replace: true })}>{open === o.key ? detail(o) : null}</Row>;
  return (
    <Area sign="server" id="machines" className={page.anchor} title={w('table')} count={matched === sale.length ? machineCount(sale) : w('table.count', { shown: machineCount(found), all: machineCount(sale) })}>
      <RentHead w={w} instant={instant} raid={raid} plan={plan} />
      {ahead && <p className={page.quiet}>{ahead} <TextButton onPress={() => document.getElementById('plans')?.scrollIntoView({ block: 'start', behavior: 'smooth' })}>{w('ahead.change')}</TextButton></p>}
      <div className={s.tools}>
        <ListSearch view={view} label={w('table.search')} className={s.find} />
        {!tools && <Button icon="filter" onPress={() => setAsked({ ...asked, filters: true })}>{w('filter.show')}</Button>}
        {tools && <FilterChips bar filters={all ? view.chips : view.chips.slice(0, FIRST_FILTERS)} onClearAll={view.clearAll} />}
        {tools && !all && <TextButton onPress={() => setEvery(true)}>{w('filter.all')}</TextButton>}
        <div className={s.order}>
          <PlainPick<Order> label={w('order')} value={orderOf(view.sort)} options={ORDERS.map(([id]) => ({ value: id, label: w(`order.${id}`) }))}
            onChange={(id) => { const to = ORDERS.find((x) => x[0] === id); if (to) view.setSort({ id: to[1], desc: to[2] }); }} />
        </div>
      </div>
      <div className={s.box}>
        {/* A link to a machine that has gone meanwhile. */}
        {open && !offers.some((o) => o.key === open) && <p className={page.quiet} role="status">{w('table.gone')}</p>}
        {!matched && sale.length > 0 && <p className={page.quiet}>{w('table.none')} <TextButton onPress={view.clearAll}>{w('table.clear')}</TextButton></p>}
        <ul className={s.rent} data-coded={sale.some((o) => o.code) ? '' : undefined} aria-label={w('table')}>
          {(cut ? (inTerm.length ? inTerm : others).slice(0, FIRST_ON_PHONE) : inTerm).map(row)}
          {!cut && others[0] && <li className={s.others}>{others.every((o) => o.listing?.terms.every((x) => x.days === 30)) ? w('notFor.monthly') : notForLine(w, others[0])}</li>}
          {!cut && others.map(row)}
          {!cut && onAsk && (
            <li className={s.machine} data-ask="">
              <div className={s.line}>
                <span className={s.art}><Illustration name="support" px={40} /></span>
                <div className={s.who}><h3>{w('table.missing')}</h3><p>{w('table.missing.why')}</p></div>
                <div className={s.go}><Button chip={false} onPress={onAsk}>{w('none.ask')}</Button></div>
              </div>
            </li>
          )}
        </ul>
        {cut && <Button onPress={() => setAsked({ ...asked, rows: true })}>{w('table.all', { count: machineCount(found) })}</Button>}
        {!cut && view.canShowMore && matched > shown.length && <Button size="sm" onPress={view.showMore}>{w('table.more', { count: Math.min(PAGE, matched - shown.length) })}</Button>}
        {gone.length > 0 && (
          <div className={s.gone}>
            <Disclosure key={gone.some((o) => o.key === open) ? 'open' : 'shut'} level={3} title={w('gone', { count: gone.length })} defaultExpanded={gone.some((o) => o.key === open)}>
              <ul className={s.rent} data-coded={gone.some((o) => o.code) ? '' : undefined} aria-label={w('gone', { count: gone.length })}>{gone.map(row)}</ul>
            </Disclosure>
          </div>
        )}
      </div>
    </Area>
  );
}

function Row({ w, o, most, banned, from, isOpen, onOpen, children }: { w: W; o: Offer; most: { cores: number; ram: number; disk: number }; banned: boolean; from: string; isOpen: boolean; onOpen: () => void; children: ReactNode }) {
  const opens = useOpensWindow();
  const may = useMayBuy().machine;
  const { maker, model } = splitMaker(o.name);
  const place = o.places[0];
  const ends = saleEnds(o.listing?.terms ?? []);
  const differs = o.firstCents !== o.monthCents || ends || o.code?.today === false;
  return (
    <li id={`row-${o.key}`} className={s.machine} data-open={isOpen ? '' : undefined} data-off={o.onSale ? undefined : ''}>
      <div className={s.line} data-coded={o.code ? '' : undefined} data-two-prices={o.monthCents !== null && differs && o.onSale ? '' : undefined}>
        <span className={s.art}><Rack drives={drivesOf(o) ?? 1} /></span>
        <div className={s.who}>
          <h3>{maker && <MakerMark maker={maker} />}<button type="button" className={s.opener} aria-expanded={isOpen} aria-label={o.name} onClick={onOpen}>{model}</button></h3>
          <p>{[o.cores ? w('cores', { count: o.cores }) : '', o.threads ? w('threads', { count: o.threads }) : ''].filter(Boolean).join(', ')}</p>
          {o.listing?.featured && <p>{w('tag.featured')}</p>}
        </div>
        <Figure of="cores" value={o.cores} most={most.cores} big={o.cores === null ? '-' : String(o.cores)} unit={w('line.cores', { count: o.cores ?? 0 })} sub="" />
        <Figure of="ram" value={o.ramGb} most={most.ram} big={o.ramGb ? formatMemory(o.ramGb) : '-'} unit={w('line.ram')} sub={o.ramType} />
        <Figure of="disk" value={o.diskGb} most={most.disk} big={o.diskGb ? formatStorage(o.diskGb) : '-'} unit="" sub={drivesLine(w, o)} />
        <Network o={o} />
        <div className={s.spot}>
          <p>{place ? <><span aria-hidden="true"><CountryFlag code={place.country} quiet /></span><span>{place.city || spotName(place)}{place.city && <span className={SR_ONLY}>{spotName(place).slice(place.city.length)}</span>}</span></> : '-'}</p>
          {isInstant(o) ? <p className={s.now}><Icon name="bolt" size="sm" />{w('ready.instant.short')}</p> : <p className={s.when}>{o.onSale ? readyWords(w, o) : w('tag.soldOut')}</p>}
          {few(o) && <p><b>{w('left', { count: o.left ?? 0 })}</b></p>}
        </div>
        <div className={s.cost} data-code={o.code ? '' : undefined}>
          {o.monthCents !== null && <p><b>{money(o.monthCents)}</b> {o.wasCents !== undefined && <><del>{money(o.wasCents)}</del> </>}{w('month')}</p>}
          {o.code?.today && <p><em>{codeLine(w, o.code)}</em></p>}
          {differs && o.onSale && <p>{o.setupCents ? setupLine(w, o) : o.firstDays !== 30 && !ends && o.code?.today !== false ? w('pay.short', { first: money(o.firstCents), count: o.firstDays ?? 0 }) : payLine(w, o)}</p>}
          {/* The machine's own offer makes today's price; the code belongs to the renewal on the line before. */}
          {o.code?.today === false && <p><em>{codeLine(w, o.code)}</em></p>}
        </div>
        <div className={s.go}>
          {/* Opened, it has the button that buys the term chosen there. */}
          {o.onSale && may && !isOpen && <Button chip={false} aria-label={w('getNamed', { name: o.name })} isDisabled={banned} {...(banned ? { disabledReason: w('banned') } : {})} busy={opens.busy} onPress={() => opens.go(openHref({ kind: 'machine', id: o.listing?.id ?? '' }, { from, days: o.firstDays ?? undefined }))}>{w('getOne')}</Button>}
        </div>
      </div>
      {children}
    </li>
  );
}

/** The speed and the traffic of its network, each only where the listing tells it. Speeds grow by the factor, so the bar does too:
 *  one block is 100 Mbit/s, all ten are 10 Gbit/s. */
function Network({ o }: { o: Offer }) {
  const m = useStrings(marketStrings);
  const tb = o.listing?.trafficTb;
  const traffic = o.listing?.trafficUnlimited ? m('stat.traffic.unlimited') : tb ? keepUnits(m('stat.traffic.tb', { n: formatNumber(tb) })) : '';
  if (!o.netMbps) return <div className={s.figure} data-of="net">{traffic && <p>{traffic}</p>}</div>;
  return <Figure of="net" value={1 + 4.5 * Math.log10(Math.max(o.netMbps, 100) / 100)} most={BLOCKS} big={listingRules.bandwidthLine(o.netMbps)} unit="" sub={traffic} />;
}

/** A figure with its bar: ten blocks are the largest machine of the list. */
function Figure({ of, value, most, big, unit, sub }: { of: string; value: number | null; most: number; big: string; unit: string; sub: string }) {
  const on = value ? Math.min(BLOCKS, Math.max(1, Math.round((value / most) * BLOCKS))) : 0;
  return (
    <div className={s.figure} data-of={of}>
      <p><b>{big}</b> {unit}</p>
      <span className={s.bar} aria-hidden="true">{Array.from({ length: BLOCKS }, (_, i) => <i key={i} data-on={i < on ? '' : undefined} />)}</span>
      {sub && <p title={sub}>{sub}</p>}
    </div>
  );
}
