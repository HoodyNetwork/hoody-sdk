import { FreePlanAvailability } from '@kit';
import { useFreePlanStatus } from '@core';
import { availabilityLinks } from '../links';
import { CatalogueIntro, MachineCard, listingPlace, listingTags } from './parts/Catalogue';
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
  EmptyState,
  ErrorState,
  FilterChips,
  usePresentation,
  useContainerNarrow,
  useIsPhone,
  lazyPanel,
  Link,
  ListDetailPage,
  MarkCell,
  Panel,
  type PageHeaderProps,
  type PageViews,
  Popover,
  Row,
  RowNote,
  SegmentedControl,
  StatStrip,
  StatusPill,
  TextButton,
  useNow,
  createColumnHelper,
  flagged,
  fitWidth,
  formatMemory,
  formatStorage,
  useDataView,
  useGo,
  followPageLink,
  usePageLink,
  useSearchParam,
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
  delivery,
  fromDollars,
  fromTerm,
  money,
  overdue,
  searchWords,
  termFor,
  factsOf,
} from './logic';
import { Detail, OrderFooter } from './parts/Detail';
import { sellsInstant, whyStats } from './parts/Detail.pure';
import { placeMeta } from './parts/placeMeta';
import { nameCell } from './parts/NameCell';
import { OVERVIEW_FIRST, REQUEST_SLOT } from './parts/overviewOrder';
import { modelFloor, widestFloor } from './parts/widestFloor';
import { ReservationDetail, ReservationFooter } from './parts/ReservationDetail';
import { reservationPlace, reservationStatus, useReservationView } from './parts/ReservationRows';
import { countryName, cpuTip, deliveryCell, priceText } from './parts/words';
import strings from './strings.en.json';
import css from './View.module.css';

const col = createColumnHelper<Listing>();
const ServerRequest = lazyPanel(loadServerRequest, 'ServerRequest');

const FROM = billing.servers();
const NOT_LISTED_TEXT = listingRules.factText(listingRules.NOT_LISTED);
// What a listings cell shows, also what its column is measured by.
const placeText = (l: Listing): string => flagged(l.country, l.city || countryName(l.country));
const ramText = (l: Listing): string => listingRules.ramLine(factsOf(l)) || NOT_LISTED_TEXT;
const diskText = (l: Listing): string => listingRules.disksLine(factsOf(l)) || NOT_LISTED_TEXT;
const cpuText = (l: Listing): string => l.cpu || NOT_LISTED_TEXT;
const bandwidthText = (l: Listing): string => (l.bandwidthMbps === null ? '' : listingRules.bandwidthLine(l.bandwidthMbps));
// The list row's words for the same fact ("4 cores · 8 threads"), the words the detail's Cores fact uses.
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
  const all = useMemo(() => (list.data ? featuredOrder(list.data.listings) : undefined), [list.data]);

  // The one line over the table: bare metal's "from", read from the live listings alone.
  const bareFrom = useMemo(() => (!OVERVIEW_FIRST && list.data ? bareFromCents(list.data.listings) : null), [list.data]);

  // Column widths (the segmented bar design): the processor model names the row (the listing's own server name is
  // left out: it says nothing about the machine). It takes the room the others leave and, in a narrow column, wraps
  // onto a second line rather than lose its number. The row's tags (Pre-order, Featured, "N left") sit on a line of
  // their own under it, where a row is read first, so they never squeeze the model. Every other column is sized to its
  // own text (kit 'fit'). Priority-1 floors are the widest text they show; Disk and Delivery floor at their widest text
  // over the loaded listings, so a narrower table drops them instead of cutting their words. Memory's floor (120 px,
  // 15 cells) is its widest text in a terminal: at 120 columns that leaves Cores / threads and a whole model beside it,
  // unless a scrollbar takes a cell there: then Cores / threads gives way, never the model's last letter (cpuFloor).
  const diskFloor = useMemo(() => Math.max(119, fitWidth((all ?? []).map(diskText))), [all]);
  // The price and the memory are never cut: their floors are their widest texts over the loaded listings
  // (parts/widestFloor.ts), so Cores / threads gives way before the memory loses its kind ("256 GB DDR4 E…").
  const fromText = useMemo(() => (l: Listing): string => (buyable(l) ? priceText(t, fromTerm(l)) : t('price.none')), [t]);
  // The price is drawn semibold (MarkCell weight="strong"), so its floor and its 'fit' width are measured semibold too.
  const fromFloor = useMemo(() => widestFloor((all ?? []).map(fromText), 112, { type: 'strong' }), [all, fromText]);
  const ramFloor = useMemo(() => widestFloor((all ?? []).map(ramText), 120), [all]);
  // A short translated header ("核 / 线程") must not let the column go under its widest pair ("128 / 256").
  const coresFloor = useMemo(() => widestFloor((all ?? []).map(coresPair), 82), [all]);
  // The processor's floor: 160 px on the web; in a terminal its longest model, so the name is never cut.
  const cpuFloor = useMemo(() => modelFloor((all ?? []).map(cpuText), 160), [all]);
  const deliveryFloor = useMemo(() => Math.max(72, fitWidth((all ?? []).map((l) => deliveryCell(t, delivery(l.deliveryHours))))), [all, t]);
  const columns = useMemo(
    () => [
      col.accessor('cpu', {
        header: t('col.cpu'),
        // As wide as its longest model and no wider: the Disk column takes the room left over. The model is drawn in
        // --t-group (View.module.css .nameCell .name), so it is measured in that type.
        meta: { pinned: true, priority: 1, list: 'primary', listWraps: true, wraps: true, size: 'fit', fitText: cpuText, fitType: 'group', minWidth: cpuFloor },
        cell: (c) => {
          const l = c.row.original;
          return nameCell({ name: cpuText(l), tags: listingTags(t, l), tip: cpuTip(t, factsOf(l)) });
        },
      }),
      // Cores and threads in one column, right after the processor they describe ("4 / 8"), sorted and filtered by the cores. A list row says it in words. A narrow
      // table breaks the header onto two lines ("Cores /" over "threads") before it drops the column.
      col.accessor((l) => l.cores, { id: 'cores', header: t('col.coresThreads'), meta: { align: 'end', size: 'fit', fitText: coresPair, minWidth: coresFloor, priority: 3, list: false, headerWraps: true }, cell: (c) => coresPair(c.row.original) }),
      col.accessor((l) => l.cores, { id: 'coresLine', header: t('col.coresThreads'), enableSorting: false, meta: { table: false, list: 'meta' }, cell: (c) => coresLong(c.row.original) }),
      col.accessor((l) => `${l.city} ${l.country}`, {
        id: 'location',
        header: t('col.location'),
        meta: { size: 'fit', fitText: placeText, minWidth: 124, priority: 1, list: 'meta', listWraps: true, wraps: true },
        cell: (c) => listingPlace(t, c.row.original),
      }),
      // Memory and disks carry their kinds on the row and the card ("128 GB DDR4 ECC", "2 × 1 TB NVMe"). Disk is the one
      // 'fill' column: it takes the room the others leave, so the processor stays as wide as its model.
      // The price outlasts every spec: among equal priorities the column furthest right drops first (planColumns), so
      // with Memory at 1 the From column went before it and a narrow list showed machines with no price. Memory is 2
      // and Cores / threads and Bandwidth 3, Disk and Delivery 4, which gives the order the specs give way in as the
      // table narrows: delivery, disks, bandwidth, cores / threads, memory; the price goes after them. Location is
      // priority 1 too and sits left of From, so of the two the price is the first to give way.
      col.accessor((l) => l.ramGb, { id: 'ram', header: t('col.ram'), meta: { listLabel: offers, listWraps: true, size: 'fit', fitText: ramText, minWidth: ramFloor, priority: 2, list: 'meta', cut: 'never' }, cell: (c) => ramText(c.row.original) }),
      col.accessor((l) => l.diskGb, { id: 'disk', header: t('col.disk'), meta: { listLabel: offers, listWraps: true, size: 'fill', fitText: diskText, minWidth: diskFloor, priority: 4, list: 'meta' }, cell: (c) => diskText(c.row.original) }),
      // The port speed ("1 Gbit/s", "300 Mbit/s"), the words of the detail's Bandwidth fact; empty when not given. A list
      // row shows at most three fields on its second line and keeps a wrapping one past them (planList): `listWraps`
      // keeps the speed on a phone, after the memory.
      col.accessor((l) => l.bandwidthMbps, { id: 'bandwidth', header: t('col.bandwidth'), meta: { align: 'end', size: 'fit', fitText: bandwidthText, listLabel: offers, minWidth: 96, priority: 3, list: 'meta', listWraps: true }, cell: (c) => bandwidthText(c.row.original) }),
      col.accessor((l) => l.deliveryHours, {
        id: 'delivery',
        header: t('col.delivery'),
        meta: { size: 'fit', fitText: (l: Listing) => deliveryCell(t, delivery(l.deliveryHours)), minWidth: deliveryFloor, priority: 4, list: 'meta', listWraps: true },
        cell: (c) => deliveryCell(t, delivery(c.row.original.deliveryHours)),
      }),
      col.accessor((l) => fromTerm(l)?.totalCents ?? null, {
        id: 'from',
        header: t('col.from'),
        meta: { card: false, align: 'end', size: 'fit', fitText: fromText, fitType: 'strong', minWidth: fromFloor, priority: 1, list: 'status', cut: 'never' },
        cell: (c) => {
          const l = c.row.original;
          return buyable(l) ? <MarkCell weight="strong" gutter={false}>{priceText(t, fromTerm(l))}</MarkCell> : <RowNote cut>{t('price.none')}</RowNote>;
        },
      }),
    ],
    [t, offers, diskFloor, deliveryFloor, fromText, fromFloor, ramFloor, coresFloor, cpuFloor],
  );

  const railFailed = (list.data?.failed.length ?? 0) > 0;
  const places = useMemo(() => countries(all ?? [], countryName), [all]);
  // Stable between renders (the kit's contract, DataTableView.ts): matches and every chip's counts are worked out again
  // only when the rows, the words or the rails change.
  const search = useMemo(() => (l: Listing) => searchWords(l, countryName(l.country)), []);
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
        options: places.map((c) => ({ value: c.code, label: flagged(c.code, c.name) })),
      },
      { id: 'cores', label: t('filter.cores'), kind: 'range', value: (l) => l.cores, range: { ...CORES_RANGE, format: (n) => t('cores.n', { n }) } },
      { id: 'ram', label: t('filter.ram'), kind: 'range', value: (l) => l.ramGb, range: { ...RAM_RANGE, format: (n) => t('ram.n', { size: formatMemory(n) }) } },
      { id: 'disk', label: t('filter.disk'), kind: 'range', value: (l) => l.diskGb, range: { ...DISK_RANGE, format: (n) => t('disk.n', { size: formatStorage(n) }) } },
      // The API's other spec filters. A row that does not say is left out once one is set.
      { id: 'ramType', label: t('filter.ramType'), kind: 'multi', value: (l) => (l.ramType ? ramTypeKey(l.ramType) : null) },
      { id: 'diskType', label: t('filter.diskType'), kind: 'multi', value: (l) => l.diskTypes, options: DISK_TYPES.map((d) => ({ value: d, label: d })) },
      { id: 'bandwidth', label: t('filter.bandwidth'), kind: 'range', value: (l) => l.bandwidthMbps, range: { ...BANDWIDTH_RANGE, format: (n) => t('bandwidth.n', { n }) } },
      { id: 'traffic', label: t('filter.traffic'), kind: 'range', value: trafficValue, range: { ...TRAFFIC_RANGE, format: (n) => t('traffic.n', { n }) } },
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
  const advanced = view.chips.filter((chip) => !quick.includes(chip.id) && !(showPlaces && chip.id === 'country'));
  const activeExtra = advanced.filter((chip) => !!chip.value).length;
  const shopping = { ...view, chips: inlineFilters ? primaryChips : [...primaryChips, ...advanced] };
  const current = all?.find((l) => l.id === view.activeId);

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
  // retry, never an amount read earlier.
  const balancePlate = (
    <HeaderBalance
      generalCents={balance.data?.general}
      referralCents={balance.data?.referral ?? 0}
      loading={!balance.data && !balance.error}
      failed={!!balance.error}
      onRetry={() => void balance.refetch()}
      retrying={balance.isFetching}
    />
  );
  // One primary per screen: while the inspector shows its own primary (Rent or Reserve) the header's
  // Add funds is quiet. With no selection, a listing not for sale, or a suspended account, Add funds stays the primary.
  // A suspended account has no Add funds at all.
  const { primary, ...headerText } = pageHeader;
  const inspectorBuys = tab === 'listings' && !!current && buyable(current) && !!billingLink;
  const header: PageHeaderProps = { ...headerText, subtitle: phone ? undefined : tab === 'reservations' ? t('show.track') : t('show.pick'), actions: balancePlate, ...(banned || !primary ? {} : { primary, primaryQuiet: inspectorBuys }) };

  const { resColumns, resView } = useReservationView(res, separate, now);

  const currentRes = res.data?.rows.find((r) => r.id === resView.activeId);
  const selectedId = tab === 'reservations' ? resView.activeId : view.activeId;
  // On phones the inspector replaces the list in the same scrolling page. Start at the
  // machine or order header even when the user picked the last row of a long catalogue.
  useEffect(() => {
    if (!OVERVIEW_FIRST || !phone || !selectedId) return;
    const frame = requestAnimationFrame(() => {
      const main = pane.current?.closest('#hub-main');
      if (main) main.scrollTop = 0;
    });
    return () => cancelAnimationFrame(frame);
  }, [phone, selectedId]);

  // Narrow tables lose some column headings before they switch to rows.
  // Keep all sorts in the toolbar while it fits, beside the tabs on phones.
  const sortInTable = tab === 'listings' && separate && compact && !offers && !view.activeId;
  const ordered = tab === 'listings' ? view : resView;
  const sortFields = tab === 'listings'
    ? [['cpu', t('col.cpu')], ['cores', t('col.coresThreads')], ['location', t('col.location')], ['ram', t('col.ram')], ['disk', t('col.disk')], ['bandwidth', t('col.bandwidth')], ['delivery', t('col.delivery')], ['from', t('filter.budget')]] as const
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
          count: phone && tab === 'listings' && !banned && all && !list.error ? view.matched : undefined,
        },
        // No count here: the list's Pending filter chip carries it, beside the total.
        { id: 'reservations', icon: phone ? undefined : 'calendar', label: t('tab.reservations') },
      ]}
    />
  );

  const failedNote =
    list.data && list.data.failed.length > 0 ? (
      <Band tone="warn" size="table" error={list.railError} actions={<TextButton onPress={() => void list.refetch()}>{t('band.retry')}</TextButton>}>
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
    <Band tone="warn" size="table" error={res.moreError} actions={<TextButton onPress={res.more}>{t('band.retry')}</TextButton>}>
      {t('res.moreFailed')}
    </Band>
  ) : null;

  const anyInstant = useMemo(() => sellsInstant(all ?? []), [all]);
  const overview = OVERVIEW_FIRST ? (
    <CatalogueIntro instant={anyInstant} compact={!!view.activeId} notice={!banned ? <OpenNotice t={bt} /> : undefined} />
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
      {tab === 'listings' && !banned && OVERVIEW_FIRST ? overview : null}
      <div className={shop.controls} ref={pane}>
        {/* The link to your servers sits beside the tab switch (as on Plans), never on a line of its own: on an 80x24
            terminal a line more pushes listings off the first screen. */}
        <Row gap={4} wrap>
          <div className={shop.selector}>{lists}</div>
          <Link href={billing.subscriptions} variant="nav">{bt('overview.manage')}</Link>
        </Row>
        {!sortInTable && (tab === 'reservations' ? !separate : !offers) ? listSort : null}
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
          <Popover
            label={t('filter.more')}
            placement="bottom end"
            width="lg"
            trigger={
              <Button size="toolbar" icon="sliders">
                {activeExtra ? t('filter.extra', { count: activeExtra }) : t('filter.more')}
              </Button>
            }
          >
            <FilterChips filters={advanced} clearOf={view.chips} onClearAll={view.clearAll} />
          </Popover>
        )}
      </div>
      {tab === 'reservations' && !banned ? moreNote : null}
    </>
  );
  // An incomplete read can still offer real rows, but cannot prove the catalogue is empty.
  const eligible = !!supportLink && member && !!core.account && !core.loggingOut && !core.identity?.banned && !banned &&
    tab === 'listings' && !selectedId && !!all && !list.error && (!railFailed || all.length > 0);
  const open = eligible && !!request && request.ctx.account === core.account && request.ctx.gen === core.gen;
  useEffect(() => {
    if (request && !open) setRequest(null);
  }, [open, request]);
  const share = () => setRequest({ ctx: capture(), country: selectedCountry });
  const slot = !eligible ? null : !all.length && !view.isFiltered ? 'empty' : REQUEST_SLOT;
  const prompt = (
    <Band size="table" live="off" lead={t('request.title')} actions={<Button size="sm" onPress={share}>{t('request.open')}</Button>}>
      {t('request.hint')}
    </Band>
  );
  const fromNote = bareFrom !== null ? <RowNote>{t('servers.from', { amount: money(bareFrom) })}</RowNote> : undefined;
  const withOverview = (body: ReactNode) => (
    <div className={css.withOverview}>
      <div className={css.tableArea} ref={tableArea}>{body}</div>
      {slot === 'after' && prompt}
      {OVERVIEW_FIRST ? null : overview}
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

  // Without an inspector the catalogue belongs to the page's scroll. An inspector keeps the kit's
  // independent panes and its sticky payment footer.
  const browsing = OVERVIEW_FIRST && !selectedId;
  const listings = (
    <DataTable
      label={t('tab.listings')}
      fill={!browsing}
      columns={columns}
      view={OVERVIEW_FIRST ? shopping : view}
      className={inlineFilters ? css.inlineFilters : phone ? css.phoneFilters : undefined}
      toolbarSize={inlineFilters ? '32' : undefined}
      toolbarEnd={sortInTable ? listSort : undefined}
      presentation={offers ? 'cards' : 'auto'}
      cardRender={(listing) => <MachineCard listing={listing} />}
      noMatch={t('nomatch.title')}
      presentChoice={OVERVIEW_FIRST ? { value: present, onChange: setPresent } : undefined}
      search={phone ? true : t('search')}
      countLabel={(count) => t('count', { count })}
      onRetry={() => void list.refetch()}
      onRefresh={() => void list.refetch()}
      toolbarNote={slot === 'toolbar' ? (
        <Row gap={3} wrap>
          {fromNote}
          <TextButton onPress={share}>{t('request.open')}</TextButton>
        </Row>
      ) : fromNote}
      empty={
        <EmptyState
          icon="market"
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
      className={browsing ? css.browse : undefined}
      inspectorWidth={520}
      storageKey="market"
      header={header}
      views={views}
      banner={banner}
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
      {open && (
        <ServerRequest ctx={request.ctx} country={request.country} onClose={() => setRequest(null)} />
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
