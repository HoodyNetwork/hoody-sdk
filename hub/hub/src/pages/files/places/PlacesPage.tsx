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
  ActionMenu, AgentHint, AnatomySection, Band, Button, ContentRegion, Drawing, EmptyState, IconButton, IntroPanel, LinkRows, Meter, PaneSeparator, RailFoot, RailFrame, RailNav, RailPane, Stack, TablePage, TextButton,
  artComputerOff, artDrive, formatBinaryBytes, openOutside, useContainerNarrow, useElementWidth, useGo, useIsPhone, useLiveLocation, usePaneWidth, useSearch, useSearchParam, useStrings, type PageHeaderProps, type PaneRange, type RailNavItem, type RowActionEntry,
} from '@kit';
import { hostEnv, rememberedComputerId, useAgentScopeFacts, useCan, useCurrentComputer } from '@core';
import { Suspense, useCallback, useEffect, useMemo, useRef, useState, type ComponentType, type ReactNode } from 'react';
import { WakeUp } from '../../computers/links';
import { isPaused, stateOf, useHeldOn, useUploadsOn, type FilesComputer } from '../data';
import { pageFaq } from '../faq';
import { links } from '../hrefs';
import { waysFrom } from '../homeFolder';
import { lastFolder } from '../lastFolder';
import { useHeldLinks, useLinkEntries } from '../link/data';
import { paneNamed, panesOf } from '../logic';
import pcStrings from '../pc/pc.strings.en.json';
import { useBrowse, useOutsideUrl } from '../reach/reach';
import reachStrings from '../reach/strings.en.json';
import { useShares } from '../shares/data';
import { SHARE_PARAM } from '../shares/entry';
import { sharesUiOn } from '../shares/flag';
import { SharesSection } from '../shares/SharesSection';
import shareStrings from '../shares/strings.en.json';
import { useDisk } from '../storage/data';
import type { Backend, Mount } from '../storage/logic';
import { backendName, ConnectDrawer, MountDrawer, provName } from '../storage/StorageTab';
import storageStrings from '../storage/strings.en.json';
import filesStrings from '../strings.en.json';
import transfersStrings from '../transfers/transfers.strings.en.json';
import { useBatches } from '../uploadRun';
import { panesMode, usePanesChoice } from '../viewmode';
import { useLiveSearch } from '../opening';
import { AddPage, ChooseConnection, ServiceButton } from './AddPage';
import frameStrings from './frame.strings.en.json';
import { FolderMenu, HeadSlot, InFrame, PlaceRoots, readOnlyIn, rootOf, WriteGuard, type FilesFrame, type FrameParts, type MenuAt, type PageItems, type Write, type WriteCode } from './frame';
import { RAIL, STRIP, useListFold, type ListFold } from './listFold';
import { PlacePage, StorageNotices, WaitingFiles } from './PlacePage';
import { LIST, WAITING, diskNearlyFull, homeHref, listHref, pageHref, placeHref, searchAt, standingOf, tabHref, unsent, type Place } from './places.pure';
import { PlacesList, UploadsLine } from './PlacesList';
import { useRegionHeight } from './region.web';
import { uploadWords, usePlaces, type PlacesRead } from './usePlaces';
import { AskInTurn, Unchecked, useTold } from './watch';
import { useStorageWork } from './work';
import strings from './strings.en.json';
import s from './places.module.css';

/** The least a folder needs beside the list. */
const PAGE_MIN = 520;

/** `page`: the Files page itself (view.tsx FilesBody), which this one draws around: handed in, so neither file imports the other. */
export function PlacesPage({ page: Page }: { page: ComponentType<{ frame?: FilesFrame }> }) {
  const [remembered] = usePanesChoice();
  const fold = useListFold(panesMode(useSearch(), remembered));
  const frame = useMemo((): FilesFrame => ({ taken: fold.folded ? STRIP : RAIL.def, render: (parts) => <Framed parts={parts} fold={fold} /> }), [fold]);
  return <InFrame value><Page frame={frame} /></InFrame>;
}

/** The list needs a computer: the first pane's, else the one the person was on (the top bar's, or the one remembered), else, where
 *  there is none, one that runs. While the list of computers may still name theirs no other one is put in its place, and where the
 *  rest of that list can't be read the person picks. Until there is a computer, the page has the Files page's own words for it (reading, no
 *  computers, pick one). */
function Framed({ parts, fold }: { parts: FrameParts; fold: ListFold }) {
  const t = useStrings(filesStrings);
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
    if (begin && now && !now.a && !now.tab && !now.place) go(homeHref(now, begin), { replace: true });
  }, [begin, go, liveSearch]);
  const waits = !parts.loading && !named && !first && !search.tab && !list.failed && !list.capped && rows.length > 0;
  if (parts.loading || !c) return <Screen header={{ title: t('title') }} questions>{parts.notices}{waits ? <AnatomySection id="files-reading" title={t('title')} headless state={{ kind: 'loading', rows: 8 }} /> : parts.body}</Screen>;
  return <Placed c={c} anchor={first ?? c} second={second} parts={parts} fold={fold} />;
}

/** The page's frame, with the page's questions under it where `questions` says so. */
function Screen({ header, questions, children }: { header: PageHeaderProps; questions: boolean; children: ReactNode }) {
  const { items } = pageFaq(useStrings(filesStrings), hostEnv().browserPage !== true, true);
  return <TablePage header={header} faq={questions ? { items } : undefined}>{children}</TablePage>;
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

/** Whether something moves or may have gone through on this computer (Transfers lists it). */
function useMoving(c: FilesComputer): boolean {
  return [useHeldOn(c.id), useUploadsOn(c.id), useHeldLinks(c.id), useLinkEntries(c.id), useBatches(c.id).filter((b) => b.phase === 'running')].some((x) => x.length > 0);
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
      ? <EmptyState size="sm" icon="computer" title={tf(paused ? 'st.paused' : 'st.stopped', { name: c.name })} picture={paused ? undefined : <Drawing art={artComputerOff} />} action={<Suspense fallback={null}><WakeUp key={c.id} id={c.id} name={c.name} paused={paused} /></Suspense>} />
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

/** `anchor`: the computer the list starts with; `second`: the one the other pane shows. */
function Placed({ c, anchor, second, parts, fold }: { c: FilesComputer; anchor: FilesComputer; second: FilesComputer | undefined; parts: FrameParts; fold: ListFold }) {
  const t = useStrings(strings);
  const tf = useStrings(filesStrings);
  const tb = useStrings(frameStrings);
  const ts = useStrings(storageStrings);
  const tr = useStrings(reachStrings);
  const tt = useStrings(transfersStrings);
  const tp = useStrings(pcStrings);
  const th = useStrings(shareStrings);
  const go = useGo();
  const search = useSearch();
  const browse = useBrowse();
  const outsideUrl = useOutsideUrl();
  const canWrite = useCan('account');
  const read = usePlaces(c, parts.computers);
  // The other pane's computer has places of its own: its folder bar starts at one too, and which folder there may only be read is known.
  const beside = second && second.id !== c.id ? second : null;
  const other = usePlaces(beside ?? c, parts.computers, beside ? 'all' : 'nothing');
  const roots = useMemo(() => (beside ? [...read.roots, ...other.roots] : read.roots), [beside, read.roots, other.roots]);
  const opened = useOpened(parts.computers.rows ?? [c], c, second?.id);
  const work = useStorageWork(c, read, canWrite, [c.id, search.place ?? '', search.tab ?? ''].join(' '));
  const moving = useMoving(c);
  const [share] = useSearchParam(SHARE_PARAM);
  // The service whose form is open, and whether the invitation to connect one was put away (for this visit).
  const [adding, setAdding] = useState<string | null>(null);
  const [away, setAway] = useState(false);
  // The service just connected, by name, while it is opened as a folder; and the one a person is naming a folder for.
  const [opening, setOpening] = useState('');
  const [naming, setNaming] = useState<Backend | null>(null);
  // The computer a service was connected on that did not say which connection it made: the person says it (AddPage.tsx).
  const [choosing, setChoosing] = useState<string | null>(null);
  const where = useLiveLocation();

  const isPhone = useIsPhone();
  const tight = useContainerNarrow((fold.folded ? STRIP : RAIL.min) + PAGE_MIN);
  const noRail = isPhone || tight;
  const folded = fold.folded && !noRail;
  const frame = useRef<HTMLDivElement>(null);
  // Where the only folder shown draws its buttons (view.tsx Folder): in the header, beside the name.
  const [headSlot, setHeadSlot] = useState<HTMLElement | null>(null);
  const room = useElementWidth(frame, !noRail);
  const [railW, setRailW] = usePaneWidth('files', 'places', RAIL);
  const range: PaneRange = { ...RAIL, max: room === undefined ? RAIL.max : Math.max(RAIL.min, Math.min(RAIL.max, room - PAGE_MIN)) };
  const height = useRegionHeight();

  // What is open: a page about places, one of the two tabs, or a folder, which belongs to the innermost place that holds it.
  const a = panesOf(search).a;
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
  const addOff = !canWrite ? ts('noWrite') : !read.live ? ts('notRunning') : work.ready ? undefined : ts('why.reading');
  const addService = (choice: string) => { work.startAdding(); setChoosing(null); setAdding(choice); };
  // Opening a folder can take a minute: a person who has gone elsewhere meanwhile is left where they are (the list shows it).
  const at = () => { const l = where(); return l.pathname + l.searchStr; };
  /** Goes to the folder a service was opened as; to its page while it still opens, or when it did not work. */
  const goToFolder = (from: string, b: string, m: Mount | null) => {
    if (at() !== from) return;
    if (m && m.status === 'active') browse(c, m.path);
    else go(pageHref(search, m ? `m:${m.id}` : `b:${b}`));
  };
  const openService = async (b: Backend, from = at()) => goToFolder(from, b.id, await work.open(b));
  /** A connect went through: its own connection is opened as a folder, or shown where it is open already. One whose answer does not
   *  name it is never guessed from the list: the person chooses. */
  const connected = async (made: { id: string } | null, type: string) => {
    const from = at();
    setAdding(null);
    const got = await work.added(made, type);
    if (!got) {
      setChoosing(c.id);
      if (at() === from && search.place !== 'add') goTo('add');
      return;
    }
    if (got.m) { goToFolder(from, got.b.id, got.m); return; }
    setOpening(provName(ts, got.b.type));
    try { await openService(got.b, from); } finally { setOpening(''); }
  };
  const named = async (sent: { backend: string; leaf: string }) => {
    const from = at();
    setNaming(null);
    goToFolder(from, sent.backend, await work.find(sent));
  };

  const nav: RailNavItem[] = [
    { id: 'transfers', href: tabHref(search, 'transfers'), icon: 'download', label: tt('tab.transfers'), current: tab === 'transfers', mark: moving },
    { id: 'pc', href: tabHref(search, 'pc'), icon: 'devices', label: tp('tab.pc'), current: tab === 'pc' },
  ];
  // The foot is the first computer's disk, as the list over it starts with that computer.
  const room1 = useDisk(anchor, stateOf(anchor) === 'running');
  const disk = room1 && room1 !== 'reading' && room1.total > 0 ? room1 : null;
  const diskWords = disk ? ts('glance.disk.n', { used: formatBinaryBytes(disk.used), total: formatBinaryBytes(disk.total) }) : '';
  const foot = disk ? <RailFoot icon="server" title={t('disk', { name: anchor.name })} note={diskWords}><Meter value={(disk.used / disk.total) * 100} label={diskWords} /></RailFoot> : undefined;
  // How the uploads of every computer that runs stand: the open one's and the list's own reads say it, the others are asked in turn.
  const { told, tell } = useTold();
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
  const list = <PlacesList anchor={anchor} opened={opened} computers={parts.computers} c={c} read={read} current={place?.key ?? currentKey} folded={folded} nav={nav} told={told} standing={standing} tell={tell} {...(noRail ? {} : { onFold: fold.toggle })} />;

  // The way back to the list, where it is not beside the page (the last crumb is the page itself).
  const back = (title: string): Pick<PageHeaderProps, 'breadcrumbs'> => (noRail && !listAlone ? { breadcrumbs: [{ label: t('back'), href: listHref(search) }, { label: title, literal: true }] } : {});
  // The drawer names the computer whose menu it was opened from: in two panes that may be the second one's.
  const [agentOpen, setAgentOpen] = useState(false);
  const [agentOn, setAgentOn] = useState<string | null>(null);
  const agentFacts = useAgentScopeFacts(agentOn);
  const askAgent = useCallback((id: string) => { setAgentOn(id); setAgentOpen(true); }, []);
  const rare = useRareItems();
  const menuOf = (name: string, path: string | null): ReactNode => (
    <ActionMenu label={t('more', { name })} items={rare(path !== null && read.live ? outsideUrl(c, path) : '', () => askAgent(c.id))} />
  );
  // Where the list is not beside the page (a phone), its line about files that wait or did not get through stands over every page, so
  // nobody has to go back to the list to hear of it. Not on the page it leads to, and not over the one folder it is about: that
  // folder says it itself (folderScreen), or the page's own lines do (a folder this tab was sending to). So it is said once.
  const about = standing.about;
  const inPlace = about?.computer === c.id && (page === WAITING || (standing.where.length === 1 && about.place !== null && about.place.key === place?.key));
  const saysItself = inPlace || (tab === 'transfers' && !!about?.place && about.place.kind !== 'storage');
  const uploads = noRail && !listAlone && unsent(standing) > 0 && !saysItself
    ? <div data-uploads=""><UploadsLine standing={standing} about={everyone.find((x) => x.id === about?.computer) ?? c} folded={false} arrow="always" open={c.id} /></div>
    : null;
  const screen = (header: PageHeaderProps & { title: string }, body: ReactNode, faq = false) => <Screen header={{ ...back(header.title), menu: menuOf(header.title, null), ...(isPhone && !listAlone ? { size: 'sm' as const } : {}), ...header }} questions={faq}>{parts.notices}{uploads}{opening ? <Band tone="neutral" size="table">{t('opening', { name: opening })}</Band> : null}{faq ? body : <div className={s.sheet}>{body}</div>}</Screen>;
  const nearlyFull = diskNearlyFull(read.disk) ? (
    <Band tone="warn" size="table" /* noDetails: a reading of the disk, no rejection */>
      {t('disk.full', { name: c.name, used: formatBinaryBytes(read.disk.used), total: formatBinaryBytes(read.disk.total) })}
    </Band>
  ) : null;

  // Asked when a close or a removal has been answered: only a person still on that place's page is led on from it.
  const stillHere = () => { const l = where(); return l.pathname === links.list && new URLSearchParams(l.searchStr).get('place') === (search.place ?? null); };
  const placeScreen = (p: Place) => {
    const closed = p.kind === 'storage' && !p.mount && p.backend;
    const openOff = !canWrite ? ts('noWrite') : !work.ready ? ts('why.reading') : work.locked && !work.mount.busy ? ts('why.busy') : undefined;
    return screen(
      {
        title: p.name,
        subtitle: closed ? t('open.lede') : p.who,
        menu: menuOf(p.name, p.why ? null : p.path),
        // Where its files can't be opened the page says why (PlacePage.tsx), and there is no button for them.
        ...(closed
          ? { primary: { label: work.mount.busy ? t('open.busy') : t('open.go'), busy: work.mount.busy, onPress: () => void openService(closed), ...(openOff ? { isDisabled: true, disabledReason: openOff } : {}) } }
          : p.why || !p.path ? {} : { primary: { label: tr('browse'), icon: 'files' as const, onPress: () => { if (p.path) browse(c, p.path); } } }),
      },
      <PlacePage
        key={p.key}
        c={c}
        place={p}
        read={read}
        work={work}
        canWrite={canWrite}
        allWaiting={pageHref(search, WAITING)}
        onNamed={() => { work.mount.reset(); setNaming(p.backend ?? null); }}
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
    <IntroPanel
      labelId="files-first-place"
      eyebrow={t('first.eyebrow')}
      lead={t('first.lead')}
      art={artDrive}
      hide={<IconButton icon="x" size="sm" label={t('first.hide')} onPress={() => setAway(true)} />}
      actions={(
        <>
          <ServiceButton service="drive" onPress={addService} />
          <ServiceButton service="dropbox" onPress={addService} />
          <ServiceButton service="onedrive" onPress={addService} />
          <ServiceButton service="mega" onPress={addService} />
          <ServiceButton service="s3:AWS" onPress={addService} />
          <Button size="sm" onPress={() => goTo('add')}>{t('first.all')}</Button>
        </>
      )}
    />
  ) : null;

  const managed = parts.mode !== 'two' && place && (place.kind === 'storage' || place.kind === 'shared') ? place : null;
  const { setPanes } = parts;
  const two = parts.mode === 'two';
  // On a phone the way to manage the place and the second pane are in the menu too, so the header is the name alone.
  const folderMenu = ({ computer, path, live, alone }: MenuAt): PageItems => ({
    first: isPhone ? [
      ...(alone && managed ? [{ id: 'manage', label: t('manage'), icon: 'settings' as const, onAction: () => goTo(managed.key) }] : []),
      ...(setPanes ? [{ id: 'panes', label: tf('view.two'), icon: 'pane-split' as const, checked: two, onAction: () => setPanes(two ? 'one' : 'two') }] : []),
    ] : [],
    last: rare(live ? outsideUrl(computer, path) : '', () => askAgent(computer.id)),
  });
  const folderButtons = <span ref={setHeadSlot} className={s.headSlot} data-folder-buttons="" />;
  const folderScreen = () => {
    // How a storage's uploads stand, in the list's own words; of a shared folder, whether it can only be read.
    const up = place?.mount && !place.why ? place.up : null;
    const stand = place?.share ? th(`access.${place.share.mode}`) : up ? uploadWords(t, up) : '';
    const name = two ? tf('title') : place?.name ?? c.name;
    // Where all is well nothing is said of it: only what limits or needs the person stands under the name.
    // Files that wait or did not get through have a sentence of their own over the folder, with the way to them, and none here.
    const waits = place?.mount ? unsent(place.up) : 0;
    const well = !!up && (waits > 0 || (!up.moving && !up.busy && up.told !== 'no'));
    // Which computer the place is on, where there is more than one and no other word here says it.
    const own = place?.kind === 'storage' || place?.kind === 'shared';
    const on = everyone.length > 1 && place && (own || (isPhone && place.kind === 'home')) ? c.name : '';
    // Every folder says what it is; on a phone, where the list of places has said it, only what the name leaves open.
    const is = place?.kind === 'storage' && !place.why ? [t('add.cloud'), place.who].filter(Boolean).join(' · ') : place?.kind === 'shared' && !place.why ? [t('shared.here', { name: c.name }), place.who].filter(Boolean).join(' · ') : place?.who;
    const line = two ? (isPhone ? '' : t('list.lede')) : [isPhone ? on : is, well ? '' : stand].filter(Boolean).join(' · ');
    return screen(
      {
        title: name,
        ...(line ? { subtitle: line } : {}),
        ...(isPhone ? {} : {
          actions: (
            <>
              {setPanes ? <IconButton icon="pane-split" variant="secondary" label={tf('view.two')} pressed={two} onPress={() => setPanes(two ? 'one' : 'two')} /> : null}
              {managed ? <Button onPress={() => goTo(managed.key)}>{t('manage')}</Button> : null}
              {two ? null : folderButtons}
            </>
          ),
        }),
        // The folder's own menu has these items (folderMenu): one menu, not two over each other. On a phone its buttons stand where a
        // page's menu does, which is the end of the name's line.
        menu: isPhone && !two ? folderButtons : null,
      },
      <Stack gap={3}>
        {nearlyFull}
        {place && waits > 0 && !uploads ? (
          <Band tone="warn" size="table" actions={<TextButton onPress={() => goTo(place.key)}>{t('waiting.see')}</TextButton>} /* noDetails: files on their way, no rejection */>
            {t('waiting.band', { count: waits, name: place.name })}
          </Band>
        ) : null}
        {invite}
        <HeadSlot value={two ? undefined : headSlot}>{parts.body}</HeadSlot>
      </Stack>,
      true,
    );
  };

  // The page of what waits, for each computer that is open: always there, also when nothing waits and nothing is connected.
  const waitingRows = everyone.filter((x) => x.id === c.id || x.id === second?.id).map((x) => ({ id: x.id, icon: 'upload' as const, label: t('waiting.on', { name: x.name }), href: pageHref(searchAt(search, c.id, x), WAITING) }));
  const content = listAlone
    ? screen({ title: tf('title'), subtitle: t('list.lede') }, <Stack gap={3}>{list}<LinkRows label={tt('tabs.label')} rows={nav.map((n) => ({ id: n.id, icon: n.icon, label: n.label, href: n.href }))} /></Stack>)
    : tab === 'pc' ? screen({ title: tp('tab.pc'), subtitle: c.name }, parts.body, true)
    : tab ? screen({ title: tt('title'), subtitle: tt('lede') }, <Stack gap={3}>{parts.body}<LinkRows label={ts('pu.title')} rows={waitingRows} /><Unchecked standing={standing} off={everyone.filter((x) => stateOf(x) !== 'running').map((x) => x.name)} /></Stack>, true)
    : page === WAITING ? screen({ title: t('waiting.on', { name: c.name }), subtitle: ts('pu.lede') }, stateOf(c) === 'running'
      ? <WaitingFiles key={c.id} c={c} read={read} canWrite={canWrite} />
      : <AnatomySection id="files-waiting-off" title={ts('pu.title')} headless state={{ kind: 'notHere', icon: 'computer', title: tf(stateOf(c) === 'starting' ? 'st.starting' : stateOf(c) === 'attention' ? 'st.attention' : isPaused(c) ? 'st.paused' : 'st.stopped', { name: c.name }), body: tb('off.uploads', { name: c.name }) }} />)
    : page === 'add' ? screen({ title: t('add'), subtitle: t('add.lede', { name: c.name }) }, <><StorageNotices read={read} work={work} />{choosing === c.id ? <ChooseConnection name={c.name} places={read.here} onChoose={(p) => { setChoosing(null); go(placeHref(search, c, p)); }} /> : null}<AddPage others={(parts.computers.rows ?? []).filter((x) => x.id !== c.id)} off={addOff} cloud={read.storage === 'failed' ? { kind: 'failed', error: read.error, onRetry: read.retry, busy: read.backends.isFetching || read.mounts.isFetching } : { kind: 'ready' }} onService={addService} /></>)
    : page === 'shared' ? screen({ title: t('shared'), subtitle: t('shared.lede') }, (
      <SharesSection
        key={c.id}
        computer={c}
        scopes
        quiet={{ none: t('shared.none', { name: c.name }) }}
        canWrite={canWrite}
        {...(typeof share === 'string' && canWrite ? { sharePath: share } : {})}
        onShareClosed={() => { if (share !== undefined) go(pageHref(search, 'shared'), { replace: true }); }}
      />
    ))
    : page && place ? placeScreen(place)
    : page ? screen({ title: t('list') }, <NoPlace c={c} of={page} read={read} onHome={() => go(homeHref(search, c))} />)
    : folderScreen();

  return (
    <PlaceRoots value={roots}>
      <WriteGuard value={mayWrite}>
      <AskInTurn rows={awake.filter((x) => !reads.includes(x.id))} computers={parts.computers} ready={read.settled} tell={tell} />
      <RailFrame ref={frame} width={folded ? STRIP : Math.min(railW || RAIL.def, range.max)} regionHeight={height} single={noRail} fill>
        {noRail ? null : folded ? <RailPane label={t('list')}>{list}</RailPane> : (
          <RailPane label={t('list')} nav={<RailNav label={tt('tabs.label')} items={nav} />} navAt="bottom" foot={foot} handle={<PaneSeparator value={Math.min(railW || RAIL.def, range.max)} range={range} onChange={setRailW} dir={1} label={t('resize')} />}>
            {list}
          </RailPane>
        )}
        <ContentRegion>
          <FolderMenu value={folderMenu}>{content}</FolderMenu>
        </ContentRegion>
      </RailFrame>
      <ConnectDrawer
        key={c.id}
        c={c}
        isOpen={adding !== null}
        start={adding ?? undefined}
        onClose={() => setAdding(null)}
        runner={work.connect}
        ownHold={work.own.connect}
        forget={work.forget}
        canSend={canWrite && work.ready}
        onDone={(made, type) => void connected(made, type)}
        onCheck={async () => { if (await work.connect.check()) read.retry(); }}
      />
      <MountDrawer
        c={c}
        backend={naming}
        name={naming ? backendName(ts, naming.type, naming.user) : ''}
        mounts={read.mounts.data?.items ?? []}
        onClose={() => setNaming(null)}
        runner={work.mount}
        ownHold={work.own.mount}
        canSend={canWrite && work.ready && !work.locked}
        onDone={(sent) => void named(sent)}
        onCheck={async () => { if (await work.mount.check()) read.retry(); }}
      />
      <AgentHint page="files" facts={agentOn === null ? parts.agent : agentFacts} isOpen={agentOpen} onOpenChange={setAgentOpen} />
      </WriteGuard>
    </PlaceRoots>
  );
}
