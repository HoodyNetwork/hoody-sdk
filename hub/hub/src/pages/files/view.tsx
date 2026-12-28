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
  ActionMenu, AgentHint, Band, Beside, Button, ComputerPicker, ComputerRequired, DataTable, Drawing, DropArea, EmptyState, ErrorState, Faq, Icon, IconButton, RowNote, SegmentedControl, Skeleton, Stack, StatusPill, TablePage, TextButton, ToolbarScope, UnreachableState,
  Tabs, Breadcrumbs, artComputerOff, artComputerStarting, artFolder, compareNatural, copyKeyName, createColumnHelper, followPageLink, formatBytes, formatDate, formatDateTime, formatNumber, lazyPanel, openOutside, useComputerChoice, useContainerNarrow, useDataView, useMedia, useGo, useIsPhone, useLiveRoute, usePageLink, usePresentation, useRefuseStrayFiles, usePathname, useSearch, useSearchParam, useShellData, useSignInAction, useStrings,
  type ComputerChoice, type DataViewOptions, type DropTarget, type IconName, type Presentation, type RowAction, type RowActionEntry, type RowDrag, type ShellRealm,
} from '@kit';
import { ALL_PAGES_MAX, computerHandle, computerSel, computersMore, errorInfo, hostEnv, namesOneComputer, useAgentScopeFacts, useCurrentComputer } from '@core';
import { Suspense, useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { useFolderKeys } from './folderKeys';
import { useBoardAddEntry } from '../board/links';
import { useShareEntry } from './shares/entry';
import { WakeUp, links as computersLinks, useNewComputer } from '../computers/links';
import { hasAddress, isPaused, stateOf, useCanChange, useCanSeeShares, useFilesComputers, useFolder, useHeldOn, useKnownMounts, type ChangeIdentity, type FilesComputer, type FilesComputers } from './data';
import { HeldBand, HeldUnnamed, NameDialog } from './changes';
import { DeletePlanner } from './DeletePlanner';
import { BAR_WIDTHS, frameBarWidths } from './bar';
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
import type { Chosen } from './chosen';
import { HomeNote, OpeningNote } from './HomeNote';
import { STANDARD_HOME, useNamedHome } from './homeFolder';
import { useStartWait } from './justStarted';
import { lastFolder, rememberFolder } from './lastFolder';
import { useChoices, useLiveSearch, useOpening, type Choices } from './opening';
import {
  HOME_PATH, blockedPath, crumbsOf, displayName, entryOk, handleShared, handleUnique, joinPath, paneGiven, paneHref, paneNamed, paneTarget, panesOf, parentOf, problemOf, startHref, type Entry, type PaneKey,
} from './logic';
import frameStrings from './places/frame.strings.en.json';
import { placesOn, useHeadSlot, useInFrame, usePageItems, usePlaceRoot, useReadOnly, type FilesFrame } from './places/frame';
import { PickedActs } from './places/PickedActs';
import { portal } from './places/portal';
import { FileTile } from './places/FileTile';
import { FolderAsk } from './places/FolderAsk';
import { oddOf, oddWords } from './places/odd';
import { useThumbs } from './places/thumbs';
import { useOutsideUrl } from './reach/reach';
import { TwoPanes } from './twoPanes';
import { PANE_MIN } from './twoPanes.pure';
import s from './files.module.css';
import strings from './strings.en.json';

const col = createColumnHelper<Entry>();
// The pane's Show choices (List is the default; Cards is not offered).
const SHOW: readonly Presentation[] = ['list', 'icons'];
const rowIdOf = (e: Entry) => e.name;
const rowSearchOf = (e: Entry) => [e.name];

/** When a file changed, for a row's short line: the day, and the time with it only for today. */
const dayWords = (at: number): string => (formatDate(at) === formatDate(Date.now()) ? formatDateTime(at) : formatDate(at));

/** The computer as the Board's Put on Board takes it. */
const boardComputer = (c: FilesComputer) => ({ id: c.id, project: c.project_id, server: c.server_name });

/** Crumbs shown in full up to the computer and three folders; deeper paths fold (Folder). */
const CRUMBS_MAX = 4;
/** The rows of one page of a folder's list. */
const PAGE_SIZE = 50;

/** A folder's table while it is not known yet which folder, or which computers. */
const TableWait = () => <Skeleton variant="table" rows={8} columns={4} />;

/** The page region two panes need: both minima, the splitter, and the page's side insets. */
const TWO_PANES_MIN = 2 * PANE_MIN + 80;

/** Storage's subtitle: the computer it shows and, with two panes, which one Browse shows it in. */
const STORAGE_FOR = { only: 'storage.for', left: 'storage.forLeft', from: 'storage.forFrom' } as const;

/** The page with the places list beside the panes: its code comes with the page and not with the panes, which the terminal draws without it. */
const PlacesPage = lazyPanel(() => import('./places/PlacesPage'), 'PlacesPage');

export default function FilesPage() {
  return placesOn(useSearch()) ? <PlacesPage page={FilesBody} /> : <FilesBody />;
}

/** The Files page itself. `frame`: the page around it, which draws its parts its own way (places/frame.ts). */
function FilesBody({ frame }: { frame?: FilesFrame }) {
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
  const narrow = useContainerNarrow(TWO_PANES_MIN + (frame?.taken ?? 0));
  const small = isPhone || narrow;
  // The two layouts draw the panes in different places, so going from one to the other starts a pane anew. While a pane's
  // dialog is open the layout stays as it was: a window made narrower (or a phone turned) under New folder or Upload never
  // takes the dialog away with the name typed or the files chosen in it. The layout follows once the dialog is closed.
  // Beside the places list the panes stand in the same place in every layout, so nothing has to wait there.
  const [dialogs, setDialogs] = useState<Readonly<Record<PaneKey, boolean>>>({ a: false, b: false });
  const onDialog = useCallback((k: PaneKey, open: boolean) => setDialogs((d) => (d[k] === open ? d : { ...d, [k]: open })), []);
  const [laidOut, setLaidOut] = useState(small);
  const phone = !frame && (dialogs.a || dialogs.b) ? laidOut : small;
  if (laidOut !== phone) setLaidOut(phone);
  const choices = useChoices(search);
  const [remembered, remember] = usePanesChoice();
  // Beside the places list a phone opens with one pane, whatever was chosen on a bigger screen (that choice and its address stay);
  // it has two, one at a time, where it was asked for them, and where the window was wide enough for both a moment ago.
  const wanted = panesMode(search, remembered);
  const [wasTwo, setWasTwo] = useState(false);
  useEffect(() => { if (frame && !isPhone) setWasTwo(wanted === 'two'); }, [frame, isPhone, wanted]);
  const mode = frame && isPhone && search.panes !== 'two' && !wasTwo ? 'one' : wanted;
  // Two panes shown one at a time (From / To): the pane off screen is not drawn, so its table goes and comes back. What
  // was picked in it is kept here meanwhile, so picking in From, looking at To and coming back loses nothing. Only for
  // that layout: any other (side by side, one pane, another tab) keeps both tables or ends the task, and empties this.
  // Beside the places list nothing of it is needed: the pane off screen stays as it is there (TwoPanes `show`).
  const [picks] = useState(() => ({ a: picksStore(), b: picksStore() }));
  // A page of one place (the frame's own) stands where the panes would.
  const placed = !!frame && search.place !== undefined;
  const sided = !frame && mode === 'two' && phone && search.tab !== 'storage' && search.tab !== 'transfers' && search.tab !== 'pc';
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
  const otherTab = placed || search.tab === 'storage' || search.tab === 'transfers' || search.tab === 'pc';
  const drawn: readonly PaneKey[] = otherTab ? [] : mode === 'one' ? ['a'] : phone && !frame ? [side] : ['a', 'b'];
  /** Two panes, one at a time. */
  const turns = mode === 'two' && phone;
  const panes = (['a', 'b'] as const).map((k) => <Pane key={k} pane={k} computers={computers} single={mode === 'one'} otherDrawn={drawn.includes(k === 'a' ? 'b' : 'a')} turns={turns} onDialog={onDialog} choices={choices} {...(sided ? { picks: picks[k] } : {})} />);
  const hiddenAsks = (['a', 'b'] as const).filter((k) => !drawn.includes(k)).map((k) => <PaneAskRun key={k} at="-" ask={{ pane: k, entries: undefined, settled: true, unsure: urls[k].idBad, hidden: true }} />);
  // One pane or two: a direct toggle in the page header, where panes matter (Browse, and Transfers, which lists the
  // computers the panes show). One pane shows pane A alone at full width, on a phone too; pane B's address stays. Where
  // two panes do not fit side by side, Two panes shows one at a time with the From / To switch.
  // A phone's own choice beside the places list is the address's alone: it says nothing of a bigger screen. A second folder in the
  // address does not say there that two were asked for, so the address says it itself.
  const setMode = (m: PanesMode) => {
    if (!frame || !isPhone) { remember(m); go(panesHref(search, m), { replace: true }); return; }
    setWasTwo(false);
    go(`/files?${new URLSearchParams({ ...search, panes: m }).toString()}`, { replace: true });
  };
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
  const notices = (
    <>
      {loading ? [] : needsComputer ? dropAsks : hiddenAsks}
      {showStaleBand ? (
        <Band tone="warn" size="table" error={computers.error} actions={<TextButton onPress={computers.retry}>{t('list.retry')}</TextButton>}>
          {t('list.stale')}
        </Band>
      ) : null}
      {loading ? null : <HeldUnnamed />}
    </>
  );
  const around = (body: ReactNode) => (frame ? frame.render({ computers, mode, loading, agent: agentFacts, setPanes: loading || otherTab || needsComputer ? null : setMode, notices, body, faq: faqItems }) : (
    <TablePage header={{ ...header, actions: <>{hint}{loading ? null : panesToggle}</>, tabsFollow: !showStaleBand }} faq={reserveEnd ? undefined : { items: faqItems }}>
      {notices}
      {strip(body)}
      {reserveEnd && <div className={s.questions}><Faq faq={{ items: faqItems }} /></div>}
    </TablePage>
  ));
  const sideSwitch = (
    <SegmentedControl
      label={t('side.label')}
      fullWidth
      items={sideItems}
      value={side}
      onChange={(v) => go(sideHref(search, v), { replace: true })}
    />
  );
  return (
    <>
      {around(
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
        ) : frame ? (
          // One, two or one of two at a time: always the same elements in the same places, so a window that changes its width, or
          // the switch, takes nothing away from a pane that stays.
          <>
            {turns ? sideSwitch : null}
            <TwoPanes a={panes[0]} b={mode === 'two' ? panes[1] : null} show={mode === 'one' ? 'a' : turns ? side : 'both'} />
            {mode === 'two' && !turns ? <DragLine ends={(['a', 'b'] as const).map((k) => ({ c: paneNamed(computers, urls[k]), path: urls[k].path }))} /> : null}
          </>
        ) : mode === 'one' ? (
          <div className={s.onePane}>{panes[0]}</div>
        ) : phone ? (
          <div className={s.phone}>
            {sideSwitch}
            {panes[side === 'a' ? 0 : 1]}
          </div>
        ) : (
          <TwoPanes a={panes[0]} b={panes[1]} />
        ),
      )}
    </>
  );
}

/** What can be dragged between two panes, once under both; nothing where nothing can be changed or nothing hovers, and nothing
 *  between two computers, one that is not running, or a folder that may only be read: that drag would be refused. */
function DragLine({ ends }: { ends: readonly { c: FilesComputer | undefined; path: string | null }[] }) {
  const t = useStrings(strings);
  const canChange = useCanChange();
  const readOnly = useReadOnly();
  const noDrag = useMedia('(hover: none)');
  if (!canChange || noDrag || !hostEnv().browserPage) return null;
  if (!ends.every(({ c, path }) => !!c && c.id === ends[0]!.c?.id && stateOf(c) === 'running' && !(path !== null && readOnly(c.id, path)))) return null;
  return <div className={s.dropGuide}><Icon name="upload" /><RowNote>{t('drop.panes')}</RowNote></div>;
}

/** The realm a picker row names: the first of the computer's realms the shell knows. */
function realmOf(x: FilesComputer, realms: readonly ShellRealm[]): { realm?: NonNullable<ComputerChoice['realm']> } {
  const realm = realms.find((r) => x.realm_ids?.includes(r.id));
  return realm ? { realm: { name: realm.name, ...(realm.color ? { color: realm.color } : {}) } } : {};
}

/** A pane's computer picker: in the pane's head while it shows no folder, else the root of its folder bar.
 *  Picking a computer opens the folder the person last opened there, else its home folder, in this pane. */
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
  // Picked once the page's list has it: the pane's address needs the computer's own row.
  const adding = useNewComputer(onPick, true, (id) => computers.rows?.some((r) => r.id === id) === true);
  return (
    <>
    <ComputerPicker
      // The kit names the picker by the words it shows (the computer, its realm, its state), then this (Label in Name).
      label={t('pick.label', { pane: t(sided ? (pane === 'a' ? 'side.a' : 'side.b') : pane === 'a' ? 'pane.a' : 'pane.b') })}
      className={s.picker}
      size="toolbar"
      placeholder={t('pick.placeholder')}
      computers={choices}
      more={computersMore(computers)}
      value={value}
      onChange={(id) => { adding.drop(); onPick(id); }}
      status={pickerStatus}
      add={adding.add}
    />
    <Beside panel={adding.panel} />
    </>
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

/** Told when a dialog of a pane opens and when it is gone: the page keeps its layout meanwhile. */
type OnDialog = (pane: PaneKey, open: boolean) => void;

/** `turns`: the two panes show one at a time. */
function Pane({ pane, computers, single = false, otherDrawn = false, turns = false, onDialog, choices, picks }: { pane: PaneKey; computers: FilesComputers; single?: boolean; otherDrawn?: boolean; turns?: boolean; onDialog: OnDialog; choices: Choices; picks?: Picks }) {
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
  // Only while the browser still shows this page's route, as the start move above, and into the address as it is then: the
  // other pane may have put its own folder in it since.
  const liveSearch = useLiveSearch();
  useEffect(() => {
    const now = bindTo && fallback ? liveSearch() : null;
    if (now && !now.a && fallback) go(paneHref(now, 'a', paneGiven(computers, fallback, HOME_PATH)), { replace: true });
  }, [bindTo, fallback, computers, go, liveSearch]);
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
  // A pane given a computer and no folder opens the one the person last opened there, else the home folder (homeFolder.ts):
  // read here, then put in the address in place. A computer that is not running says so as ever.
  const opening = !!url.home && !bindTo && !!c && stateOf(c) === 'running' && hasAddress(c);
  const { chosen, held, waits } = useOpening({ c, opening, pane, url, handle, exact, topId: idFor('/'), choices });

  const picker = <PanePicker pane={pane} computers={computers} value={c?.id} sided={turns} />;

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
  const body = bindTo ? null
    : !c ? (
      !twins && url.handle && !computers.complete && !reading
      ? computers.failed
        ? <ErrorState size="sm" title={t('pick.notFound')} body={t('pick.unknownFailed')} error={computers.error} onRetry={computers.retry} />
        : <EmptyState size="sm" place="frame" icon={computers.more ? 'hourglass' : 'not-found'} title={t(computers.more ? 'pick.looking' : computers.capped ? 'pick.notFound' : 'pick.unknown')}
            body={computers.more ? t('pick.unknownMore') : computers.capped ? t('pick.unknownCapped', { max }) : t('pick.unknownUnproven')}
            action={computers.more ? undefined : computers.capped ? <ComputersListLink /> : <TextButton onPress={computers.retry}>{t('action.checkAgain')}</TextButton>} />
      : <EmptyState size="sm" place="frame" icon={reading ? 'hourglass' : 'computer'}
          title={twins ? t('pick.twins', { name: twinName }) : t(reading ? 'pick.readingId' : url.handle ? 'pick.gone' : 'pick.title')}
          // The pick prompt says when the picker does not hold every computer yet, or never will.
          body={twins ? t('pick.twinsBody') : reading ? undefined : !url.handle && computers.more ? t('pick.unknownMore') : !url.handle && computers.capped ? t('pick.cappedBody', { max }) : t('pick.body')} />
    )
    : url.path === null ? (
      // eslint-disable-next-line jsx-a11y/no-autofocus -- off in the browser (stateFocus); in the terminal a state with no list would leave nothing focused
      <EmptyState size="sm" place="frame" icon="warn" title={t('path.bad')} action={<TextButton autoFocus={STATE_ACTION_FOCUSED && pane === 'a'} onPress={() => move({ path: '/' })}>{t('action.top')}</TextButton>} />
    )
    // The top folder takes the opening's place in the history too: Back never starts the same opening again.
    : opening ? (
      <Stack gap={3}>
        {waits !== null && <OpeningNote folder={waits} onTop={() => go(folderHref('/'), { replace: true })} />}
        <TableWait />
      </Stack>
    )
    // One folder view per computer: a pane that shows another computer (Back, Forward, the picker, a link) starts a new
    // view, so a dialog opened on the first computer (Upload, New folder, Rename, Delete, Copy / Move) closes and never
    // acts on the computer shown now.
    : <Folder key={c.id} pane={pane} turns={turns} onDialog={onDialog} proof={proof} chosen={chosen} held={held} {...(picks ? { picks } : {})} computer={c} computers={computers} path={url.path} other={{ computer: otherC, path: otherUrl.path, hidden: single, folder: otherFolder }} onMove={(path) => move({ path })} hrefOf={folderHref} pcHrefOf={(path) => paneHref(search, 'a', { handle, path, id: idFor(path) })} />;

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

/** `pcHrefOf`: this computer and folder put in the first pane, the one Use from your PC reads (pc/PcPanel.tsx). `chosen`: Files
 *  chose this folder for the pane; `held`: its failed read is that choice's own, sent again only by a press (opening.ts) or while the computer starts. */
function Folder({ pane, turns, onDialog, proof, chosen, held: kept, computer, computers, path, other, onMove, hrefOf, pcHrefOf, picks }: { pane: PaneKey; turns: boolean; onDialog: OnDialog; chosen: Chosen | null; held: boolean; picks?: Picks; proof: { proven: boolean; ready: boolean }; computer: FilesComputer; computers: FilesComputers; path: string; other: { computer: FilesComputer | undefined; path: string | null; hidden?: boolean; folder?: boolean }; onMove: (path: string) => void; hrefOf: (path: string) => string; pcHrefOf: (path: string) => string }) {
  const t = useStrings(strings);
  const tt = useStrings(transferStrings);
  const tl = useStrings(linkStrings);
  const go = useGo();
  const state = stateOf(computer);
  const address = hasAddress(computer);
  const blocked = blockedPath(path);
  const running = state === 'running';
  const folder = useFolder(computer, path, running && address && !blocked && !kept);
  // Just started, and its programs don't answer yet.
  const comesUp = useStartWait(computer.id, running && address && !blocked, folder);
  const starting = state === 'starting' || comesUp;
  const signIn = useSignInAction(folder.isError && problemOf(folder.error, computer.rules) === 'access' ? `${computer.id}/files-1` : undefined, () => folder.refetch());
  const atTop = path === '/';
  // Beside the places list the folder bar starts at the place the folder is in, and Up goes no further than its first folder.
  const root = usePlaceRoot(computer.id, path);
  const atRoot = atTop || root?.path === path;
  // As far as a pane that opened on this computer learned it: nothing is read for it here.
  const atHome = (useNamedHome(computer) ?? STANDARD_HOME) === path;
  // Beside the places list a folder that was shared to be read, and one whose computer does not run any more (its last listing may
  // still be here), take no change whatever the session may do; a copy leaves the folder it is made from as it is, so it may go.
  const framed = useInFrame();
  const mayChange = useCanChange();
  const readOnlyAt = useReadOnly();
  const readOnly = framed && readOnlyAt(computer.id, path);
  const canCopy = mayChange && (running || !framed);
  const canChange = canCopy && !readOnly;
  const offNow = readOnly && mayChange ? t('changes.folderReadOnly') : t('changes.off');
  /** Why nothing goes to the other side from here, whatever it is. */
  const sideOff = framed && !other.hidden && !!other.computer && other.path !== null && readOnlyAt(other.computer.id, other.path) ? t('changes.sideReadOnly') : null;
  // Delete checks the folders this computer shares first: a session that cannot see them is told why it is off.
  const canSeeShares = useCanSeeShares();
  // A dialog that acts in the folder shown (New folder, Rename, Download from link, Copy / Move of one row) keeps the
  // folder it was opened on (`at`): it sends there only, and closes when the pane shows another folder of the same
  // computer (Back, Forward, a crumb), so it never acts on a folder or an entry it was not opened on (AGENTS.md
  // "Attempts bind to their target"). Delete, several, Upload and Held carry whole paths or ids of their own.
  const [opened, setDialog] = useState<{ kind: 'mkdir'; at: string } | { kind: 'rename'; entry: Entry; at: string } | { kind: 'delete'; items: readonly DeleteItem[] } | { kind: 'transfer'; how: TransferKind; entry: Entry; dest: string; from?: string; at: string } | { kind: 'several'; how: TransferKind; items: readonly DeleteItem[]; dest: string; blocked: string | null } | { kind: 'upload'; files: readonly File[]; folders: number; folder: string } | { kind: 'rest'; id: ChangeIdentity } | { kind: 'link'; at: string } | { kind: 'ask'; how: TransferKind; items: readonly DeleteItem[]; entry: Entry | null; at: string } | null>(null);
  const moved = !!opened && 'at' in opened && opened.at !== path;
  const dialog = moved ? null : opened;
  useEffect(() => { if (moved) setDialog(null); }, [moved]);
  const asking = dialog !== null;
  useEffect(() => {
    if (!asking) return;
    onDialog(pane, true);
    return () => onDialog(pane, false);
  }, [asking, onDialog, pane]);
  // The other side's folder on this same computer, read (its names) only when an item could go there.
  const otherSame = other.computer?.id === computer.id && stateOf(computer) === 'running' && other.path !== null && !blockedPath(other.path);
  // A side that is drawn reads its folder itself: this one only hears what it said.
  const otherFolder = useFolder(computer, other.path ?? '/', otherSame && !other.folder);
  const side = { computer: other.computer?.id, running: !!other.computer && stateOf(other.computer) === 'running', path: other.path, listed: otherSame && !!otherFolder.data && !otherFolder.isError };
  const listed = !!folder.data && !folder.isError;
  // Where the person is, for the next time they open this computer (lastFolder.ts): a folder they opened, once it answered
  // since they came to it (isFetchedAfterMount starts anew with each folder). A list kept from before proves nothing: the
  // folder may be deleted by now. One still too new to be read again by itself is asked for once, also when both panes show it:
  // a read already on its way is not ended by the second pane's.
  const theirs = running && listed && (chosen === null || chosen.own);
  const visited = theirs && folder.isFetchedAfterMount;
  useEffect(() => { if (visited) rememberFolder(computer.id, pane, path); }, [visited, computer.id, pane, path]);
  const unasked = theirs && !folder.isFetchedAfterMount && !folder.isFetching;
  const { refetch: askFolder } = folder;
  useEffect(() => { if (unasked && lastFolder(computer.id, pane) !== path) void askFolder({ cancelRefetch: false }); }, [unasked, computer.id, pane, path, askFolder]);
  const takenNames = useMemo(() => folder.data?.entries.map((e) => e.name) ?? [], [folder.data]);
  // A link's one ask of this pane (startHref's aopen): answered once the folder has (read, failed, or not readable); its rows
  // reach the ask only while the folder is readable now (running, addressed, not blocked), never a listing kept from before.
  // The pane's computer is proven by its id (a link naming it), else only by Files' own whole list (findByHandle refuses a
  // handle it names twice); while that list is still read the ask waits, and one read in parts, failed or capped drops it
  // as "can't tell which computer" (Pane's proof).
  const read = useReadActions({ c: computer, path, canChange, onMove, taken: takenNames, ask: { pane, unsure: !proof.proven, entries: listed && running && address && !blocked ? folder.data!.entries : undefined, settled: proof.ready && (!running || !address || !!blocked || listed || folder.isError) } });
  // A name the Hub can't send is changed in a terminal, where that is allowed.
  const terminalHere = canChange ? read.terminalHere : null;
  const outsideUrl = useOutsideUrl();
  // Beside the places list: what the page around the folder says already is not said again, and there is one search field.
  const tf = useStrings(frameStrings);
  // What the page around the folder has for its menu: there is one menu, the folder's own (places/frame.ts).
  const pageItems = usePageItems({ computer, path, live: running && address, alone: pane === 'a' && other.hidden === true });
  const noDrag = useMedia('(hover: none)');
  const isPhone = useIsPhone();
  const search = useSearch();
  const barRef = useRef<HTMLDivElement>(null);
  // The only folder shown has its buttons in the page's header; its bar is then the way to its folder alone, and not drawn where the
  // header says that too. Its width is the folder's, whether the bar is there or not.
  const headSlot = useHeadSlot();
  const inHead = framed && headSlot !== undefined && pane === 'a' && other.hidden === true;
  // One pane has its computer and its place in the page's header. Of two each says both itself, in the same way.
  const picker = !(root && pane === 'a' && other.hidden === true);
  const coarse = useMedia('(pointer: coarse)');
  const widths = framed ? frameBarWidths(BAR_WIDTHS[coarse ? 'coarse' : 'fine'], picker, coarse) : BAR_WIDTHS[coarse ? 'coarse' : 'fine'];
  const box = useRef<HTMLDivElement>(null);
  const short = useContainerNarrow(widths.labels, framed ? box : barRef);
  const shorter = useContainerNarrow(widths.upload, framed ? box : barRef);
  const stacked = useContainerNarrow(widths.stack, framed ? box : barRef);
  // Of New folder and Upload one keeps its word longer: Upload beside the places list. On a line of their own both have room.
  const compact = inHead ? isPhone : framed ? shorter && !stacked : short;
  const uploadCompact = inHead ? isPhone : framed ? short && !stacked : shorter;
  // The header says the place's name: at its first folder the trail would only repeat it, with an arrow that leads nowhere.
  const bare = framed && !!root && atRoot && pane === 'a' && other.hidden === true;
  // A state shown in place of the list (gone, blocked, empty) starts with this focused where stateFocus says so.
  // eslint-disable-next-line jsx-a11y/no-autofocus -- off in the browser (stateFocus); in the terminal a state with no list would leave nothing focused
  const up = atRoot ? null : <TextButton autoFocus={STATE_ACTION_FOCUSED && pane === 'a'} onPress={() => onMove(parentOf(path))}>{t('action.parent')}</TextButton>;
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
  // Beside the places list a photo shows itself in its row and in Icons, and everything else its sign in a tile of the same size.
  const thumbs = useThumbs(computer, path, framed && running && address);
  const tileOf = useCallback((e: Entry, at: 'large' | 'small' | 'art') => {
    const child = joinPath(path, e.name);
    return <FileTile entry={e} label={kindName(e)} path={entryOk(e) && !blockedPath(child) ? child : null} thumbs={thumbs} at={at} />;
  }, [path, thumbs, kindName]);
  const columns = useMemo(() => [
    // Beside the places list a row of two lines has the tile beside both of them.
    ...(framed && !tiles ? [col.display({ id: 'tile', header: t('col.kind'), enableSorting: false, enableHiding: false, cell: (x) => tileOf(x.row.original, 'large'), meta: { list: 'lead' as const, listWraps: true, table: false as const } })] : []),
    // Icons only: the kind's icon, drawn large on the tile (a list row keeps the small icon in its name).
    ...(tiles ? [col.display({ id: 'art', header: t('col.kind'), enableSorting: false, enableHiding: false, cell: (x) => framed ? tileOf(x.row.original, 'art') : <Icon name={KIND_ICON[displayKind(x.row.original)]} tone={kindTone(displayKind(x.row.original))} label={kindName(x.row.original)} />, meta: { list: 'lead' as const, table: false } })] : []),
    // Measured columns: Size, Modified and Kind take their words' width (their declared widths
    // stay their floors), the name takes the rest.
    col.accessor('name', {
      header: t('col.name'),
      meta: { pinned: true, size: 'fill', ...(framed ? { list: 'primary' as const, listWraps: true } : {}) },
      cell: (x) => {
        const e = x.row.original;
        // Beside the places list the row says why itself, in plain words; its button is the way out (oddWay).
        const odd = framed ? oddOf(path, e) : null;
        const lossy = !entryOk(e);
        const blocked = e.dir ? blockedPath(joinPath(path, e.name)) : null;
        const note = odd ? oddWords(tf, odd) : framed ? null : lossy ? t('row.lossy') : blocked ? t('row.closed') : null;
        const noteWhy = lossy ? t('name.lossy') : blocked ? t(`blocked.${blocked}`) : undefined;
        // A tile: the name shortened in the middle, whole (with its note) in the tooltip.
        if (tiles) return <span title={note ? `${displayName(e.name)} (${note})` : displayName(e.name)}>{middleName(displayName(e.name))}</span>;
        return (
          <span className={odd ? s.nameOdd : s.name}>
            {framed ? tileOf(e, 'small') : <Icon name={KIND_ICON[displayKind(e)]} tone={kindTone(displayKind(e))} label={kindName(e)} />}
            <span className={s.nameText}>{displayName(e.name)}</span>
            {!e.dir && !note && !(framed && coarse) && !blockedPath(joinPath(path, e.name)) && (
              <span className={s.previewHint} aria-hidden="true"><Icon name="eye" tone="muted" /></span>
            )}
            {odd ? <span className={s.nameWhy}><Icon name="warn" tone="warn" size="sm" /><RowNote>{note}</RowNote></span> : note ? <StatusPill tone="neutral" tip={noteWhy}>{note}</StatusPill> : null}
          </span>
        );
      },
    }),
    // A row of two lines says the date, then the size: the time of day only for what changed today. What can't be opened has its
    // reason there instead.
    ...(framed && !tiles ? [
      col.display({ id: 'when', header: t('col.modified'), enableSorting: false, enableHiding: false, cell: (x) => { const e = x.row.original; return e.modified === null || oddOf(path, e) ? '' : dayWords(e.modified); }, meta: { list: 'meta' as const, table: false as const } }),
      col.display({ id: 'much', header: t('col.size'), enableSorting: false, enableHiding: false, cell: (x) => { const e = x.row.original; return e.size === null || oddOf(path, e) ? '' : formatBytes(e.size); }, meta: { list: 'meta' as const, table: false as const } }),
    ] : []),
    col.accessor((e) => e.size ?? -1, { id: 'size', header: t('col.size'), cell: (x) => (x.row.original.size === null ? '' : formatBytes(x.row.original.size)), meta: { align: 'end', width: '104px', size: 'fit', fitText: (e) => (e.size === null ? '' : formatBytes(e.size)), priority: 3 } }),
    col.accessor((e) => e.modified ?? 0, { id: 'modified', header: t('col.modified'), cell: (x) => (x.row.original.modified === null ? '' : formatDateTime(x.row.original.modified)), meta: { width: '180px', size: 'fit', fitText: (e) => (e.modified === null ? '' : formatDateTime(e.modified)), priority: 2 } }),
    // Folders first: the kind column is the default sort, over rows already in name order.
    col.accessor((e) => (e.dir ? 0 : 1), { id: 'kind', header: t('col.kind'), cell: (x) => kindName(x.row.original), meta: { width: '96px', size: 'fit', fitText: kindName, priority: 4 } }),
  ], [t, tf, path, tiles, kindName, framed, coarse, tileOf]);
  // Beside the places list the mark stands where the order comes from: by name, and by kind when asked, folders first either
  // way round (`down`: the table turns the whole order round for a descending sort, so they are put last for it to turn).
  const down = (search[`${pane}sort`] ?? '').startsWith('-');
  const shownColumns = useMemo(() => {
    if (!framed) return columns;
    const by: Record<string, (x: Entry, y: Entry) => number> = {
      name: (x, y) => compareNatural(x.name, y.name),
      size: (x, y) => (x.size ?? -1) - (y.size ?? -1),
      modified: (x, y) => (x.modified ?? 0) - (y.modified ?? 0),
      kind: (x, y) => compareNatural(kindName(x), kindName(y)),
    };
    // What can't be opened stands last in every order: the table draws it under a title of its own (below), page by page.
    const odd = (e: Entry) => oddOf(path, e) !== null;
    const order = (id: string) => (x: { original: Entry }, y: { original: Entry }): number =>
      (odd(x.original) !== odd(y.original) ? (odd(x.original) === down ? -1 : 1) : x.original.dir !== y.original.dir ? (x.original.dir === down ? 1 : -1) : by[id]!(x.original, y.original) || compareNatural(x.original.name, y.original.name));
    return columns.map((c) => { const id = c.id ?? ('accessorKey' in c ? String(c.accessorKey) : ''); return by[id] ? { ...c, sortingFn: order(id), ...(id === 'kind' ? { sortDescFirst: false } : {}) } : c; });
  }, [framed, columns, kindName, down, path]);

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
    columns: shownColumns,
    getRowId: rowIdOf,
    search: rowSearchOf,
    filters: viewFilters,
    sort: framed ? 'name' : 'kind',
    pageSize: PAGE_SIZE,
    param: pane,
    context: `${computer.id}|${path}`,
    ...(picks ? { picks } : {}),
    isLoading: folder.isPending && folder.fetchStatus !== 'idle',
  });
  // Beside the places list, a link to one file of a long folder (a download that ended) opens the page of the list the file is
  // on, once: which page the person turns to after that is theirs.
  const [pageAt, setPageAt] = useSearchParam(`${pane}page`);
  const sought = framed && listed ? view.activeId : undefined;
  const placeOf = sought !== undefined && pageAt === undefined ? view.matchedRows.findIndex((e) => rowIdOf(e) === sought) : -1;
  const turned = useRef<string | null>(null);
  useEffect(() => {
    if (sought === undefined) return;
    const link = `${computer.id}|${path}|${sought}`;
    if (turned.current === link) return;
    turned.current = link;
    if (placeOf >= PAGE_SIZE) setPageAt(String(Math.floor(placeOf / PAGE_SIZE) + 1), { replace: true });
  }, [sought, placeOf, computer.id, path, setPageAt]);

  // A deep folder folds to the computer, "…", the parent and the folder, so the row stays one line in a phone or split
  // pane; "…" opens the deepest folder it hides, and Up and the parent crumb still go one step.
  // After the picker, which names the computer, its top folder is "/" as in every path.
  const trail = root ? [{ name: picker && root.path === '/' ? '/' : root.name, path: root.path },...crumbsOf(path).slice(crumbsOf(root.path).length)] : crumbsOf(path);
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
    return p && !blockedPath(p) && !(framed && readOnlyAt(computer.id, p)) ? p : false;
  };
  // The bar's More menu. Download from link: the computer downloads a pasted link into this folder, never the top
  // folder (it says why there). Put on Board for the folder shown: a files tile opened on it;
  // none where the Board cannot keep the path. The menu is its pane's, so its items need not name the pane.
  const runItems = listed ? read.runHereItems() : [];
  const linkOff = atTop ? tl('off.top') : !canChange ? offNow : null;
  const linkItem: RowActionEntry = { id: 'link', label: tl('action'), icon: 'download', opens: true, isDisabled: linkOff !== null, ...(linkOff ? { disabledReason: linkOff } : {}), onAction: () => setDialog({ kind: 'link', at: path }) };
  const ownItems: RowActionEntry[] = [
    ...runItems,
    ...(runItems.length > 0 ? ['-' as const] : []),
    ...(listed ? [linkItem, { id: 'copy-folder-path', label: t('path.copy'), icon: 'copy' as const, copy: path, onAction: () => undefined }] : []),
    ...(listed ? boardAdd(boardComputer(computer), { program: 'files', open: { view: 'folder', path } }) : []),
    ...(listed ? shareEntry(computer, path, 'bar', computers.rows ?? [], shareMounts) : []),
  ];
  const moreItems = [pageItems.first, ownItems, pageItems.last].filter((x) => x.length > 0).flatMap((x, i): readonly RowActionEntry[] => (i > 0 ? ['-', ...x] : x));
  // An empty folder beside the places list has Upload in its middle: once is enough.
  const uploadBelow = framed && listed && hidden === 0 && folder.data!.entries.length === 0;
  // The folder's actions sit together, clear of the crumbs: Find, New folder and Upload, then More. A folder not listed shows none
  // (the listing's own state says why); a session that may only read shows no change action and says "Read only" once here, its
  // sentence on press.
  const acts = (
    <>
      {listed && (readOnly || !mayChange) ? <StatusPill quiet tip={mayChange ? offNow : t('changes.readOnly')}>{t('changes.readOnlyShort')}</StatusPill> : null}
      {listed && !framed ? read.findButton(compact) : null}
      {listed && canChange ? (
        <>
          {compact
            ? <IconButton variant="secondary" icon="plus" label={t('action.newFolder')} onPress={newFolder} />
            : <Button icon="plus" onPress={newFolder}>{t('action.newFolder')}</Button>}
          {uploadBelow ? null : <UploadButton compact={uploadCompact} isDisabled={false} onFiles={(fs) => upload(fs)} />}
        </>
      ) : null}
      {moreItems.length > 0 ? <ActionMenu {...(inHead ? {} : { size: 'toolbar' as const })} label={t('action.more')} items={moreItems} /> : null}
    </>
  );
  const bar = inHead && bare ? null : (
    <div className={stacked ? `${s.bar} ${s.barStacked}` : s.bar} ref={barRef}>
      {framed && atRoot ? null : <IconButton icon="arrow-up" size="toolbar" label={t('action.up')} isDisabled={atRoot} onPress={() => onMove(parentOf(path))} />}
      {/* The picker is the path's root: Up, the computer, then "/" (its top folder) and the folders. Beside the places list
          the first pane's computer is picked there. */}
      {picker ? <PanePicker pane={pane} computers={computers} value={computer.id} sided={turns} /> : null}
      {bare ? null : <div className={s.crumbs} {...(root && trail[0]?.name !== '/' ? { 'data-named-root': '' } : {})}>{crumbs}</div>}
      {inHead ? null : <div className={s.barActions}>{acts}</div>}
    </div>
  );
  // A change is offered on an entry the Hub can name exactly and address; every delete goes to the planner.
  const changeable = (e: Entry) => canChange && entryOk(e) && !blockedPath(joinPath(path, e.name));
  const itemOf = (e: Entry): DeleteItem => ({ path: joinPath(path, e.name), name: e.name, dir: e.dir, size: e.size, modified: e.modified });
  const copyable = (e: Entry) => canCopy && entryOk(e) && !blockedPath(joinPath(path, e.name));
  const offWhy = (e: Entry) => (!canChange && !(canCopy && !copyable(e)) ? offNow : !entryOk(e) ? t('name.lossy') : t(`blocked.${blockedPath(joinPath(path, e.name)) ?? 'name'}`));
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
    canDrag: copyable,
    // A selection with a row that can't change drags, but no folder takes it (as Copy / Move selected is off).
    payload: (rows) => startRowDrag({ pane, computer: computer.id, folder: path, items: rows.map(itemOf) }, rows.every(copyable), stillHeld),
    text: (rows) => rows.map((e) => e.name).join('\n'),
    // What the pointer carries: the one name, or the count.
    preview: (rows) => (rows.length === 1 ? displayName(rows[0]!.name) : t('drop.items', { count: rows.length })),
    onEnd: endRowDrag,
  };
  const destOf = (over: Entry | null) => (over ? ((dropInto(over.name) as string | false | null) || path) : path);
  const placeName = (dest: string) => (dest === '/' ? computer.name : displayName(dest.slice(dest.lastIndexOf('/') + 1)));
  // What these rows' drop does here. Changes off or no listing: nothing.
  const howOf = (p: RowPayload, over: Entry | null, copyKey: boolean) => {
    const how = canChange && listed ? dropHow(p, { pane, computer: computer.id, dest: destOf(over) }, copyKey) : null;
    // Out of a folder that may only be read a row is copied, never moved.
    return how === 'move' && framed && readOnlyAt(p.computer, p.folder) ? null : how;
  };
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
      if (readOnly && mayChange && listed && (!p || p.pane !== pane)) return offNow;
      if (p && how === null && canChange && listed && framed && p.pane !== pane && readOnlyAt(p.computer, p.folder)) return t('changes.sideReadOnly');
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
  const upKey = useRef<() => void>(() => undefined);
  upKey.current = () => { if (!atRoot) onMove(parentOf(path)); };
  const newKey = useRef<() => void>(() => undefined);
  newKey.current = () => { if (canChange && listed) setDialog({ kind: 'mkdir', at: path }); };
  useFolderKeys(box, upKey, newKey);

  // Nothing can be dragged on a touch screen: beside the places list a folder says nothing of it there, an empty one what works.
  // Of two panes there the page says it once, under both (DragLine); an empty one still speaks of itself.
  const drags = !(framed && noDrag);
  const guides = listed && canChange && hostEnv().browserPage === true && drags;
  const dropHint = !guides || (framed && !other.hidden) ? undefined : t(other.hidden ? 'drop.guide' : 'drop.panes');
  const emptyHint = !drags && canChange ? tf('empty.touch') : guides && framed ? t('drop.guide') : dropHint;
  // An empty folder beside the places list is one to put something in: Upload first, the way out of it as text after it.
  const out = newHome ? <TextButton onPress={() => onMove('/')}>{t('action.top')}</TextButton> : up;
  const emptyWay = framed && canChange && hidden === 0 ? { action: <UploadButton compact={false} isDisabled={false} onFiles={(fs) => upload(fs)} />, secondary: out } : { action: newHome ? toTop : up };
  // The one search field looks in this folder; what lies deeper is one press on, with the same words.
  const asked = framed ? view.q.trim() : '';
  const deeper = asked && listed && folder.data!.entries.some((e) => e.dir)
    ? <TextButton literal onPress={() => read.findBelow(asked)}>{tf('search.below', { words: asked })}</TextButton>
    : undefined;
  const isEmptyFolder = listed && (sorted?.length ?? 0) === 0;
  // When both drawn panes show a folder of the same computer, each held change shows only in the pane of its source
  // folder (else pane A), and the upload, extract and link-download bands only in pane A. A pane drawn alone (one pane,
  // or one side at a time on a phone) shows them all.
  const sameComputerTwoPanes = !turns && !!other.folder && other.computer?.id === computer.id;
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

  const unavailable: { icon: IconName; title: string; body?: string; action?: ReactNode } | null =
    state === 'stopped' ? { icon: 'computer', title: t(isPaused(computer) ? 'st.paused' : 'st.stopped', { name: computer.name }), ...(framed ? { body: tf('off.uploads', { name: computer.name }) } : {}), action: framed ? <Suspense fallback={null}><WakeUp key={computer.id} id={computer.id} name={computer.name} paused={isPaused(computer)} /></Suspense> : <ComputersLink computer={computer} /> }
    : starting ? { icon: 'hourglass', title: t('st.starting', { name: computer.name }) }
    : state === 'attention' ? { icon: 'warn', title: t('st.attention', { name: computer.name }), action: <ComputersLink computer={computer} /> }
    : !address ? { icon: 'warn', title: t('st.noAddress'), action: <ComputersLink computer={computer} /> }
    : blocked ? { icon: 'warn', title: t(`blocked.${blocked}`), action: up }
    : null;

  let content;
  if (unavailable) content = (
    <EmptyState
      size="sm" place="frame" icon={unavailable.icon} waiting={starting} title={unavailable.title} body={unavailable.body} action={unavailable.action}
      // Paused is not off, so it keeps its icon.
      picture={starting ? <Drawing art={artComputerStarting} /> : state === 'stopped' && !isPaused(computer) ? <Drawing art={artComputerOff} /> : undefined}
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
    // The way out for a row that can't be opened here, as a button in it: it stands in the place of the item that is off.
    const oddWay = (e: Entry): RowAction | null => {
      const way = framed ? oddOf(path, e)?.way : null;
      if (way === 'rename' && terminalHere) return { id: 'rename', label: tf('odd.rename'), short: t('action.rename'), icon: 'terminal', inline: true, opens: true, onAction: terminalHere };
      const url = way === 'outside' && running && address ? outsideUrl(computer, joinPath(path, e.name)) : '';
      return url ? { id: 'open', label: tf('odd.outside'), short: t('action.open'), icon: 'external', inline: true, onAction: () => { openOutside(url); } } : null;
    };
    /** No other side to put something on: one pane, or a second one without a computer. */
    const noOther = sideBlock(computer.id, path, side) === 'noOther';
    const actions = (e: Entry): readonly RowActionEntry[] => {
      const child = joinPath(path, e.name);
      const why = e.dir ? blockedPath(child) : null;
      // In one pane the other side is not shown: Copy and Move stay in the menu, off, saying how to show it. Beside the places
      // list they ask for the folder instead.
      const transferItems: readonly RowActionEntry[] = (['copy', 'move'] as const).map((how) => {
        // A folder copy walks the folder in its dialog first: the row offers it like a file's.
        const may = how === 'copy' ? copyable(e) : changeable(e);
        const block = !may ? null : transferBlock({ computer: computer.id, path: child, dir: e.dir }, side);
        if (framed && noOther) return { id: how, label: tf(`to.${how}`), icon: how === 'copy' ? ('copy' as const) : ('arrow-right' as const), opens: true, isDisabled: !may, ...(may ? {} : { disabledReason: offWhy(e) }), onAction: () => setDialog({ kind: 'ask', how, items: [itemOf(e)], entry: e, at: path }) };
        const off = !may ? offWhy(e) : sideOff !== null ? sideOff : block === 'noOther' && other.hidden ? t('view.twoFirst') : block ? tt(`block.${block}`) : null;
        return { id: how, label: tt(`action.${how}`), icon: how === 'copy' ? ('copy' as const) : ('arrow-right' as const), isDisabled: off !== null, ...(off ? { disabledReason: off } : {}), onAction: () => setDialog({ kind: 'transfer', how, entry: e, dest: side.path ?? '/', at: path }) };
      });
      const out = oddWay(e);
      const items: readonly RowActionEntry[] = [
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
      return out ? [out, ...items.filter((x) => x === '-' || x.id !== out.id)] : items;
    };
    content = (
      <DataTable
        label={t('table.label', { name: computer.name })}
        columns={shownColumns}
        view={view}
        actions={actions}
        fill={false}
        // Picks are for Copy, Move and Delete: a session that cannot change files has nothing to do with one.
        selectable={canCopy}
        bulkActions={(rows) => {
          // Copy / Move several: the dialog says why the other side can't take them (sideBlock), and
          // judges each item (taken names, folders into themselves, places, system paths) before the press.
          const off = sideBlock(computer.id, path, side);
          const blocked = sideOff ?? (off === null ? null : off === 'noOther' && other.hidden ? t('view.twoFirst') : tt(`block.${off}`));
          // Why Copy, Move and Delete are off: the first selected row that can't change says it.
          const stuck = rows.find((e) => !changeable(e));
          // The reason leads with that row's name, so a pick of many says which one is in the way.
          const bulkReason = stuck ? { disabledReason: `${displayName(stuck.name)}: ${offWhy(stuck)}` } : {};
          const mayGo = { copy: rows.every(copyable), move: rows.every(changeable) };
          const items = rows.map(itemOf);
          const mayDelete = rows.every(deletable);
          const toOther = (how: 'copy' | 'move'): RowAction => ({
            id: how, label: noOther ? tf(`to.${how}`) : tt(how === 'copy' ? 'action.copySelected' : 'action.moveSelected'), icon: how === 'copy' ? 'copy' : 'arrow-right', opens: true,
            isDisabled: !mayGo[how], ...(mayGo[how] ? {} : bulkReason),
            onAction: () => setDialog(noOther ? { kind: 'ask', how, items, entry: null, at: path } : { kind: 'several', how, items, dest: side.path ?? '/', blocked }),
          });
          const toDelete: RowAction = { id: 'delete', label: t('action.deleteSelected'), icon: 'trash', tone: 'danger', opens: true, isDisabled: !mayDelete, ...(mayDelete ? {} : stuck ? bulkReason : { disabledReason: t('delete.needsShares') }), onAction: () => setDialog({ kind: 'delete', items }) };
          return framed ? <PickedActs copy={toOther('copy')} move={toOther('move')} remove={toDelete} tight={isPhone || stacked} /> : (
            <>
              {(['copy', 'move'] as const).map((how) => (
                <Button key={how} size="sm" icon={how === 'copy' ? 'copy' : 'arrow-right'} isDisabled={!mayGo[how]} {...(mayGo[how] ? {} : bulkReason)} onPress={() => setDialog({ kind: 'several', how, items: rows.map(itemOf), dest: side.path ?? '/', blocked })}>{tt(how === 'copy' ? 'action.copySelected' : 'action.moveSelected')}</Button>
              ))}
              <Button size="sm" tone="danger" icon="trash" isDisabled={!rows.every(deletable)} {...(stuck ? bulkReason : canSeeShares ? {} : { disabledReason: t('delete.needsShares') })} onPress={() => setDialog({ kind: 'delete', items: rows.map(itemOf) })}>{t('action.deleteSelected')}</Button>
            </>
          );
        }}
        onRowAction={(e) => { if (!e.dir) read.onFile(e); else if (!blockedPath(joinPath(path, e.name))) onMove(joinPath(path, e.name)); }}
        onRefresh={() => void folder.refetch()}
        noMatch={t('noMatch')}
        {...(framed ? { groupBy: (e: Entry) => (oddOf(path, e) ? 'odd' : undefined), groups: [{ id: 'odd', level: 2 as const, label: tf('odd.title'), count: view.matchedRows.filter((e) => oddOf(path, e)).length }], groupHeader: 'plain' as const, search: tf('search.here'), toolbarNote: deeper } : {})}
        countLabel={(n) => (hidden > 0 ? t('countHidden', { items: t('count', { count: n }), hidden: formatNumber(hidden) }) : t('count', { count: n }))}
        storageKey={`files-${pane}`}
        toolbarSize="32"
        presentation={icons ? 'icons' : 'auto'}
        presentChoice={{ value: show, onChange: setShow, items: showItems }}
        empty={<EmptyState size="sm" icon="files" picture={hidden === 0 ? <Drawing art={artFolder} /> : undefined} title={t(newHome ? 'empty.home' : hidden > 0 ? 'empty.hidden' : 'empty.title')} body={newHome ? t(canChange ? 'empty.homeStart' : 'empty.homeRead') : hidden > 0 ? t('hidden', { count: hidden }) : emptyHint} {...emptyWay} />}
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
        {bar ? <ToolbarScope size="32">{bar}</ToolbarScope> : null}
        {inHead && headSlot ? portal(acts, headSlot) : null}
        <HeldBand c={computer} only={ownsHeld} showUploads={!sameComputerTwoPanes || pane === 'a'} onRest={(id) => setDialog({ kind: 'rest', id })} />
        {(!sameComputerTwoPanes || pane === 'a') && <LinkBand key={`link:${computer.id}`} c={computer} />}
        {running && listed && chosen?.why && <HomeNote computer={computer} folder={path} why={chosen.why} onOpen={onMove} />}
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
      {dialog?.kind === 'upload' && <UploadDialog c={computer} folder={dialog.folder} files={dialog.files} folders={dialog.folders} {...(dialog.folder !== path ? { onOpenFolder: () => onMove(dialog.folder) } : {})} onClose={() => setDialog(null)} />}
      {dialog?.kind === 'ask' && <FolderAsk how={dialog.how} c={computer} folder={dialog.at} items={dialog.items} onPick={(dest) => setDialog(dialog.entry ? { kind: 'transfer', how: dialog.how, entry: dialog.entry, dest, at: dialog.at } : { kind: 'several', how: dialog.how, items: dialog.items, dest, blocked: null })} onClose={() => setDialog(null)} />}
      {dialog?.kind === 'transfer' && <TransferDialog kind={dialog.how} c={computer} folder={dialog.from ?? dialog.at} entry={dialog.entry} destFolder={dialog.dest} onClose={() => setDialog(null)} />}
      {read.overlay}
      </DropArea>
    </div>
  );
}
