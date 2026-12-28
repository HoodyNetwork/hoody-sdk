// The computers table: search, filter chips, sort, hover actions, one row per computer. With a
// computer selected the kit narrows this to the list presentation (the columns with a lower priority drop).
import { AskAgentDrawer, CellLines, formatDateTime, formatMemory, Meter, Button, DataTable, RowNote, useContainerNarrow, useDataView, StatusPill, Tag, createColumnHelper, useComputerStateWord, useStrings, useListPane, type FilterChip, type RowActionEntry, type ToolbarAction } from '@kit';
import { computerBeingMade, computerShownState, hostEnv, serverFragment, useCan } from '@core';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { useMachinesView } from './machinesView';
import { type Caps, type Op, access as accessOf, coresText, handleOf, selOf, serverKey, serverLabel, stateGroup, allowedOps, allows, bucket, projectName, sizeParts, sizeText, usageReadings, withoutKit } from '../logic';
import strings from '../strings.en.json';
import { programUrl } from '../urls';
import type { Computer, Project, Realm, Server, Usage } from '../types';
import { AccessDrawer, useExplainAll } from './AccessDrawer';
import accStrings from './AccessDrawer.strings.en.json';
import { useAccessLine, useOpenBeside } from './AccessSites';
import { AccessLock, RealmChips, ServerLabel, StatePill } from './Bits';
import { ComputerCard, OpenTerminal, type ComputerCardProps } from './ComputerCard';
import { MachineMark } from './MachineMark';
import { DefaultBadge, useDefaultMenu } from './DefaultSwitch';
import { type ComputerAction, computerMenu, notRunningReason } from './menu';
import { useOut } from './useOut';
import { serverOf } from './upgrade';
import { serverNameOf, sizeBeyondLabel } from './serverShown';
import { useLastPrograms, useLastUsage, usePlaceServers, useServers } from '../data';
import type { OpState } from './ops';
import s from './parts.module.css';

const col = createColumnHelper<Computer>();
// State sorts running first, then starting, stopped, and the ones that need attention.
const STATE_RANK = { running: 0, starting: 1, stopped: 2, problems: 3 } as const;

export interface ComputersListProps {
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
  /** Adds "Ask the Agent" about access to the toolbar actions: it opens the kit Ask the Agent drawer. */
  explainAll?: boolean;
  /** Phone: the Usage switch lives in Filters. */
  usageFilter?: { on: boolean; onChange: (on: boolean) => void };
  empty: React.ReactNode;
}

function ActivityCard(p: ComputerCardProps) {
  const last = useLastUsage(p.computer);
  const programs = useLastPrograms(p.computer);
  const sample = p.usage === undefined ? last : p.usage;
  const access = useAccessLine(p.computer);
  return <ComputerCard {...p} usage={sample} showUsage={p.showUsage && sample !== undefined} programs={programs} {...(access ? { accessLine: access } : {})} />;
}

/** The Access column's word; under it how many websites are open to everyone, once this page has read the rules. */
function AccessWord({ computer }: { computer: Computer }) {
  const t = useStrings(strings);
  const ta = useStrings(accStrings);
  const beside = useOpenBeside(computer);
  const word = <span className={s.faint}>{t(`access.short.${accessOf(computer).state}`)}</span>;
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

  // Cards or List, shared with Servers and Projects (useMachinesView).
  const [present, setPresent] = useMachinesView();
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
  const defaults = useDefaultMenu(p.projects, p.onAction);
  const stateWord = useComputerStateWord();
  // Keep the status track aligned even in the narrow rail, with space left for the realm and server.
  const columnLabels = useMemo(() => [...new Set((p.computers ?? []).map((c) => {
    const op = p.ops[c.id];
    if (op?.kind === 'busy') return t(`op.busy.${op.op}`);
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
          const dotted = `· ${proj}`;
          const current = row.id === p.currentId ? (
            <Tag tip={t('current.tip')}>{t('current.chip')}</Tag>
          ) : null;
          const isDefault = defaults(row).badge ? <DefaultBadge /> : null;
          if (asCard) {
            return (
              <span className={s.nameCell}>
                <span className={s.nameLine}>
                  <MachineMark item={row} />
                  <strong className={s.nameCard}>{row.name}</strong>
                </span>
                {proj || current || isDefault ? (
                  <span className={s.nameSub}>
                    {proj ? <span className={s.nameText}>{proj}</span> : null}
                    {current}
                    {isDefault}
                  </span>
                ) : null}
              </span>
            );
          }
          return (
            <span className={s.nameCell}>
              <span className={rail ? `${s.nameLine} ${s.nameLineRail}` : s.nameLine}>
                <span data-lead-dup="">
                  <MachineMark item={row} />
                </span>
                <strong className={s.nameStrong}>{row.name}</strong>
                {/* A rail keeps the project on line 2 and the Current tip beside the name. */}
                {proj && !rail ? <span className={`${s.faint} ${s.nameText}`}>{dotted}</span> : null}
                {current}
                {!rail && isDefault}
              </span>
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
          const label = <ServerLabel computer={row} place={rail ? phoneList : under === null} name={name} />;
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
          const op = p.ops[row.id];
          if (op?.kind === 'busy') return <StatusPill columnLabels={columnLabels} tone="info" dot plain={rail}>{t(`op.busy.${op.op}`)}</StatusPill>;
          if (op?.kind === 'pending') return <StatusPill columnLabels={columnLabels} tone="warn" dot plain={rail}>{t('op.pill.pending')}</StatusPill>;
          if (op?.kind === 'failed' || op?.kind === 'not_sent') return <StatusPill columnLabels={columnLabels} tone="danger" dot plain={rail}>{t('op.pill.failed')}</StatusPill>;
          return <StatePill computer={row} columnLabels={columnLabels} />;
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
          <span className={s.nowrapRow}>
            <AccessLock computer={c.row.original} {...(canAccess ? { onView: () => setAccessId(c.row.original.id) } : {})} />
            <AccessWord computer={c.row.original} />
          </span>
        ),
      }),
      col.display({
        id: 'actions',
        header: t('col.actions'),
        // Fits the widest action (Restart, Resume) as a small chip button: 112 px, 122 on a coarse pointer, and the cell's
        // padding. Nothing is cut.
        meta: { width: '152px', priority: 1, list: false, label: t('col.actions') },
        cell: (c) => {
          const row = c.row.original;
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
        },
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
    [t, p.projects, p.realms, p.currentId, p.ops, p.caps, showUsage, p.usage, canAccess, asCard, twoLines, rail, phoneList, ownName, ownServer, columnLabels],
  );

  // Group before paging, preserving the chosen sort inside each section.
  const railGroups = useMemo(() => ({
    key: (row: Computer) => stateGroup(row.status, row.server_expired),
    order: ['problems', 'running', 'starting', 'stopped'],
    label: (key: string) => t(`filter.state.${key as ReturnType<typeof stateGroup>}`),
  }), [t]);
  const view = useDataView<Computer>({
    rows: p.computers,
    group: rail && hostEnv().browserPage === true ? railGroups : undefined,
    columns,
    getRowId: selOf,
    pageSize: 50,
    isLoading: p.loading,
    error: p.error,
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
        ? [{ id: 'project', label: t('filter.project'), value: (c: Computer) => { const pr = p.projects?.find((x) => x.id === c.project_id); return pr ? handleOf(pr) : undefined; }, options: p.projects.map((x) => ({ value: handleOf(x), label: x.name })) }]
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
  const shownView = usageChip.length ? { ...view, chips: [...view.chips, ...usageChip] } : view;

  return (
    <>
    <DataTable
      countLabel={(n) => t('count.computers', { count: n })}
      label={t('title')}
      view={shownView}
      attentionGroup="problems"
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
        const why = withoutKit(c) ? t('menu.noTerminal') : !running ? notRunningReason(c.status, t) : !programUrl(c, 'terminal') ? t('menu.noTerminal') : undefined;
        const off = why === undefined ? { isDisabled: false } : { isDisabled: true, disabledReason: why };
        const open: RowActionEntry = { id: 'openTerminal', label: t('menu.openTerminal'), icon: 'terminal', hover: true, key: 't', ...off, onAction: () => p.onAction(c, 'openTerminal') };
        const rest = base.filter((e) => e === '-' || e.id !== 'openTerminal').map((e) => (e !== '-' && e.id === 'copyTerminal' ? { ...e, hover: true, ...off } : e));
        return [open, ...rest];
      }}
      presentation={present === 'cards' ? 'cards' : phoneList ? 'list' : 'auto'}
      railLayout={phoneList ? { standalone: true } : undefined}
      className={rail ? s.computerRail : undefined}
      // Cards: the computer card in the kit's row; the columns above still drive search, sort, filters
      // and the List and table presentations.
      cardRender={(c, slots) => (
        <ActivityCard
          computer={c}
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
      toolbarActions={p.explainAll ? [...(p.toolbarActions ?? []), { id: 'explainAll', label: explainAll.action.label, icon: 'sparkle', onPress: explainAll.open }] : p.toolbarActions}
      toolbarNote={p.toolbarNote ?? (showUsage && !rail && !p.usage ? <RowNote>{t('card.usageHint')}</RowNote> : undefined)}
      noMatch={t('empty.title')}
      empty={p.empty}
    />
    {p.explainAll ? <AskAgentDrawer ask={explainAll} /> : null}
    {canAccess && accessFor ? <AccessDrawer c={accessFor} isOpen onClose={() => setAccessId(null)} /> : null}
    </>
  );
}

