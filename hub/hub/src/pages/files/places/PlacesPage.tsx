// The Files page with its places beside the browser (every /files address). One list holds everything that holds files (PlacesList.tsx); what is
// open stands beside it: a folder with all its functions (the page's own panes, view.tsx FilesBody), the quiet page of one
// place (PlacePage.tsx), Add a place (AddPage.tsx), the folders shared between the person's computers, Transfers, or Use from your
// PC. Where the two do not fit side by side (a phone), they take turns: the folder the person was in last first, with the way to
// the list in its header. The address says which: `place=` for the pages (the list's own is `place=list`), `tab=` for the two
// tabs, else the folder of the first pane.
//   What needs the person is loud, and what is well is not said: files that wait or did not get through stand in one line over the
// list (on whichever computer that runs: watch.tsx asks the others in the background), in the place's own line and over its folder,
// a disk nearly full over every folder of its computer. What could not be checked stands under Transfers.
import {
  ActionMenu, AgentHint, AnatomySection, AreaList, Band, Button, ComputerLink, ContentRegion, Drawing, EmptyState, Faq, Icon, IconButton, LinkButton, Meter,PaneSeparator, RailFoot, RailFrame, RailPane, Stack, TextButton,
  artComputerOff, formatBinaryBytes, openOutside, useGo, useIsPhone, useLiveLocation, usePaneWidth, useSearch, useSearchParam, useStringParts, useStrings, useWindow, type PaneRange, type RowActionEntry,
} from '@kit';
import { artComputerPaused } from '@kit/drawings/art/computerPaused';
import { Area, Rows, ThingRow } from '@kit/look';
import { NamedMenu } from '@kit/overlays/NameMenu';
import { rememberedComputerId, useAgentScopeFacts, useCan, useCurrentComputer } from '@core';
import { Suspense, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, useContext, type ComponentType, type ReactNode } from 'react';
import { WakeUp } from '../../computers/links';
import { isPaused, stateOf, type FilesComputer } from '../data';
import { links } from '../hrefs';
import { waysFrom } from '../homeFolder';
import { lastFolder } from '../lastFolder';
import { displayName, keepWindow, paneNamed, panesOf } from '../logic';
import { StorageMark } from '../../../kit/data/StorageMark';
import pcStrings from '../pc/pc.strings.en.json';
import { useBrowse, useOutsideUrl } from '../reach/reach';
import reachStrings from '../reach/strings.en.json';
import { useShares } from '../shares/data';
import { SHARE_PARAM } from '../shares/entry';
import { sharesUiOn } from '../shares/flag';
import { SharesSection } from '../shares/SharesSection';
import shareStrings from '../shares/strings.en.json';
import { choiceOf } from '../storage/providers';
import { useDisk } from '../storage/data';
import type { Backend, Mount } from '../storage/logic';
import { AddStorage, type Opened } from '../storage/AddStorage';
import { backendName, MountDrawer } from '../storage/StorageTab';
import storageStrings from '../storage/strings.en.json';
import filesStrings from '../strings.en.json';
import transfersStrings from '../transfers/transfers.strings.en.json';
import { AroundTransfers } from '../transfers/waits';
import { panesMode, usePanesChoice } from '../viewmode';
import { useLiveSearch } from '../opening';
import { AreaSlot } from '@kit/layouts/AreaList';
import { useShellData } from '../../../shell/context';
import { Desk } from './Desk';
import deskStrings from './desk.strings.en.json';
import { FilesPage, type FilesHead } from './Head';
import { AddPage, ChooseConnection, MOST_USED, ServiceButton } from './AddPage';
import frameStrings from './frame.strings.en.json';
import { useActivePane } from './jumps';
import { linkFaq } from './linkFaq';
import { FolderMenu, FolderShares, HeadMainSlot, HeadSlot, InFrame, PlaceRoots, PreviewSlot, readOnlyIn, rootOf, WriteGuard, type FilesFrame, type FrameParts, type MenuAt, type PageItems, type Write, type WriteCode } from './frame';
import { RAIL, STRIP, useListFold, type ListFold } from './listFold';
import { PlacePage, StorageNotices, WaitingFiles } from './PlacePage';
import { LIST, WAITING, diskNearlyFull, homeHref, listHref, pageHref, placeHref, searchAt, standingOf, startAt, tabHref, unsent, type Place } from './places.pure';
import { PlacesList, UploadsLine } from './PlacesList';
import { useRegionSize } from './region.web';
import { uploadWords, usePlaces, type PlacesRead } from './usePlaces';
import { AskInTurn, Unchecked, useTold } from './watch';
import { useStorageWork } from './work';
import strings from './strings.en.json';
import s from './places.module.css';
import scroll from './placesScroll.module.css';

/** The least a folder needs beside the list. */
const PAGE_MIN = 520;
/** From here a folder has the second area beside it (Desk.tsx): its panel, or the file that is open. */
const SIDE_MIN = 780;

/** `page`: the Files page itself (view.tsx FilesBody), which this one draws around: handed in, so neither file imports the other. */
export function PlacesPage({ page: Page }: { page: ComponentType<{ frame?: FilesFrame }> }) {
  const [remembered] = usePanesChoice();
  const fold = useListFold(panesMode(useSearch(), remembered));
  const [hosted, setHosted] = useState(false);
  const frame = useMemo((): FilesFrame => ({ taken: hosted ? 0 : fold.folded ? STRIP : RAIL.def, render: (parts) => <Framed parts={parts} fold={fold} onHosted={setHosted} /> }), [fold, hosted]);
  return <InFrame value><Page frame={frame} /></InFrame>;
}

/** The list needs a computer: the first pane's, else the one the person was on (the top bar's, or the one remembered), else, where
 *  there is none, one that runs. While the list of computers may still name theirs no other one is put in its place, and where the
 *  rest of that list can't be read the person picks. Until there is a computer, the page has the Files page's own words for it (reading, no
 *  computers, pick one). */
function Framed({ parts, fold, onHosted }: { parts: FrameParts; fold: ListFold; onHosted: (value: boolean) => void }) {
  const t = useStrings(filesStrings);
  const td = useStrings(deskStrings);
  const tt = useStrings(transfersStrings);
  const tp = useStrings(pcStrings);
  const isPhone = useIsPhone();
  const search = useSearch();
  const current = useCurrentComputer();
  const list = parts.computers;
  const rows = list.rows ?? [];
  const { a, b } = panesOf(search);
  const theirs = current?.container.id ?? rememberedComputerId();
  const own = theirs ? rows.find((x) => x.id === theirs) : undefined;
  const whole = list.complete || list.unproven || list.ended === true;
  // The list of places starts with this computer, whichever one is open, so opening another one moves nothing in it.
  const first = own ?? (theirs && !whole ? undefined : rows.find((x) => x.status === 'running') ?? rows[0]);
  const named = !!(a.handle || a.id);
  const c = named ? paneNamed(list, a) : first;
  const second = parts.mode === 'two' && (b.handle || b.id) ? paneNamed(list, b) : undefined;
  // The first pane writes the top bar's computer into the address itself (Pane); where the top bar holds none, the one opened here.
  const go = useGo();
  const liveSearch = useLiveSearch();
  const begin = !named && !current && !parts.loading && parts.mode !== 'two' ? first : undefined;
  useEffect(() => {
    const now = begin ? liveSearch() : null;
    if (begin && now && !now.a && !now.tab && !now.place) go(keepWindow(now, homeHref(now, begin)), { replace: true });
  }, [begin, go, liveSearch]);
  const waits = !parts.loading && !named && !first && !search.tab && !list.failed && !list.capped && rows.length > 0;
  // On a phone the list of places and the panes are reached from the header's menu alone, also where the address names a computer that isn't there.
  const { setPanes } = parts;
  const two = parts.mode === 'two';
  const ways: RowActionEntry[] = !isPhone || parts.loading || waits ? [] : [
    ...(first ? [{ id: 'allPlaces', label: td('allPlaces'), icon: 'files' as const, onAction: () => go(listHref(searchAt(search, '', first))) }] : []),
    ...(setPanes ? [{ id: 'panes', label: t(two ? 'view.one' : 'view.two'), icon: two ? 'pane-single' as const : 'pane-split' as const, onAction: () => setPanes(two ? 'one' : 'two') }] : []),
  ];
  // Transfers and Use from your PC are no folder of a computer: they keep their name where the address names one that isn't listed.
  const tab = search.place ? undefined : search.tab;
  const head = tab === 'transfers' ? { title: tt('tab.transfers'), sign: 'signal' as const } : tab === 'pc' ? { title: tp('tab.pc'), sign: 'laptop' as const } : { title: t('title') };
  if (parts.loading || !c) return <FilesPage header={{ ...head, ...(ways.length > 0 ? { menu: <ActionMenu label={t('action.more')} items={ways} /> } : {}) }}>{parts.notices}{waits ? <AnatomySection id="files-reading" title={t('title')} headless state={{ kind: 'loading', rows: 8 }} /> : parts.body}</FilesPage>;
  return <Placed c={c} anchor={first ?? c} second={second} parts={parts} fold={fold} onHosted={onHosted} />;
}

/** The computers opened in this visit, in the order the realm lists them: each keeps its places in the list. */
function useOpened(rows: readonly FilesComputer[], c: FilesComputer, second: string | undefined): readonly FilesComputer[] {
  const [been, setBeen] = useState<readonly string[]>([]);
  const now = [c.id, ...(second ? [second] : [])].filter((id) => !been.includes(id));
  const add = now.join(' ');
  useEffect(() => { if (add) setBeen((was) => [...was, ...add.split(' ').filter((id) => !was.includes(id))]); }, [add]);
  const all = rows.some((x) => x.id === c.id) ? rows : [...rows, c];
  return all.filter((x) => been.includes(x.id) || now.includes(x.id));
}

/** What few people need, and few times: the folder as a page of its own (`url`, '' where it has no address), and what an agent can do
 *  here. A folder has it in its own menu, beside its other items; a page without a folder in its header. */
function useRareItems(): (url: string, onAgent: () => void) => RowActionEntry[] {
  const t = useStrings(strings);
  return useCallback((url, onAgent) => [
    ...(url ? [{ id: 'outside', label: t('outside'), icon: 'external' as const, external: true, description: t('outside.help'), onAction: () => { openOutside(url); } }] : []),
    { id: 'agent', label: t('agent'), icon: 'agent' as const, opens: true, onAction: onAgent },
  ], [t]);
}

/** An address whose place is not in the list. It is gone only where the list that would hold it was read whole; else the page says
 *  what keeps the list from being read, with the way on. A shared folder is in the list of shares, everything else in the storage. */
function NoPlace({ c, of, read, onHome }: { c: FilesComputer; of: string; read: PlacesRead; onHome: () => void }) {
  const t = useStrings(strings);
  const tf = useStrings(filesStrings);
  const ts = useStrings(storageStrings);
  const isShare = of.startsWith('s:') && sharesUiOn();
  // The same read as the list's own (usePlaces.ts): nothing more is asked for.
  const shares = useShares('received', 'this', isShare ? c.id : '', false);
  const { backends, mounts } = read;
  if (!isShare && !read.live) {
    const state = stateOf(c);
    const paused = isPaused(c);
    return state === 'stopped'
      ? <EmptyState size="sm" icon="computer" title={tf(paused ? 'st.paused' : 'st.stopped', { name: c.name })} picture={<Drawing art={paused ? artComputerPaused : artComputerOff} />} action={<Suspense fallback={null}><WakeUp key={c.id} id={c.id} name={c.name} paused={paused} /></Suspense>} />
      : <AnatomySection id="place-asleep" title={t('about')} headless state={{ kind: 'notHere', icon: state === 'starting' ? 'hourglass' : 'warn', title: state === 'running' ? tf('st.noAddress') : tf(state === 'starting' ? 'st.starting' : 'st.attention', { name: c.name }) }} />;
  }
  const lists = isShare ? [shares] : [backends, mounts];
  const busy = lists.some((q) => q.isFetching);
  const retry = isShare ? () => void shares.refetch() : read.retry;
  const failed = lists.find((q) => q.isError);
  const whole = isShare ? shares.data?.dropped === 0 : !!backends.data?.complete && !!mounts.data?.complete;
  if (failed) return <AnatomySection id="place-unread" title={t('about')} headless state={{ kind: 'failed', error: failed.error, onRetry: retry, busy }} />;
  if (lists.some((q) => q.data === undefined)) return <AnatomySection id="place-reading" title={t('about')} state={{ kind: 'loading', rows: 3 }} />;
  if (!whole) return <AnatomySection id="place-unread" title={t('about')} headless state={{ kind: 'unknown', text: ts('why.unread'), onRecheck: retry, busy }} />;
  return <AnatomySection id="place-gone" title={t('about')} headless state={{ kind: 'notHere', icon: 'not-found', title: t('gone'), body: t('gone.body'), action: { id: 'home', label: t('home'), onPress: onHome } }} />;
}

/** One folder is open on the computer the top bar names. A choice there opens that computer's folder here; a computer opened here (a
 *  link, the list of places) is the one the top bar names then. Two folders may be on two computers, and have pickers of their own. */
function useTopBar(c: FilesComputer, parts: FrameParts) {
  const go = useGo();
  const live = useLiveSearch();
  const { computerId, setComputer } = useShellData();
  const was = useRef({ top: computerId, here: '' });
  useEffect(() => {
    const before = was.current;
    was.current = { top: computerId, here: c.id };
    if (parts.mode === 'two' || computerId === c.id) return;
    const chosen = before.here === c.id && before.top !== computerId ? parts.computers.rows?.find((x) => x.id === computerId) : undefined;
    const now = live();
    if (chosen && now) go(homeHref(now, chosen));
    else if (before.here !== c.id) setComputer?.(c.id);
  }, [c.id, computerId, parts.mode, parts.computers.rows, setComputer, go, live]);
}

/** `anchor`: the computer the list starts with; `second`: the one the other pane shows. */
function Placed({ c, anchor, second, parts, fold, onHosted }: { c: FilesComputer; anchor: FilesComputer; second: FilesComputer | undefined; parts: FrameParts; fold: ListFold; onHosted: (value: boolean) => void }) {
  const t = useStrings(strings);
  const tf = useStrings(filesStrings);
  const tb = useStrings(frameStrings);
  const ts = useStrings(storageStrings);
  const tr = useStrings(reachStrings);
  const tt = useStrings(transfersStrings);
  const tp = useStrings(pcStrings);
  const inWords = useStringParts(strings);
  const th = useStrings(shareStrings);
  const go = useGo();
  const search = useSearch();
  const browse = useBrowse();
  const outsideUrl = useOutsideUrl();
  const canWrite = useCan('account');
  useTopBar(c, parts);
  const read = usePlaces(c, parts.computers);
  // The other pane's computer has places of its own: its folder bar starts at one too, and which folder there may only be read is known.
  const beside = second && second.id !== c.id ? second : null;
  const other = usePlaces(beside ?? c, parts.computers, beside ? 'all' : 'nothing');
  const roots = useMemo(() => (beside ? [...read.roots, ...other.roots] : read.roots), [beside, read.roots, other.roots]);
  const opened = useOpened(parts.computers.rows ?? [c], c, second?.id);
  const work = useStorageWork(c, read, canWrite, [c.id, search.place ?? '', search.tab ?? ''].join(' '));
  const [share] = useSearchParam(SHARE_PARAM);
  // The service whose form is open, and whether the invitation to connect one was put away (for this visit).
  const [win, setWin] = useSearchParam('win');
  const service = win?.startsWith('files-connect-') ? win.slice('files-connect-'.length) : '';
  const [adding, setAdding] = useState<string | null>(null);
  const [mountOpen, setMountOpen] = useWindow('files-open-folder');
  const [away, setAway] = useState(false);
  // The service a person is naming a folder for.
  const [naming, setNaming] = useState<Backend | null>(null);
  // The computer a service was connected on that did not say which connection it made: the person says it (AddPage.tsx).
  const [choosing, setChoosing] = useState<string | null>(null);
  const where = useLiveLocation();

  const isPhone = useIsPhone();
  const span = useRef<HTMLDivElement>(null);
  const frame = useRef<HTMLDivElement>(null);
  const { width, room, height } = useRegionSize(span, frame);
  const tight = width !== undefined && width < (fold.folded ? STRIP : RAIL.min) + PAGE_MIN;
  // The menu lists the places itself: the frame keeps this list out of the document then (shell/AreaFrame.tsx), and the page
  // says what the menu does not: uploads that wait or failed, and how full the disk is.
  const areaSlot = useContext(AreaSlot);
  const inMenu = !!areaSlot && !areaSlot.isConnected;
  const noRail = isPhone || (tight && !inMenu);
  // When the shell hosts AreaList, its column is already outside the measured page.
  // Leave the local rail mounted so moving the list never replaces an open folder or form.
  const [listNode, setListNode] = useState<HTMLDivElement | null>(null);
  const [hosted, setHosted] = useState(false);
  useLayoutEffect(() => {
    const outside = !!listNode && !!frame.current && !frame.current.contains(listNode);
    setHosted(outside);
    onHosted(outside);
  }, [listNode, onHosted]);
  const folded = fold.folded && !noRail && !hosted;
  // A single folder lends the page header its actions.
  const [headSlot, setHeadSlot] = useState<HTMLElement | null>(null);
  const [mainSlot, setMainSlot] = useState<HTMLElement | null>(null);
  const [preview, showPreview] = useState(false);
  const [wide, setWide] = useState(false);
  const [slot, setSlot] = useState<HTMLElement | null>(null);
  const closePreview = useRef<(() => void) | null>(null);
  const [railW, setRailW] = usePaneWidth('files', 'places', RAIL);
  const range: PaneRange = { ...RAIL, max: room === undefined ? RAIL.max : Math.max(RAIL.min, Math.min(RAIL.max, room - PAGE_MIN)) };

  const railWidth = folded ? STRIP : Math.min(railW || RAIL.def, range.max);
  const besideFolder = !noRail && parts.mode === 'one' && width !== undefined && width - (hosted ? 0 : railWidth) >= SIDE_MIN;

  // What is open: a page about places, one of the two tabs, or a folder, which belongs to the innermost place that holds it.
  const { a, b } = panesOf(search);
  const activePane = useActivePane();
  const tab = search.tab === 'transfers' || search.tab === 'pc' ? search.tab : undefined;
  // The list has an address of its own, and the page to itself, only where it is not beside what is open (a phone).
  const listAlone = noRail && search.place === LIST;
  // An address of the Storage tab: the folder to share, else the first storage there is, else the page that adds one.
  const page = search.place === LIST ? undefined : search.place ?? (search.tab === 'storage' ? (share !== undefined ? 'shared' : read.here.find((p) => p.kind === 'storage')?.key ?? 'add') : undefined);
  // A form belongs to where it was opened: gone from there (Back, a link), it is closed. Its own guard has asked about typed words.
  // An address that named no folder yet and now has the one it was looking for is still the same spot: the person went nowhere.
  const spot = { page: JSON.stringify([c.id, search.place, search.tab]), folder: JSON.stringify([a.home, a.path]), looking: !!a.home || !(a.handle || a.id) };
  const [formAt, setFormAt] = useState(spot);
  if (formAt.page !== spot.page || formAt.folder !== spot.folder || formAt.looking !== spot.looking) {
    const found = !!a.home || (a.path !== null && [lastFolder(c.id, 'a'), ...waysFrom(read.here.find((p) => p.kind === 'home')?.path ?? null)].includes(a.path));
    setFormAt(spot);
    if (formAt.page !== spot.page || !formAt.looking || !found) {
      setAdding(null);
      setNaming(null);
    }
  }
  // While a folder is still looked for, the place it is expected in.
  const folderAt = a.home === true ? lastFolder(c.id, 'a') : a.home ? null : a.path;
  const folderKey = folderAt !== null ? rootOf(read.roots, c.id, folderAt)?.key : a.home ? 'home' : undefined;
  const currentKey = page ?? (tab || listAlone ? undefined : folderKey);
  // A service's own address (`b:`) stays good once it is open as a folder: it is that folder's place then.
  const place = read.here.find((p) => p.key === currentKey) ?? read.here.find((p) => p.backend && `b:${p.backend.id}` === currentKey);

  // Something is always open, on a phone too: an address that names no computer gets the top bar's one from the pane itself (view.tsx),
  // where the person was last, else its home folder.

  const goTo = (key: string) => go(pageHref(search, key));
  // Resolve the storage shortcut to the actual place before a question can
  // address it. List order can change while a window is open.
  useEffect(() => {
    if (search.tab === 'storage' && !search.place && !search.win && page && page !== 'shared' && read.storage === 'ready') {
      go(pageHref(search, page), { replace: true, keepScroll: true });
    }
  }, [search, page, read.storage, go]);
  const addOff = !canWrite ? ts('noWrite') : !read.live ? ts('notRunning') : work.ready ? undefined : ts(work.stalled ? 'why.unread' : 'why.reading');
  // The address carries a public service choice only. Restore a named folder from
  // the selected connection, never from a label or a position in the list.
  const connectOpen = win === 'storage' || win === 'files-connect' || (!!service && !!choiceOf(service));
  const restored = useRef<string | undefined>(undefined);
  useEffect(() => {
    if (restored.current === win) return;
    if (connectOpen && !addOff) {
      setAdding(service);
    } else if (mountOpen && place?.backend && (search.place === place.key || search.place === `b:${place.backend.id}`) && work.ready && canWrite && !work.locked) {
      setNaming(place.backend);
    } else if (connectOpen || mountOpen) return;
    restored.current = win;
  }, [win, connectOpen, service, addOff, mountOpen, search.place, place, work.ready, work.locked, canWrite]);
  const addService = (choice: string) => {
    work.startAdding();
    setChoosing(null);
    setAdding(choice);
    setWin(choice ? `files-connect-${choice}` : 'storage');
  };
  const closeForm = () => {
    setAdding(null);
    setNaming(null);
    if (win && new URLSearchParams(where().searchStr).get('win') === win) setWin(undefined, { replace: true, gone: true });
  };
  // Opening a folder can take a minute: a person who has gone elsewhere meanwhile is left where they are (the list shows it).
  const at = () => {
    const l = where();
    const query = new URLSearchParams(l.searchStr);
    if (query.get('win') === win) query.delete('win');
    return l.pathname + '?' + query.toString();
  };
  /** Goes to the folder a service was opened as; to its page while it still opens, or when it did not work. */
  const goToFolder = (from: string, b: string, m: Mount | null) => {
    if (at() !== from) return;
    if (m && m.status === 'active') browse(c, m.path);
    else go(pageHref(search, m ? `m:${m.id}` : `b:${b}`));
  };
  const openService = async (b: Backend, from = at()) => goToFolder(from, b.id, await work.open(b));
  /** A connect went through: its own connection is opened as a folder, or shown where it is open already. One whose answer does not
   *  name it is never guessed from the list: the person chooses. */
  const connected = async (made: { id: string } | null, type: string, label: string): Promise<Opened> => {
    const from = at();
    const got = await work.added(made, type);
    if (!got) {
      setChoosing(c.id);
      if (at() === from && search.place !== 'add') goTo('add');
      return null;
    }
    const { b } = got;
    const show = (m: Mount) => ({ kind: 'open' as const, show: () => { closeForm(); goToFolder(from, b.id, m); } });
    if (got.m) return show(got.m);
    const go = async (): Promise<Opened> => {
      const m = await work.open(b, label);
      return m ? show(m) : { kind: 'half', again: go };
    };
    return go();
  };
  const named = async (sent: { backend: string; leaf: string }) => {
    const from = at();
    closeForm();
    goToFolder(from, sent.backend, await work.find(sent));
  };

  // The foot is the first computer's disk, as the list over it starts with that computer.
  const room1 = useDisk(anchor, stateOf(anchor) === 'running');
  const disk = room1 && room1 !== 'reading' && room1.total > 0 ? room1 : null;
  // As beside a folder (FolderPanel.tsx): what is free, never a bare number.
  const diskWords = disk ? t('disk.free', { free: formatBinaryBytes(Math.max(0, disk.total - disk.used)), total: formatBinaryBytes(disk.total) }) : '';
  const foot = disk ? <RailFoot icon="server" title={t('disk', { name: anchor.name })} note={diskWords}><Meter value={(disk.used / disk.total) * 100} label={diskWords} /></RailFoot> : undefined;
  // How the uploads of every computer that runs stand: the open one's and the list's own reads say it, the others are asked in turn.
  const { told, tell, tellRound } = useTold();
  useEffect(() => tell(read.asked), [tell, read.asked]);
  useEffect(() => { if (beside) tell(other.asked); }, [tell, beside, other.asked]);
  const everyone = parts.computers.rows?.some((x) => x.id === c.id) ? parts.computers.rows : [...(parts.computers.rows ?? []), c];
  // Asked right before a change is sent, so a dialog that was opened while a computer ran, or before its shares were known, sends
  // nothing that would be refused: it answers for now, not for when the dialog was drawn.
  const standsNow = useRef({ everyone, roots });
  useEffect(() => { standsNow.current = { everyone, roots }; });
  const mayWrite = useCallback((w: Write): WriteCode | null => {
    const now = standsNow.current;
    const at = now.everyone.find((x) => x.id === w.computer);
    if (at && stateOf(at) !== 'running') return 'NOT_RUNNING';
    if (w.path !== undefined && readOnlyIn(now.roots, w.computer, w.path)) return 'FOLDER_READ_ONLY';
    return w.dest !== undefined && readOnlyIn(now.roots, w.computer, w.dest) ? 'SIDE_READ_ONLY' : null;
  }, []);
  const awake = everyone.filter((x) => stateOf(x) === 'running');
  const standing = standingOf([...awake].sort((x, y) => Number(y.id === anchor.id) - Number(x.id === anchor.id)).flatMap((x) => told.get(x.id) ?? []));
  // The list reads the computers opened in this visit itself, where it is shown.
  const reads = [c.id, ...(beside ? [beside.id] : []), ...(noRail && !listAlone ? [] : [anchor.id, ...opened.map((x) => x.id)])];
  // The area beside the folder says how full this disk is.
  const sidedNow = besideFolder && !tab && !page && !listAlone;
  // The folder, or the page of its storage, says beside the list why the computer could not be read.
  const noticed = !tab && !listAlone && (!page || page === 'add' || (page.startsWith('b:') && !place));
  const diskLine = inMenu && !sidedNow && disk ? `${t('disk', { name: anchor.name })}: ${diskWords}` : '';
  const list = (
    <AreaList title={t('list')}>
      <div ref={setListNode}>
        <PlacesList anchor={anchor} opened={opened} computers={parts.computers} c={c} read={read} current={place?.key ?? currentKey} folded={folded} hosted={hosted} told={told} standing={standing} tell={tell} noticed={noticed} {...(noRail || hosted ? {} : { onFold: fold.toggle })} />
        {(hosted && !(sidedNow && anchor.id === c.id)) || noRail ? foot : null}
      </div>
    </AreaList>
  );

  // The drawer names the computer whose menu it was opened from: in two panes that may be the second one's.
  // Share a folder, whose window belongs to the list of shares (shares/SharesSection.tsx).
  const [, setSharing] = useWindow('files-share');
  const [agentOpen, setAgentOpen] = useWindow('files-agent');
  const [secondAgent, setSecondAgent] = useWindow('files-agent-b');
  const agentFacts = useAgentScopeFacts(secondAgent ? second?.id ?? null : null);
  const askAgent = useCallback((id: string) => {
    if (id === c.id) setAgentOpen(true);
    else if (id === second?.id) setSecondAgent(true);
  }, [c.id, second?.id, setAgentOpen, setSecondAgent]);
  const td = useStrings(deskStrings);
  const rare = useRareItems();
  // On a phone the arrow before the title is the Hub's own way back; the way to the list of places is the menu's first line.
  const toList: RowActionEntry[] = isPhone && !listAlone ? [{ id: 'allPlaces', label: td('allPlaces'), icon: 'files', onAction: () => go(listHref(search)) }] : [];
  // `byName`: a place's own name opens it too (NamedMenu); Transfers and the like are no thing, so their title is plain.
  const menuOf = (name: string, path: string | null, byName = false): ReactNode => {
    const Menu = byName ? NamedMenu : ActionMenu;
    return <Menu label={t('more', { name })} about={{ name, sign: 'folder' }} items={[...toList, ...rare(path !== null && read.live ? outsideUrl(c, path) : '', () => askAgent(c.id))]} />;
  };
  // Where the list is not beside the page (a phone), its line about files that wait or did not get through stands over every page, so
  // nobody has to go back to the list to hear of it. Not on the page it leads to, and not over the one folder it is about: that
  // folder says it itself (folderScreen), or the page's own lines do (a folder this tab was sending to). So it is said once.
  const about = standing.about;
  // The way to what waits, for each computer: only where something waits or is on its way, or where an open one could not be read (its
  // page reads again). With nothing waiting, Transfers has one empty state and no second one. The page itself is always there.
  const waitingRows = everyone.filter((x) => stateOf(x) === 'running').flatMap((x) => {
    const said = told.get(x.id);
    const stand = said?.state === 'ready' ? standingOf([said]) : null;
    const waits = stand !== null && (unsent(stand) > 0 || stand.moving > 0 || stand.busy);
    const mute = (x.id === c.id || x.id === second?.id) && (stand ? stand.told === 'no' : said?.state === 'failed');
    if (!waits && !mute) return [];
    return [{
      c: x, waits, lost: waits && stand.failed > 0, says: waits ? uploadWords(t, stand) : t('up.askAgain'),
      href: pageHref(searchAt(search, c.id, x), WAITING),
    }];
  });
  const inPlace =about?.computer === c.id && (page === WAITING || (standing.where.length === 1 && about.place !== null && about.place.key === place?.key));
  const saysItself = inPlace || (tab === 'transfers' && ((!!about?.place && about.place.kind !== 'storage') || waitingRows.some((x) => x.waits && x.c.id === about?.computer)));
  const uploads = (noRail || inMenu) && !listAlone && unsent(standing) > 0 && !saysItself
    ? <div data-uploads=""><UploadsLine standing={standing} about={everyone.find((x) => x.id === about?.computer) ?? c} folded={false} arrow="always" open={c.id} /></div>
    : null;
  const screen = (header: FilesHead, body: ReactNode, bare = false) => ({
    header: { menu:menuOf(header.title, null), ...(diskLine ? { context: diskLine } : {}), ...header },
    body: (
      <Stack gap={3}>
        {parts.notices}
        {uploads}
        {bare ? body : <div className={s.sheet} data-apart={!listAlone || undefined}>{body}</div>}
      </Stack>
    ),
  });
  const nearlyFull = diskNearlyFull(read.disk) ? (
    <Band tone="warn" size="table" /* noDetails: a reading of the disk, no rejection */>
      {t('disk.full', { name: c.name, used: formatBinaryBytes(read.disk.used), total: formatBinaryBytes(read.disk.total) })}
    </Band>
  ) : null;

  // Asked when a close or a removal has been answered: only a person still on that place's page is led on from it.
  const stillHere = () => { const l = where(); return l.pathname === links.list && new URLSearchParams(l.searchStr).get('place') === (search.place ?? null); };
  const placeScreen = (p: Place) => {
    const closed = p.kind === 'storage' && !p.mount && p.backend;
    const openOff = !canWrite ? ts('noWrite') : !read.live ? ts('notRunning') : !work.ready ? ts(work.stalled ? 'why.unread' : 'why.reading') : work.locked && !work.mount.busy ? ts('why.busy') : undefined;
    return screen(
      {
        title: p.name,
        ...(p.kind === 'storage' ? { sign: 'drive' as const } : {}),
        subtitle: closed ? t('open.lede') : p.who,
        menu: menuOf(p.name, p.why ? null : p.path, true),
        // Where its files can't be opened the page says why (PlacePage.tsx), and there is no button for them.
        ...(closed
          ? { primary: { label: work.mount.busy ? t('open.busy') : t('open.go'), busy: work.mount.busy, onPress: () => void openService(closed), ...(openOff ? { isDisabled: true, disabledReason: openOff } : {}) } }
          : p.why || !p.path ? {} : { primary: { label: tr('browse'), icon: 'files' as const, onPress: () => { if (p.path) browse(c, p.path); } } }),
      },
      <PlacePage
        key={`${c.id}|${p.key}`}
        c={c}
        place={p}
        read={read}
        work={work}
        canWrite={canWrite}
        allWaiting={pageHref(search, WAITING)}
        onNamed={() => { work.mount.reset(); setNaming(p.backend ?? null); setMountOpen(true); }}
        onShared={() => goTo('shared')}
        onOriginal={p.share ? original(p) : undefined}
        onClosed={() => { if (p.backend && stillHere()) go(pageHref(search, `b:${p.backend.id}`), { replace: true }); }}
        onRemoved={() => { if (stillHere()) go(noRail ? listHref(search) : homeHref(search, c), { replace: true }); }}
      />,
    );
  };
  const original = (p: Place) => {
    const from = parts.computers.rows?.find((x) => x.id === p.share?.sourceComputerId);
    return from && p.share ? () => browse(from, p.share!.sourcePath) : undefined;
  };

  const invite = read.storage === 'ready' && read.here.every((p) => p.kind !== 'storage') && folderKey === 'home' && canWrite && !away ? (
    <Area title={t('first.eyebrow')} note={t('first.lead')} className={s.invite} action={<IconButton icon="x" size="sm" label={t('first.hide')} onPress={() => setAway(true)} />}>
      <div className={s.services}>
        {MOST_USED.map((x) => <ServiceButton key={x} service={x} onPress={addService} />)}
        <Button size="sm" onPress={() => goTo('add')}>{t('first.all')}</Button>
      </div>
    </Area>
  ) : null;

  const managed = parts.mode !== 'two' && place && (place.kind === 'storage' || place.kind === 'shared') ? place : null;
  const { setPanes } = parts;
  // Of two folders side by side the title is the active one's, with its computer.
  const inUse = (noRail && isPhone ? search.side === 'b' : activePane === 'b') && second ? { c: second, path: b.home ? null : b.path } : { c, path: folderAt };
  const nameIn = (id: string, path: string | null) => {
    if (path === null) return '';
    const at = rootOf(roots, id, path);
    if (path === '/') return t('disk', { name: everyone.find((x) => x.id === id)?.name ?? '' });
    return at?.path === path ? at.name : displayName(path.slice(path.lastIndexOf('/') + 1));
  };
  const two = parts.mode === 'two';
  const split = setPanes ? (
    <IconButton variant="secondary" icon={two ? 'pane-single' : 'pane-split'} label={tf(two ? 'view.one' : 'view.two')} onPress={() => setPanes(two ? 'one' : 'two')} />
  ) : null;
  const folderMenu = ({ computer, path, live, alone }: MenuAt): PageItems => ({
    first: [
      ...toList,
      ...(isPhone && setPanes ? [{ id: 'panes', label: tf(two ? 'view.one' : 'view.two'), icon: two ? 'pane-single' as const : 'pane-split' as const, onAction: () => setPanes(two ? 'one' : 'two') }] : []),
      ...(alone && managed ? [{ id: 'manage', label: t('manage'), icon: 'settings' as const, onAction: () => goTo(managed.key) }] : []),
      ...(alone && !noRail && !hosted ? [{ id: 'places', label: t(folded ? 'unfold' : 'fold'), icon: 'sidebar-left' as const, onAction: fold.toggle }] : []),
    ],
    // What an agent is told is about one computer: a pane without one offers none of it, never the other pane's.
    last: computer ? rare(live ? outsideUrl(computer, path) : '', () => askAgent(computer.id)) : [],
  });
  const folderButtons = <span ref={setHeadSlot} className={s.headSlot} data-folder-buttons="" />;
  const folderScreen = () => {
    // How a storage's uploads stand, in the list's own words; of a shared folder, whether it can only be read.
    const up = place?.mount && !place.why ? place.up : null;
    const stand = place?.share ? th(`access.${place.share.mode}`) : up ? uploadWords(t, up) : '';
    // Where all is well nothing is said of it: only what limits or needs the person stands under the name.
    // Files that wait or did not get through have a sentence of their own over the folder, with the way to them, and none here.
    const waits = place?.mount ? unsent(place.up) : 0;
    const well = !!up && (waits > 0 || (!up.moving && !up.busy && up.told !== 'no'));
    // Which computer the place is on, where there is more than one and no other word here says it.
    const own = place?.kind === 'storage' || place?.kind === 'shared';
    const on = everyone.length > 1 && place && own ? c.name : '';
    // Home and Disk already describe themselves in the list. Keep access and upload states visible.
    const is = place?.kind === 'storage' && !place.why ? [folderAt === null || folderAt === place.path ? '' : place.name, place.who || t('add.cloud')].filter(Boolean).join(' · ') : place?.kind === 'shared' && !place.why ? [t('shared.here', { name: c.name }), place.who].filter(Boolean).join(' · ') : place?.who;
    const status = well ? '' : stand;
    const detail = isPhone ? on : !own ? '' : status ? place.who : is;
    const line = (two ? [] : [detail, status, own ? '' : diskLine]).filter(Boolean).join(' · ');
    // One folder names the page; the menu says that it is in Files.
    const start = place && (folderAt === null || folderAt === place.path) ? place : undefined;
    const name = start?.name ?? (folderAt ? displayName(folderAt.slice(folderAt.lastIndexOf('/') + 1)) : '');
    return screen(
      {
        title: (two ? (isPhone ? nameIn(inUse.c.id, inUse.path) : '') : name) || tf('title'),
        sign: two || !start ? 'folder' : start.kind === 'home' ? 'homefolder' : start.kind === 'top' ? 'disk' : 'folder',
        ...(!two && start?.backend ? { mark: <StorageMark kind={start.backend.type} size={24} /> } : {}),
        actions: null,
        // Of two folders neither the disk nor a place is said beside the title: each pane says its own.
        ...(two ? { context: undefined } : line ? { context: line } : {}),
        menu: <>{isPhone ? null : split}{folderButtons}</>,
        main: <span ref={setMainSlot} className={s.headSlot} data-folder-main="" />,
      },
      <Stack gap={3}>
        {nearlyFull}
        {place && waits > 0 && !uploads ? (
          <Band tone="warn" size="table" actions={<TextButton onPress={() => goTo(place.key)}>{t('waiting.see')}</TextButton>} /* noDetails: files on their way, no rejection */>
            {t('waiting.band', { count: waits, name: place.name })}
          </Band>
        ) : null}
        <HeadSlot value={headSlot}><HeadMainSlot value={mainSlot}>{parts.body}</HeadMainSlot></HeadSlot>
        {invite}
      </Stack>,
      true,
    );
  };

  const content = listAlone
    ? screen({ title: tf('title'), subtitle: t('list.lede') }, list)
    : tab === 'pc' ? screen({ title: tp('tab.pc'), sign: 'laptop', subtitle: t('pc.lede', { name: c.name }) }, parts.body, true)
    : tab ? screen({ title: tt('tab.transfers'), sign: 'signal', context: null }, (
      <div className={s.cards}>
        {waitingRows.length > 0 ? (
          <Area title={t('up.title')}>
            <Rows label={t('up.title')}>
              {waitingRows.map((x) => (
                <ThingRow key={x.c.id} mark={<Icon name={x.lost ? 'warn' : 'upload'} />} name={x.says} line={inWords('up.on', { name: <ComputerLink name={x.c.name} id={x.c.id} /> })}
                  actions={<LinkButton size="sm" href={x.href} aria-label={t('up.showOn', { name: x.c.name })}>{t('up.show')}</LinkButton>} />
              ))}
            </Rows>
          </Area>
        ) : null}
        <AroundTransfers value={{ waits: waitingRows.some((x) => x.waits), files: startAt(search, c) }}>{parts.body}</AroundTransfers>
        <Unchecked standing={{ ...standing, silent: standing.silent.filter((x) => !waitingRows.some((w) => w.c.name === x.computer)) }} off={everyone.filter((x) => stateOf(x) !== 'running')} />
      </div>
    ), true)
    : page === WAITING ? screen({ title: t('waiting.on', { name: c.name }), context: null }, stateOf(c) === 'running'
      ? <WaitingFiles key={c.id} c={c} read={read} canWrite={canWrite} />
      : <AnatomySection id="files-waiting-off" title={ts('pu.title')} headless state={{ kind: 'notHere', icon: stateOf(c) === 'attention' ? 'warn' : 'hourglass', title: tf(stateOf(c) === 'starting' ? 'st.starting' : stateOf(c) === 'attention' ? 'st.attention' : isPaused(c) ? 'st.paused' : 'st.stopped', { name: c.name }), body: tb('off.uploads', { name: c.name }) }} />)
    : page === 'add' ? screen({ title: t('add'), mark: <Icon name="plus" />, subtitle: t('add.lede', { name: c.name }) }, <>{adding === null ? <StorageNotices read={read} work={work} /> : null}{choosing === c.id ? <ChooseConnection name={c.name} places={read.here} onChoose={(p) => { setChoosing(null); go(placeHref(search, c, p)); }} /> : null}<AddPage others={(parts.computers.rows ?? []).filter((x) => x.id !== c.id)} off={addOff} cloud={read.storage === 'failed' ? { kind: 'failed', error: read.error, onRetry: read.retry, busy: read.backends.isFetching || read.mounts.isFetching } : { kind: 'ready' }} onService={addService} /></>)
    : page === 'shared' ? screen({ title: t('shared'), sign: 'share', subtitle: t('shared.lede'), ...(canWrite ? { primary: { label: t('shared.new'), icon: 'plus' as const, onPress: () => setSharing(true) } } : {}) }, (
      <SharesSection
        key={c.id}
        computer={c}
        scopes
        quiet={{ none: t('shared.none', { name: c.name }) }}
        canWrite={canWrite}
        {...(typeof share === 'string' && canWrite ? { sharePath: share } : {})}
        onShareClosed={() => { if (share !== undefined) go(pageHref(search, 'shared'), { replace: true }); }}
      />
    ), true)
    : page && place ? placeScreen(place)
    : page ? screen({ title: t('list') }, <NoPlace c={c} of={page} read={read} onHome={() => go(homeHref(search, c))} />)
    : folderScreen();
  // The area beside the folder: only where one folder is open and both fit.
  const folderOpen = !tab && !page && !listAlone;
  const sided = besideFolder && folderOpen;
  // An answer that names a place leads there, on the computer that is open.
  const here = searchAt(search, c.id, c);
  const toPc = { label: tp('tab.pc'), href: tabHref(here, 'pc') };
  const questions = linkFaq(parts.faq, { mountDevice: toPc, pcShare: toPc, storageConnect: { label: t('add'), href: pageHref(here, 'add') }, storageUploadWait: { label: ts('pu.title'), href: pageHref(here, WAITING) } });
  return (
    <PlaceRoots value={roots}>
      <FolderShares value={{ first: c.id, rows: beside ? [...read.given, ...other.given] : read.given, computers: everyone }}>
        <WriteGuard value={mayWrite}>
          <AskInTurn rows={awake.filter((x) => !reads.includes(x.id))} computers={parts.computers} ready={read.settled} tell={tellRound} />
          <div ref={span} className={s.frame}>
            <PreviewSlot value={sided ? { slot, show: showPreview, closePreview, looking: preview, wide, setWide } : null}>
              <RailFrame ref={frame} width={railWidth} regionHeight={height} single={noRail || hosted} fill>
                {noRail ? null : (
                  <div hidden={hosted}>
                    <RailPane
                      label={t('list')}
                      foot={folded ? undefined : foot}
                      handle={folded ? undefined : <PaneSeparator value={railWidth} range={range} onChange={setRailW} dir={1} label={t('resize')} />}
                    >
                      <div className={scroll.body}>{list}</div>
                    </RailPane>
                  </div>
                )}
                <ContentRegion>
                  <FilesPage header={content.header} back={noRail && !isPhone && !listAlone ? { label: t('back'), href: listHref(search) } : undefined}>
                    <FolderMenu value={folderMenu}>
                      <Desk open={!listAlone && !folderOpen} page={!folderOpen} two={folderOpen && two && !noRail} sided={sided} looking={preview} wide={wide} label={tf('action.preview')} onSlot={setSlot}>
                        {content.body}
                      </Desk>
                    </FolderMenu>
                  </FilesPage>
                </ContentRegion>
              </RailFrame>
            </PreviewSlot>
          </div>
          <AddStorage
            key={c.id}
            c={c}
            isOpen={connectOpen && adding !== null}
            start={adding ?? undefined}
            onClose={closeForm}
            connect={{ runner: work.connect, own: work.own.connect, check: async () => { if (await work.connect.check()) read.retry(); } }}
            mount={{ runner: work.mount, own: work.own.mount, check: async () => { if (await work.mount.check()) read.retry(); } }}
            forget={work.forget}
            canSend={canWrite && work.ready && !work.locked}
            why={addOff ?? (work.locked ? ts('why.busy') : undefined)}
            mounts={read.mounts.data?.items ?? []}
            open={connected}
          />
          <MountDrawer
            c={c}
            backend={mountOpen ? naming : null}
            name={naming ? backendName(ts, naming.type, naming.user) : ''}
            mounts={read.mounts.data?.items ?? []}
            onClose={closeForm}
            runner={work.mount}
            ownHold={work.own.mount}
            canSend={canWrite && work.ready && !work.locked}
            onDone={(sent) => void named(sent)}
            onCheck={async () => { if (await work.mount.check()) read.retry(); }}
          />
          {/* They draw nothing here: the "?" of the page head opens them, and so does an address that names one. */}
          <Faq faq={{ items: questions }} />
          <AgentHint page="files" facts={secondAgent ? agentFacts : parts.agent} isOpen={agentOpen || (secondAgent && !!second)} onOpenChange={secondAgent ? setSecondAgent : setAgentOpen} />
        </WriteGuard>
      </FolderShares>
    </PlaceRoots>
  );
}
