// The computers table: search, filter chips, sort, hover actions, one row per computer. With a
// computer selected the kit narrows this to the list presentation (the columns with a lower priority drop).
import { PlainPick } from '../../../kit/pick';
import { links } from '../links';
import { AskAgentDrawer, LinkButton, useSearchParam, Stack, useWindow, type TableGroup, usePresentation, CellLines, formatDateTime, formatMemory, Meter, Button, DataTable, MarkCell, Row, RowNote, useContainerNarrow, useDataView, StatusPill, Tag, createColumnHelper, useComputerStateWord, useRestartGoesOn, useStrings, useListPane, useCellPlace, type FilterChip, type RowActionEntry, type ToolbarAction } from '@kit';
import { type VersionFact, computerBeingMade, computerShownState, hostEnv, restartOff, serverFragment, useCan } from '@core';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { type Caps, type Op, access as accessOf, coresText, handleOf, projectKey, selOf, serverKey, serverLabel, stateGroup, allowedOps, allows, bucket, projectName, sizeParts, sizeText, usageReadings, withoutKit } from '../logic';
import { computerMeans } from '../means';
import strings from '../strings.en.json';
import { programUrl } from '../urls';
import type { Computer, Project, Realm, Server, Usage } from '../types';
import { AccessDrawer, useExplainAll } from './AccessDrawer';
import accStrings from './AccessDrawer.strings.en.json';
import { useAccessLine, useOpenBeside } from './AccessSites';
import { AccessLock, RealmChips, ServerLabel, StatePill } from './Bits';
import { ComputerSettings, LastRunning, RunningTime, OpenTerminal, type ComputerCardProps } from './ComputerCard';
import { MachineMark } from './MachineMark';
import { useComputerEntries } from '../quick/entries';
import { DefaultBadge } from './DefaultSwitch';
import { useComputerCopies } from './copies';
import { type ComputerAction, computerMenu, notRunningReason } from './menu';
import { useRestartsOff } from './restarting';
import { useOut } from './useOut';
import { serverOf } from './upgrade';
import { serverNameOf, sizeBeyondLabel } from './serverShown';
import { useAccessLock, useLastPrograms, useLastUsage, usePlaceServers, useServers } from '../data';
import { busyKey, type OpState } from './ops';
import s from './parts.module.css';
import { ScreenCard } from './wall/ScreenCard';
import { ShelfEnd, ShelfFacts } from './wall/Shelf';
import wall from './wall/wall.module.css';

const col = createColumnHelper<Computer>();
/** The ways to other places of a computer, of its one menu (quick/entries.ts). Not its settings: this list stands where the
 *  computer's page has no such tab. */
const PLACES: ReadonlySet<string> = new Set(['agent', 'files']);

function ComputerName({ row }: { row: Computer }) {
  const table = useCellPlace() === 'table';
  return (
    <strong className={s.nameStrong}>
      {table ? <MarkCell mark={<MachineMark item={row} />}>{row.name}</MarkCell> : row.name}
    </strong>
  );
}

function RowState({ row, op, columnLabels, rail }: { row: Computer; op: OpState | undefined; columnLabels: string[]; rail: boolean }) {
  const t = useStrings(strings);
  const goesOn = useRestartGoesOn(row.id);
  const busyOp = goesOn && goesOn !== 'back' ? goesOn : op?.kind === 'busy' ? op.op : null;
  if (busyOp) return <StatusPill columnLabels={columnLabels} tone="info" dot plain={rail}>{t(op?.late ? `op.late.${busyOp}` : `op.busy.${busyOp}`)}</StatusPill>;
  if (op?.kind === 'pending') return <StatusPill columnLabels={columnLabels} tone="warn" dot plain={rail}>{t('op.pill.pending')}</StatusPill>;
  if (op?.kind === 'failed' || op?.kind === 'not_sent') return <StatusPill columnLabels={columnLabels} tone="danger" dot plain={rail}>{t('op.pill.failed')}</StatusPill>;
  return <StatePill computer={row} columnLabels={columnLabels} />;
}

// State sorts running first, then starting, stopped, and the ones that need attention.
const STATE_RANK = { running: 0, starting: 1, stopped: 2, problems: 3 } as const;

export interface ComputersListProps {
  versions?: ReadonlyMap<string, VersionFact>;
  computers: Computer[] | undefined;
  projects: Project[] | undefined;
  realms: Realm[] | undefined;
  caps: Caps;
  currentId: string | undefined;
  loading: boolean;
  error: unknown;
  onRetry: () => void;
  /** The toolbar's Refresh (defaults to onRetry): the page also reads the usage again while it shows. */
  onRefresh?: () => void;
  ops: Readonly<Record<string, OpState>>;
  usage: Record<string, Usage | null> | undefined;
  usageOn?: boolean;
  servers: { key: string; name: string }[];
  /** Free or paid server; undefined while the servers list has not loaded (no Plan filter then). */
  planOf?: (c: Computer) => 'free' | 'paid' | undefined;
  /** The computer's server in the servers list, for the card's near/full upgrade. */
  serverFor?: (c: Computer) => Server | undefined;
  onAction: (c: Computer, a: ComputerAction) => void;
  /** A bulk change on the selected rows; `clear` empties the selection (the page calls it once the change is sent). */
  onBulk: (op: 'start' | 'stop' | 'restart', rows: Computer[], clear: () => void) => void;
  /** The list's switches and actions (kit toolbarActions: they fold into the view menu when the toolbar is tight). */
  toolbarActions?: readonly ToolbarAction[];
  /** What a toolbar action said, on its own line under the toolbar. */
  toolbarNote?: React.ReactNode;
  /** What the tag "New version" on a computer's own card does; none where no version waits, or it can't be restarted from here. */
  newVersion?: ((id: string) => (() => void) | undefined) | undefined;
  /** Adds "Ask the Agent" about access to the toolbar actions: it opens the kit Ask the Agent drawer. */
  explainAll?: boolean;
  /** Phone: the Usage switch lives in Filters. */
  usageFilter?: { on: boolean; onChange: (on: boolean) => void };
  empty: React.ReactNode;
  /** Browser: stands at the toolbar's end in place of the list's own grouping dropdown and its switch on a phone. */
  end?: React.ReactNode;
  /** Opens Get a computer on that server, from a free place of its shelf; absent when this sign-in may not make one. */
  onGetOn?: (server: string) => void;
}

function ActivityCard(p: ComputerCardProps & { byProject?: boolean; onVersion?: (() => void) | undefined }) {
  const last = useLastUsage(p.computer);
  const programs = useLastPrograms(p.computer);
  const sample = p.usage === undefined ? last : p.usage;
  const access = useAccessLine(p.computer);
  const lock = useAccessLock(p.computer);
  return <ScreenCard {...p} computer={lock.computer} {...(lock.way ? { accessWay: lock.way } : {})} usage={sample} showUsage={p.showUsage && sample !== undefined} programs={programs} {...(access ? { accessLine: access } : {})} />;
}

type MachineActions = Pick<ComputersListProps, 'ops' | 'caps' | 'onAction'>;

function MainAction({ row, list: p }: { row: Computer; list: MachineActions }) {
  const t = useStrings(strings);
  if (p.ops[row.id]?.kind === 'busy' || p.ops[row.id]?.kind === 'pending') return null; // a held press is never offered again here
  const b = bucket(row.status);
  if (b === 'running' && !row.server_expired) return <OpenTerminal computer={row} onAction={p.onAction} />;
  const op = allowedOps(row, p.caps).find((o) => o === 'start' || o === 'resume' || (b === 'failed' && o === 'restart'));
  // A failed computer this sign-in may not restart: the cell says so in words, never blank (a card shows Restart off
  // with the full reason).
  if (!op && b === 'failed' && row.server_expired !== true && !allows(p.caps, 'restart')) return t('row.restart.noRightShort');
  if (!op || !(b === 'stopped' || b === 'paused' || b === 'failed')) return b === 'starting' ? <span className={s.faint}>{t(computerBeingMade(row.status) ? 'making.note' : 'state.starting.note')}</span> : null;
  return (
    <Button size="sm" variant="secondary" icon={op === 'restart' ? 'reload' : 'play'} onPress={() => p.onAction(row, op)}>
      {t(`menu.${op}`)}
    </Button>
  );
}

function QuickActions({ row, list }: { row: Computer; list: MachineActions }) {
  return (
    <Row gap={1} wrap>
      <MainAction row={row} list={list} />
      <ComputerSettings computer={row} />
    </Row>
  );
}

function WorkNote({ row }: { row: Computer }) {
  const programs = useLastPrograms(row);
  return <LastRunning programs={programs} />;
}

/** The Access column: the padlock and its word, by the newest read of the computer's rules. */
function AccessCell({ computer, onView }: { computer: Computer; onView?: () => void }) {
  const now = useAccessLock(computer);
  return (
    <span className={s.nowrapRow}>
      <AccessLock {...now} {...(onView ? { onView } : {})} />
      <AccessWord {...now} />
    </span>
  );
}

/** The Access column's word; under it how many websites are open to everyone, once this page has read the rules. */
function AccessWord({ computer, way }: { computer: Computer; way?: 'soon' | 'late' }) {
  const t = useStrings(strings);
  const ta = useStrings(accStrings);
  const beside = useOpenBeside(computer);
  const word = <span className={s.faint}>{way ? ta('acc.way.short') : t(`access.short.${accessOf(computer).state}`)}</span>;
  return beside ? <CellLines>{word}<RowNote cut>{ta('acc.line.open', { count: beside.count })}</RowNote></CellLines> : word;
}

function UsageCell({ computer, sample }: { computer: Computer; sample: Usage | null | undefined }) {
  const last = useLastUsage(computer);
  const usage = sample === undefined ? last : sample;
  const t = useStrings(strings);
  if (!usage) return <span className={s.faint}>—</span>;
  const parts = usageReadings(usage);
  // Stacked, one reading a line: three ten-block meters side by side (3 x 60 px plus gaps) do not fit the 140 px column.
  return (
    <span className={s.usageStack} title={usage.at ? t('card.sample', { time: formatDateTime(usage.at) }) : undefined}>
      {parts.map((p) =>
        p.v === null || p.text === null ? (
          <span key={p.id} className={s.faint}>
            —
          </span>
        ) : (
          <Meter key={p.id} value={p.v} label={t(`usage.${p.id}`, { pct: p.text })} />
        ),
      )}
    </span>
  );
}

/** List the computers in the selected realm and expose the available actions for each. */
export function ComputersList(p: ComputersListProps) {
  const t = useStrings(strings);
  const out = useOut();
  useRestartsOff((p.computers ?? []).map((c) => c.id));
  const showUsage = p.usageOn ?? p.usage !== undefined;
  // The padlock's popover opens one access drawer for its row (only when this session may see access rules). The drawer
  // holds the row's id and reads the row from the current list, so a rename or a new scope shows at once; a row that
  // leaves the list closes it.
  const canAccess = useCan('resources.proxy_aliases');
  const [accessId, setAccessId] = useState<string | null>(null);
  const accessFor = accessId === null ? undefined : p.computers?.find((c) => c.id === accessId);
  useEffect(() => {
    if (accessId !== null && !accessFor) setAccessId(null);
  }, [accessId, accessFor]);

  // Share a saved choice with Servers and Projects. Start the fleet in its denser list.
  const web = hostEnv().browserPage === true;
  const [present, setPresent] = usePresentation('computers-wall', 'cards');
  // On a card the name is the card's title: never cut (it wraps), and the project takes its own line under it
  // (its row menu holds the rest). A list or table row keeps one line. A ListDetailPage with a detail open draws the list as rows
  // whatever the choice (useListPane), so this follows the kit's own rule for when a card is drawn.
  const pane = useListPane();
  // The phone list lives in TablePage when no computer is open, outside the detail pane's context.
  const narrow = useContainerNarrow(600);
  const phoneList = narrow && present === 'list' && !pane.rail && hostEnv().browserPage === true;
  const rail = Boolean(pane.rail) || phoneList;
  const asCard = present === 'cards' && pane.presentation !== 'list';
  // Two-line cells only in the web's table. A card or a terminal row draws a cell's first line alone, so there the city and
  // the memory stay on it.
  const twoLines = hostEnv().browserPage === true && !rail && !asCard;
  // Each row's server by its own name (a paid plan's server is never named by the machine it runs on): one read of the
  // placement servers for the whole list (the servers list while they load), matched by the row's server id. The cell,
  // the sort and the search all use it.
  const place = usePlaceServers();
  const listed = useServers();
  const known = place.data ?? listed.data;
  const byId = useMemo(() => new Map((known ?? []).map((x) => [x.id, x])), [known]);
  const ownServer = useCallback((c: Computer) => byId.get(c.server_id || c.server?.id || '') ?? serverOf(c, known), [byId, known]);
  const ownName = useCallback((c: Computer) => serverNameOf(c, ownServer(c)), [ownServer]);
  // The account's default: its badge on the owner's own default, and each row's Make default… entry (DefaultSwitch.tsx).
  const copiesOf = useComputerCopies(p.caps, p.onAction);
  const { entriesOf, defaults } = useComputerEntries({ caps: p.caps, ops: p.ops, currentId: p.currentId, projects: p.projects, realms: p.realms, onAction: p.onAction, onSnapshot: (c) => p.onAction(c, 'snapshot') });
  const stateWord = useComputerStateWord();
  // Keep the status track aligned even in the narrow rail, with space left for the realm and server.
  const columnLabels = useMemo(() => [...new Set((p.computers ?? []).map((c) => {
    const op = p.ops[c.id];
    if (op?.kind === 'busy') return t(busyKey(op));
    if (op?.kind === 'pending') return t('op.pill.pending');
    if (op?.kind === 'failed' || op?.kind === 'not_sent') return t('op.pill.failed');
    return stateWord(computerShownState(c));
  }))], [p.computers, p.ops, t, stateWord]);
  const columns = useMemo(
    () => [
      col.display({
        id: 'lead',
        header: t('col.name'),
        enableSorting: false,
        meta: { list: 'lead', table: false, card: false },
        cell: (c) => <MachineMark item={c.row.original} />,
      }),
      col.accessor('name', {
        header: t('col.name'),
        // Leave the Current tip's focus ring and touch target visible. The name itself still ellipsizes.
        meta: { pinned: true, label: t('col.name'), listWraps: rail },
        cell: (c) => {
          const row = c.row.original;
          const proj = projectName(p.projects, row.project_id);
          const fact = p.versions?.get(row.id);
          const version = fact?.programs?.ready ? <Tag>{t('version.short')}</Tag> : null;
          const dotted = `· ${proj}`;
          const current = row.id === p.currentId ? (
            <Tag tip={t('current.tip')}>{t('current.chip')}</Tag>
          ) : null;
          const isDefault = defaults(row).badge ? <DefaultBadge /> : null;
          if (asCard) {
            return (
              <span className={s.nameCell}>
                <MarkCell mark={<MachineMark item={row} />}>
                  <strong className={s.nameCard}>{row.name}</strong>
                </MarkCell>
                {proj || current || isDefault || version ? (
                  <span className={s.nameSub}>
                    {proj ? <span className={s.nameText}>{proj}</span> : null}
                    {current}
                    {isDefault}
                    {version}
                  </span>
                ) : null}
              </span>
            );
          }
          return (
            <span className={s.nameCell}>
              <span className={rail ? `${s.nameLine} ${s.nameLineRail}` : s.nameLine}>
                <ComputerName row={row} />
                {/* A rail keeps the project on line 2 and the Current tip beside the name. */}
                {proj && !rail ? <span className={`${s.faint} ${s.nameText}`}>{dotted}</span> : null}
                {current}
                {!rail && isDefault}
                {version}
              </span>
              {twoLines && <WorkNote row={row} />}
            </span>
          );
        },
      }),
      col.display({
        id: 'realms',
        header: t('col.realms'),
        // Room for a usual realm name on one line (the kit Tag's dot gap included); a longer one ends in an ellipsis.
        // A rail row's line 2 is realm, server and project, in that order (marked meta there only: the list and cards
        // keep picking their fields by priority). In the rail the realm is its dot and name, no box.
        meta: { width: '140px', priority: 2, label: t('col.realms'), ...(rail ? { list: 'meta' as const } : {}) },
        cell: (c) => {
          const row = c.row.original;
          const realms = <RealmChips ids={row.realm_ids ?? []} realms={p.realms} max={1} plain={rail} />;
          if (!rail) return realms;
          return (
            <span className={s.railContext}>
              {defaults(row).badge && <DefaultBadge />}
              {realms}
            </span>
          );
        },
      }),
      // Server, State, Size and Access sort too, each by one plain value of the row (Realms and Backups stay unsorted).
      // Sorted by the name the cell shows.
      col.accessor((r) => ownName(r).toLowerCase(), {
        id: 'server',
        header: t('col.server'),
        meta: { width: '150px', priority: 2, label: t('col.server'), ...(rail ? { list: 'meta' as const } : {}) },
        // The phone list has room for the city between the server and the project. In the table the city stands under the
        // name: beside it the column cut it in the middle of a word.
        cell: (c) => {
          const row = c.row.original;
          const name = ownName(row);
          const city = serverLabel(row).place;
          const under = twoLines && name && city && !name.split(' · ').includes(city) ? city : null;
          const label = <ServerLabel computer={row} place={rail ? phoneList : under === null} cityUnder={under !== null} name={name} card="name" />;
          return under === null ? label : <CellLines>{label}<RowNote cut>{under}</RowNote></CellLines>;
        },
      }),
      // The rail's line 2 ends with the project (the list and cards show it under or beside the name instead).
      col.display({
        id: 'project',
        header: t('fact.project'),
        enableHiding: false,
        // It fills the rest of line 2 and cuts at its end (the cell's tooltip and the detail name it whole), so a rail row
        // stays two lines.
        meta: { list: rail ? 'meta' : false, table: false, card: false, label: t('fact.project'), listFill: rail },
        cell: (c) => {
          const proj = projectName(p.projects, c.row.original.project_id);
          // A fill field draws its own " · " (the kit leaves it out, as the field may cut): the line's other separators' width.
          return proj ? (
            <span className={s.railFill}>
              <span className={s.railFillSep} aria-hidden="true">·</span>
              <span className={s.nameText}>{proj}</span>
            </span>
          ) : null;
        },
      }),
      col.accessor((r) => STATE_RANK[stateGroup(r.status, r.server_expired)], {
        id: 'state',
        header: t('col.state'),
        // In the rail the state ends the name line (tail), as its dot and word without the box.
        meta: { width: '110px', priority: 1, list: rail ? 'tail' : 'status', label: t('col.state') },
        cell: (c) => {
          const row = c.row.original;
          const status = <RowState row={row} op={p.ops[row.id]} columnLabels={columnLabels} rail={rail} />;
          if (!twoLines || p.ops[row.id] || !p.versions?.get(row.id)?.started) return status;
          return <CellLines>{status}<RunningTime computer={row} version={p.versions.get(row.id)} /></CellLines>;
        },
      }),
      col.accessor((r) => { const z = sizeParts(r); return (z.cores ?? 0) * 1e6 + (z.ramGb ?? 0); }, {
        id: 'size',
        header: t('col.size'),
        meta: { width: '150px', priority: 2, label: t('col.size') },
        cell: (c) => {
          if (rail) return null;
          // Only what the server label has not said already (an old API's fallback label can carry the size).
          const { shown, size: sz } = sizeBeyondLabel(c.row.original, ownServer(c.row.original));
          if (sz.cores === null && sz.ramGb === null) return shown.includesSize ? null : '—';
          // Two lines, so neither part is cut: the processors, the memory under them.
          if (!twoLines || sz.cores === null || sz.ramGb === null) return sizeText(sz, t);
          return (
            <CellLines>
              {coresText(sz.cores, sz.kind, t)}
              <RowNote cut>{t('size.ram', { size: formatMemory(sz.ramGb) })}</RowNote>
            </CellLines>
          );
        },
      }),
      col.accessor((r) => accessOf(r).state, {
        id: 'access',
        header: t('col.access'),
        meta: { width: '160px', priority: 2, label: t('col.access') },
        cell: (c) => (
          <AccessCell computer={c.row.original} {...(canAccess ? { onView: () => setAccessId(c.row.original.id) } : {})} />
        ),
      }),
      col.display({
        id: 'actions',
        header: t('col.actions'),
        meta: { width: '232px', priority: 1, wraps: true, list: false, label: t('col.actions') },
        cell: (c) => <QuickActions row={c.row.original} list={p} />,
      }),
      ...(showUsage
        ? [
            col.display({
              id: 'usage',
              header: t('col.usage'),
              meta: { width: '140px', priority: 4, label: t('col.usage') },
              cell: (c) => <UsageCell computer={c.row.original} sample={p.usage?.[c.row.original.id]} />,
            }),
          ]
        : []),
    ],
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [t, p.onAction, p.versions, p.projects, p.realms, p.currentId, p.ops, p.caps, showUsage, p.usage, canAccess, asCard, twoLines, rail, phoneList, ownName, ownServer, columnLabels],
  );

  // Group before paging, preserving the chosen sort inside each section.
  const serverGroups = useMemo(() => {
    const labels = new Map<string, string>();
    for (const c of p.computers ?? []) {
      const key = serverKey(c);
      if (labels.has(key) && c.server_expired) continue;
      const city = serverLabel(c).place;
      const name = ownName(c);
      const label = key ? name || city : '';
      labels.set(key, label || t('fact.server'));
    }
    return { key: serverKey, order: [...labels.keys()], label: (key: string) => labels.get(key) ?? t('fact.server') };
  }, [p.computers, ownName, t]);
  // The left menu lists computers and servers; the projects are a way to group this list.
  const [groupedBy, setGroupedBy] = useSearchParam('by');
  const byProject = groupedBy === 'project' && web;
  const projectGroups = useMemo(() => ({
    key: (c: Computer) => c.project_id,
    order: (p.projects ?? []).map((x) => x.id),
    label: (key: string) => projectName(p.projects, key) || t('field.project'),
  }), [p.projects, t]);
  // Beside an open detail the narrow list puts machines needing attention first.
  const railGroups = useMemo(() => ({
    key: (row: Computer) => stateGroup(row.status, row.server_expired),
    order: ['problems', 'running', 'starting', 'stopped'],
    label: (key: string) => t(`filter.state.${key as ReturnType<typeof stateGroup>}`),
  }), [t]);
  const view = useDataView<Computer>({
    rows: p.computers,
    group: pane.rail ? railGroups : byProject ? projectGroups : web ? serverGroups : undefined,
    columns,
    getRowId: selOf,
    pageSize: 50,
    isLoading: p.loading,
    error: p.error,
    means: computerMeans,
    search: (c) => [c.name, projectName(p.projects, c.project_id), ownName(c), serverFragment(c.server?.city)],
    filters: [
      {
        id: 'state',
        label: t('filter.state'),
        value: (c) => stateGroup(c.status, c.server_expired),
        options: (['running', 'starting', 'stopped', 'problems'] as const).map((v) => ({ value: v, label: t(`filter.state.${v}`) })),
      },
      { id: 'server', label: t('filter.server'), value: serverKey, options: p.servers.map((x) => ({ value: x.key, label: x.name })) },
      // By the project's handle (never its id in the URL): the Projects view's "N computers" link lands here.
      ...(p.projects && p.projects.length > 1
        ? [{ id: 'project', label: t('filter.project'), value: (c: Computer) => { const pr = p.projects?.find((x) => x.id === c.project_id); return pr ? projectKey(pr) : undefined; }, options: p.projects.map((x) => ({ value: projectKey(x), label: x.name })) }]
        : []),
      // A computer can be in several realms: any of the picked ones matches.
      ...(p.realms && p.realms.length > 1
        ? [{ id: 'realm', label: t('filter.realm'), kind: 'multi' as const, value: (c: Computer) => c.realm_ids ?? [], options: p.realms.map((r) => ({ value: r.id, label: r.name })) }]
        : []),
      ...(p.planOf
        ? [{ id: 'plan', label: t('filter.plan'), value: (c: Computer) => p.planOf?.(c), options: (['free', 'paid'] as const).map((v) => ({ value: v, label: t(`filter.plan.${v}`) })) }]
        : []),
      {
        id: 'access',
        label: t('filter.access'),
        value: (c) => accessOf(c).state,
        options: (['set', 'open'] as const).map((v) => ({ value: v, label: t(`filter.access.${v}`) })),
      },
    ],
  });
  const clearSelection = () => view.setSelected(new Set());
  // A bulk button none of the selected rows allows (state, rights, or a start, stop or restart of it out or held) is
  // off and says why, instead of doing nothing.
  const noneCan = (rows: readonly Computer[], ops: readonly Op[]) =>
    rows.some((c) => p.ops[c.id]?.kind !== 'busy' && p.ops[c.id]?.kind !== 'pending' && allowedOps(c, p.caps).some((o) => ops.includes(o))) ? {} : { isDisabled: true, disabledReason: t('bulk.noneCan') };

  const usageChip: FilterChip[] = [
    ...(p.usageFilter
      ? [
          {
            id: 'usage',
            label: t('usage.show'),
            value: p.usageFilter.on ? 'on' : undefined,
            onChange: (v: string | undefined) => p.usageFilter?.onChange(v === 'on'),
            options: [{ value: 'on', label: t('usage.show') }],
          } satisfies FilterChip,
        ]
      : []),
  ];
  const explainAll = useExplainAll(p.computers ?? []);
  const [review, setReview] = useWindow('computer-access-review');
  const reviewing = useRef(false);
  useEffect(() => {
    if (!review || !p.explainAll) {
      reviewing.current = false;
      if (explainAll.isOpen) explainAll.close();
    } else if (explainAll.isOpen) {
      reviewing.current = true;
    } else if (reviewing.current) {
      reviewing.current = false;
      setReview(false);
    } else if (!p.loading) {
      explainAll.open();
    }
  }, [review, setReview, explainAll, p.explainAll, p.loading]);
  const usageHint = showUsage && !rail && !p.usage;
  const shownView = usageChip.length ? { ...view, chips: [...view.chips, ...usageChip] } : view;

  // Each server is a shelf: its name, and beside it where it is, what it is made of and its free places.
  const shelves = useMemo<readonly TableGroup[] | undefined>(() => {
    if (!web || pane.rail) return undefined;
    return view.groups?.map((g) => {
      const project = byProject ? p.projects?.find((x) => x.id === g.id) : undefined;
      if (byProject) return { id: g.id, label: g.label, count: g.count, ...(project ? { extraEnd: true, extra: <LinkButton size="sm" variant="ghost" href={links.project(handleOf(project))}>{t('wall.project')}</LinkButton> } : {}) };
      const mine = (p.computers ?? []).filter((c) => serverKey(c) === g.id);
      const one = mine.find((c) => !c.server_expired) ?? mine[0];
      const server = one && !one.server_expired ? ownServer(one) : undefined;
      return { id: g.id, label: g.label, count: g.count, ...(one ? { text: <ShelfFacts c={one} server={server} />, extraEnd: true, extra: <ShelfEnd c={one} server={server} onGet={p.onGetOn} /> } : {}) };
    });
  }, [web, pane.rail, view.groups, p.computers, p.projects, byProject, ownServer, p.onGetOn, t]);
  // The browser's toolbar holds the search, the filters, the grouping and Cards or List; the rest is in its view menu
  // (the kit keeps the switches there while the toolbar has an end of its own). On a phone the grouping is there too.
  // Asking the Agent about access stands in the page head's menu. The terminal keeps its toolbar.
  const wide = web && !pane.rail && !p.usageFilter;
  const toolbarActions: readonly ToolbarAction[] | undefined = web
    ? pane.rail ? p.toolbarActions
      : wide || p.end ? p.toolbarActions
      : [{ id: 'by', label: t('wall.byProject'), selected: byProject, onSelectedChange: (on) => setGroupedBy(on ? 'project' : undefined, { replace: true, keepScroll: true }) }]
    : p.explainAll ? [...(p.toolbarActions ?? []), { id: 'explainAll', label: explainAll.action.label, icon: 'sparkle', onPress: () => setReview(true) }] : p.toolbarActions;
  const groupSwitch = web && !pane.rail && p.end ? p.end : wide ? (
    <PlainPick
      size="toolbar"
      label={t('wall.groupBy')}
      options={[{ value: 'server', label: t('wall.byServer') }, { value: 'project', label: t('wall.byProject') }]}
      value={byProject ? 'project' : 'server'}
      onChange={(v) => setGroupedBy(v === 'project' ? v : undefined, { replace: true, keepScroll: true })}
    />
  ) : undefined;
  const table = (
    <DataTable
      countLabel={(n) => t('count.computers', { count: n })}
      label={t('title')}
      view={shownView}
      groupHeader="inline"
      {...(shelves && view.groupOf ? { groups: shelves, groupBy: view.groupOf } : {})}
      attentionGroup={pane.rail ? 'problems' : undefined}
      columns={columns}
      onRetry={p.onRetry}
      onRefresh={p.onRefresh ?? p.onRetry}
      search={rail ? true : t('search')}
      selectable
      bulkActions={(rows) => (
        <>
          {/* Only what this sign-in may do: a missing right offers nothing (the page runs each on the rows that allow it). */}
          {allows(p.caps, 'start') ? (
            <Button size="sm" icon="play" {...noneCan(rows, ['start', 'resume'])} onPress={() => p.onBulk('start', rows, clearSelection)}>
              {t('bulk.start')}
            </Button>
          ) : null}
          {allows(p.caps, 'stop') ? (
            <Button size="sm" icon="stop" {...noneCan(rows, ['stop'])} onPress={() => p.onBulk('stop', rows, clearSelection)}>
              {t('bulk.stop')}
            </Button>
          ) : null}
          {allows(p.caps, 'restart') ? (
            <Button size="sm" icon="reload" {...noneCan(rows, ['restart'])} onPress={() => p.onBulk('restart', rows, clearSelection)}>
              {t('bulk.restart')}
            </Button>
          ) : null}
        </>
      )}
      actions={(c): RowActionEntry[] => {
        // The two hover icons (terminal, copy its link) are entries of the same list as the row menu.
        const opOut = p.ops[c.id]?.kind === 'busy' || p.ops[c.id]?.kind === 'pending';
        const base = computerMenu(c, p.caps, c.id === p.currentId, t, p.onAction, { terminal: true, logs: out.has.logs, ...(opOut ? { lifecycleOff: t('menu.lifecycleWait') } : {}), defaults: defaults(c) });
        const running = bucket(c.status) === 'running';
        // Why neither can be used now. No terminal link comes first where a start would bring none (no Hoody Kit).
        const down = restartOff(c.id);
        const why = withoutKit(c) ? t('menu.noTerminal') : down ? t(`op.busy.${down}`) : !running ? notRunningReason(c.status, t) : !programUrl(c, 'terminal') ? t('menu.noTerminal') : undefined;
        const off = why === undefined ? { isDisabled: false } : { isDisabled: true, disabledReason: why };
        const open: RowActionEntry = { id: 'openTerminal', label: t('menu.openTerminal'), icon: 'terminal', hover: true, key: 't', ...off, onAction: () => p.onAction(c, 'openTerminal') };
        // The ids and names stand behind the one row Copy, as in every "..." of a computer; the link keeps its hover icon.
        const rest = base.filter((e) => e === '-' || e.id !== 'openTerminal').flatMap((e): RowActionEntry[] => (e !== '-' && e.id === 'copyTerminal' ? [{ ...e, hover: true, ...off }, ...copiesOf(c)] : [e]));
        // Where else one goes on it, as every other "..." of a computer has it.
        const places = entriesOf(c).filter((e) => PLACES.has(e.id));
        return [open, ...places, '-', ...rest];
      }}
      presentation={present === 'cards' ? 'cards' : phoneList ? 'list' : 'auto'}
      railLayout={phoneList ? {
        standalone: true,
        details: (row) => (
          <Stack gap={1}>
            {!p.ops[row.id] && <RunningTime computer={row} version={p.versions?.get(row.id)} />}
            <WorkNote row={row} />
            <QuickActions row={row} list={p} />
          </Stack>
        ),
      } : undefined}
      className={rail ? s.computerRail : wall.wall}
      // Cards: the computer card in the kit's row; the columns above still drive search, sort, filters
      // and the List and table presentations.
      cardRender={(c, slots) => (
        <ActivityCard
          computer={c}
          byProject={byProject}
          onVersion={p.newVersion?.(c.id)}
          version={p.versions?.get(c.id)}
          projects={p.projects}
          realms={p.realms}
          caps={p.caps}
          current={c.id === p.currentId}
          isDefault={defaults(c).badge}
          op={p.ops[c.id]}
          usage={p.usage?.[c.id]}
          showUsage={showUsage}
          server={p.serverFor?.(c)}
          {...(canAccess ? { onAccess: () => setAccessId(c.id) } : {})}
          onAction={p.onAction}
          check={slots.check}
          menu={slots.menu}
        />
      )}
      presentChoice={{ value: present, onChange: setPresent }}
      toolbarActions={toolbarActions}
      {...(groupSwitch ? { toolbarEnd: groupSwitch } : {})}
      toolbarNote={p.toolbarNote || usageHint ? (
        <>
          {p.toolbarNote}
          {usageHint && <RowNote>{t('card.usageHint')}</RowNote>}
        </>
      ) : undefined}
      noMatch={t('empty.title')}
      empty={p.empty}
    />
  );
  return (
    <>
      {table}
      {p.explainAll ? <AskAgentDrawer ask={explainAll} /> : null}
      {canAccess && accessFor ? <AccessDrawer c={accessFor} isOpen onClose={() => setAccessId(null)} /> : null}
    </>
  );
}

