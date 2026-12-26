// The Files page: browse the folders of any computer of the realm, two panes side by
// side when the page region has room for both at a usable width, otherwise one with a From / To switch. The choice
// follows the room the page has (the sidebar and the Ask dock take width too), never the viewport alone. Changes
// (New folder, Rename, Delete, Copy / Move to the other side) go through data.ts useFilesChange (core's unknown-outcome lock).
//
// Each pane picks a computer of the selected realm (its handle in `a` / `b`) and a folder (`ap` / `bp`). Its table
// is the kit data view under the pane's letter, so its search, Kind filter, sort, page and open row stay in the URL
// beside the other pane's. Every state says one thing and offers one way on: no computer, stopped, no address,
// access rules, a refused or missing folder, no answer, an empty folder, a listing too big, a folder too deep or a
// name core cannot send yet.
import {
  ActionMenu, AgentHint, Band, Button, ComputerPicker, ComputerRequired, DataTable, Drawing, DropArea, EmptyState, ErrorState, Faq, Icon, IconButton, RowNote, SegmentedControl, Skeleton, Stack, StatusPill, TablePage, TextButton, ToolbarScope, UnreachableState,
  Tabs, Breadcrumbs, artComputerOff, artComputerStarting, artFolder, compareNatural, copyKeyName, createColumnHelper, followPageLink, formatBytes, formatDateTime, formatNumber, useComputerChoice, useContainerNarrow, useDataView, useMedia, useGo, useIsPhone, useLiveRoute, usePageLink, usePresentation, useRefuseStrayFiles, usePathname, useSearch, useShellData, useSignInAction, useStrings,
  type ComputerChoice, type DataViewOptions, type DropTarget, type IconName, type Presentation, type RowActionEntry, type RowDrag, type ShellRealm,
} from '@kit';
import { ALL_PAGES_MAX, computerHandle, computerSel, computersMore, errorInfo, hostEnv, namesOneComputer, useAgentScopeFacts, useCurrentComputer } from '@core';
import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { useFolderKeys } from './folderKeys';
import { useBoardAddEntry } from '../board/links';
import { useShareEntry } from './shares/entry';
import { links as computersLinks } from '../computers/links';
import { hasAddress, isPaused, stateOf, useCanChange, useCanSeeShares, useFilesComputers, useFolder, useHeldOn, useKnownMounts, type ChangeIdentity, type FilesComputer, type FilesComputers } from './data';
import { HeldBand, HeldUnnamed, NameDialog } from './changes';
import { DeletePlanner } from './DeletePlanner';
import { BAR_WIDTHS } from './bar';
import { pageFaq } from './faq';
import { displayKind, kindTone, KIND_ICON, middleName } from './kind';
import { firstPaneOf, panesHref, panesMode, usePanesChoice, type PanesMode } from './viewmode';
import { sideBlock, transferBlock, type DeleteItem } from './plan';
import { TransferDialog, type TransferKind } from './Transfer';
import { RestDialog } from './Rest';
import { SeveralDialog } from './Several';
import transferStrings from './Transfer.strings.en.json';
import { useComputerById } from './byId';
import { PaneAskRun, useReadActions } from './ReadActions';
import { STATE_ACTION_FOCUSED } from './stateFocus';
import { TILES_DRAWN } from './tiles';
import { UploadButton, UploadDialog } from './Upload';
import { LinkBand } from './link/LinkBand';
import { LinkDialog } from './link/LinkDialog';
import linkStrings from './link/link.strings.en.json';
import { Transfers } from './transfers/Transfers';
import transfersStrings from './transfers/transfers.strings.en.json';
import { PcPanel } from './pc/PcPanel';
import { StoragePanel } from './StoragePanel';
import { useRememberRoutes } from './transfers/routes';
import pcStrings from './pc/pc.strings.en.json';
import { draggingRows, dropHow, endRowDrag, endRowDragFrom, FILES_ROW, rowPayloadOf, rowsNoGo, sameDrag, startRowDrag, type DragSource, type RowPayload } from './rowdrag';
import { useKnownHome, useOpeningFolder } from './homeFolder';
import {
  HOME_PATH, blockedPath, crumbsOf, displayName, entryOk, handleShared, handleUnique, joinPath, paneGiven, paneHref, paneNamed, paneTarget, panesOf, parentOf, problemOf, startHref, type Entry, type PaneKey,
} from './logic';
import { TwoPanes } from './twoPanes';
import { PANE_MIN } from './twoPanes.pure';
import s from './files.module.css';
import strings from './strings.en.json';

const col = createColumnHelper<Entry>();
// The pane's Show choices (List is the default; Cards is not offered).
const SHOW: readonly Presentation[] = ['list', 'icons'];
const rowIdOf = (e: Entry) => e.name;
const rowSearchOf = (e: Entry) => [e.name];

/** The computer as the Board's Put on Board takes it. */
const boardComputer = (c: FilesComputer) => ({ id: c.id, project: c.project_id, server: c.server_name });

/** Crumbs shown in full up to the computer and three folders; deeper paths fold (Folder). */
const CRUMBS_MAX = 4;

/** A folder's table while it is not known yet which folder, or which computers. */
const TableWait = () => <Skeleton variant="table" rows={8} columns={4} />;

/** The page region two panes need: both minima, the splitter, and the page's side insets. */
const TWO_PANES_MIN = 2 * PANE_MIN + 80;

/** Storage's subtitle: the computer it shows and, with two panes, which one Browse shows it in. */
const STORAGE_FOR = { only: 'storage.for', left: 'storage.forLeft', from: 'storage.forFrom' } as const;

export default function FilesPage() {
  const t = useStrings(strings);
  const ts = useStrings(transfersStrings);
  const tp = useStrings(pcStrings);
  // A file from the computer dropped where no folder takes it is refused for the page's whole life, also while no
  // folder table is shown (a failed read, a stopped computer, a blocked path).
  useRefuseStrayFiles(true);
  const go = useGo();
  const computersPage = usePageLink('computers');
  const search = useSearch();
  const computers = useFilesComputers();
  // Transfers keeps the routes of computers something moves on, for after a realm switch (transfers/routes.ts).
  useRememberRoutes(computers.rows);
  // Two panes need the room of two usable panes (TWO_PANES_MIN) in the page region; a phone always gets one.
  const isPhone = useIsPhone();
  const narrow = useContainerNarrow(TWO_PANES_MIN);
  const phone = isPhone || narrow;
  const [remembered, remember] = usePanesChoice();
  const mode = panesMode(search, remembered);
  // Two panes shown one at a time (From / To): the pane off screen is not drawn, so its table goes and comes back. What
  // was picked in it is kept here meanwhile, so picking in From, looking at To and coming back loses nothing. Only for
  // that layout: any other (side by side, one pane, another tab) keeps both tables or ends the task, and empties this.
  const [picks] = useState(() => ({ a: picksStore(), b: picksStore() }));
  const sided = mode === 'two' && phone && search.tab !== 'storage' && search.tab !== 'transfers' && search.tab !== 'pc';
  useEffect(() => { if (!sided) { picks.a.clear(); picks.b.clear(); } }, [sided, picks]);
  // Storage names the computer it shows (pane A's) in the page subtitle, not in a caption under the tab strip.
  const storageOf = search.tab === 'storage' ? paneNamed(computers, panesOf(search).a) : undefined;
  // The agent's prompts name the computer pane A shows (the first pane, the one a link opens): its listed row, or the id a
  // link names when the list lacks that row (the pane reads such a computer alone by its id). Neither: the prompt asks.
  const paneA = panesOf(search).a;
  const firstId = paneNamed(computers, paneA)?.id ?? paneA.id;
  const agentFacts = useAgentScopeFacts(firstId ?? null);
  const firstHeld = useHeldOn(firstId ?? undefined);
  const secondHeld = useHeldOn(mode === 'two' ? paneNamed(computers, panesOf(search).b)?.id : undefined);
  // Only web toasts float over Questions. Keep the terminal's FAQ scroll host mounted
  // throughout a change so its open dialog retains focus and pending state.
  const reserveEnd = hostEnv().browserPage === true && !isPhone && (firstHeld.length > 0 || secondHeld.length > 0);
  const hint = <AgentHint page="files" facts={agentFacts} />;
  const first = firstPaneOf(mode, phone);
  const header = { title: t('title'), subtitle: storageOf ? ts(STORAGE_FOR[first], { name: storageOf.name }) : t('subtitle') };
  // The page's questions (faq.ts) show under every tab of the loaded page.
  const { items: faqItems } = pageFaq(t, hostEnv().browserPage !== true);
  const panesItems = useMemo(() => [
    { id: 'one' as const, label: t('view.one'), icon: 'pane-single' as const },
    { id: 'two' as const, label: t('view.two'), icon: 'pane-split' as const },
  ], [t]);
  const sideItems = useMemo(() => [
    { id: 'a' as const, label: t('side.a') },
    { id: 'b' as const, label: t('side.b') },
  ], [t]);

  // The computer page's link (?computer=<handle>&path=) becomes pane A, in place: only while the browser still shows
  // this page's route (useLiveRoute), so a late run, after Back or a link already moved on, replaces no other entry.
  const route = usePathname();
  const live = useLiveRoute();
  const start = startHref(search);
  useEffect(() => { if (start && live() === route) go(start, { replace: true }); }, [start, go, live, route]);
  if (start) return null;

  // Tabs: Browse (the panes), Storage, Transfers and Use from your PC, the open one in `tab=`
  // (Browse leaves it clean). One strip for the loaded page and for the read before it.
  // The items stay a literal on the one <Tabs> below: the search index reads them there (scripts/search-index-gen.ts TAB_HOSTS).
  const strip = (body: ReactNode) => (
    <Tabs param="tab" label={ts('tabs.label')} items={[{ id: 'browse', label: ts('tab.browse') }, { id: 'storage', label: ts('tab.storage') }, { id: 'transfers', label: ts('tab.transfers') }, { id: 'pc', label: tp('tab.pc') }]}>
      {body}
    </Tabs>
  );
  // A page that shows no panes (the list failed with nothing kept, or the realm has none) drops a link's asks unacted.
  const dropAsks = (['a', 'b'] as const).map((k) => <PaneAskRun key={k} at="-" ask={{ pane: k, entries: undefined, settled: true, unsure: true }} />);
  // A failed read with nothing usable kept is the page's failure; with rows kept, a band says they may be old.
  // The kit words a failure by its HTTP status. One with no status (no answer, or an answer that is no list) keeps the
  // page's own sentence; Details is offered either way.
  const listWorded = computers.error != null && errorInfo(computers.error).status !== null;
  if (computers.failed && (computers.rows === null || computers.rows.length === 0)) return <>{dropAsks}<ComputerRequired state="failed" header={header} title={t('list.failed')} {...(listWorded ? {} : { body: t('list.failedBody') })} error={computers.error} onRetry={computers.retry} /></>;
  // The strip is drawn while the list is read too, so the header hands its line to it from the first frame. The one
  // page below serves both, so React keeps the same strip when the list arrives.
  const loading = computers.rows === null;
  // A realm without computers: the tab strip stays, with the "no computers" state under it where a computer is needed
  // (Browse, Storage, Use from your PC), so Transfers, which still lists what moves under its computer, is a tab away.
  const noComputers = computers.rows !== null && computers.rows.length === 0 && computers.complete;
  const needsComputer = noComputers && search.tab !== 'transfers';

  const side: PaneKey = search.side === 'b' ? 'b' : 'a';
  // A pane not drawn (another tab, pane B in one-pane view, the other side on a phone) drops its link's ask unacted, saying
  // so, so the ask never waits in the address to fire when the pane shows later. An id that is no id says it can't tell.
  const urls = panesOf(search);
  const otherTab = search.tab === 'storage' || search.tab === 'transfers' || search.tab === 'pc';
  const drawn: readonly PaneKey[] = otherTab ? [] : mode === 'one' ? ['a'] : phone ? [side] : ['a', 'b'];
  const panes = (['a', 'b'] as const).map((k) => <Pane key={k} pane={k} computers={computers} single={mode === 'one'} otherDrawn={drawn.includes(k === 'a' ? 'b' : 'a')} {...(sided ? { picks: picks[k] } : {})} />);
  const hiddenAsks = (['a', 'b'] as const).filter((k) => !drawn.includes(k)).map((k) => <PaneAskRun key={k} at="-" ask={{ pane: k, entries: undefined, settled: true, unsure: urls[k].idBad, hidden: true }} />);
  // One pane or two: a direct toggle in the page header, where panes matter (Browse, and Transfers, which lists the
  // computers the panes show). One pane shows pane A alone at full width, on a phone too; pane B's address stays. Where
  // two panes do not fit side by side, Two panes shows one at a time with the From / To switch.
  const setMode = (m: PanesMode) => { remember(m); go(panesHref(search, m), { replace: true }); };
  const panesToggle = search.tab === 'storage' || search.tab === 'pc' || needsComputer ? undefined : (
    <SegmentedControl<PanesMode>
      label={t('view.label')}
      items={panesItems}
      iconOnly={isPhone}
      value={mode}
      onChange={setMode}
    />
  );
  // Suppress the page-level stale-list band when a visible pane is already showing the list failure for its missing computer.
  const computerRows = computers.rows ?? [];
  const paneMissingFailed = computers.failed && !computers.complete && drawn.some((k) => {
    const u = urls[k];
    return !u.id && !!u.handle && !paneNamed(computers, u) && !handleShared(computerRows, u.handle);
  });
  const showStaleBand = computers.failed && !paneMissingFailed;
  return (
    <TablePage header={{ ...header, actions: <>{hint}{loading ? null : panesToggle}</>, tabsFollow: !showStaleBand }} faq={reserveEnd ? undefined : { items: faqItems }}>
      {loading ? [] : needsComputer ? dropAsks : hiddenAsks}
      {showStaleBand ? (
        <Band tone="warn" size="table" error={computers.error} actions={<TextButton onPress={computers.retry}>{t('list.retry')}</TextButton>}>
          {t('list.stale')}
        </Band>
      ) : null}
      {loading ? null : <HeldUnnamed />}
      {strip(
        loading ? (
          <TableWait />
        ) : /* The anatomy detector counts layout.explain for only the branch of this ternary with the most hits (Storage): a tab that grows past it shows up as new debt rows for its whole panel. */ needsComputer ? (
          <ComputerRequired inline state="none" title={t('none.storage')} body={t('none.body')} action={computersPage ? <Button onPress={() => (computersPage.kind === 'hub' ? go(computersLinks.list) : followPageLink(computersPage, go))}>{t('none.action')}</Button> : null} />
        ) : search.tab === 'storage' ? (
          <StoragePanel computers={computers} first={first} />
        ) : search.tab === 'transfers' ? (
          <Transfers computers={computers} single={mode === 'one'} />
        ) : search.tab === 'pc' ? (
          <PcPanel computers={computers} first={first} />
        ) : mode === 'one' ? (
          <div className={s.onePane}>{panes[0]}</div>
        ) : phone ? (
          <div className={s.phone}>
            <SegmentedControl
              label={t('side.label')}
              fullWidth
              items={sideItems}
              value={side}
              onChange={(v) => go(sideHref(search, v), { replace: true })}
            />
            {panes[side === 'a' ? 0 : 1]}
          </div>
        ) : (
          <TwoPanes a={panes[0]} b={panes[1]} />
        ),
      )}
      {reserveEnd && <div className={s.questions}><Faq faq={{ items: faqItems }} /></div>}
    </TablePage>
  );
}

/** The realm a picker row names: the first of the computer's realms the shell knows. */
function realmOf(x: FilesComputer, realms: readonly ShellRealm[]): { realm?: NonNullable<ComputerChoice['realm']> } {
  const realm = realms.find((r) => x.realm_ids?.includes(r.id));
  return realm ? { realm: { name: realm.name, ...(realm.color ? { color: realm.color } : {}) } } : {};
}

/** A pane's computer picker: in the pane's head while it shows no folder, else the root of its folder bar.
 *  Picking a computer opens its home folder in this pane. */
/** `sided`: the panes are shown one at a time behind the From / To switch, so the picker takes the switch's word. */
function PanePicker({ pane, computers, value, sided = false }: { pane: PaneKey; computers: FilesComputers; value: string | undefined; sided?: boolean }) {
  const t = useStrings(strings);
  const go = useGo();
  const search = useSearch();
  const realms = useShellData().realms;
  // The kit's one mapping (the file chooser's too): the same state words and place as everywhere. The value is the id:
  // two computers can share a handle, never an id.
  const choice = useComputerChoice();
  const choices = useMemo(
    () => (computers.rows === null ? undefined : computers.rows.map((x) => choice(x, realmOf(x, realms)))),
    [computers.rows, realms, choice],
  );
  const onPick = useCallback((id: string) => {
    const x = computers.rows?.find((r) => r.id === id);
    if (x) go(paneHref(search, pane, paneGiven(computers, x, HOME_PATH)));
  }, [computers, go, search, pane]);
  const pickerStatus = useMemo(
    () => (computers.failed ? { error: computers.error, onRetry: computers.retry } : undefined),
    [computers.failed, computers.error, computers.retry],
  );
  return (
    <ComputerPicker
      // The kit names the picker by the words it shows (the computer, its realm, its state), then this (Label in Name).
      label={t('pick.label', { pane: t(sided ? (pane === 'a' ? 'side.a' : 'side.b') : pane === 'a' ? 'pane.a' : 'pane.b') })}
      className={s.picker}
      size="toolbar"
      placeholder={t('pick.placeholder')}
      computers={choices}
      more={computersMore(computers)}
      value={value}
      onChange={onPick}
      status={pickerStatus}
    />
  );
}

function sideHref(search: Readonly<Record<string, string>>, side: PaneKey): string {
  const q = new URLSearchParams(search as Record<string, string>);
  if (side === 'b') q.set('side', 'b');
  else q.delete('side');
  const str = q.toString();
  return '/files' + (str ? '?' + str : '');
}

/** A page's store for one pane's picks (kit DataViewOptions.picks): kept for the one folder they were made in. */
type Picks = NonNullable<DataViewOptions<Entry>['picks']> & { clear: () => void };
function picksStore(): Picks {
  let kept: { context: string; ids: ReadonlySet<string> } | null = null;
  return {
    get: (context) => (kept && kept.context === context ? kept.ids : undefined),
    set: (context, ids) => { kept = ids.size > 0 ? { context, ids } : null; },
    clear: () => { kept = null; },
  };
}

function Pane({ pane, computers, single = false, otherDrawn = false, picks }: { pane: PaneKey; computers: FilesComputers; single?: boolean; otherDrawn?: boolean; picks?: Picks }) {
  const t = useStrings(strings);
  const go = useGo();
  const search = useSearch();
  const current = useCurrentComputer();
  const url = panesOf(search)[pane];
  const rows = computers.rows ?? [];
  // Pane A starts on the computer the top bar shows (when this realm holds it), bound into the URL at once through
  // paneHref: a folder or filters the URL held for no named computer are dropped, and a later top bar or realm switch
  // never carries this pane's folder and filters to another computer. Pane B waits for a pick.
  const fallback = pane === 'a' && !url.handle ? rows.find((x) => x.id === current?.container.id) : undefined;
  const bindTo = fallback ? paneHref(search, 'a', paneGiven(computers, fallback, HOME_PATH)) : null;
  // Only while the browser still shows this page's route, as the start move above.
  const route = usePathname();
  const live = useLiveRoute();
  useEffect(() => { if (bindTo && live() === route) go(bindTo, { replace: true }); }, [bindTo, go, live, route]);
  // A pane a link names by id (acid/bcid: a chat's path link) is that computer only: found among the rows Files holds, or
  // read alone by its id when they don't have it (a realm with more computers than Files reads). Otherwise by handle.
  const idRow = url.id ? rows.find((x) => x.id === url.id) : undefined;
  const byId = useComputerById(url.id && !idRow && computers.rows !== null ? url.id : null);
  // A handle's one match counts only once the list was read to its end (paneNamed): a computer on a page not read may have the same handle.
  const c = url.id ? (idRow ?? byId.computer ?? undefined) : paneNamed(computers, url);
  // A handle two listed computers share opens neither: the pane says so and its picker names the one picked by id.
  const twins = !url.id && handleShared(rows, url.handle);
  // The address takes the computer's name of now, and stays as exact as the link was: its handle alone may fit a second computer.
  const exact = !url.id && namesOneComputer(url.handle ?? '');
  const handle = c ? (exact ? computerSel(c) : computerHandle(c)) : url.handle;
  // How the pane's computer is proven for a link's ask: by id, a row with that id or the latest read by id itself; by
  // handle, Files' own whole list with no other computer of that handle. An id that is no id proves nothing.
  const proof = url.idBad ? { proven: false, ready: true }
    : url.id ? (idRow ? { proven: true, ready: true } : { proven: byId.fresh, ready: byId.settled })
    : { proven: computers.complete && !computers.failed && handleUnique(rows, url.handle), ready: !computers.loading && !computers.more };
  const label = t(pane === 'a' ? 'pane.a' : 'pane.b');
  // The other side: where Copy / Move to the other side puts an item. One pane has none shown,
  // so nothing goes to a pane the viewer can't see.
  // A side still finding its home folder names no folder yet.
  const beside = panesOf(search)[pane === 'a' ? 'b' : 'a'];
  const otherUrl = single ? { handle: undefined, path: null } : beside.home ? { ...beside, path: null } : beside;
  // A side named by id is that computer only, among the rows Files holds (one it can't find there takes nothing).
  const otherC = otherUrl.idBad ? undefined : paneNamed(computers, otherUrl);
  // The other pane shows a folder view of its own: it is drawn (two panes side by side, not the other side on a phone),
  // names a computer (by id, or by a handle no other computer shares) and a good path. Only then may it hold the bands
  // this pane shares with it.
  const otherFolder = otherDrawn && !!otherC && otherUrl.path !== null && (!!otherUrl.id || !handleShared(rows, otherUrl.handle));
  // The id a link named the computer by stays: its handle alone may be another one by now (renamed), or two may share it.
  const idFor = (path: string): string | null => (url.id && !url.idBad ? url.id : c && !exact ? paneTarget(rows, c, path).id : null);
  // An id that is no id stays too (the pane still says what it can't tell), until the pane is given another computer.
  const folderHref = (path: string) => paneHref(search, pane, { handle, path, ...(c && !url.idBad ? { id: idFor(path) } : {}) });
  const move = (to: { path: string }) => go(folderHref(to.path));
  // A pane given a computer and no folder opens in its home folder, or in the top one when the home is not known
  // (homeFolder.ts): read here, then put in the address in place. A computer that is not running says so as ever.
  const opening = !!url.home && !bindTo && !!c && stateOf(c) === 'running' && hasAddress(c);
  const openAt = useOpeningFolder(c, opening);
  const openHref = opening && openAt !== null ? paneHref(search, pane, { handle, path: openAt, id: idFor(openAt) }) : null;
  useEffect(() => { if (openHref && live() === route) go(openHref, { replace: true }); }, [openHref, go, live, route]);

  const picker = <PanePicker pane={pane} computers={computers} value={c?.id} sided={picks !== undefined} />;

  let body;
  if (bindTo) body = null;
  else if (!c) {
    // A handle missing from a list not known to be whole is unknown, never gone: say why (pages still loading, a page that
    // failed, more computers than Files reads, or a list read in several pages, which can skip a computer).
    // A pane a link names by id whose computer is still being read by id says so, never that it is missing.
    // The first read of the list never gets here: the page shows its table skeleton until it answers.
    const reading = !!url.id && !url.idBad && !byId.settled;
    // A handle two listed computers share: the pane names the clash and the picker asks which one.
    const twinName = twins && url.handle ? url.handle.slice(0, url.handle.lastIndexOf('.')) : '';
    const max = formatNumber(ALL_PAGES_MAX * 100);
    // The named computer is not among the rows read so far. While more pages load that is no failure: the pane is
    // looking. A page that failed offers the read again here too; a list stopped at its limit points to Computers,
    // which lists every computer; a list read in parts may be checked again.
    body = !twins && url.handle && !computers.complete && !reading
      ? computers.failed
        ? <ErrorState size="sm" title={t('pick.notFound')} body={t('pick.unknownFailed')} error={computers.error} onRetry={computers.retry} />
        : <EmptyState size="sm" place="frame" icon={computers.more ? 'hourglass' : 'not-found'} title={t(computers.more ? 'pick.looking' : computers.capped ? 'pick.notFound' : 'pick.unknown')}
            body={computers.more ? t('pick.unknownMore') : computers.capped ? t('pick.unknownCapped', { max }) : t('pick.unknownUnproven')}
            action={computers.more ? undefined : computers.capped ? <ComputersListLink /> : <TextButton onPress={computers.retry}>{t('action.checkAgain')}</TextButton>} />
      : <EmptyState size="sm" place="frame" icon={reading ? 'hourglass' : 'computer'}
          title={twins ? t('pick.twins', { name: twinName }) : t(reading ? 'pick.readingId' : url.handle ? 'pick.gone' : 'pick.title')}
          // The pick prompt says when the picker does not hold every computer yet, or never will.
          body={twins ? t('pick.twinsBody') : reading ? undefined : !url.handle && computers.more ? t('pick.unknownMore') : !url.handle && computers.capped ? t('pick.cappedBody', { max }) : t('pick.body')} />;
  } else if (url.path === null) {
    // eslint-disable-next-line jsx-a11y/no-autofocus -- off in the browser (stateFocus); in the terminal a state with no list would leave nothing focused
    body = <EmptyState size="sm" place="frame" icon="warn" title={t('path.bad')} action={<TextButton autoFocus={STATE_ACTION_FOCUSED && pane === 'a'} onPress={() => move({ path: '/' })}>{t('action.top')}</TextButton>} />;
  } else if (opening) {
    body = <TableWait />;
  } else {
    // One folder view per computer: a pane that shows another computer (Back, Forward, the picker, a link) starts a new
    // view, so a dialog opened on the first computer (Upload, New folder, Rename, Delete, Copy / Move) closes and never
    // acts on the computer shown now.
    body = <Folder key={c.id} pane={pane} proof={proof} {...(picks ? { picks } : {})} computer={c} computers={computers} path={url.path} other={{ computer: otherC, path: otherUrl.path, hidden: single, folder: otherFolder }} onMove={(path) => move({ path })} hrefOf={folderHref} pcHrefOf={(path) => paneHref(search, 'a', { handle, path, id: idFor(path) })} />;
  }

  // A pane that shows no folder (no such computer once the list is read, whole or not, or a bad path) drops a link's ask
  // unacted, so it never waits in the address for a later reload or list.
  const dropAsk = !bindTo && (!c ? (url.id ? computers.rows !== null && byId.settled : !computers.loading && !computers.more) : url.path === null);
  return (
    <section className={s.pane} aria-label={label}>
      {dropAsk && <PaneAskRun at={`-|${url.handle ?? ''}`} ask={{ pane, entries: undefined, settled: true, unsure: !c }} />}
      {/* The Files rail: the pane head, the folder bar and the table toolbar are one 32 px
          toolbar size (kit ToolbarScope / DataTable toolbarSize); 44 on a coarse pointer. A folder shown has no head: its
          bar starts with Up and the picker, which is the path's root. Mount on your device is on the
          Use from your PC tab. */}
      {!bindTo && !opening && c && url.path !== null ? null : (
        <ToolbarScope size="32">
          <div className={s.paneHead}>{picker}</div>
        </ToolbarScope>
      )}
      {body}
    </section>
  );
}

/** Opens the Use from your PC tab on `href`, an address whose first pane holds this computer and folder: the tab reads
 *  the first pane, so a press in the second pane shows its own computer and folder there too. */
function PcTabLink({ href }: { href: string }) {
  const tt = useStrings(pcStrings);
  const go = useGo();
  const at = href.indexOf('?');
  const q = new URLSearchParams(at < 0 ? '' : href.slice(at + 1));
  q.set('tab', 'pc');
  return <TextButton onPress={() => go(`${at < 0 ? href : href.slice(0, at)}?${q.toString()}`)}>{tt('tab.pc')}</TextButton>;
}

/** The way to the Computers page, which lists every computer of the realm. */
function ComputersListLink() {
  const t = useStrings(strings);
  const go = useGo();
  const link = usePageLink('computers');
  if (!link) return null;
  return <TextButton onPress={() => (link.kind === 'hub' ? go(computersLinks.list) : followPageLink(link, go))}>{t('action.openComputers')}</TextButton>;
}

function ComputersLink({ computer }: { computer: FilesComputer }) {
  const t = useStrings(strings);
  const go = useGo();
  const link = usePageLink('computers');
  if (!link) return null;
  return <TextButton onPress={() => (link.kind === 'hub' ? go(computersLinks.item(computerSel(computer))) : followPageLink(link, go))}>{t('action.openComputers')}</TextButton>;
}

/** `pcHrefOf`: this computer and folder put in the first pane, the one Use from your PC reads (pc/PcPanel.tsx). */
function Folder({ pane, proof, computer, computers, path, other, onMove, hrefOf, pcHrefOf, picks }: { pane: PaneKey; picks?: Picks; proof: { proven: boolean; ready: boolean }; computer: FilesComputer; computers: FilesComputers; path: string; other: { computer: FilesComputer | undefined; path: string | null; hidden?: boolean; folder?: boolean }; onMove: (path: string) => void; hrefOf: (path: string) => string; pcHrefOf: (path: string) => string }) {
  const t = useStrings(strings);
  const tt = useStrings(transferStrings);
  const tl = useStrings(linkStrings);
  const go = useGo();
  const state = stateOf(computer);
  const address = hasAddress(computer);
  const blocked = blockedPath(path);
  const running = state === 'running';
  const folder = useFolder(computer, path, running && address && !blocked);
  const signIn = useSignInAction(folder.isError && problemOf(folder.error, computer.rules) === 'access' ? `${computer.id}/files-1` : undefined, () => folder.refetch());
  const atTop = path === '/';
  // Known only when a pane of this computer opened in its home folder: nothing is read for it here.
  const atHome = useKnownHome(computer) === path && !atTop;
  const canChange = useCanChange();
  // Delete checks the folders this computer shares first: a session that cannot see them is told why it is off.
  const canSeeShares = useCanSeeShares();
  // A dialog that acts in the folder shown (New folder, Rename, Download from link, Copy / Move of one row) keeps the
  // folder it was opened on (`at`): it sends there only, and closes when the pane shows another folder of the same
  // computer (Back, Forward, a crumb), so it never acts on a folder or an entry it was not opened on (AGENTS.md
  // "Attempts bind to their target"). Delete, several, Upload and Held carry whole paths or ids of their own.
  const [opened, setDialog] = useState<{ kind: 'mkdir'; at: string } | { kind: 'rename'; entry: Entry; at: string } | { kind: 'delete'; items: readonly DeleteItem[] } | { kind: 'transfer'; how: TransferKind; entry: Entry; dest: string; from?: string; at: string } | { kind: 'several'; how: TransferKind; items: readonly DeleteItem[]; dest: string; blocked: string | null } | { kind: 'upload'; files: readonly File[]; folders: number; folder: string } | { kind: 'rest'; id: ChangeIdentity } | { kind: 'link'; at: string } | null>(null);
  const moved = !!opened && 'at' in opened && opened.at !== path;
  const dialog = moved ? null : opened;
  useEffect(() => { if (moved) setDialog(null); }, [moved]);
  // The other side's folder on this same computer, read (its names) only when an item could go there.
  const otherSame = other.computer?.id === computer.id && stateOf(computer) === 'running' && other.path !== null && !blockedPath(other.path);
  const otherFolder = useFolder(computer, other.path ?? '/', otherSame);
  const side = { computer: other.computer?.id, running: !!other.computer && stateOf(other.computer) === 'running', path: other.path, listed: otherSame && !!otherFolder.data && !otherFolder.isError };
  const listed = !!folder.data && !folder.isError;
  const takenNames = useMemo(() => folder.data?.entries.map((e) => e.name) ?? [], [folder.data]);
  // A link's one ask of this pane (startHref's aopen): answered once the folder has (read, failed, or not readable); its rows
  // reach the ask only while the folder is readable now (running, addressed, not blocked), never a listing kept from before.
  // The pane's computer is proven by its id (a link naming it), else only by Files' own whole list (findByHandle refuses a
  // handle it names twice); while that list is still read the ask waits, and one read in parts, failed or capped drops it
  // as "can't tell which computer" (Pane's proof).
  const read = useReadActions({ c: computer, path, canChange, onMove, taken: takenNames, ask: { pane, unsure: !proof.proven, entries: listed && running && address && !blocked ? folder.data!.entries : undefined, settled: proof.ready && (!running || !address || !!blocked || listed || folder.isError) } });
  const barRef = useRef<HTMLDivElement>(null);
  const widths = BAR_WIDTHS[useMedia('(pointer: coarse)') ? 'coarse' : 'fine'];
  const compact = useContainerNarrow(widths.labels, barRef);
  const uploadCompact = useContainerNarrow(widths.upload, barRef);
  const stacked = useContainerNarrow(widths.stack, barRef);
  // A state shown in place of the list (gone, blocked, empty) starts with this focused where stateFocus says so.
  // eslint-disable-next-line jsx-a11y/no-autofocus -- off in the browser (stateFocus); in the terminal a state with no list would leave nothing focused
  const up = atTop ? null : <TextButton autoFocus={STATE_ACTION_FOCUSED && pane === 'a'} onPress={() => onMove(parentOf(path))}>{t('action.parent')}</TextButton>;
  const boardAdd = useBoardAddEntry();
  // Share with another computer: none while the Shared folders switch is off or the session cannot change shares.
  const shareEntry = useShareEntry();
  // Its connected storage as already known (no read of its own: Share a folder reads it fresh), so a folder on it is
  // shown off with why.
  const shareMounts = useKnownMounts(computer, false);
  // Show: each pane's own List / Icons choice, remembered on this device.
  const [show, setShow] = usePresentation(`files-${pane}`, 'list', SHOW);
  const icons = show === 'icons';
  // Tiles are drawn only where the Icons view has them (tiles.ts): elsewhere its rows are list rows.
  const tiles = icons && TILES_DRAWN;
  const showItems = useMemo(() => [
    { id: 'list' as const, label: t('show.list'), icon: 'menu' as const },
    { id: 'icons' as const, label: t('show.icons'), icon: 'apps' as const },
  ], [t]);

  const kindName = useMemo(() => (entry: Entry) => {
    const kind = displayKind(entry);
    return t(kind === 'other' ? 'kind.file' : `kind.${kind}`);
  }, [t]);
  const columns = useMemo(() => [
    // Icons only: the kind's icon, drawn large on the tile (a list row keeps the small icon in its name).
    ...(tiles ? [col.display({ id: 'art', header: t('col.kind'), enableSorting: false, enableHiding: false, cell: (x) => <Icon name={KIND_ICON[displayKind(x.row.original)]} tone={kindTone(displayKind(x.row.original))} label={kindName(x.row.original)} />, meta: { list: 'lead' as const, table: false } })] : []),
    // Measured columns: Size, Modified and Kind take their words' width (their declared widths
    // stay their floors), the name takes the rest.
    col.accessor('name', {
      header: t('col.name'),
      meta: { pinned: true, size: 'fill' },
      cell: (x) => {
        const e = x.row.original;
        const lossy = !entryOk(e);
        const blocked = e.dir ? blockedPath(joinPath(path, e.name)) : null;
        const note = lossy ? t('row.lossy') : blocked ? t('row.closed') : null;
        const noteWhy = lossy ? t('name.lossy') : blocked ? t(`blocked.${blocked}`) : undefined;
        // A tile: the name shortened in the middle, whole (with its note) in the tooltip.
        if (tiles) return <span title={note ? `${displayName(e.name)} (${note})` : displayName(e.name)}>{middleName(displayName(e.name))}</span>;
        return (
          <span className={s.name}>
            <Icon name={KIND_ICON[displayKind(e)]} tone={kindTone(displayKind(e))} label={kindName(e)} />
            <span className={s.nameText}>{displayName(e.name)}</span>
            {!e.dir && !note && !blockedPath(joinPath(path, e.name)) && (
              <span className={s.previewHint} aria-hidden="true"><Icon name="eye" tone="muted" /></span>
            )}
            {note ? <StatusPill tone="neutral" tip={noteWhy}>{note}</StatusPill> : null}
          </span>
        );
      },
    }),
    col.accessor((e) => e.size ?? -1, { id: 'size', header: t('col.size'), cell: (x) => (x.row.original.size === null ? '' : formatBytes(x.row.original.size)), meta: { align: 'end', width: '104px', size: 'fit', fitText: (e) => (e.size === null ? '' : formatBytes(e.size)), priority: 3 } }),
    col.accessor((e) => e.modified ?? 0, { id: 'modified', header: t('col.modified'), cell: (x) => (x.row.original.modified === null ? '' : formatDateTime(x.row.original.modified)), meta: { width: '180px', size: 'fit', fitText: (e) => (e.modified === null ? '' : formatDateTime(e.modified)), priority: 2 } }),
    // Folders first: the kind column is the default sort, over rows already in name order.
    col.accessor((e) => (e.dir ? 0 : 1), { id: 'kind', header: t('col.kind'), cell: (x) => kindName(x.row.original), meta: { width: '96px', size: 'fit', fitText: kindName, priority: 4 } }),
  ], [t, path, tiles, kindName]);

  const sorted = useMemo(() => (folder.data ? [...folder.data.entries].sort((a, b) => compareNatural(a.name, b.name)) : undefined), [folder.data]);
  const hidden = folder.data?.hidden ?? 0;
  // An empty home folder (a new computer) says what goes here and leads to the system's folders.
  const newHome = atHome && hidden === 0;
  // eslint-disable-next-line jsx-a11y/no-autofocus -- as `up` above
  const toTop = <Button variant="secondary" autoFocus={STATE_ACTION_FOCUSED && pane === 'a'} onPress={() => onMove('/')}>{t('action.top')}</Button>;
  const viewFilters = useMemo(() => [
    { id: 'kind', label: t('filter.kind'), value: (e: Entry) => (e.dir ? 'folder' : 'file'), options: [{ value: 'folder', label: t('kind.folder') }, { value: 'file', label: t('kind.file') }] },
  ], [t]);
  const view = useDataView<Entry>({
    rows: sorted,
    columns,
    getRowId: rowIdOf,
    search: rowSearchOf,
    filters: viewFilters,
    sort: 'kind',
    pageSize: 50,
    param: pane,
    context: `${computer.id}|${path}`,
    ...(picks ? { picks } : {}),
    isLoading: folder.isPending && folder.fetchStatus !== 'idle',
  });

  // A deep folder folds to the computer, "…", the parent and the folder, so the row stays one line in a phone or split
  // pane; "…" opens the deepest folder it hides, and Up and the parent crumb still go one step.
  const trail = crumbsOf(path);
  const folded = trail.length > CRUMBS_MAX ? [trail[0]!, { ...trail[trail.length - 3]!, more: true }, ...trail.slice(-2)] : trail;
  const crumbs = <Breadcrumbs items={folded.map((x, i, all) => ({ label: 'more' in x ? t('crumbs.more') : x.name === '/' ? '/' : displayName(x.name), literal: !('more' in x), ...('more' in x ? { name: t('crumbs.moreName', { path: displayName(x.path) }) } : x.name === '/' ? { name: t('crumbs.top', { name: computer.name }) } : {}), ...(i < all.length - 1 ? { href: hrefOf(x.path) } : {}) }))} />;
  const newFolder = () => setDialog({ kind: 'mkdir', at: path });
  // Upload: picked with the button, or files dropped on the folder; the dialog plans them first.
  const upload = (files: readonly File[], into: string | null = null, folders = 0) => setDialog({ kind: 'upload', files, folders, folder: into ?? path });
  // A drop on a folder's row goes into that folder; on a file's row, or a folder core can't open, into this one.
  // A folder row takes the drop into itself; a folder that can't take files refuses it (false); a file row is the
  // folder shown (null).
  const dropInto = (name: string): string | false | null => {
    const e = folder.data?.entries.find((x) => x.name === name);
    if (!e?.dir) return null;
    const p = entryOk(e) ? joinPath(path, name) : null;
    return p && !blockedPath(p) ? p : false;
  };
  // The bar's More menu. Download from link: the computer downloads a pasted link into this folder, never the top
  // folder (it says why there). Put on Board for the folder shown: a files tile opened on it;
  // none where the Board cannot keep the path. The menu is its pane's, so its items need not name the pane.
  const runItems = listed ? read.runHereItems() : [];
  const linkOff = atTop ? tl('off.top') : !canChange ? t('changes.off') : null;
  const linkItem: RowActionEntry = { id: 'link', label: tl('action'), icon: 'download', opens: true, isDisabled: linkOff !== null, ...(linkOff ? { disabledReason: linkOff } : {}), onAction: () => setDialog({ kind: 'link', at: path }) };
  const moreItems: RowActionEntry[] = [
    ...runItems,
    ...(runItems.length > 0 ? ['-' as const] : []),
    ...(listed ? [linkItem, { id: 'copy-folder-path', label: t('path.copy'), icon: 'copy' as const, copy: path, onAction: () => undefined }] : []),
    ...(listed ? boardAdd(boardComputer(computer), { program: 'files', open: { view: 'folder', path } }) : []),
    ...(listed ? shareEntry(computer, path, 'bar', computers.rows ?? [], shareMounts) : []),
  ];
  const bar = (
    <div className={stacked ? `${s.bar} ${s.barStacked}` : s.bar} ref={barRef}>
      <IconButton icon="arrow-up" size="toolbar" label={t('action.up')} isDisabled={atTop} onPress={() => onMove(parentOf(path))} />
      {/* The picker is the path's root: Up, the computer, then "/" (its top folder) and the folders. */}
      <PanePicker pane={pane} computers={computers} value={computer.id} sided={picks !== undefined} />
      <div className={s.crumbs}>{crumbs}</div>
      {/* The folder's actions sit together at the bar's end, clear of the crumbs: Find, New folder and Upload, then
          More. A folder not listed shows none (the listing's own state says why); a session that may only read shows
          no change action and says "Read only" once here, its sentence on press. */}
      <div className={s.barActions}>
        {listed && !canChange ? <StatusPill quiet tip={t('changes.readOnly')}>{t('changes.readOnlyShort')}</StatusPill> : null}
        {listed ? read.findButton(compact) : null}
        {listed && canChange ? (
          <>
            {compact
              ? <IconButton variant="secondary" icon="plus" label={t('action.newFolder')} onPress={newFolder} />
              : <Button icon="plus" onPress={newFolder}>{t('action.newFolder')}</Button>}
            <UploadButton compact={uploadCompact} isDisabled={false} onFiles={(fs) => upload(fs)} />
          </>
        ) : null}
        {moreItems.length > 0 ? <ActionMenu size="toolbar" label={t('action.more')} items={moreItems} /> : null}
      </div>
    </div>
  );
  // A change is offered on an entry the Hub can name exactly and address; every delete goes to the planner.
  const changeable = (e: Entry) => canChange && entryOk(e) && !blockedPath(joinPath(path, e.name));
  const itemOf = (e: Entry): DeleteItem => ({ path: joinPath(path, e.name), name: e.name, dir: e.dir, size: e.size, modified: e.modified });
  const offWhy = (e: Entry) => (!canChange ? t('changes.off') : !entryOk(e) ? t('name.lossy') : t(`blocked.${blockedPath(joinPath(path, e.name)) ?? 'name'}`));
  const deletable = (e: Entry) => changeable(e) && canSeeShares;
  const deleteWhy = (e: Entry) => (changeable(e) ? t('delete.needsShares') : offWhy(e));

  // What a row drag from here asks while it lasts (rowdrag.ts DragSource): this view still on the same computer and
  // folder, its listing still holding every dragged item. Kept current after each commit (read only at drag events).
  // Not the row element: rows past 200 are virtual, so a row scrolled away mid-drag is not a row gone.
  const held = useRef({ computer: computer.id, path, names: new Set<string>() });
  useEffect(() => {
    held.current.computer = computer.id;
    held.current.path = path;
    held.current.names = new Set(listed ? folder.data!.entries.map((e) => e.name) : []);
  });
  const stillHeld = useRef<DragSource>((p) => {
    const h = held.current;
    return h.computer === p.computer && h.path === p.folder && p.items.every((x) => h.names.has(x.name));
  }).current;
  // This view unmounting ends its drag.
  useEffect(() => () => endRowDragFrom(stillHeld), [stillHeld]);

  // Drag and drop (kit/data/drag.tsx). Rows drag out as Files rows (rowdrag.ts); the table takes Files rows of
  // this computer and files from the computer (Upload), on a folder's row (into it) or anywhere else (the folder
  // shown); the whole folder view around the table (its bar, the room below a short listing) takes them as the folder
  // shown too (DropArea), so a drop anywhere in the other pane lands. Rows from this pane move (copy with the copy
  // key); rows from the other pane copy (move with the key), and from another computer are refused with words
  // (rowdrag.ts dropHow), as are rows the other pane can't take (already there, a folder into itself). A drop only
  // opens the same dialog the menus open.
  const rowDrag: RowDrag<Entry> = {
    type: FILES_ROW,
    canDrag: changeable,
    // A selection with a row that can't change drags, but no folder takes it (as Copy / Move selected is off).
    payload: (rows) => startRowDrag({ pane, computer: computer.id, folder: path, items: rows.map(itemOf) }, rows.every(changeable), stillHeld),
    text: (rows) => rows.map((e) => e.name).join('\n'),
    // What the pointer carries: the one name, or the count.
    preview: (rows) => (rows.length === 1 ? displayName(rows[0]!.name) : t('drop.items', { count: rows.length })),
    onEnd: endRowDrag,
  };
  const destOf = (over: Entry | null) => (over ? ((dropInto(over.name) as string | false | null) || path) : path);
  const placeName = (dest: string) => (dest === '/' ? computer.name : displayName(dest.slice(dest.lastIndexOf('/') + 1)));
  // What these rows' drop does here. Changes off or no listing: nothing.
  const howOf = (p: RowPayload, over: Entry | null, copyKey: boolean) => (canChange && listed ? dropHow(p, { pane, computer: computer.id, dest: destOf(over) }, copyKey) : null);
  const rowsHow = (over: Entry | null, drag: { types: readonly string[]; copy: boolean }) => {
    const p = drag.types.includes(FILES_ROW) ? draggingRows() : null;
    return p ? howOf(p, over, drag.copy) : null;
  };
  const drop: DropTarget<Entry> = {
    types: [FILES_ROW, 'Files'],
    // The folder view around the table (the DropArea below) takes the table's body: one outline for "this folder".
    bodyByArea: true,
    rowTarget: (e) => {
      const into = dropInto(e.name);
      return into === null ? 'body' : into === false ? 'none' : 'row';
    },
    accept: (over, drag) => {
      if (!canChange || !listed) return false;
      if (drag.types.includes(FILES_ROW)) {
        const how = rowsHow(over, drag);
        return how === 'copy' || how === 'move';
      }
      return drag.types.includes('Files');
    },
    copies: (over, drag) => (drag.types.includes(FILES_ROW) ? rowsHow(over, drag) === 'copy' : true),
    // Why a drop here is refused. On the rows' own pane nothing is said (every drag starts over its own folder).
    refusal: (over, drag) => {
      const p = drag.types.includes(FILES_ROW) ? draggingRows() : null;
      const how = p ? howOf(p, over, drag.copy) : null;
      if (how === 'otherComputer') return t('drop.otherComputer');
      if (!p || how !== null || p.pane === pane || !canChange || !listed) return null;
      const dest = destOf(over);
      const why = rowsNoGo(p, dest);
      return why === 'here' ? t('drop.here', { folder: placeName(dest) }) : why === 'intoItself' ? t('drop.intoItself') : why === 'blocked' ? t('drop.blocked', { folder: placeName(dest) }) : null;
    },
    hint: (over, drag) => {
      const folder = placeName(destOf(over));
      const p = drag.types.includes(FILES_ROW) ? draggingRows() : null;
      if (!p) return t('drop.upload', { folder });
      const what = p.items.length === 1 ? displayName(p.items[0]!.name) : t('drop.items', { count: p.items.length });
      const across = p.pane !== pane;
      if (howOf(p, over, drag.copy) === 'copy') return across ? t('drop.copyKey', { what, folder, key: copyKeyName() }) : t('drop.copy', { what, folder });
      return across ? t('drop.moveKey', { what, folder }) : t('drop.move', { what, folder, key: copyKeyName() });
    },
    onDrop: (over, data, drag) => {
      const dest = destOf(over);
      if (data.type === 'Files') {
        if (data.files?.length || data.folders) upload(data.files ?? [], over ? dest : null, data.folders);
        return;
      }
      // The dropped rows must be the drag this tab started, checked again whole (the payload came through the browser).
      const p = rowPayloadOf(data.payload);
      const cur = draggingRows();
      if (!p || !cur || !sameDrag(p, cur)) return;
      const judged = howOf(p, over, drag.copy);
      if (judged !== 'copy' && judged !== 'move') return;
      const how: TransferKind = judged;
      const one = p.items.length === 1 ? p.items[0]! : null;
      setDialog(one
        ? { kind: 'transfer', how, entry: { name: one.name, dir: one.dir, size: one.size, modified: one.modified, lossy: false }, dest, from: p.folder, at: path }
        : { kind: 'several', how, items: p.items, dest, blocked: null });
    },
  };

  // Backspace goes up while the pane's list has focus and no field does. A native listener: the folder box
  // is no control of its own, the key belongs to the list inside it.
  const box = useRef<HTMLDivElement>(null);
  const upKey = useRef<() => void>(() => undefined);
  upKey.current = () => { if (!atTop) onMove(parentOf(path)); };
  const newKey = useRef<() => void>(() => undefined);
  newKey.current = () => { if (canChange && listed) setDialog({ kind: 'mkdir', at: path }); };
  useFolderKeys(box, upKey, newKey);

  const dropHint = listed && canChange && hostEnv().browserPage ? t(other.hidden ? 'drop.guide' : 'drop.panes') : undefined;
  const isEmptyFolder = listed && (sorted?.length ?? 0) === 0;
  // When both drawn panes show a folder of the same computer, each held change shows only in the pane of its source
  // folder (else pane A), and the upload, extract and link-download bands only in pane A. A pane drawn alone (one pane,
  // or one side at a time on a phone) shows them all.
  const sameComputerTwoPanes = !!other.folder && other.computer?.id === computer.id;
  const ownsHeld = useCallback((id: ChangeIdentity): boolean => {
    if (!sameComputerTwoPanes) return true;
    const srcParent = parentOf(id.path);
    const inHere = path === srcParent;
    const inOther = other.path === srcParent;
    if (inHere !== inOther) return inHere;
    return pane === 'a';
  }, [sameComputerTwoPanes, path, other.path, pane]);
  const storageHref = useMemo(() => {
    const base = pcHrefOf(path);
    const at = base.indexOf('?');
    const q = new URLSearchParams(at < 0 ? '' : base.slice(at + 1));
    q.set('tab', 'storage');
    return `${at < 0 ? base : base.slice(0, at)}?${q.toString()}`;
  }, [pcHrefOf, path]);

  const unavailable: { icon: IconName; title: string; action?: ReactNode } | null =
    state === 'stopped' ? { icon: 'computer', title: t(isPaused(computer) ? 'st.paused' : 'st.stopped', { name: computer.name }), action: <ComputersLink computer={computer} /> }
    : state === 'starting' ? { icon: 'hourglass', title: t('st.starting', { name: computer.name }) }
    : state === 'attention' ? { icon: 'warn', title: t('st.attention', { name: computer.name }), action: <ComputersLink computer={computer} /> }
    : !address ? { icon: 'warn', title: t('st.noAddress'), action: <ComputersLink computer={computer} /> }
    : blocked ? { icon: 'warn', title: t(`blocked.${blocked}`), action: up }
    : null;

  let content;
  if (unavailable) content = (
    <EmptyState
      size="sm" place="frame" icon={unavailable.icon} waiting={state === 'starting'} title={unavailable.title} action={unavailable.action}
      // Paused is not off, so it keeps its icon.
      picture={state === 'starting' ? <Drawing art={artComputerStarting} /> : state === 'stopped' && !isPaused(computer) ? <Drawing art={artComputerOff} /> : undefined}
    />
  );
  else if (folder.isError) {
    const p = problemOf(folder.error, computer.rules);
    content = p === 'unreachable'
      ? <UnreachableState size="sm" computer={computer.name} lastSeen={folder.dataUpdatedAt || undefined} error={folder.error} onRetry={() => void folder.refetch()} retrying={folder.isFetching} />
      : p === 'failed' || p === 'unreadable'
      ? <ErrorState size="sm" title={t(`pr.${p}`)} body={t(`pr.${p}Body`)} error={folder.error} onRetry={() => void folder.refetch()} retrying={folder.isFetching} />
      // Too many items: the words point to Use from your PC, so the state opens that tab for this folder itself.
      : <EmptyState size="sm" place="frame" icon={signIn ? 'lock' : p === 'gone' ? 'not-found' : p === 'tooBig' ? 'files' : 'warn'} title={signIn ? signIn.title : t(`pr.${p}`)} {...(!signIn && (p === 'access' || p === 'denied') ? { body: t(`pr.${p}Body`) } : {})} action={signIn ? <Button variant="primary" icon="key" onPress={signIn.press}>{signIn.label}</Button> : p === 'gone' || p === 'refused' ? up : p === 'access' || p === 'denied' ? <ComputersLink computer={computer} /> : p === 'tooBig' ? <PcTabLink href={pcHrefOf(path)} /> : undefined} />;
  } else {
    const actions = (e: Entry): readonly RowActionEntry[] => {
      const child = joinPath(path, e.name);
      const why = e.dir ? blockedPath(child) : null;
      // In one pane the other side is not shown: Copy and Move stay in the menu, off, saying how to show it.
      const transferItems: readonly RowActionEntry[] = (['copy', 'move'] as const).map((how) => {
        // A folder copy walks the folder in its dialog first: the row offers it like a file's.
        const block = !changeable(e) ? null : transferBlock({ computer: computer.id, path: child, dir: e.dir }, side);
        const off = !changeable(e) ? offWhy(e) : block === 'noOther' && other.hidden ? t('view.twoFirst') : block ? tt(`block.${block}`) : null;
        return { id: how, label: tt(`action.${how}`), icon: how === 'copy' ? ('copy' as const) : ('arrow-right' as const), isDisabled: off !== null, ...(off ? { disabledReason: off } : {}), onAction: () => setDialog({ kind: 'transfer', how, entry: e, dest: side.path ?? '/', at: path }) };
      });
      return [
        ...(e.dir ? [{ id: 'open', label: t('action.open'), icon: 'arrow-right' as const, isDisabled: !!why, ...(why ? { disabledReason: t(`blocked.${why}`) } : {}), onAction: () => onMove(child) }] : []),
        ...read.rowActions(e),
        // Put on Board for this row: a folder tile, or the file in the editor tile. Not for a name the listing could not
        // read or a folder core cannot address; the Board hides it where it cannot keep the path.
        ...(entryOk(e) && !why ? boardAdd(boardComputer(computer), { program: 'files', open: { view: e.dir ? 'folder' : 'editor', path: child } }) : []),
        { id: 'copy-path', label: t('action.copyPath'), icon: 'copy' as const, isDisabled: !entryOk(e), ...(entryOk(e) ? { copy: child } : { disabledReason: t('name.lossy') }), onAction: () => undefined },
        ...(e.dir && entryOk(e) ? shareEntry(computer, child, 'row', computers.rows ?? [], shareMounts) : []),
        '-' as const,
        ...transferItems,
        { id: 'rename', label: t('action.rename'), icon: 'pen' as const, key: 'F2', isDisabled: !changeable(e), ...(changeable(e) ? {} : { disabledReason: offWhy(e) }), onAction: () => setDialog({ kind: 'rename', entry: e, at: path }) },
        '-' as const,
        { id: 'delete', label: t('action.delete'), icon: 'trash' as const, key: 'Delete', tone: 'danger' as const, isDisabled: !deletable(e), ...(deletable(e) ? {} : { disabledReason: deleteWhy(e) }), onAction: () => setDialog({ kind: 'delete', items: [itemOf(e)] }) },
      ];
    };
    content = (
      <DataTable
        label={t('table.label', { name: computer.name })}
        columns={columns}
        view={view}
        actions={actions}
        fill={false}
        // Picks are for Copy, Move and Delete: a session that cannot change files has nothing to do with one.
        selectable={canChange}
        bulkActions={(rows) => {
          // Copy / Move several: the dialog says why the other side can't take them (sideBlock), and
          // judges each item (taken names, folders into themselves, places, system paths) before the press.
          const off = sideBlock(computer.id, path, side);
          const blocked = off === null ? null : off === 'noOther' && other.hidden ? t('view.twoFirst') : tt(`block.${off}`);
          // Why Copy, Move and Delete are off: the first selected row that can't change says it.
          const stuck = rows.find((e) => !changeable(e));
          // The reason leads with that row's name, so a pick of many says which one is in the way.
          const bulkReason = stuck ? { disabledReason: `${displayName(stuck.name)}: ${offWhy(stuck)}` } : {};
          return (
            <>
              {(['copy', 'move'] as const).map((how) => (
                <Button key={how} size="sm" icon={how === 'copy' ? 'copy' : 'arrow-right'} isDisabled={!rows.every(changeable)} {...bulkReason} onPress={() => setDialog({ kind: 'several', how, items: rows.map(itemOf), dest: side.path ?? '/', blocked })}>{tt(how === 'copy' ? 'action.copySelected' : 'action.moveSelected')}</Button>
              ))}
              <Button size="sm" tone="danger" icon="trash" isDisabled={!rows.every(deletable)} {...(stuck ? bulkReason : canSeeShares ? {} : { disabledReason: t('delete.needsShares') })} onPress={() => setDialog({ kind: 'delete', items: rows.map(itemOf) })}>{t('action.deleteSelected')}</Button>
            </>
          );
        }}
        onRowAction={(e) => { if (!e.dir) read.onFile(e); else if (!blockedPath(joinPath(path, e.name))) onMove(joinPath(path, e.name)); }}
        onRefresh={() => void folder.refetch()}
        noMatch={t('noMatch')}
        countLabel={(n) => (hidden > 0 ? t('countHidden', { items: t('count', { count: n }), hidden: formatNumber(hidden) }) : t('count', { count: n }))}
        storageKey={`files-${pane}`}
        toolbarSize="32"
        presentation={icons ? 'icons' : 'auto'}
        presentChoice={{ value: show, onChange: setShow, items: showItems }}
        empty={<EmptyState size="sm" icon="files" picture={hidden === 0 ? <Drawing art={artFolder} /> : undefined} title={t(newHome ? 'empty.home' : hidden > 0 ? 'empty.hidden' : 'empty.title')} body={newHome ? t(canChange ? 'empty.homeStart' : 'empty.homeRead') : hidden > 0 ? t('hidden', { count: hidden }) : dropHint} action={newHome ? toTop : up} />}
        rowDrag={rowDrag}
        drop={drop}
      />
    );
  }

  return (
    <div ref={box} className={s.folder}>
      {/* The whole folder view takes a drop as the folder shown, where the table leaves it (its rows judge first). */}
      <DropArea drop={drop}>
      {/* The folder bar, its bands and the listing: one step of the kit scale apart, so the bar reads as its own row. */}
      <Stack gap={3}>
        <ToolbarScope size="32">{bar}</ToolbarScope>
        <HeldBand c={computer} only={ownsHeld} showUploads={!sameComputerTwoPanes || pane === 'a'} onRest={(id) => setDialog({ kind: 'rest', id })} />
        {(!sameComputerTwoPanes || pane === 'a') && <LinkBand key={`link:${computer.id}`} c={computer} />}
        {content}
        {dropHint && !isEmptyFolder && (
          <div className={s.dropGuide}><Icon name="upload" /><RowNote>{dropHint}</RowNote></div>
        )}
      </Stack>
      {dialog?.kind === 'mkdir' && <NameDialog c={computer} parent={dialog.at} taken={folder.data?.entries.map((e) => e.name) ?? []} onClose={() => setDialog(null)} />}
      {dialog?.kind === 'rename' && <NameDialog c={computer} parent={dialog.at} entry={dialog.entry} taken={folder.data?.entries.map((e) => e.name) ?? []} onClose={() => setDialog(null)} />}
      {dialog?.kind === 'delete' && <DeletePlanner c={computer} items={dialog.items} onOpenStorage={() => { setDialog(null); go(storageHref); }} onClose={() => setDialog(null)} />}
      {dialog?.kind === 'several' && <SeveralDialog kind={dialog.how} c={computer} items={dialog.items} destFolder={dialog.dest} blocked={dialog.blocked} onClose={() => setDialog(null)} />}
      {dialog?.kind === 'rest' && <RestDialog c={computer} id={dialog.id} onClose={() => setDialog(null)} />}
      {dialog?.kind === 'link' && <LinkDialog c={computer} folder={dialog.at} onClose={() => setDialog(null)} />}
      {dialog?.kind === 'upload' && <UploadDialog c={computer} folder={dialog.folder} files={dialog.files} folders={dialog.folders} onClose={() => setDialog(null)} />}
      {dialog?.kind === 'transfer' && <TransferDialog kind={dialog.how} c={computer} folder={dialog.from ?? dialog.at} entry={dialog.entry} destFolder={dialog.dest} onClose={() => setDialog(null)} />}
      {read.overlay}
      </DropArea>
    </div>
  );
}
