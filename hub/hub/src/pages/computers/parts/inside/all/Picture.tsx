// All computers, in three orders (by server, by project, last used) and two forms (screens, list). The line over them (search,
// filters, order, form, several at once) is one and the same; an order changes the plates, a form changes how a computer is drawn.
import { ActionMenu, AskAgentDrawer, Band, Button, ErrorState, FilterPicks, FiltersButton, Link, NoMatchState, Notice, PixelSign, PresentationSwitch, TextButton, errorSentence, useContainerNarrow, useDataView, useErrorInfo, useGo, useMedia, useStrings, useWindow, useSearchParam, type MenuEntry, type Presentation, type RowActionEntry, type TableGroup } from '@kit';
import { ListSearch } from '@kit/data/ListSearch';
import { chooseComputer, serverFragment, subjectOf, targetOf, useBotActivity, useCan, useCore } from '@core';
import { placeLine } from '@kit/pure';
import { ServerHover } from '@kit/thing';
import { Lamp } from '@kit/chat/Lamp';
import { byLastUse, computerNeed, useComputersUsed } from '@kit/data/computerOrder';
import { Fragment, useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { links as vmLinks, useVmsOn } from '../../../../vms/links';
import { usePlaceServers, useServers } from '../../../data';
import { links } from '../../../links';
import { access as accessOf, allowedOps, allows, bucket, projectKey, projectName, selOf, serverKey, serverLabel, stateGroup, type Op } from '../../../logic';
import { canTakeNow } from '../../../snapshots/logic';
import { computerMeans } from '../../../means';
import page from '../../../strings.en.json';
import type { Computer, Project, Server, ServerAi, Subscription } from '../../../types';
import { AccessDrawer, useExplainAll } from '../../AccessDrawer';
import type { ComputersListProps } from '../../ComputersList';
import { accessOptions, planOptions, projectOptions, realmOptions, serverOptions, stateOptions } from '../../filterFaces';
import { Flag } from '../../Flag';
import { sharedWithMe } from '../../projectPerms.logic';
import { useRestartsOff } from '../../restarting';
import { serverNameOf } from '../../serverShown';
import type { Entry } from '../../servers/inventory';
import { serverOf } from '../../upgrade';
import { Free, Group, Screens, SizeContext, type TileSize } from './Group';
import { List } from './List';
import l from './list.module.css';
import { isTall } from './places.pure';
import { ProjectPlate } from './ProjectPlate';
import { racksOf, type Rack } from './racks.pure';
import { useVmState } from './runs';
import { AiWords, FullOffer, Made, NextPlace, ServerPicture, ServerPlate, Terms, isPictured } from './ServerPlate';
import { Several, severalAddress } from './Several';
import { MoreProjects, MoreServers, SortPick, type Sort } from './Sorts';
import { Card } from './card/Card';
import { useComputerMenu } from './useComputerMenu';
import strings from './strings.en.json';
import s from './all.module.css';

/** Up to this many computers stand as large screens; the owner's own few get the room. */
const FEW = 8;
/** With more than this many, each stands as one line. */
const MANY = 12;
const STATES = ['problems', 'running', 'starting', 'stopped'] as const;

/** What the Servers view knows and does. */
export interface ServerSide {
  /** The servers are still being read: no computer is drawn under a server before it is known. */
  waiting: boolean;
  servers: readonly Server[];
  subs: readonly Subscription[];
  everyone: readonly Computer[] | undefined;
  /** What a server asks for now: Pay now, Start it again. */
  actions: (e: Entry) => readonly RowActionEntry[];
  /** Its AI use; a sentence: it can't be read (said on the server's name under the pointer, never a line of its own). */
  ai: (e: Entry) => ServerAi | string | undefined;
}

/** What the Projects view knows and does. */
export interface ProjectSide {
  projects: readonly Project[];
  shared: (p: Project) => boolean;
  open: (p: Project, tab: 'overview' | 'people' | 'rules') => void;
  /** Absent where this sign-in may not put a computer into it. */
  add: (p: Project) => (() => void) | undefined;
  menu: (p: Project) => MenuEntry[];
  people: (p: Project) => ReactNode;
  rules: (p: Project) => ReactNode;
}

export interface PictureProps {
  sort: Sort;
  list: ComputersListProps;
  /** The account's plans, read by the page: which machine a server is. */
  subs?: readonly Subscription[] | undefined;
  present: Presentation;
  onPresent: (p: Presentation) => void;
  server?: ServerSide;
  project?: ProjectSide;
  /** Makes a project; absent where this sign-in may not. */
  onNewProject?: (() => void) | undefined;
  /** Under the picture. */
  after?: ReactNode;
}

function Bulk({ p, rows, onDone }: { p: ComputersListProps; rows: Computer[]; onDone: () => void }) {
  const t = useStrings(strings);
  const tp = useStrings(page);
  const [, ask] = useSearchParam('bulk');
  const snaps = allows(p.caps, 'snapshot') && allows(p.caps, 'rename');
  const off = (ops: readonly Op[]) => (rows.some((c) => p.ops[c.id]?.kind !== 'busy' && p.ops[c.id]?.kind !== 'pending' && allowedOps(c, p.caps).some((o) => ops.includes(o))) ? {} : { isDisabled: true, disabledReason: tp('bulk.noneCan') });
  return (
    <div className={s.bulk} role="group" aria-label={t('pick')}>
      <strong>{t('picked', { count: rows.length })}</strong>
      {allows(p.caps, 'start') ? <Button size="sm" icon="play" chip={false} {...off(['start', 'resume'])} onPress={() => p.onBulk('start', rows, onDone)}>{tp('bulk.start')}</Button> : null}
      {allows(p.caps, 'stop') ? <Button size="sm" icon="stop" chip={false} {...off(['stop'])} onPress={() => p.onBulk('stop', rows, onDone)}>{tp('bulk.stop')}</Button> : null}
      {allows(p.caps, 'restart') ? <Button size="sm" icon="reload" chip={false} {...off(['restart'])} onPress={() => p.onBulk('restart', rows, onDone)}>{tp('bulk.restart')}</Button> : null}
      {snaps ? <Button size="sm" icon="camera" chip={false} {...(rows.some((c) => canTakeNow(c.status) && !c.server_expired) ? {} : { isDisabled: true, disabledReason: rows.length ? t('snap.cannot') : tp('bulk.noneCan') })} onPress={() => ask(severalAddress('snapshot', rows), { keepScroll: true })}>{t('snap')}</Button> : null}
      {allows(p.caps, 'realms') && (p.realms?.length ?? 0) > 1 ? <Button size="sm" icon="realm" chip={false} {...(rows.length ? {} : { isDisabled: true, disabledReason: tp('bulk.noneCan') })} onPress={() => ask(severalAddress('realms', rows), { keepScroll: true })}>{t('realm')}</Button> : null}
      <Button size="sm" variant="ghost" onPress={onDone}>{t('pickDone')}</Button>
    </div>
  );
}

export function Picture(p: PictureProps) {
  const t = useStrings(strings);
  const tp = useStrings(page);
  const go = useGo();
  const phone = useMedia('(width < 768px)');
  // Filters, the order, cards or list and the menu stand on one row here only with the icon of Filters.
  const slim = useContainerNarrow(520);
  const { list, sort } = p;
  const { computers, projects, realms, caps, ops } = list;
  useRestartsOff((computers ?? []).map((c) => c.id));
  const bots = useBotActivity();
  const used = useComputersUsed(list.currentId);

  // The VMs of the running computers that can hold any.
  const hosts = (computers ?? []).filter((c) => c.kvm === true && !c.server_expired && bucket(c.status) === 'running').map(subjectOf).filter((x) => x.id && x.project && x.server);
  const vms = useVmsOn(hosts.map(targetOf));
  const vmState = useVmState();
  const uid = useCore().account;

  const place = usePlaceServers();
  const listed = useServers();
  const known = place.data ?? listed.data;
  const nameOf = useCallback((c: Computer) => serverNameOf(c, known?.find((x) => x.id === (c.server_id || c.server?.id)) ?? serverOf(c, known)), [known]);

  const canAccess = useCan('resources.proxy_aliases');
  const [accessId, setAccessId] = useState<string | null>(null);
  const { menuOf, defaults } = useComputerMenu(list, canAccess ? (c) => setAccessId(c.id) : undefined);
  const accessFor = accessId === null ? undefined : computers?.find((c) => c.id === accessId);
  // Ask the Agent about access: the page head's menu and the "..." here open it through the address.
  const explainAll = useExplainAll(computers ?? []);
  const [review, setReview] = useWindow('computer-access-review');
  const mayExplain = canAccess && !!computers?.length;
  const reviewing = useRef(false);
  useEffect(() => {
    if (!review || !mayExplain) {
      reviewing.current = false;
      if (explainAll.isOpen) explainAll.close();
    } else if (explainAll.isOpen) reviewing.current = true;
    else if (reviewing.current) {
      reviewing.current = false;
      setReview(false);
    } else if (!list.loading) explainAll.open();
  }, [review, setReview, explainAll, mayExplain, list.loading]);

  const view = useDataView<Computer>({
    rows: computers, columns: [], getRowId: selOf, pageSize: 500, isLoading: list.loading, error: list.error,
    means: computerMeans,
    search: (c) => [c.name, projectName(projects, c.project_id), nameOf(c), serverFragment(c.server?.city), ...(vms.get(c.id) ?? []).map((v) => v.name)],
    filters: [
      { id: 'state', label: tp('filter.state'), kind: 'multi', value: (c) => stateGroup(c.status, c.server_expired), options: stateOptions(tp) },
      // Not `server`: that key opens a server's window.
      { id: 'at', label: tp('filter.server'), kind: 'multi', art: true, value: serverKey, options: serverOptions(list.servers, computers, known, p.subs, tp) },
      ...(projects && projects.length > 1 ? [{ id: 'project', label: tp('filter.project'), kind: 'multi' as const, value: (c: Computer) => { const x = projects.find((y) => y.id === c.project_id); return x ? projectKey(x) : undefined; }, options: projectOptions(projects) }] : []),
      ...(hosts.length ? [{ id: 'vms', label: t('filter.vms'), value: (c: Computer) => (vms.get(c.id)?.length ? 'with' : undefined), options: [{ value: 'with', label: t('filter.vms.with'), mark: <PixelSign name="laptop" size={20} /> }] }] : []),
      ...(realms && realms.length > 1 ? [{ id: 'realm', label: tp('filter.realm'), kind: 'multi' as const, value: (c: Computer) => c.realm_ids ?? [], options: realmOptions(realms) }] : []),
      ...(list.planOf ? [{ id: 'plan', label: tp('filter.plan'), art: true, value: (c: Computer) => list.planOf?.(c), options: planOptions(tp) }] : []),
      { id: 'access', label: tp('filter.access'), value: (c) => accessOf(c).state, options: accessOptions(tp) },
    ],
  });

  const [picking, setPicking] = useState(false);
  const stopPicking = () => { setPicking(false); view.setSelected(new Set()); };
  useEffect(() => { setPicking(false); }, [sort, p.present]);
  const pick = (c: Computer, on: boolean) => {
    const next = new Set(view.selected);
    if (on) next.add(selOf(c)); else next.delete(selOf(c));
    view.setSelected(next);
  };

  /** A computer's actions: in the List the terminal and the desktop stand under the pointer; both have a key there and on a tile. */
  const rowActions = (c: Computer): RowActionEntry[] => menuOf(c).map((e) => (e === '-' ? e
    : e.id === 'terminal' ? { ...e, hover: true, key: 't' } : e.id === 'desktop' ? { ...e, hover: true, key: 'd' } : e));

  // What needs the person first (the rule the left menu follows too), then the order of the page.
  const rows = useMemo(() => {
    const rank = (c: Computer) => {
      const need = computerNeed(c, bots?.find((b) => b.computer === c.id)?.bots);
      return need ? (need.lamp === 'failed' ? 0 : 1) : sort === 'used' ? 2 : 2 + STATES.indexOf(stateGroup(c.status, c.server_expired));
    };
    const all = sort === 'used' ? byLastUse(view.matchedRows, used) : view.matchedRows;
    return all.map((c, i) => ({ c, i, r: rank(c) })).sort((a, b) => a.r - b.r || a.i - b.i).map((x) => x.c);
  }, [view.matchedRows, bots, used, sort]);
  // A table without a row draws no group either: with no computer yet, the servers and projects stand as plates in both forms.
  const table = p.present === 'list' && !phone && rows.length > 0;
  const lines = rows.length > MANY || (p.present === 'list' && rows.length > 0);
  const size: TileSize = lines ? 'line' : (computers?.length ?? 0) <= FEW ? 'large' : 'screen';
  const shows = (c: Computer) => rows.includes(c);

  const usageItem = list.toolbarActions?.find((a) => a.onSelectedChange);
  const showUsage = list.usageOn ?? list.usage !== undefined;
  const setUsage = usageItem?.onSelectedChange ?? list.usageFilter?.onChange;
  const tile = (c: Computer) => (
    <Fragment key={c.id}>
      <Card
        c={c} op={ops[c.id]} caps={caps} version={list.versions?.get(c.id)} onVersion={list.newVersion?.(c.id)}
        current={c.id === list.currentId} isDefault={defaults(c).badge}
        place={sort === 'server' ? undefined : <ServerOf c={c} name={nameOf(c)} />} shared={!!uid && !!projects?.some((x) => x.id === c.project_id && sharedWithMe(x, uid))}
        usage={list.usage?.[c.id]} showUsage={showUsage} bots={bots?.find((b) => b.computer === c.id)} vms={vms.get(c.id)}
        picked={picking ? view.selected.has(selOf(c)) : undefined} onPick={(on) => pick(c, on)} onAction={list.onAction} actions={() => rowActions(c)}
        onAccess={canAccess ? () => setAccessId(c.id) : undefined}
      />
      {p.present === 'list' && !picking ? vms.get(c.id)?.map((v) => {
        const at = vmState(v);
        return <li key={v.name} className={s.vmLine}><PixelSign name="vm" size={16} /><TextButton literal onPress={() => { chooseComputer(c); go(vmLinks.item(v.name)); }}><bdi>{v.name}</bdi></TextButton><span>{at.lamp ? <Lamp state={at.lamp} /> : null}{at.label}</span></li>;
      }) : null}
    </Fragment>
  );

  // Ended servers with nothing on them come only when asked for, or when there is no other.
  const [ended, setEnded] = useState(false);
  const allRacks = useMemo(() => (sort === 'server' && computers && p.server ? racksOf({
    servers: p.server.servers, subs: p.server.subs, computers, placed: place.data, everyone: p.server.everyone,
    loose: (c) => { const at = serverLabel(c); return { name: nameOf(c) || at.place || t('server.none'), place: at.place, cc: at.cc }; },
  }) : []), [sort, computers, p.server, place.data, nameOf, t]);
  const live = allRacks.filter((r) => !r.past);
  const racks = ended || live.length === 0 ? allRacks : live;
  /** What a server with room says of it: how many places, or that a whole machine has no fixed number. */
  const leftOf = (r: Rack) => (r.left !== null ? t('free.left', { count: r.left }) : r.whole ? t('free.whole') : undefined);
  const inProject = (x: Project) => rows.some((c) => c.project_id === x.id);
  const ordered = p.project ? [...p.project.projects].sort((a, b) => Number(inProject(b)) - Number(inProject(a))) : [];

  const more: MenuEntry[] = [
    { id: 'pick', label: t('pick'), icon: 'check', onAction: () => setPicking(true) },
    ...(setUsage ? [{ id: 'usage', label: tp('usage.show'), checked: showUsage, onAction: () => setUsage(!showUsage) }] : []),
    ...(live.length > 0 && live.length < allRacks.length ? [{ id: 'ended', label: t('server.showEnded'), checked: ended, onAction: () => setEnded(!ended) }] : []),
    ...(mayExplain ? [{ id: 'explainAll', label: explainAll.action.label, icon: 'sparkle' as const, onAction: () => setReview(true) }] : []),
    { id: 'reload', label: t('reload'), icon: 'reload', onAction: list.onRefresh ?? list.onRetry },
  ];

  /** The List's group rows: the plates' own facts in one line, and the same one step at their end. */
  const tableGroups = (): { groups: readonly TableGroup[]; groupBy: (c: Computer) => string | undefined } | undefined => {
    const showEmpty = !view.isFiltered;
    if (sort === 'server' && p.server) {
      const side = p.server;
      const at = new Map(racks.flatMap((r) => r.computers.map((c) => [c.id, r.key] as const)));
      return {
        groupBy: (c) => at.get(c.id),
        groups: racks.map((r): TableGroup => {
          const id = r.id, getOn = list.onGetOn;
          const left = leftOf(r), ai = r.entry ? side.ai(r.entry) : undefined;
          return {
            // Computers alone are counted, not the VMs under them.
            id: r.key, label: r.name, countLabel: rows.filter((c) => at.get(c.id) === r.key).length, showEmpty, extraEnd: true, picture: isPictured(r) ? <ServerPicture rack={r} /> : undefined,
            text: <span className={l.about}><Made rack={r} /><Terms rack={r} />{(r.entry ? side.actions(r.entry) : []).map((a) => (a === '-' ? null : <TextButton key={a.id} onPress={a.onAction}>{a.label}</TextButton>))}{ai && typeof ai !== 'string' ? <AiWords ai={ai} /> : null}</span>,
            extra: (
              <span className={l.groupEnd}>
                {r.room ? <>{left ? <span>{left}</span> : null}{getOn && id ? <TextButton aria-label={t('free.newOn', { server: r.name })} onPress={() => getOn(id)}>{t('free.new')}</TextButton> : null}</> : r.full ? <><span>{t('full.of', { used: r.used, max: r.max ?? r.used })}</span><FullOffer rack={r} /></> : r.entry && !r.over ? <span>{t('free.none')}</span> : null}
                {id ? <ServerLink id={id} name={r.name} /> : null}
              </span>
            ),
          };
        }),
      };
    }
    if (sort === 'project' && p.project) {
      const side = p.project;
      const have = new Set(side.projects.map((x) => x.id));
      return {
        groupBy: (c) => (have.has(c.project_id) ? c.project_id : ''),
        groups: [...ordered.map((x): TableGroup => {
          const add = side.add(x);
          return {
            id: x.id, label: x.name, countLabel: rows.filter((c) => c.project_id === x.id).length, showEmpty, extraEnd: true,
            extra: (
              <span className={l.groupEnd}>
                {add ? <TextButton aria-label={t('free.addTo', { name: x.name })} onPress={add}>{t('free.new')}</TextButton> : null}
                <TextButton aria-label={`${t('list.project')} ${x.name}`} onPress={() => side.open(x, 'overview')}>{t('list.project')}</TextButton>
                <ActionMenu plain size="sm" items={side.menu(x)} label={t('project.menu', { name: x.name })} about={{ name: x.name, sign: 'projects' }} />
              </span>
            ),
          };
        }), { id: '', label: t('project.none'), countLabel: rows.filter((c) => !have.has(c.project_id)).length }],
      };
    }
    return undefined;
  };

  const body = () => {
    // An empty list from before a failed read proves nothing: never "no computer here" over it.
    if (list.error && !computers?.length) return <ErrorState error={list.error} onRetry={list.onRetry} />;
    if (list.loading || !computers || (sort === 'server' && p.server?.waiting)) return <div className={s.waiting} aria-hidden="true">{[0, 1, 2, 3].map((i) => <i key={i} />)}</div>;
    if (view.isFiltered && rows.length === 0) return <NoMatchState title={t('none')} onClear={view.clearAll} />;
    if (table) {
      return (
        <List
          sort={sort} p={list} rows={rows} vms={vms} bots={bots} versions={list.versions} server={(c) => <ServerOf c={c} name={nameOf(c)} />} serverName={nameOf}
          projectName={(c) => projectName(projects, c.project_id) ?? ''} isDefault={(c) => !!defaults(c).badge} onAccess={canAccess ? (c) => setAccessId(c.id) : undefined} actions={rowActions} showUsage={showUsage} {...tableGroups()}
          picked={picking ? view.selected : undefined} onPicked={(ids) => view.setSelected(ids)}
        />
      );
    }
    if (sort === 'server' && p.server) {
      const side = p.server;
      return racks.map((r) => {
        const mine = rows.filter((c) => r.computers.includes(c));
        if (view.isFiltered && mine.length === 0) return null;
        const away = view.isFiltered ? 0 : r.elsewhere;
        const getOn = list.onGetOn;
        const id = r.id;
        const actions = r.entry ? side.actions(r.entry) : [];
        return (
          <Group key={r.key} label={r.name} tall={mine.map(isTall)} plate={<ServerPlate rack={r} away={away} actions={actions} ai={r.entry ? side.ai(r.entry) : undefined} />}
            last={view.isFiltered ? undefined : (at) => <NextPlace rack={r} at={at} actions={actions} onNew={getOn && id ? () => getOn(id) : undefined} />}>
            {mine.map(tile)}
          </Group>
        );
      });
    }
    if (sort === 'project' && p.project) {
      const side = p.project;
      const have = new Set(side.projects.map((x) => x.id));
      const loose = rows.filter((c) => !have.has(c.project_id));
      return (
        <>
          {ordered.map((x) => {
            const mine = rows.filter((c) => c.project_id === x.id);
            if (view.isFiltered && mine.length === 0) return null;
            const add = side.add(x);
            return (
              <Group key={x.id} label={x.name} tall={mine.map(isTall)} plate={<ProjectPlate project={x} shared={side.shared(x)} realms={realms} people={side.people(x)} rules={side.rules(x)} menu={side.menu(x)} onOpen={(tab) => side.open(x, tab)} />}
                last={view.isFiltered || !add ? undefined : (at) => <Free at={at} title={t('free.new')} label={t('free.addTo', { name: x.name })} onPress={add} />}>
                {mine.map(tile)}
              </Group>
            );
          })}
          {loose.length ? <Group label={t('project.none')} tall={loose.map(isTall)} plate={<h2 className={s.title}>{t('project.none')}</h2>}>{loose.map(tile)}</Group> : null}
        </>
      );
    }
    if (size !== 'line') return <Screens label={t('all')}>{rows.map(tile)}</Screens>;
    const needs = rows.filter((c) => computerNeed(c, bots?.find((b) => b.computer === c.id)?.bots));
    return [{ title: t('state.needs'), rows: needs }, { title: t('sort.used'), rows: rows.filter((c) => !needs.includes(c)) }].map((g) => (g.rows.length ? (
      <section key={g.title} className={s.state}>
        <h2 className={s.stateTitle}>{g.title} <span>{g.rows.length}</span></h2>
        <Screens label={g.title}>{g.rows.map(tile)}</Screens>
      </section>
    ) : null));
  };
  // A server on its way brings room by itself: nobody is offered another one meanwhile.
  const room = racks.some((r) => r.room || r.entry?.sub?.state === 'provisioning');

  return (
    <SizeContext.Provider value={size}>
      <div className={s.page} data-sort={sort}>
        <div className={s.tools}>
          {picking ? <Bulk p={list} rows={view.selectedRows.filter(shows)} onDone={stopPicking} /> : (
            <>
              <ListSearch view={view} label={t('search')} />
              <FiltersButton iconOnly={slim} framed filters={view.chips} onClearAll={view.clearAll} shown={view.matched} total={view.total} unit={tp('title')} />
              <FilterPicks oneRow={slim} filters={view.chips} onClearAll={view.clearAll} />
              <span className={s.toolsEnd} data-slim={slim || undefined}>
                <SortPick sort={sort} />
                <PresentationSwitch value={p.present} onChange={p.onPresent} />
                <ActionMenu size="toolbar" items={more} label={t('more')} />
              </span>
            </>
          )}
        </div>
        {list.error && computers?.length ? <Stale error={list.error} onRetry={list.onRetry} /> : null}
        {sort === 'server' && listed.isError && computers ? <div className={s.unread} role="status" /* role: the servers' read failed */><Notice inline level="warn">{t('server.unread')}</Notice><TextButton onPress={() => void listed.refetch()}>{tp('create.serverRetry')}</TextButton></div> : null}
        {computers ? list.toolbarNote : null}
        {body()}
        {view.isFiltered || !computers ? null : sort === 'project' ? <MoreProjects onNew={p.onNewProject} /> : sort === 'server' && racks.length && !room ? <MoreServers /> : null}
        {p.after}
        <Several computers={computers} realms={realms} ready={!list.loading && !list.error} onDone={list.onRetry} />
        {mayExplain ? <AskAgentDrawer ask={explainAll} /> : null}
        {canAccess && accessFor ? <AccessDrawer c={accessFor} isOpen onClose={() => setAccessId(null)} /> : null}
      </div>
    </SizeContext.Provider>
  );
}

/** The computers stand as they were last read, the newest read failed: said once over them, with why and one Try again. */
function Stale({ error, onRetry }: { error: unknown; onRetry: () => void }) {
  const t = useStrings(strings);
  const tp = useStrings(page);
  const info = useErrorInfo(error);
  return (
    <Band tone="warn" size="table" {...(info ? { error } : {})} actions={<Button size="sm" onPress={onRetry}>{tp('desktop.tryAgain')}</Button>}>
      {t('stale')}{info ? ` ${errorSentence(info)}` : null}
    </Band>
  );
}

function ServerLink({ id, name }: { id: string; name: string }) {
  const t = useStrings(strings);
  return <ServerHover server={id}><Link variant="nav" iconEnd="chevron-right" href={links.server(id)} aria-label={`${t('list.details')} ${name}`}>{t('list.details')}</Link></ServerHover>;
}

function ServerOf({ c, name }: { c: Computer; name: string }) {
  const at = serverLabel(c);
  return <Flag cc={at.cc} place={name ? placeLine(c.server ?? {}, name) : undefined}><ServerHover computer={c.id}><bdi>{name || at.place}</bdi></ServerHover></Flag>;
}
