// AI → Knowledge → Memory: what agents remember in this realm on this computer. The card at the top says whether memory is
// on (the switch) and whose memory it is; under it the projects, one line each; Details, folded at the end, says where it
// is kept and the store's numbers. The realm band speaks only when where memory is kept needs a person's eye. The
// library lists a project's memories, lessons, slots and
// observations, with one record's detail, edit and delete, and the lessons and slots kept for every project of the realm
// (the realm-wide row, ?wide=1). Memory is per realm: with All realms nothing is read. Global is a store of its own: the
// page's "Memory of" choice shows it (?realm=global), whatever the top bar's realm.
// The status read decides what the library may show: rows only when a store resolved; an off realm, a store that cannot
// be read, a realm whose memory is not connected and a failed read each say so, never an empty library (the agent lists
// an off realm as an empty page). Mounted at /ai/knowledge/memory (tab.tsx): the host gives the computer's name.
import { useActionLink } from '../../auto/actionLink';
import { useKnowledgeViews } from '../views';
import {
  Band, Button, CellLines, ConfirmDialog, DataTable, Disclosure, EmptyState, ErrorState, PixelSign, InfoTip, LinkButton, MarkCell, Outcome, RowNote, SegmentedControl, SettingGroup, SettingRow, SettingSwitch, Skeleton, Stack, Row,
  Facts, SubSection, type Fact, type PixelSignName, type RealmBandHost, createColumnHelper, formatNumber, useDataView, useGo, useSearchParam, useStrings, RealmBand, When,
} from '@kit';
import cards from '../../auto/cards.module.css';
import { ReadAgain, isFew } from '../../auto/few';
import { Name } from '../../place/Name';
import { Nothing } from '../../place/Nothing';
import { NoComputer, Part, Place as ListDetailPage } from '../../place/Place';
import { MemoryCards } from './MemoryCards';
import { computerSel, isRealmId, realmLabel, refusal, useCurrentComputer } from '@core';
import { LEAD, LIST_NAME, TABLE_NAME } from '../../auto/nameColumns';
import { useAiRealm } from '../../aiRealm';
import { usePickRealm } from '@app/PickRealm';
import { links } from '../../links';
import { links as computerLinks } from '../../../computers/links';
import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { AdminBar, ManageMemory, UseSelfAction } from './Admin';
import { useAdmin } from './admin';
import { type MemoryAt, useDataHost, useEnable, useGlobalOpen, useMemoryAt, useMemoryStatus, useProjects, useShowsGlobal, manageable, writable } from './data';
import { bandHost, hostName, keptIn, libraryState, type DataHost, type HostState, type LibraryState, type MemoryStatus, type ProjectRow } from './logic';
import { Library } from './Library';
import strings from './Memory.strings.en.json';
import s from './Memory.module.css';

export type T = ReturnType<typeof useStrings<typeof strings>>;

export interface MemoryViewProps {
  /** The computer's name, as the top bar shows it. */
  computer: string;
}

/** A realm's name for words: its alias, else its short id. */
export function realmWord(id: string): string {
  const n = realmLabel(id);
  return n.kind === 'alias' || n.kind === 'short' ? n.text : id;
}

/** What the page says at its top: the title, one sentence, and quietly who uses it (`usedLine`). */
interface PageHead { title: string; leading?: ReactNode; subtitle: string; context?: ReactNode; breadcrumbs?: ReadonlyArray<{ label: string; href?: string }>; actions?: ReactNode }

/** "Memory of": the page's realm (the top bar's, or under All realms the computer's own one realm, aiRealm.ts) or Global.
 *  A change opens the chosen store's project list (a project, search or open record of one store means nothing in
 *  another); Back goes back to the other. With no one realm to tell only Global can be read: the realm choice stays,
 *  disabled, and the page asks for a realm or offers Global (MemoryView). A row of the page's card: its tip says what the
 *  two are. */
function ScopeRow({ global }: { global: boolean }) {
  const t = useStrings(strings);
  return <SettingRow label={t('scope.label')} info={t('scope.tip')} wide children={<ScopeChoice global={global} />} />;
}

/** The choice alone, at the end of the line over the cards. */
function ScopeChoice({ global }: { global: boolean }) {
  const t = useStrings(strings);
  const go = useGo();
  const selected = useAiRealm().realm;
  const open = useGlobalOpen();
  const one = isRealmId(selected);
  return (
    <SegmentedControl
      label={t('scope.label')}
      fullWidth
      value={global ? 'global' : 'realm'}
      onChange={(v) => go(v === 'global' ? `${links.memory}?realm=global` : links.memory)}
      items={[
        { id: 'realm', label: one ? t('scope.realm', { realm: realmWord(selected) }) : t('scope.allRealms'), isDisabled: !one },
        { id: 'global', label: t('scope.global'), isDisabled: !open },
      ]}
    />
  );
}

/** The quiet line under the page's first sentence: who uses this memory, said here and nowhere else on the page. Its tip
 *  names the one helper that does not. Words and part stand in one fragment: the terminal's header flows them as one line. */
const usedLine = (t: T): ReactNode => <>{t('used.line')} <InfoTip text={t('used.tip')} subject={t('det.who')} /></>;

export default function MemoryView({ computer }: MemoryViewProps) {
  const views = useKnowledgeViews('memory');
  const t = useStrings(strings);
  const target = useCurrentComputer();
  const [scope] = useSearchParam('realm');
  const ai = useAiRealm();
  const global = useShowsGlobal(scope);
  const at = useMemoryAt(global);
  const open = useGlobalOpen();
  const header = { leading: <PixelSign name="memory" size={32} />, title: t('title'), subtitle: t('subtitle'), context: usedLine(t) };
  if (!target) return <NoComputer header={header} />;
  // Under All realms, while the computer's realms are read: loading, not the realm question.
  if (!at && ai.deciding) return <ListDetailPage views={views} header={header} state={{ kind: 'loading' }} list={null} detail={null} />;
  if (!at) return <AllRealms header={header} closed={global && !open} />;
  // Keyed by computer and realm: nothing of one place (outcomes, open Details) is carried to another.
  return <MemoryAtView key={`${at.target.container.id}\u0000${at.realm}`} at={at} computer={computer} />;
}

/** Nothing to read here: All realms at the top (Global, a store of its own, can be read instead), or Global asked for by a
 *  token session, which reaches its own realm only (useGlobalOpen); its action goes back to that realm's memory. */
function AllRealms({ header, closed }: { header: PageHead; closed: boolean }) {
  const views = useKnowledgeViews('memory');
  const t = useStrings(strings);
  const go = useGo();
  const pick = usePickRealm();
  const action = closed
    ? { id: 'memory-scope-realm', label: t('scope.showRealm'), onPress: () => go(links.memory) }
    : { id: 'memory-scope-global', label: t('scope.showGlobal'), onPress: () => go(`${links.memory}?realm=global`) };
  const way = closed || !pick ? {} : { body: pick.body, way: pick.wayOr(action) };
  return <ListDetailPage views={views} header={header} state={{ kind: 'notHere', icon: 'realm', title: closed ? t('scope.closed.title') : t('allRealms.title'), body: closed ? t('scope.closed.body') : t('allRealms.body'), action, ...way }} list={null} detail={null} />;
}

function MemoryAtView({ at, computer }: { at: MemoryAt; computer: string }) {
  const t = useStrings(strings);
  const [project, setProject] = useSearchParam('project');
  const [wideParam, setWide] = useSearchParam('wide');
  // The realm-wide scope (key ''), opened only while no project is named.
  const wide = !project && wideParam === '1';
  const key = project || (wide ? '' : undefined);
  const realm = at.realm === 'global' ? t('scope.global') : realmWord(at.realm);
  const canWrite = writable(at);
  const canManage = manageable(at);
  const host = useDataHost(at);
  const status = useMemoryStatus(at, project);
  const state = libraryState(status);
  const projects = useProjects(at, state === 'ready');
  const admin = useAdmin(at, project ?? '');
  const row = key !== undefined ? projects.data?.find((p) => p.key === key) : undefined;
  const allProjects = () => (wide ? setWide(undefined) : setProject(undefined));
  const retry = () => {
    void host.refetch();
    void status.refetch();
    if (state === 'ready') void projects.refetch();
  };
  const global = at.realm === 'global';
  const inLibrary = key !== undefined;
  const known = status.error ? null : (status.data ?? null);
  const hostNow = bandHost(host, (d: DataHost) => hostName(d, computer));
  // While the realm's computers choose, the host read asks again by itself (data.ts); once they have, a memory that could
  // not be read is read again.
  const choosing = hostNow.kind === 'state' && hostNow.state === 'electing';
  const chose = useRef(choosing);
  const rereadStatus = status.refetch;
  useEffect(() => {
    if (chose.current && !choosing && state !== 'ready') void rereadStatus();
    chose.current = choosing;
    // eslint-disable-next-line react-hooks/exhaustive-deps -- once, when the choosing ends
  }, [choosing]);
  // The page's card: the switch, and "Memory of" (this realm or Global). On the list of projects and wherever nothing can
  // be listed it is always there. In a project the list comes first: the card (the switch alone) stands above it only
  // while memory is off, and is found under Details otherwise. Once shown above it stays until Details opens, so turning
  // memory on there never takes the switch and its answer away from under the person's hand.
  const [details, setDetails] = useState(false);
  const stays = useRef(false);
  if (details) stays.current = false;
  else if (inLibrary && known && !known.enabled) stays.current = true;
  const whole = !inLibrary || (state !== 'ready' && state !== 'loading');
  const above = whole || stays.current;
  // With what is remembered in sight and memory on, whose memory it is stands over the cards; else in the page's card.
  const listed = !inLibrary && state === 'ready' && known !== null && known.enabled && (projects.data?.some((p) => keptIn(p) > 0) ?? false);
  const card = <MemoryCard at={at} canWrite={canWrite} computer={computer} realm={realm} status={known} reading={!status.error && !status.data} scope={whole && !listed ? <ScopeRow global={global} /> : null} />;
  const band = (
    <>
      {hostSpeaks(hostNow, state) && (
        <RealmBand
          realm={realm}
          computer={computer}
          host={hostNow}
          memory={null}
          onRetry={retry}
          action={host.data?.ruleOn
            ? <LinkButton size="sm" href={computerLinks.permissions(computerSel({ id: host.data.ruleOn, name: hostName(host.data, computer) }))}>{t('rule.look')}</LinkButton>
            : canManage ? <UseSelfAction admin={admin} host={host.data ?? null} computer={computer} realm={realm} /> : undefined}
        />
      )}
      {above && !whole && card}
      {canManage
        ? <AdminBar admin={admin} computer={computer} realm={realm} row={row ?? null} ready={state === 'ready'} />
        : <Band tone="neutral" size="table" /* noDetails: a fact of the page, not a failure */>{t('scope.noManage')}</Band>}
    </>
  );
  // Always the last thing on the page: where it is kept, and the store's numbers (few at first, the rest one press on).
  // "More numbers" comes with Details open and stands beside it, not in it: the kit draws the arrow of a fold inside an
  // open fold as open. No frame around a closed fold: it is one quiet line under the blocks.
  const where = global ? t('det.where.global') : t('det.where.realm', { realm });
  const fold = (
    <Stack gap={3}>
      <Disclosure title={t('det.title')} level={2} isExpanded={details} onExpandedChange={setDetails}>
        {details && (
          <Stack gap={5}>
            {!above && card}
            <MemoryDetails computer={computer} project={project ?? undefined} host={host.error ? null : (host.data ?? null)} hostState={host.error ? 'failed' : host.data ? host.data.state : 'loading'} status={known} where={where} />
          </Stack>
        )}
      </Disclosure>
      {details && known?.available && <MoreNumbers status={known} project={project ?? undefined} where={where} />}
    </Stack>
  );
  // The way back stands above the title, as on Models & keys; the actions beside it are the page's own.
  const back = (name: string) => [{ label: t('title'), href: global ? `${links.memory}?realm=global` : links.memory }, { label: name }];
  const manage = canManage && state === 'ready' ? <ManageMemory admin={admin} realm={realm} row={row ?? null} /> : null;
  const header: PageHead = project
    ? {
      // Until the projects are read the project has no name for people, only its key.
      title: row || projects.data ? t('titleProject', { name: row?.name ?? project }) : t('title'),
      subtitle: row?.root ? t('subtitleProject', { root: row.root }) : t('subtitle'),
      context: usedLine(t),
      breadcrumbs: back(row?.name ?? project),
      ...(manage ? { actions: manage } : {}),
    }
    : wide
      ? { title: t('titleWide'), subtitle: t('subtitleWide', { realm }), context: usedLine(t), breadcrumbs: back(t('p.wide')), ...(manage ? { actions: manage } : {}) }
      : { title: t('title'), leading: <PixelSign name="memory" size={32} />, subtitle: t('subtitle'), context: usedLine(t), ...(manage ? { actions: manage } : {}) };

  if (state !== 'ready') {
    // One message: while no computer keeps the memory, the band above says why nothing can be read, and what can be done.
    if (unserved(hostNow) && unread(state)) return <ListPage header={header} band={band} fold={fold} side={card}>{null}</ListPage>;
    return <ListPage header={header} band={band} fold={fold} side={card}><NotReady state={state} status={status.data} error={status.error} realm={realm} computer={computer} onRetry={retry} /></ListPage>;
  }
  const partial = status.data && status.data.degradedReads.length > 0 ? <Band tone="warn" size="table" /* noDetails: the status answer names counts it could not read; no rejection */>{t('st.partial')}</Band> : null;
  if (key === undefined) {
    return <Projects at={at} computer={computer} header={header} band={<>{band}{partial}</>} fold={fold} side={card} scope={listed ? <div className={s.scope}><ScopeChoice global={global} /></div> : null} off={known !== null && !known.enabled} q={projects} onOpen={(k) => (k === '' ? setWide('1') : setProject(k))} />;
  }
  if (wide) {
    return <Library key="" at={at} computer={computer} project="" wide row={row ?? null} status={status.data as MemoryStatus} header={header} band={<>{band}{partial}</>} fold={fold} realm={realm} projectsError={projects.error} onRetryProjects={() => void projects.refetch()} />;
  }
  // A project the list no longer names (its last item erased, or another realm's) still opens its library: a held
  // edit or delete of one of its records stays reachable there (Check again, Stop waiting).
  const unknown = projects.data && !row ? (
    <Band tone="warn" size="table" /* noDetails: the project list answered without it; no rejection */ actions={<Button size="sm" onPress={allProjects}>{t('p.unknown.all')}</Button>}>
      {t('p.unknown.band', { name: key })}
    </Band>
  ) : null;
  return <Library key={key} at={at} computer={computer} project={key} row={row ?? null} status={status.data as MemoryStatus} header={header} band={<>{band}{partial}{unknown}</>} fold={fold} realm={realm} projectsError={projects.error} onRetryProjects={() => void projects.refetch()} />;
}

/** No computer keeps the realm's memory right now: one is being chosen, none could be, or the chosen one is out of reach
 *  (an access rule keeps the agent out of it, too). */
const unserved = (h: RealmBandHost): boolean => h.kind === 'rule' || h.kind === 'state' && (h.state === 'electing' || h.state === 'unavailable' || h.state === 'stuck');
/** The realm's memory is closed to this computer (blocked, not a member, shared memory off): the reason of an unread list, which the
 *  list's own words don't give. */
const shut = (h: RealmBandHost): boolean => h.kind === 'state' && (h.state === 'realm_blocked' || h.state === 'not_realm_member' || h.state === 'fleet_disabled');
/** The memory itself could not be read. */
const unread = (state: LibraryState): boolean => state === 'cold' || state === 'unreachable' || state === 'degraded';

/** Whether where memory is kept is said at the top of the page: only when a person can do something about it or must know
 *  it. While a computer serves it (or the read is still out) Details says it. The page says one thing at a time: a memory
 *  that cannot be read is said by the list, with Try again, unless no computer keeps it (`unserved`), which is the reason
 *  and takes the list's place. */
function hostSpeaks(h: RealmBandHost, state: LibraryState): boolean {
  if (h.kind === 'loading') return false;
  if (unserved(h) || shut(h)) return true;
  if (unread(state)) return false;
  return h.kind === 'state' ? h.state !== 'leader' && h.state !== 'follower' : state !== 'loading';
}

/** The page without an open project: its card and notices, what is listed (or why nothing can be), then Details. */
function ListPage({ header, band, fold, side, children }: { header: PageHead; band: ReactNode; fold: ReactNode; side: ReactNode; children: ReactNode }) {
  const views = useKnowledgeViews('memory');
  return <ListDetailPage views={views} header={header} toolbar={band} list={<Stack gap={5}>{side}{children}{fold}</Stack>} detail={null} />;
}

/** The library cannot list anything: the status read says why, in words that never read as "nothing stored" unless the
 *  agent said the realm holds nothing (off and never stored). */
function NotReady({ state, status, error, realm, computer, onRetry }: { state: LibraryState; status?: MemoryStatus; error: unknown; realm: string; computer: string; onRetry: () => void }) {
  const t = useStrings(strings);
  // A section-sized state right under the band and its controls, not a page-sized one centred far below them.
  if (state === 'loading') return <Skeleton variant="table" />;
  if (state === 'cold') return <ErrorState size="sm" title={t('st.cold.title', { realm, computer })} body={t('st.cold.body', { computer })} error={error} onRetry={onRetry} />;
  if (state === 'unreachable') return <ErrorState size="sm" title={t('st.unreachable.title')} body={t('st.unreachable.body')} error={error} onRetry={onRetry} />;
  if (state === 'degraded') {
    return <ErrorState
        size="sm"
        title={t('st.degraded.title', { realm })}
        body={status?.remedy || t(status?.recoverable ? 'st.degraded.body' : 'st.degraded.bodyFixed')}
        // It only reads the status again, so it stays where the agent expects no recovery: without it nothing here leads on.
        onRetry={onRetry}
        /* noDetails: the status read answered; the agent's remedy is the detail */
      />;
  }
  return <NothingYet computer={computer} off={!status?.enabled} />;
}

/** The agent said the store holds nothing. On: how something gets there, and the step (a chat). Off: what that means; the
 *  switch stands right above. */
function NothingYet({ computer, off }: { computer: string; off: boolean }) {
  const t = useStrings(strings);
  return off
    ? <EmptyState size="sm" icon="database" title={t('st.off.title')} body={t('st.off.body')} />
    : <Nothing scene="notes" title={t('st.empty.title')} body={t('st.empty.body', { computer: computer.trim() || t('det.self') })} action={<LinkButton href={links.newChat}>{t('st.empty.go')}</LinkButton>} />;
}

const pcol = createColumnHelper<ProjectRow>();
/** A project's mark: a folder, or the realm for what is kept for every project of it. */
const markOf = (r: ProjectRow): PixelSignName => (r.key === '' ? 'projects' : 'folder');
/** What the projects' search box matches: the name and the folder the name cell shows (the folder has no column of its own,
 *  so a list of column ids would never search it). */
const projectSearch = (r: ProjectRow): readonly string[] => [r.name, r.root];

/** The projects, one line each: the folder and its path, how much is remembered (keptIn) and when it last changed. The
 *  numbers by kind are inside the project. */
function Projects({ at, computer, header, band, fold, side, scope, off, q, onOpen }: {
  computer: string;
  at: MemoryAt;
  header: PageHead;
  band: ReactNode;
  fold: ReactNode;
  /** The page's card: over the projects. */
  side: ReactNode;
  /** Whose memory it is, for the line over the cards; null: nothing is remembered or memory is off, and the page's card asks it. */
  scope: ReactNode;
  /** Memory is switched off: an empty list says so instead of saying that agents will add to it. */
  off: boolean;
  q: ReturnType<typeof useProjects>;
  onOpen: (key: string) => void;
}) {
  const t = useStrings(strings);
  // The realm-wide row has no name or folder of its own: it reads as what it holds.
  const wideName = t('p.wide');
  const rows = useMemo(() => q.data?.map((r) => (r.key === '' ? { ...r, name: wideName, root: t('p.wideRoot') } : r)), [q.data, wideName, t]);
  const columns = useMemo(
    () => [
      pcol.accessor('name', {
        header: t('p.col.name'),
        meta: TABLE_NAME,
        cell: (c) => (
          <MarkCell weight="strong" mark={<PixelSign name={markOf(c.row.original)} />}>
            <CellLines>
              <Name>{c.row.original.name}</Name>
              {c.row.original.root && <RowNote cut><bdi>{c.row.original.root}</bdi></RowNote>}
            </CellLines>
          </MarkCell>
        ),
      }),
      pcol.display({
        id: 'nameInList',
        header: t('p.col.name'),
        meta: LIST_NAME,
        cell: (c) => (
          <MarkCell weight="strong" gutter={false}>
            <CellLines>
              <Name>{c.row.original.name}</Name>
              {c.row.original.root && <RowNote cut><bdi>{c.row.original.root}</bdi></RowNote>}
            </CellLines>
          </MarkCell>
        ),
      }),
      pcol.display({ id: 'mark', header: t('p.col.name'), meta: LEAD, cell: (c) => <PixelSign name={markOf(c.row.original)} /> }),
      pcol.accessor(keptIn, {
        id: 'kept',
        header: t('p.col.kept'),
        meta: { width: '176px', list: 'meta' },
        cell: (c) => {
          const n = c.getValue();
          if (n > 0) return t('p.kept', { count: n, n: formatNumber(n) });
          return t(c.row.original.observations > 0 ? 'p.seen' : 'p.none');
        },
      }),
      pcol.accessor('updatedAt', {
        header: t('p.col.updated'),
        meta: { width: '136px', list: 'meta', priority: 4 },
        cell: (c) => (c.getValue() ? <When at={c.getValue()} /> : t('unknown')),
      }),
    ],
    [t],
  );
  const view = useDataView<ProjectRow>({
    rows,
    columns,
    // The realm-wide row's key is '' (a row id is never empty; the agent's project keys read 'v1:<hex>').
    getRowId: (r) => (r.key === '' ? '~wide' : r.key),
    search: projectSearch,
    sort: '-kept',
    pageSize: 50,
    param: 'p',
    isLoading: q.isPending,
    error: q.error,
  });
  const few = isFew(view);
  return (
    <ListPage header={few ? { ...header, actions: <><ReadAgain onPress={() => void q.refetch()} />{header.actions}</> } : header} band={band} fold={fold} side={scope && rows ? <><MemoryCards at={at} rows={rows} side={scope} onOpen={onOpen} />{side}</> : side}>
      <DataTable
        fill={false}
        bare={few}
        label={t('cards.projects')}
        view={view}
        columns={columns}
        search={t('p.search')}
        onRetry={() => void q.refetch()}
        onRefresh={() => void q.refetch()}
        onRowAction={(r) => onOpen(r.key)}
        noViewMenu
        countLabel={(n) => t('p.count', { count: n })}
        noMatch={t('p.noMatch')}
        empty={<NothingYet computer={computer} off={off} />}
      />
    </ListPage>
  );
}

/** The page's card: whether agents remember, as one switch with its help and outcome, and (`scope`) whose memory this is.
 *  While the status is read, or could not be read, the row says so instead of drawing a switch that guesses. */
function MemoryCard({ at, canWrite, computer, realm, status, reading, scope }: { at: MemoryAt; canWrite: boolean; computer: string; realm: string; status: MemoryStatus | null; reading: boolean; scope: ReactNode }) {
  const t = useStrings(strings);
  const runner = useEnable(at);
  const [asked, setAsked] = useState(false);
  const [last, setLast] = useState<boolean | null>(null);
  const held = runner.outcome?.kind === 'pending';
  useActionLink('remember-', true, (what) => {
    if (what === 'stop' && held && !runner.elsewhere) setAsked(true);
  });
  const sent = runner.held as { enabled?: unknown } | null;
  const heldState = sent && typeof sent.enabled === 'boolean' ? t(sent.enabled ? 'det.on' : 'det.off') : '';
  // The runner's own Dismiss frees only the hold this band shows (passed by reference, never a bare core settle).
  const stopWaiting = runner.dismiss;
  // Whom the switch is for and what turning it off does not do; while it is off, first what that means.
  const note = at.realm === 'global' ? t('det.switchNoteGlobal', { computer }) : t('det.switchNote', { realm, computer });
  const onOff = (
    <SettingGroup label={t('det.capture')}>
      {status ? (
        <SettingSwitch
          label={t('det.switch')}
          help={status.enabled ? note : `${t('empty.off')} ${note}`}
          isSelected={status.enabled}
          isDisabled={!canWrite || runner.busy || held}
          onChange={(next) => { if (!canWrite) return; setLast(next); void runner.run({ ...at, enabled: next }); }}
        />
      ) : (
        <SettingRow label={t('det.switch')} help={t(reading ? 'det.state.loading' : 'det.unknown')} />
      )}
    </SettingGroup>
  );
  const answer = (
    <>
      <Outcome
        outcome={runner.outcome}
        onCheck={held ? runner.check : undefined}
        doneText={t((last ?? status?.enabled) ? 'det.done.on' : 'det.done.off')}
        detail={held ? (runner.elsewhere ? t('det.heldElsewhere') : heldState ? t('det.held', { state: heldState }) : undefined) : undefined}
        error={refusal(runner.outcome)}
      />
      {held && !runner.elsewhere && <Row><Button size="sm" variant="ghost" onPress={() => setAsked(true)}>{t('held.dismiss')}</Button></Row>}
      <ConfirmDialog sign="memory"
        overlayId="ai-memory-enable-stop"
        isOpen={asked}
        onOpenChange={setAsked}
        title={t('held.dismissTitle')}
        body={t('held.dismissBody')}
        confirmLabel={t('held.dismiss')}
        onConfirm={() => { setAsked(false); void stopWaiting(); }}
      />
    </>
  );
  // With the choice of whose memory it is: one line above the projects. Alone (in a project): a block with its name.
  return scope ? (
    <section aria-label={t('card.title')} className={s.stripWhole}>
      <div className={`${cards.card} ${s.strip}`}>{onOff}<SettingGroup label={t('scope.label')}>{scope}</SettingGroup></div>
      {answer}
    </section>
  ) : <Part title={t('card.title')}>{onOff}{answer}</Part>;
}

/** Details: where this memory is kept (the data-host read: its state, the computers it names, what the agent says) and
 *  what the store holds, one block under another. */
function MemoryDetails({ computer, project, host, hostState, status, where }: { computer: string; project?: string; host: DataHost | null; hostState: HostState | 'loading' | 'failed'; status: MemoryStatus | null; where: string }) {
  const t = useStrings(strings);
  // The data-host read as label and value pairs: its state, the hosts it names (one per line) and what the agent says.
  const hostFacts: Fact[] = [
    { label: t('det.state'), value: t(host?.ruleOn ? 'det.state.rule' : `det.state.${hostState}`) },
    ...(host
      ? [{
          label: t('det.computers'),
          value: host.hosts.length > 0 ? (
            <ul className={s.hosts}>
              {host.hosts.map((h) => (
                <li key={h.id}>
                  {h.self ? computer : h.name || h.id}
                  {h.self ? ` · ${t('det.self')}` : ''}
                  {h.current ? ` · ${t('det.current')}` : ''}
                </li>
              ))}
            </ul>
          ) : t('det.noHosts'),
        }]
      : []),
    // The rule is said in the person's own words already.
    ...(host?.reason && !host.ruleOn ? [{ label: t('det.reason'), value: host.reason }] : []),
  ];
  return (
    <>
      <SubSection title={t('det.hosts')}>
        <Facts items={hostFacts} />
      </SubSection>
      {status && status.available && <Stored status={status} project={project} where={where} />}
    </>
  );
}

/** What the store keeps, as the status read says: the whole store (every project and the realm-wide space; every
 *  version of a memory, superseded ones included), and with a project open, that project's sizes
 *  and how much of it is embedded for recall. A block the agent could not read says so, never 0. At most three numbers
 *  show at once, the ones a person can act on (the kinds they can open, correct and delete; in a project its memories and
 *  the last tidy-up); the rest waits under "More numbers" (MoreNumbers). */
function Stored({ status, project, where }: StoredProps) {
  const t = useStrings(strings);
  const cnt = status.counts;
  const last = status.consolidated;
  const tidied: Fact = {
    label: t('det.tidy'),
    value: last?.kind === 'recorded' ? <When at={last.at} /> : last?.kind === 'never' ? t('det.tidy.never') : last?.kind === 'unreadable' ? t('det.tidy.unreadable') : t('unknown'),
  };
  if (!project) return <WholeStore status={status} where={where} items={storeFacts(t, status).kept} />;
  return (
    <SubSection title={t('det.inProject')} description={cnt ? undefined : t('det.unread')}>
      <Facts items={[...(cnt ? [sizeFact(t, 'det.n.memories', cnt.memories)] : []), tidied]} />
    </SubSection>
  );
}

/** The numbers nobody acts on, one press further than Details: over the projects the rest of the store's; in a project the
 *  rest of its own, how much of it is embedded for recall, and the whole store. */
function MoreNumbers({ status, project, where }: StoredProps) {
  const t = useStrings(strings);
  const { kept, rest } = storeFacts(t, status);
  const cnt = status.counts;
  const cov = status.coverage;
  if (!project) {
    if (rest.length === 0) return null;
    return (
      <Disclosure title={t('det.more')} level={2}>
        <Stack gap={3}>
          <RowNote>{t('det.totalsNote')}</RowNote>
          <Facts items={rest} />
        </Stack>
      </Disclosure>
    );
  }
  const embed: Fact = {
    label: t('det.embed.label'),
    value: !cov ? t('det.embed.unread') : cov.model === '' ? t('det.embed.off') : t('det.embed.on', { embedded: formatNumber(cov.embedded), total: formatNumber(cov.total), model: cov.model }),
  };
  const own = cnt ? [sizeFact(t, 'det.n.observations', cnt.observations), sizeFact(t, 'det.n.sessions', cnt.sessions), sizeFact(t, 'det.n.graph', cnt.graph_nodes), sizeFact(t, 'det.n.edges', cnt.graph_edges)] : [];
  return (
    <Disclosure title={t('det.more')} level={2}>
      <Stack gap={5}>
        <Facts items={[...own, embed]} />
        <WholeStore status={status} where={where} items={[...kept, ...rest]} note={t('det.totalsNote')} />
      </Stack>
    </Disclosure>
  );
}

/** The whole store's block, under the store's name. Totals the agent could not read are said, never 0. */
function WholeStore({ status, where, items, note }: { status: MemoryStatus; where: string; items: Fact[]; note?: string }) {
  const t = useStrings(strings);
  return (
    <SubSection title={t('det.stored', { where })} description={status.totals ? note : t('det.unread')}>
      {items.length > 0 && <Facts items={items} />}
    </SubSection>
  );
}

interface StoredProps { status: MemoryStatus; project?: string; where: string }

const sizeFact = (t: T, label: SizeKey, n: number): Fact => ({ label: t(label), value: formatNumber(n) });

/** The whole store's numbers: `kept` a person can open, correct and delete, `rest` nobody acts on. Both empty while unread. */
function storeFacts(t: T, { totals }: MemoryStatus): { kept: Fact[]; rest: Fact[] } {
  if (!totals) return { kept: [], rest: [] };
  return {
    kept: [sizeFact(t, 'det.n.versions', totals.memories), sizeFact(t, 'det.n.lessons', totals.lessons), sizeFact(t, 'det.n.slots', totals.slots)],
    rest: [sizeFact(t, 'det.n.projects', totals.projects), sizeFact(t, 'det.n.observations', totals.observations), sizeFact(t, 'det.n.sessions', totals.sessions), sizeFact(t, 'det.n.graph', totals.graph_nodes)],
  };
}

type SizeKey = 'det.n.projects' | 'det.n.versions' | 'det.n.memories' | 'det.n.lessons' | 'det.n.slots' | 'det.n.observations' | 'det.n.sessions' | 'det.n.graph' | 'det.n.edges';
