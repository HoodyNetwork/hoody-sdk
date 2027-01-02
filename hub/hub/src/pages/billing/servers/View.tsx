import { FreePlanAvailability } from '@kit';
import { useFreePlanStatus } from '@core';
import { availabilityLinks } from '../links';
import { CatalogueIntro, MachineCard, listingPlace, listingTags } from './parts/Catalogue';
import { PickField } from '../../../kit/pick';
import shop from '../concept/Showroom.module.css';
// The Bare metal view of Plans & billing: the servers for rent and pre-order (table, inspector in side mode) and your
// reservations. Browse and detail only; the buy button in the inspector opens the page's checkout drawer. The page owns the header (Add funds) and this view adds the balance plate
// before it, from its own balance read; the page's view bar comes in as `views`, and the banner (the money notices) is drawn here as ../view.tsx draws it
// for the other views.
import {
  ActionMenu,
  Band,
  Button,
  DataTable,
  DetailHeader,
  Drawing,
  Drawer,
  EmptyState,
  ErrorState,
  FilterChips,
  InfoTip,
  usePresentation,
  useContainerNarrow,
  useIsPhone,
  lazyPanel,
  Link,
  ListDetailPage,
  MarkCell,
  Panel,
  PixelSign,
  type PageHeaderProps,
  type PageViews,
  Row,
  RowNote,
  SegmentedControl,
  SignText,
  cx,
  Stack,
  StatStrip,
  StatusPill,
  TextButton,
  useNow,
  artReceipt,
  artServer,
  createColumnHelper,
  flagged,
  fitWidth,
  formatMemory,
  formatStorage,
  keepUnits,
  useDataView,
  useGo,
  followPageLink,
  usePageLink,
  useSearch,
  useSearchParam,
  useWindow,
  useStrings,
  type ViewFilter,
} from '@kit';
import { type ReactNode, useEffect, useMemo, useRef, useState } from 'react';
import { capture, listingRules, useCan, useCore, type Ctx } from '@core';
import { loadServerRequest } from '../../support/links';
import { links as billing } from '../links';
import { refusedHere } from '../logic';
import { useIdentity, usePaysForServer, useUnknownCheckouts } from '../data';
import { HeldServerBands, BannedBand, ReturnBand, UnknownBands } from '../parts/Bands';
import { HeaderBalance } from '../parts/HeaderBalance';
import { HeldTopUpSlot } from '../parts/HeldTopUp';
import { OpenNotice } from '../parts/OpenNotice';
import { BillingLead } from '../parts/PageFrame';
import billingStrings from '../strings.en.json';
import { type Finding, type Suspension, findingOf, useAccount, useBalance, useListings, useReservations } from './data';
import {
  BANDWIDTH_RANGE,
  CORES_RANGE,
  DISK_RANGE,
  DISK_TYPES,
  PRICE_RANGE,
  RAM_RANGE,
  TRAFFIC_RANGE,
  canonList,
  coresPair,
  diskTypeKey,
  ramTypeKey,
  trafficValue,
  type Listing,
  bareFromCents,
  buyable,
  countries,
  featuredOrder,
  deliveryOf,
  fromDollars,
  fromTerm,
  money,
  machinesIn,
  oneOfEach,
  overdue,
  rowOf,
  searchWords,
  termFor,
  factsOf,
} from './logic';
import { Detail, OrderFooter } from './parts/Detail';
import { sellsInstant, whyStats } from './parts/Detail.pure';
import { placeMeta } from './parts/placeMeta';
import { nameCell } from './parts/NameCell';
import { diskCell } from './parts/DiskCell';
import { placeFitPad } from './parts/PlaceCell';
import { SHARED_SPARE, TERM_IN_HEADER, useShortSpecs, useTableFace } from './parts/tableHost';
import { OVERVIEW_FIRST, REQUEST_SLOT } from './parts/overviewOrder';
import { modelFloor, widestFloor } from './parts/widestFloor';
import { ReservationDetail, ReservationFooter } from './parts/ReservationDetail';
import { reservationPlace, reservationStatus, useReservationView } from './parts/ReservationRows';
import { countryName, cpuTip, deliveryCell, localCountryName, priceLead, priceShown, priceText } from './parts/words';
import strings from './strings.en.json';
import css from './View.module.css';
import flow from './CatalogueFlow.module.css';

const col = createColumnHelper<Listing>();
const ServerRequest = lazyPanel(loadServerRequest, 'ServerRequest');

const FROM = billing.servers();
const NOT_LISTED_TEXT = listingRules.factText(listingRules.NOT_LISTED);
// What a listings cell shows, also what its column is measured by.
const placeText = (l: Listing): string => flagged(l.country, l.city || localCountryName(l.country));
const ramText = (l: Listing): string => listingRules.ramLine(factsOf(l)) || NOT_LISTED_TEXT;
const diskText = (l: Listing): string => listingRules.disksLine(factsOf(l)) || NOT_LISTED_TEXT;
// A listing's disk groups as its disks line draws them (listing-facts.ts disksLine joins them with " + "), each with
// whether the listing gives all three of its facts: its count, its size and its own kind ("2 × 1 TB NVMe"). A group
// missing one says so in words ("2 × 480 GB type not listed", "960 GB SSD, number of disks not listed"); so does a
// lone group whose kind is only read from the listing's summary (fixture l05).
type DiskGroup = { text: string; known: boolean };
const diskGroupsOf = (l: Listing): DiskGroup[] => {
  const facts = factsOf(l);
  return (Array.isArray(facts.disks) ? facts.disks : []).map((g) => ({
    text: listingRules.diskGroupLine(g, facts),
    known: g.count !== null && g.gb !== null && Boolean(g.type),
  }));
};
// Where Disk wraps (on the web, tableHost.ts SHARED_SPARE), a group is kept whole on one line, and counts toward the
// column's floor, only when all its facts are known and it is at most this wide in the drawn type with the cell's
// padding ("2 × 3.84 TB NVMe" is about 130 px). Any other group keeps plain spaces: it wraps between its words, as
// live's cell does, and never moves the floor.
const DISK_GROUP_MAX = 200;
const NO_BREAK_SPACE = String.fromCharCode(0xa0);
// The disks line as a wrapping Disk cell draws it: the words of each whole group (`whole`, texts of known groups)
// joined by no-break spaces, so a long line wraps between its groups, never inside one ("2 × 1.92 TB" over "NVMe").
// A listing without groups draws its summary or "not listed", as diskText does.
const diskWrapText = (l: Listing, whole: ReadonlySet<string>): string => {
  const groups = diskGroupsOf(l);
  if (groups.length === 0) return diskText(l);
  return groups.map((g) => (g.known && whole.has(g.text) ? g.text.replaceAll(' ', NO_BREAK_SPACE) : g.text)).join(' + ');
};
const cpuText = (l: Listing): string => l.cpu || NOT_LISTED_TEXT;
// The specs in the table's short words (tableHost.ts useShortSpecs, a terminal under about 150 columns): the memory
// without its kind, and a disks line longer than one plain group ("2 × 1.92 TB NVMe") as the total of each kind
// ("3.84 TB NVMe", "16 TB HDD"); one total when a group does not give all its facts. The list rows and the detail have
// the whole words.
const SHORT_DISK_MAX = 16;
const ramShort = (l: Listing): string => (l.ramGb === null ? ramText(l) : formatMemory(l.ramGb));
const diskShort = (l: Listing): string[] => {
  const whole = diskText(l);
  if (whole.length <= SHORT_DISK_MAX || l.diskGb === null) return [whole];
  const facts = factsOf(l);
  const groups = Array.isArray(facts.disks) ? facts.disks : [];
  if (groups.length === 0 || !groups.every((g) => g.count !== null && g.gb !== null && g.type)) return [formatStorage(l.diskGb)];
  const kinds = new Map<string, (typeof groups)[number]>();
  for (const g of groups) {
    const kind = String(g.type).toLowerCase();
    kinds.set(kind, { ...g, count: 1, gb: (kinds.get(kind)?.gb ?? 0) + (g.count ?? 0) * (g.gb ?? 0) });
  }
  return [...kinds.values()].map((g) => listingRules.diskGroupLine(g, facts));
};
// The list row's words for the same fact ("4 cores · 8 threads"), the words the detail's Cores fact uses.
const netText = (l: Listing): string => (l.bandwidthMbps ? listingRules.bandwidthLine(l.bandwidthMbps) : '');
const coresLong = (l: Listing): string => listingRules.coresLine(factsOf(l));

export interface ServersViewProps {
  /** The page header: its title and its primary (Add funds). This view only quiets the primary while the inspector shows its own. */
  header: PageHeaderProps;
  /** The page's view bar (../view.tsx), drawn by the layout under the header. */
  views: PageViews;
  /** Told what this view finds whenever it changes (its suspension now, and when its reads last all answered clean):
   * the page holds a suspension found until a full recheck clears it, and keeps it after this view unmounts (Check
   * again opens the checkout without view=servers). */
  onSuspension?: (f: Finding) => void;
  /** The suspension the page holds for this account, realm and generation: it suspends this view too, while a recheck
   * or a return visit reads again. */
  held?: Suspension | null;
}

export function ServersView({ header: pageHeader, views, onSuspension, held = null }: ServersViewProps) {
  const t = useStrings(strings);
  const bt = useStrings(billingStrings);
  const identity = useIdentity();
  const availability = useFreePlanStatus();
  const pays = usePaysForServer();
  const unknown = useUnknownCheckouts();
  const go = useGo();
  const billingLink = usePageLink('billing');
  const computersLink = usePageLink('computers');
  const accountLink = usePageLink('account');
  const supportLink = usePageLink('support');
  const member = useCan('account');
  const core = useCore();
  const [requestShown, showRequest] = useWindow('server-request');
  const [hardwareShown, showHardware] = useWindow('server-hardware');
  const { checkout, sheet } = useSearch();
  const [request, setRequest] = useState<{ ctx: Ctx; country: string } | null>(null);
  const toAccount = accountLink ? () => followPageLink(accountLink, go) : null;
  const account = useAccount();
  const list = useListings();
  const balance = useBalance();
  const res = useReservations();
  const [tabParam] = useSearchParam('tab');
  const tab = tabParam === 'reservations' ? 'reservations' : 'listings';
  // Sorted links land on the comparison table. Sorting a card grid keeps the grid.
  // An explicit choice always wins, including when returning from checkout.
  const [sortAtEntry] = useSearchParam('sort');
  const [initialLayout] = useState<'list' | 'cards'>(sortAtEntry ? 'list' : 'cards');
  const [present, setPresent] = usePresentation('billing-machines', initialLayout);
  const phone = useIsPhone();
  const pane = useRef<HTMLDivElement>(null);
  const tableArea = useRef<HTMLDivElement>(null);
  // Switch to rows before a translated action or heading can push Paid off the table.
  const narrow = useContainerNarrow(tab === 'reservations' ? 960 : 842, pane);
  const separate = OVERVIEW_FIRST && !phone && !narrow;
  const offers = OVERVIEW_FIRST && present === 'cards';
  const [days, setDays] = useSearchParam('days');
  const clock = useNow(tab === 'reservations', 60_000);
  const now = tab === 'reservations' ? clock : 0;

  // One suspension for the view: Billing's identity or this view's account read saying banned, or any of its reads
  // refused 403 ACCOUNT_BANNED (that refusal is the band's details; an account state alone has none), or the one the
  // page holds (found earlier and not yet cleared by a full recheck: the reservations walk forgets its refusal as soon
  // as it reads again).
  const { banned: seen, rejection: seenRejection, answeredAt } = findingOf(identity, account, list, balance, res);
  useEffect(() => onSuspension?.({ banned: seen, rejection: seenRejection, answeredAt }), [seen, seenRejection, answeredAt, onSuspension]);
  const banned = seen || !!held?.banned;
  const suspension = seenRejection ?? (held?.banned ? held.rejection : null);
  // The classic market's Featured order is the list's order until a column header sorts it.
  const all = useMemo(() => (list.data ? oneOfEach(featuredOrder(list.data.listings)) : undefined), [list.data]);

  // The one line over the table: bare metal's "from", read from the live listings alone.
  const bareFrom = useMemo(() => (!OVERVIEW_FIRST && list.data ? bareFromCents(list.data.listings) : null), [list.data]);

  // Column widths (the segmented bar design): the processor model names the row (the listing's own server name is
  // left out: it says nothing about the machine). It is as wide as its longest model and, in a narrow column, wraps
  // onto a second line rather than lose its number. The row's tags (Pre-order, Featured, "N left") sit on a line of
  // their own under it, where a row is read first, so they never squeeze the model. On the web (tableHost.ts
  // SHARED_SPARE) Location, RAM, Disk and Delivery start at their widest text and share the room left over 2 : 2 : 2 : 1,
  // and the other columns fit their text; in the terminal every column fits its text and Disk takes the room left over.
  // Priority-1 floors are the widest text they show; Delivery floors at its widest text over the loaded listings, and
  // Disk too where it does not wrap (the terminal), so a narrower table drops them instead of cutting their words; where
  // Disk wraps (the web), at its widest disk group (diskFloor below). Memory's floor (120 px,
  // 15 cells) is its widest text in a terminal: at 120 columns that leaves Cores / threads and a whole model beside it,
  // unless a scrollbar takes a cell there: then Cores / threads gives way, never the model's last letter (cpuFloor).
  // Every floor is measured in the type the look draws, as the table measures its columns: a look with larger text
  // gets floors its words fit, so its city never breaks inside a word and its price is never cut. They are measured
  // again once the web fonts are in, as the table's own 'fit' widths are: `face` (tableHost.ts useTableFace) changes
  // with either.
  const face = useTableFace();
  const drawn = face.drawn;
  // A narrow terminal's table says the specs in short words, so cores, memory and disks all stand beside the price; its
  // list rows wrap and keep the whole words.
  const short = useShortSpecs(pane);
  // Disk's floor. Where Disk wraps (the web, SHARED_SPARE) it is the widest whole disk group (diskGroupsOf,
  // DISK_GROUP_MAX): a line of several groups wraps between them (diskWrapText), so one listing with many disks makes
  // one taller row and never drops Disk, nor any other column, for every row. Each distinct known group is measured
  // alone, so none is left out. In the terminal the floor is the widest whole line, at most the kit's 320 px.
  const { diskWhole, diskFloor } = useMemo(() => {
    const whole = new Set<string>();
    let widest = 0;
    const known = (all ?? []).flatMap((l) => diskGroupsOf(l).filter((g) => g.known).map((g) => g.text));
    for (const text of new Set(known)) {
      const w = fitWidth([text], { drawn: face.drawn, max: Infinity });
      if (w > DISK_GROUP_MAX) continue;
      whole.add(text);
      widest = Math.max(widest, w);
    }
    if (short) return { diskWhole: whole, diskFloor: modelFloor((all ?? []).flatMap((l) => diskShort(l).map((x, i, kinds) => (i < kinds.length - 1 ? `${x} +` : x))), 40) };
    return { diskWhole: whole, diskFloor: Math.max(119, SHARED_SPARE ? widest : fitWidth((all ?? []).map(diskText), { drawn: face.drawn })) };
  }, [all, face, short]);
  // The term the price header names (tableHost.ts): 30 days when a loaded listing's cheapest first payment buys 30
  // days, so those rows show their amount alone; none otherwise (every price then says its term). Read from every
  // loaded listing, so the header stays put as the list is filtered and sorted.
  const headerDays = useMemo(() => (TERM_IN_HEADER && (all ?? []).some((l) => fromTerm(l)?.days === 30) ? 30 : null), [all]);
  // The price and the memory are never cut: their floors are their widest texts over the loaded listings
  // (parts/widestFloor.ts), so Cores / threads gives way before the memory loses its kind ("256 GB DDR4 E…"). The
  // price is measured by what its cell shows (words.ts priceShown: "$29.90", "7 days · $12.90"), never by the words
  // only a screen reader hears.
  const fromText = useMemo(() => (l: Listing): string => {
    const term = fromTerm(l);
    return term === null ? t('price.none') : TERM_IN_HEADER ? priceShown(t, term, headerDays) : priceText(t, term);
  }, [t, headerDays]);
  // The price is drawn semibold in tabular figures (MarkCell weight="strong"), so its floor and its 'fit' width are
  // measured so too.
  const fromFloor = useMemo(() => widestFloor((all ?? []).map(fromText), 112, { type: 'strong', drawn: face.drawn, tabular: true }), [all, fromText, face]);
  const ramFloor = useMemo(() => (short ? modelFloor((all ?? []).map(ramShort), 40) : widestFloor((all ?? []).map(ramText), 120, { drawn: face.drawn })), [all, face, short]);
  // A short translated header ("核 / 线程") must not let the column go under its widest pair ("128 / 256"); the pair is
  // end-aligned, so drawn in tabular figures.
  const coresFloor = useMemo(() => (short ? modelFloor((all ?? []).map(coresPair), 40) : widestFloor((all ?? []).map(coresPair), 82, { drawn: face.drawn, tabular: true })), [all, face, short]);
  // The processor's floor: 160 px on the web; in a terminal its longest model, so the name is never cut.
  const cpuFloor = useMemo(() => modelFloor((all ?? []).map(cpuText), 160), [all]);
  const deliveryFloor = useMemo(() => Math.max(72, fitWidth((all ?? []).map((l) => deliveryCell(t, deliveryOf(l))), { drawn: face.drawn })), [all, t, face]);
  // Location's floor where it shares the spare (SHARED_SPARE): its widest place whole on one line, flag included
  // (placeFitPad), at most the kit's 320 px; a longer name is cut with its tooltip.
  const placeFloor = useMemo(() => Math.max(124, fitWidth((all ?? []).map(placeText), { drawn: face.drawn, extra: placeFitPad(face.drawn.body.size) })), [all, face]);
  // Where the terminal fits it: 124 px, and in short words no more than its widest place, so the cells left over keep the
  // disks beside a price of three digits and cents.
  const placeFit = useMemo(() => (short ? Math.min(124, modelFloor((all ?? []).map(placeText), 40)) : 124), [all, short]);
  const columns = useMemo(
    () => [
      col.accessor('cpu', {
        header: t('col.cpu'),
        // As wide as its longest model and no wider: other columns take the room left over. The model is drawn in
        // --t-group (View.module.css .nameCell .name), so it is measured in that type.
        meta: { pinned: true, priority: 1, list: 'primary', listWraps: true, wraps: true, size: 'fit', fitText: cpuText, fitType: 'group', minWidth: cpuFloor },
        cell: (c) => {
          const l = c.row.original;
          return nameCell({ name: cpuText(l), tags: listingTags(t, l), tip: cpuTip(t, factsOf(l)) });
        },
      }),
      // Cores and threads in one column, right after the processor they describe ("4 / 8"), sorted and filtered by the cores. A list row says it in words. A narrow
      // table breaks the header onto two lines ("Cores /" over "threads") before it drops the column.
      col.accessor((l) => l.cores, { id: 'cores', header: t(short ? 'filter.cores' : 'col.coresThreads'), meta: { align: 'end', size: 'fit', fitText: coresPair, minWidth: coresFloor, priority: 3, list: false, headerWraps: true }, cell: (c) => coresPair(c.row.original) }),
      col.accessor((l) => l.cores, { id: 'coresLine', header: t('col.coresThreads'), enableSorting: false, meta: { table: false, list: 'meta' }, cell: (c) => coresLong(c.row.original) }),
      col.accessor((l) => `${l.city} ${l.country}`, {
        id: 'location',
        header: t('col.location'),
        // Measured by its flagged words, plus what the drawn flag takes beyond them (PlaceCell.tsx placeFitPad). On the
        // web the place stays on one line, never broken inside a city ("Beauharn / ois"): its floor is the widest place
        // and it shares the spare; the terminal fits it and wraps a long one at a space.
        meta: SHARED_SPARE
          ? { size: 'fill', grow: 2, fitText: placeText, minWidth: placeFloor, priority: 1, list: 'meta', listWraps: true }
          : { size: 'fit', fitText: placeText, fitPad: placeFitPad(drawn.body.size), minWidth: placeFit, priority: 1, list: 'meta', listWraps: true, wraps: true },
        cell: (c) => listingPlace(t, c.row.original),
      }),
      // Memory and disks carry their kinds on the row and the card ("128 GB DDR4 ECC", "2 × 1 TB NVMe"). On the web they
      // share the spare with Location (2 each) and Delivery (1); in the terminal Disk is the one 'fill' column. Either
      // way the processor stays as wide as its model.
      // The price outlasts every spec: among equal priorities the column furthest right drops first (planColumns), so
      // with Memory at 1 the From column went before it and a narrow list showed machines with no price. Memory is 2
      // and Cores / threads 3, Disk and Delivery 4, which gives the order the specs give way in as the
      // table narrows, in whole words: delivery, disks, cores / threads, memory; the price goes after them.
      // In short words Disk is 3: delivery, disks, cores, memory. Location is priority 1 too and sits left of
      // From, so of the two the price is the first to give way.
      col.accessor((l) => l.ramGb, { id: 'ram', header: t('col.ram'), meta: { listLabel: offers, listWraps: true, ...(SHARED_SPARE ? { size: 'fill', grow: 2 } as const : { size: 'fit' } as const), fitText: short ? ramShort : ramText, minWidth: ramFloor, priority: 2, list: short ? false : 'meta', cut: 'never' }, cell: (c) => (short ? ramShort : ramText)(c.row.original) }),
      // The table's short words have a list row's whole words beside them, as Cores / threads does (coresLine).
      ...(short ? [col.accessor((l) => l.ramGb, { id: 'ramLine', header: t('col.ram'), enableSorting: false, meta: { table: false, listLabel: offers, listWraps: true, list: 'meta' }, cell: (c) => ramText(c.row.original) })] : []),
      // Where Disk shares the spare (SHARED_SPARE), a disks line wider than its column wraps between its disk groups
      // (diskWrapText) instead of being cut. In short words each kind of disk has a line of its own (DiskCell.term.tsx).
      col.accessor((l) => l.diskGb, { id: 'disk', header: t('col.disk'), meta: { listLabel: offers, listWraps: true, size: 'fill', ...(SHARED_SPARE ? { grow: 2, wraps: true } : {}), fitText: diskText, minWidth: diskFloor, priority: short ? 3 : 4, list: short ? false : 'meta' }, cell: (c) => (short ? diskCell(diskShort(c.row.original)) : SHARED_SPARE ? diskWrapText(c.row.original, diskWhole) : diskText(c.row.original)) }),
      ...(short ? [col.accessor((l) => l.diskGb, { id: 'diskLine', header: t('col.disk'), enableSorting: false, meta: { table: false, listLabel: offers, listWraps: true, list: 'meta' }, cell: (c) => diskText(c.row.original) })] : []),
      col.accessor((l) => l.bandwidthMbps, { id: 'bandwidth', header: t('col.bandwidth'), meta: { listLabel: offers, size: 'fit', fitText: netText, priority: 4, list: 'meta' }, cell: (c) => netText(c.row.original) }),
      col.accessor((l) => l.deliveryHours, {
        id: 'delivery',
        header: t('col.delivery'),
        meta: { ...(SHARED_SPARE ? { size: 'fill', grow: 1 } as const : { size: 'fit' } as const), fitText: (l: Listing) => deliveryCell(t, deliveryOf(l)), minWidth: deliveryFloor, priority: 4, list: 'meta', listWraps: true },
        cell: (c) => deliveryCell(t, deliveryOf(c.row.original)),
      }),
      // The price header names the common term ("From · 30 days") and those rows show the amount alone; a row on another
      // term says it first, quieter ("7 days · $12.90", MarkCell `lead`), so every amount ends on one edge. A screen
      // reader hears the full words ("$12.90 for 7 days", MarkCell `full`), and so does every place without the header
      // above the cell (list rows, the inspector's narrow list, the terminal). Sorting and the price filter still say
      // "First payment". The terminal's header stays "From" (tableHost.term.ts).
      col.accessor((l) => fromTerm(l)?.totalCents ?? null, {
        id: 'from',
        header: headerDays === null ? t('col.from') : t('col.fromTerm', { count: headerDays }),
        meta: { card: false, align: 'end', size: 'fit', fitText: fromText, fitType: 'strong', minWidth: fromFloor, priority: 1, list: 'status', cut: 'never' },
        cell: (c) => {
          const term = fromTerm(c.row.original);
          return term !== null ? (
            <MarkCell weight="strong" gutter={false} full={priceText(t, term)} lead={priceLead(t, term, headerDays)}>
              {money(term.totalCents)}
            </MarkCell>
          ) : (
            <RowNote cut>{t('price.none')}</RowNote>
          );
        },
      }),
    ],
    [t, offers, diskFloor, diskWhole, deliveryFloor, fromText, fromFloor, ramFloor, coresFloor, cpuFloor, placeFloor, placeFit, headerDays, drawn, short],
  );

  const railFailed = (list.data?.failed.length ?? 0) > 0;
  const places = useMemo(() => countries(all ?? [], localCountryName), [all]);
  // Stable between renders (the kit's contract, DataTableView.ts): matches and every chip's counts are worked out again
  // only when the rows, the words or the rails change.
  const search = useMemo(() => (l: Listing) => [...searchWords(l, countryName(l.country)), localCountryName(l.country)], []);
  const filters = useMemo<readonly ViewFilter<Listing>[]>(() => [
      ...(!railFailed
        ? [
            {
              id: 'kind',
              label: t(OVERVIEW_FIRST ? 'col.delivery' : 'filter.kind'),
              display: 'segmented' as const,
              value: (l: Listing) => l.kind,
              options: [
                { value: 'stock', label: OVERVIEW_FIRST ? t('filter.stock') : listingRules.instantPromise.label },
                { value: 'offer', label: t('kind.offer') },
              ],
            },
          ]
        : []),
      {
        id: 'country',
        label: t('filter.country'),
        value: (l) => l.country,
        options: places.map((c) => ({ value: c.code, label: flagged(c.code, c.name), says: countryName(c.code) })),
      },
      { id: 'cores', label: t('filter.cores'), kind: 'range', value: (l) => l.cores, range: { ...CORES_RANGE, format: (n) => keepUnits(t('cores.n', { n })) } },
      { id: 'ram', label: t('filter.ram'), kind: 'range', value: (l) => l.ramGb, range: { ...RAM_RANGE, format: (n) => t('ram.n', { size: formatMemory(n) }) } },
      { id: 'disk', label: t('filter.disk'), kind: 'range', value: (l) => l.diskGb, range: { ...DISK_RANGE, format: (n) => t('disk.n', { size: formatStorage(n) }) } },
      { id: 'bandwidth', label: t('filter.bandwidth'), kind: 'range', value: (l) => l.bandwidthMbps, range: { ...BANDWIDTH_RANGE, format: (n) => listingRules.bandwidthLine(n) } },
      // The API's other spec filters. A row that does not say is left out once one is set.
      { id: 'ramType', label: t('filter.ramType'), kind: 'multi', value: (l) => (l.ramType ? ramTypeKey(l.ramType) : null) },
      { id: 'diskType', label: t('filter.diskType'), kind: 'multi', value: (l) => l.diskTypes, options: DISK_TYPES.map((d) => ({ value: d, label: d })) },
      { id: 'traffic', label: t('filter.traffic'), kind: 'range', value: trafficValue, range: { ...TRAFFIC_RANGE, format: (n) => keepUnits(t('traffic.n', { n })) } },
      { id: 'unlimited', label: t('filter.unlimited'), value: (l) => (l.trafficUnlimited ? 'yes' : 'no'), options: [{ value: 'yes', label: t('filter.unlimited.yes') }] },
      { id: 'price', label: t('filter.budget'), kind: 'range', value: (l) => fromDollars(l) ?? Number.MAX_SAFE_INTEGER, range: { ...PRICE_RANGE, format: (n) => t('price.n', { n }) } },
  ], [t, railFailed, places]);
  const view = useDataView<Listing>({
    rows: all,
    columns,
    getRowId: (l) => l.id,
    pageSize: 50,
    search,
    filters,
    isLoading: list.isPending,
    error: list.error,
  });
  // Partition controls only. The single view still owns every value, match, URL key and reset.
  const quick = ['price', 'kind', 'cores', 'ram'];
  const country = view.filterValue('country');
  const selectedCountry = country?.kind === 'single' ? country.value : '';
  const showPlaces = separate && places.length > 1 && places.length <= 5 && (!selectedCountry || places.some((place) => place.code === selectedCountry));
  const primaryChips = quick.flatMap((id) => view.chips.filter((chip) => chip.id === id));
  // Multiple values add clear buttons and Clear all. Fold everything together
  // when space is tight, and restore the four choices as soon as they fit again.
  const multiple = primaryChips.filter((chip) => !!chip.value).length > 1;
  const compact = useContainerNarrow(multiple ? 1400 : 1080, pane);
  const inlineFilters = separate && !compact && !view.activeId;
  // A link to the extra filters also works where the table normally folds all its chips together.
  const hardwareOpen = hardwareShown && !checkout && !sheet && !banned && tab === 'listings' && !view.activeId;
  const advanced = view.chips.filter((chip) => !quick.includes(chip.id) && !(showPlaces && chip.id === 'country'));
  const activeExtra = advanced.filter((chip) => !!chip.value).length;
  const shopping = { ...view, chips: inlineFilters ? primaryChips : [...primaryChips, ...advanced] };
  const hardwareChips = (...ids: string[]) => advanced.filter((chip) => ids.includes(chip.id));
  const current = all && rowOf(all, view.activeId);
  const matched = machinesIn(view.matchedRows);

  // Applying a second filter or clearing the group can remove the focused trigger.
  // Leave focus alone if the menu has already returned it to an existing control.
  const wasMultiple = useRef(multiple);
  useEffect(() => {
    if (wasMultiple.current === multiple) return;
    wasMultiple.current = multiple;
    if (!separate || tab !== 'listings') return;
    const frame = requestAnimationFrame(() => {
      if (document.activeElement === document.body) {
        tableArea.current?.querySelector<HTMLElement>('[data-filters-trigger], [data-chip] button')?.focus({ preventScroll: true });
      }
    });
    return () => cancelAnimationFrame(frame);
  }, [multiple, separate, tab]);

  // When the grid becomes a single comparison column, keep the selected machine in sight.
  // Back restores that same row in the expanded catalogue, without moving keyboard focus.
  const previous = useRef<string | undefined>(undefined);
  useEffect(() => {
    if (!OVERVIEW_FIRST || tab !== 'listings' || !all) return;
    const id = current?.id ?? previous.current;
    previous.current = current?.id;
    if (!id || (phone && current) || !tableArea.current) return;
    const frame = requestAnimationFrame(() => {
      const row = tableArea.current?.querySelector<HTMLElement>(`[data-row-id="${CSS.escape(id)}"]`);
      row?.scrollIntoView?.({ block: current && offers ? 'start' : current ? 'nearest' : 'center' });
    });
    return () => cancelAnimationFrame(frame);
  }, [all, current, offers, phone, tab]);
  // Type filters match case-insensitively: a typed or old link's value is rewritten in the keys' own spelling.
  const [ramParam, setRamParam] = useSearchParam('ramType');
  const [diskParam, setDiskParam] = useSearchParam('diskType');
  useEffect(() => {
    const ram = canonList(ramParam, ramTypeKey);
    if (ram !== ramParam) setRamParam(ram, { replace: true });
    const disk = canonList(diskParam, diskTypeKey);
    if (disk !== diskParam) setDiskParam(disk, { replace: true });
  }, [ramParam, diskParam, setRamParam, setDiskParam]);

  // The header balance: the page's plate (parts/HeaderBalance), from this view's own balance read. While it reads (a
  // first read, a refetch or a stale answer read again) the plate shows no amount; a failed read says so with its
  // retry, never an amount read earlier. A sign-in whose key may not read the wallet has no plate (as ../view.tsx).
  const balancePlate = refusedHere(balance.error) ? null : (
    <HeaderBalance
      generalCents={balance.data?.general}
      referralCents={balance.data?.referral ?? 0}
      loading={!balance.data && !balance.error}
      failed={!!balance.error}
      onRetry={() => void balance.refetch()}
      retrying={balance.isFetching}
    />
  );
  const { resColumns, resView } = useReservationView(res, separate, now);
  const currentRes = res.data?.rows.find((r) => r.id === resView.activeId);
  // Rent, Reserve or opening the delivered server's computers takes the accent from Add funds.
  const { primary, ...headerText } = pageHeader;
  const inspectorPrimary = tab === 'listings'
    ? !!current && buyable(current) && !!billingLink
    : !!currentRes?.serverId && !!computersLink;
  const header: PageHeaderProps = {
    ...headerText,
    subtitle: phone ? undefined : tab === 'reservations' ? t('show.track') : t('show.pick'),
    actions: balancePlate,
    ...(banned || !primary ? {} : { primary, primaryQuiet: inspectorPrimary }),
  };

  const selectedId = tab === 'reservations' ? resView.activeId : view.activeId;
  // On phones the inspector replaces the list in the same scrolling page. Start at the
  // machine or order header even when the user picked the last row of a long catalogue.
  useEffect(() => {
    if (!OVERVIEW_FIRST || !phone || !selectedId) return;
    const frame = requestAnimationFrame(() => {
      const main = pane.current?.closest('[data-page-tile], #hub-main');
      if (main) main.scrollTop = 0;
    });
    return () => cancelAnimationFrame(frame);
  }, [phone, selectedId]);

  // Narrow tables lose some column headings before they switch to rows.
  // Keep all sorts in the toolbar while it fits, beside the tabs on phones.
  const sortInTable = tab === 'listings' && separate && compact && !offers && !view.activeId;
  const ordered = tab === 'listings' ? view : resView;
  const sortFields = tab === 'listings'
    ? [['cpu', t('col.cpu')], ['cores', t('col.coresThreads')], ['location', t('col.location')], ['ram', t('col.ram')], ['disk', t('col.disk')], ['delivery', t('col.delivery')], ['from', t('filter.budget')]] as const
    : [['name', t('col.res.name')], ['ordered', t('res.fact.ordered')], ['state', t('col.res.state')], ['ready', t('col.res.ready')], ['term', t('col.res.term')], ['paid', t('col.res.paid')], ['specs', t('col.res.specs')]] as const;
  const listSort = OVERVIEW_FIRST && (!separate || sortInTable || tab === 'reservations') ? (
    <ActionMenu
      icon="chevrons-up-down"
      size="toolbar"
      label={t('filter.sort')}
      items={[
        ...sortFields.map(([id, label]) => {
          const active = ordered.sort?.id === id;
          const desc = active && !!ordered.sort?.desc;
          return {
            id, label,
            icon: active ? desc ? 'arrow-down' as const : 'arrow-up' as const : undefined,
            description: active ? t(desc ? 'sort.descending' : 'sort.ascending') : undefined,
            onAction: () => ordered.setSort({ id, desc: active && !desc }),
          };
        }),
        { id: 'reset', label: t('sort.reset'), onAction: () => ordered.setSort(tab === 'reservations' ? { id: 'ready', desc: true } : undefined) },
      ]}
    />
  ) : undefined;

  const lists = (
    // Folder tabs: Listings | Reservations switch between views of this page.
    <SegmentedControl
      label={t('tabs')}
      param="tab"
      fit="content"
      variant="segments"
      items={[
        {
          id: 'rent',
          icon: phone ? undefined : 'server',
          label: t('tab.listings'),
          // The phone toolbar folds its result count before it folds the view switch.
          count: phone && tab === 'listings' && !banned && all && !list.error ? matched : undefined,
        },
        // No count here: the list's Pending filter chip carries it, beside the total.
        { id: 'reservations', icon: phone ? undefined : 'calendar', label: t('tab.reservations') },
      ]}
    />
  );

  const failedNote =
    list.data && list.data.failed.length > 0 ? (
      <Band tone="warn" size="table" error={list.railError} actions={refusedHere(list.railError) ? undefined : <TextButton onPress={() => void list.refetch()}>{t('band.retry')}</TextButton>}>
        {list.data.failed.includes('stock') ? t('band.stock') : t('band.offers')}
      </Band>
    ) : null;
  // Check status reads again every source that can say suspended.
  const recheck = () => {
    void identity.refetch();
    void account.refetch();
    void list.refetch();
    void balance.refetch();
    void res.refetch();
  };

  // The page banner, the same as ../view.tsx's for the other views: the money notices (the view bar is `views`). One
  // suspended band from the view's one suspension, carrying the refusal behind it when a read was refused (no details
  // when only an account state says so). a rent or reserve core never heard back on shows once, here, in
  // Billing's one UnknownBands list.
  const banner = (
    <>
      {banned ? <BannedBand t={bt} error={suspension} checking={identity.isFetching || account.isFetching || res.isPending} onCheck={recheck} /> : null}
      <HeldServerBands t={bt} banned={banned} />
      <ReturnBand t={bt} />
      <HeldTopUpSlot t={bt} banned={banned} />
      <UnknownBands t={bt} items={unknown} />
      {!banned && !OVERVIEW_FIRST ? <OpenNotice t={bt} /> : null}
    </>
  );

  // A later page of reservations failed: the rows read so far stay, and Load more reads it again.
  const moreNote = res.moreError ? (
    <Band tone="warn" size="table" error={res.moreError} actions={refusedHere(res.moreError) ? undefined : <TextButton onPress={res.more}>{t('band.retry')}</TextButton>}>
      {t('res.moreFailed')}
    </Band>
  ) : null;

  const anyInstant = useMemo(() => sellsInstant(all ?? []), [all]);
  const instant = anyInstant && <StatusPill icon="clock" wrap>{t('why.instant')}</StatusPill>;
  const overview = OVERVIEW_FIRST ? (
    <CatalogueIntro compact={!!view.activeId} delivery={instant} notice={<OpenNotice t={bt} />} />
  ) : (
    <StatStrip items={whyStats(t, anyInstant)} label={t('why.label')} appearance="points" />
  );
  const toolbar = (
    <>
      {/* A settled new-API answer (or a failed read with no answer), for an account that pays for no server yet. */}
      {tab === 'listings' && !banned && availability.active && pays === false &&
        (availability.status ? availability.status.policy !== 'legacy' && !availability.status.holding && !availability.status.offer : availability.failed) &&
        <FreePlanAvailability compact here="servers" destinations={availabilityLinks} onRefresh={availability.refresh}
          mode={!availability.status ? 'unknown' : availability.status.next?.kind === 'replacing' ? 'replacing' : availability.status.policy === 'unavailable' ? 'unavailable' : 'choices'} />}
      {tab === 'listings' && !banned ? failedNote : null}
      <div ref={pane}>
        <Row justify="between" wrap>
          {/* The link to your servers sits beside the tab switch (as on Plans), never on a line of its own: on an 80x24
              terminal a line more pushes listings off the first screen. */}
          <Row gap={4} wrap>
            <div className={shop.selector}>{lists}</div>
            {/* The web has this place in the menu. */}
            {!OVERVIEW_FIRST && <Link href={billing.subscriptions} variant="nav">{bt('overview.manage')}</Link>}
          </Row>
          {/* Nothing to sort in an empty list. */}
          {!sortInTable && (tab === 'reservations' ? !separate && resView.total > 0 : !offers) ? listSort : null}
          {tab === 'listings' && !banned && showPlaces && (
            <div className={css.places}>
              <SegmentedControl
                label={t('filter.country')}
                fit="content"
                value={selectedCountry || 'all'}
                onChange={(code) => view.setFilter('country', code === 'all' ? undefined : { kind: 'single', value: code })}
                items={[{ id: 'all', label: t('show.all') }, ...places.map((p) => ({ id: p.code, label: flagged(p.code, p.name) }))]}
              />
            </div>
          )}
          {tab === 'listings' && !banned && inlineFilters && (
            <Button size="toolbar" icon="sliders" onPress={() => showHardware(true)}>
              {activeExtra ? t('filter.extra', { count: activeExtra }) : t('filter.more')}
            </Button>
          )}
        </Row>
      </div>
      {tab === 'listings' && !banned && OVERVIEW_FIRST && (view.activeId ? overview : (
        <>
          <OpenNotice t={bt} />
          <Row wrap>
            <SignText sign={{ pixel: 'computer' }}>
              <InfoTip text={t('show.vms')} subject={t('why.computers')}>{t('why.computers')}</InfoTip>
            </SignText>
            <SignText sign={{ pixel: 'vm' }}>
              <InfoTip text={t('why.vms.line')} subject={t('why.vms')}>{t('why.vms')}</InfoTip>
            </SignText>
            {instant}
          </Row>
        </>
      ))}
      {tab === 'reservations' && !banned ? moreNote : null}
    </>
  );
  // An incomplete read can still offer real rows, but cannot prove the catalogue is empty.
  const eligible = !!supportLink && member && !!core.account && !core.loggingOut && !core.identity?.banned && !banned &&
    tab === 'listings' && !selectedId && !!all && !list.error && (!railFailed || all.length > 0);
  // A linked form waits for the same eligibility as its button. Keep its country and context fixed
  // for the lifetime of the drawer, even if the catalogue refreshes underneath it.
  const requested = requestShown && !checkout && !sheet;
  const open = requested && eligible && !!request && request.ctx.account === core.account && request.ctx.gen === core.gen;
  useEffect(() => {
    if (!requested) {
      if (request) setRequest(null);
    } else if (request) {
      if (!open) showRequest(false);
    } else if (eligible) {
      setRequest({ ctx: capture(), country: selectedCountry });
    }
  }, [requested, request, open, eligible, selectedCountry, showRequest]);
  const share = () => showRequest(true);
  const slot = !eligible ? null : !all.length && !view.isFiltered ? 'empty' : REQUEST_SLOT;
  const prompt = (
    <Band size="table" live="off" lead={t('request.title')} actions={<Button size="sm" onPress={share}>{t('request.open')}</Button>}>
      {t('request.hint')}
    </Band>
  );
  const fromNote = bareFrom !== null ? <RowNote>{t('servers.from', { amount: money(bareFrom) })}</RowNote> : undefined;
  const browsing = OVERVIEW_FIRST && !selectedId;
  // Keep the table mounted when opening a row so its keyboard focus and scroll survive the split.
  const withOverview = (body: ReactNode) => (
    <div className={cx(css.withOverview, browsing && flow.browsing)}>
      <div className={css.tableArea} ref={tableArea}>{body}</div>
      {slot === 'after' && prompt}
      {(browsing || !OVERVIEW_FIRST) && overview}
    </div>
  );

  // A suspended account (on either tab), or a first read of the listings that failed, shows its state in the list pane
  // with no inspector. One page element for every state, so the banner and the toolbar are drawn once.
  const blockedList = banned ? (
    <Panel>
      <EmptyState icon="lock" title={t('banned.title')} body={t('banned.body')} action={toAccount ? <Button onPress={toAccount}>{t('banned.check')}</Button> : undefined} />
    </Panel>
  ) : tab !== 'listings' ? null : list.error && !all ? (
      // A refusal sent nowhere (an access-key session) says why and offers no retry; the page's own "try again" line
      // is for a read that failed.
      withOverview(
        <Panel>
          <ErrorState title={t('error.title')} body={refusedHere(list.error) ? undefined : t('error.body')} error={list.error} onRetry={refusedHere(list.error) ? undefined : () => void list.refetch()} />
        </Panel>,
      )
    ) : null;

  const listings = (
    <DataTable
      label={t('tab.listings')}
      fill={!browsing}
      columns={columns}
      view={OVERVIEW_FIRST ? shopping : view}
      toolbarSize={inlineFilters ? '32' : undefined}
      toolbarEnd={sortInTable ? listSort : undefined}
      presentation={offers ? 'cards' : 'auto'}
      cardRender={(listing) => <MachineCard listing={listing} />}
      noMatch={t('nomatch.title')}
      presentChoice={OVERVIEW_FIRST ? { value: present, onChange: setPresent } : undefined}
      search={phone ? true : t('search')}
      countLabel={(count) => t('count', { count: count === view.matched ? matched : count })}
      onRetry={() => void list.refetch()}
      onRefresh={() => void list.refetch()}
      toolbarNote={slot === 'toolbar' ? (
        <Row gap={3} wrap>
          {fromNote}
          <Button variant="ghost" size="sm" onPress={share}>{t('request.open')}</Button>
        </Row>
      ) : fromNote}
      empty={
        <EmptyState
          icon="market"
          picture={<Drawing art={artServer} />}
          title={t('empty.title')}
          body={t('empty.body')}
          size="sm"
          secondary={slot === 'empty' ? <Button variant="secondary" onPress={share}>{t('request.open')}</Button> : undefined}
          action={
            <Button variant="secondary" onPress={() => go(billing.servers({ tab: 'reservations' }))}>
              {t('empty.reservations')}
            </Button>
          }
        />
      }
      noViewMenu
    />
  );

  const reservations = (
    <DataTable
      label={t('res.title')}
      fill={!browsing}
      columns={resColumns}
      view={resView}
      presentation={OVERVIEW_FIRST && !separate ? 'list' : 'auto'}
      toolbarEnd={separate ? listSort : undefined}
      search={t('res.search')}
      noMatch={t('res.noMatch')}
      errorBody={refusedHere(res.error) ? undefined : t('res.error')}
      countLabel={(count) => t('res.count', { count })}
      {...(res.data && res.data.total > res.data.rows.length ? { total: res.data.total } : {})}
      {...(res.hasMore || res.loadingMore ? { onLoadMore: res.more, loadingMore: res.loadingMore } : {})}
      onRetry={() => void res.refetch()}
      actions={(r) => r.state === 'fulfilled' && computersLink
        ? [{ id: 'view', label: t('res.viewRow'), icon: 'external', inline: true, onAction: () => followPageLink(computersLink, go) }]
        : [{ id: 'details', label: t(overdue(r, now) ? 'res.next' : 'res.details'), icon: 'file', inline: true, onAction: () => resView.open(r.id) }]}
      onRefresh={() => void res.refetch()}
      empty={
        <EmptyState
          icon="calendar"
          picture={<Drawing art={artReceipt} />}
          title={t('res.empty.title')}
          body={t('res.empty.body')}
          size="sm"
          action={
            <Button variant="secondary" onPress={() => go(billing.servers())}>{t('res.empty.action')}</Button>
          }
        />
      }
      noViewMenu
    />
  );

  const term = current ? termFor(current, days) : null;
  const sel = current ? billing.servers({ sel: current.id }) : FROM;

  const catalogue = (
    <ListDetailPage
      mode="side"
      inspectorWidth={520}
      storageKey="market"
      // The web's lead stands above both panes; beside an open machine it is one line.
      header={OVERVIEW_FIRST ? undefined : header}
      views={OVERVIEW_FIRST ? undefined : views}
      banner={OVERVIEW_FIRST ? (
        <>
          <BillingLead
            title={bt('view.servers')}
            sign="server"
            why={header.subtitle}
            action={banned || !primary ? undefined : (
              <Button variant={inspectorPrimary ? 'secondary' : 'primary'} aria-label={primary.ariaLabel} onPress={primary.onPress}>{primary.label}</Button>
            )}
            more={balancePlate}
          />
          {banner}
        </>
      ) : banner}
      toolbar={toolbar}
      list={blockedList ?? (tab === 'listings' ? withOverview(listings) : reservations)}
      // Each tab's table keeps its own selection key: closing or following moves that one only.
      selectionParam={tab === 'reservations' ? 'rsel' : 'sel'}
      {...(tab === 'listings' && current && !blockedList
        ? {
            detailFooter: (
              <OrderFooter
                listing={current}
                term={term}
                balance={balance.data?.cents ?? null}
                referral={balance.data?.referral ?? 0}
                general={balance.data?.general ?? null}
                balanceFailed={!!balance.error}
                banned={banned}
                from={sel}
                onSimilar={() => go(billing.servers({ country: current.country }))}
              />
            ),
          }
        : tab === 'reservations' && currentRes?.serverId && computersLink && !blockedList
          ? { detailFooter: <ReservationFooter reservation={currentRes} /> }
          : {})}
      detail={
        blockedList ? null : tab === 'reservations' ? (
          !resView.activeId ? null : currentRes ? (
            <>
              <DetailHeader
                leading={<PixelSign name="server" />}
                titleWraps
                title={currentRes.name || t('res.unnamed')}
                status={reservationStatus(t, currentRes, now)}
                meta={reservationPlace(currentRes)}
              />
              <ReservationDetail reservation={currentRes} now={now} />
            </>
          ) : res.data ? (
            <EmptyState icon="market" title={t('res.notFound')} size="sm" />
          ) : null
        ) : tab !== 'listings' || !view.activeId ? null : current ? (
          <>
            <DetailHeader
              // Named by its hardware, as the list names it; the line under it says the place once and the delivery (an
              // instant machine needs no pill: that line says it). The listing's server name is not shown.
              leading={<PixelSign name="server" />}
              titleWraps
              title={current.cpu || t('detail.untitled')}
              status={
                !buyable(current) ? (
                  <StatusPill tone="neutral" plain dot>{t('chip.unbuyable')}</StatusPill>
                ) : current.kind === 'offer' ? (
                  <StatusPill tone="neutral" plain dot>{t('kind.offer')}</StatusPill>
                ) : null
              }
              meta={placeMeta(t, current)}
            />
            <Detail listing={current} term={term} onDays={(d) => setDays(d, { replace: true })} />
          </>
        ) : (
          <EmptyState icon="market" title={t('detail.notFound')} size="sm" />
        )
      }
    />
  );
  return (
    <>
      {catalogue}
      {hardwareOpen && (
        <Drawer
          overlayId="billing-server-hardware"
          resizeKey="billing-server-hardware"
          isOpen
          onOpenChange={showHardware}
          title={t('filter.more')}
          sign="server"
          scene="server"
          why={t('filter.why')}
          size="md"
          height="fit"
          cancel={false}
          secondary={view.isFiltered ? <Button variant="secondary" onPress={view.clearAll}>{t('clear')}</Button> : undefined}
          primary={<Button variant="primary" onPress={() => showHardware(false)}>{all && !list.error ? t('filter.show', { count: matched }) : t('filter.results')}</Button>}
        >
          {/* One edge: each group's name over its filters. The button says how many servers are left. */}
          <Stack gap={5}>
            {!showPlaces && <PickField label={t('filter.country')}>{() => <FilterChips bar filters={hardwareChips('country')} />}</PickField>}
            <PickField label={t('group.memory')}>{() => <FilterChips bar filters={hardwareChips('ramType')} />}</PickField>
            <PickField label={t('group.storage')}>{() => <FilterChips bar filters={hardwareChips('disk', 'diskType')} />}</PickField>
            <PickField label={t('group.network')}>{() => <FilterChips bar filters={hardwareChips('traffic', 'unlimited')} />}</PickField>
          </Stack>
        </Drawer>
      )}
      {open && (
        <ServerRequest ctx={request.ctx} country={request.country} onClose={() => showRequest(false)} />
      )}
    </>
  );
}

/**
 * The page's Check status outside Bare metal while a suspension this view found is held (view.tsx): this view's own
 * reads read again (the reservations walk starts again on mount) and told to the page as the view tells it, so a clean
 * full recheck lifts the hold from Wallet & usage or Plans too. Draws nothing. `onDone` once every read has answered
 * (clean, or still suspended), so nothing keeps reading after the check.
 */
export function SuspensionRecheck({ onSuspension, onDone }: { onSuspension: (f: Finding) => void; onDone: () => void }) {
  const identity = useIdentity();
  const account = useAccount();
  const list = useListings();
  const balance = useBalance();
  const res = useReservations();
  const [readsDone, setReadsDone] = useState(false);
  const { refetch: refetchAccount } = account;
  const { refetch: refetchList } = list;
  const { refetch: refetchBalance } = balance;
  useEffect(() => {
    let live = true;
    // Cached answers from before the suspension came to light prove nothing: every read is asked again.
    void Promise.allSettled([refetchAccount(), refetchList(), refetchBalance()]).then(() => live && setReadsDone(true));
    return () => {
      live = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- once per recheck (its mount)
  }, []);
  const f = findingOf(identity, account, list, balance, res);
  useEffect(() => onSuspension(f), [f.banned, f.rejection, f.answeredAt, onSuspension]); // eslint-disable-line react-hooks/exhaustive-deps -- the finding's fields
  const done = f.answeredAt > 0 || (readsDone && !res.isPending && !identity.isFetching);
  useEffect(() => {
    if (done) onDone();
  }, [done, onDone]);
  return null;
}
