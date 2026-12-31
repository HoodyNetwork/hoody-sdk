// The computer's remote storage: connect key-based storage (S3, SFTP, WebDAV, MEGA, SMB, FTP) or sign-in
// storage with a token made by rclone on the person's own machine (Drive, Dropbox, OneDrive, pCloud, Box) to the
// computer's files program, test it, open it as a folder, close the folder, remove it. Each change is sent once
//: a lost answer holds the change until a fresh list proves it, or its sender dismisses exactly that hold
// after a warning. Keys and passwords live only in the add form's state while it is open: never prefilled, cleared
// when sent, when the form closes, when the send fails and when another computer is shown; they go once to the
// computer's own files-program address and are never kept by the Hub (data.ts). A private key or a token is masked
// like a password until the person shows it. Another sender's hold is shown read-only here (only Check again).
// Storage is write-back: each open folder says whether what was written there reached the storage,
// and what waits on the computer (pending uploads) is listed, to deliver, stop, download or discard. A pending upload
// gone from the list is never called delivered: it was delivered or discarded, and the page says it cannot tell.
// Layout: At a glance (counts from the reads above, and the computer's own
// disk when the host page gives it), Waiting to upload first and only while something waits, then one table with a row
// per storage and the folder it is open as, so the same folder never shows twice.
// A row leads to its files where the host gives the way (ways.ts): a press on it and its Browse files button go there, and
// beside its path stands the same folder in the computer's own files program. One whose files can't be opened says why, and has
// no button for it.
// This folder imports nothing from the computers page (only @core, @kit and the Files page's questions), so both
// Files and a computer's Storage tab can show it.
// Every other type the files program can connect has a form generated from its openapi (providers.gen.json),
// picked from one searchable list with the S3-compatible services as their own choices.
import { computerStanding, portAddress, readBeforeSend, refusal, routingNode, subjectOf, useHeldChangeOf, useRunner, type HeldChange } from '@core';
import { useQuestionAddress } from '../questionAddress';
import { AnatomySection, artDrive, Band, Button, cliCommand, CodeBlock, ComputerRequired, ConfirmDialog, createColumnHelper, currentPlatformHosts, DangerConfirm, DataTable, Drawer, Drawing, EmptyState, ErrorState, ExtLink, Facts, FeaturePlate, formatBinaryBytes, formatBytes, formatDate, formatRelative, FormFooter, HeldBand, Icon, maskId, Meter, Outcome, Row, RowNote, Skeleton, Stack, StatusPill, Tag, TextField, useNow, useStrings, VerdictMark, type ActionSpec, type Fact, type PlateStat, type RowActionEntry, type SectionState, type Tone, useSearchParam } from '@kit';
import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { CONNECT_LOCK, DELIVER_LOCK, DISCARD_LOCK, MOUNT_LOCK, REMOVE_LOCK, STOP_LOCK, UNMOUNT_LOCK, downloadHeld, placed, storageHeldBy, type ConnectVars, type HeldVars, type MountVars, useBackendTest, useBackends, useConnect, useDeliver, useDiscard, useHeld, useHeldFiles, useMount, useMounts, useRemove, useStopHeld, useUnmount } from './data';
import { HELD_REASONS, LABEL_MAX, STALE_MS, folderLeaf, heldFileArgs, heldGone, isMounted, mountFound, mountMade, ownLabel, rowTitles, shortPath, staleRead, suggestLabel, syncOf, validLabel, type Backend, type Held, type HeldFile, type Listed, type Mount, type WriteSync } from './logic';
import { PlaceLine } from '../../../kit/path/PlaceLine';
import { EmptyBody } from './EmptyBody';
import { BEST_KNOWN, STORAGE_KINDS, choiceOf, type ProviderId } from './providers';
import deskStrings from '../places/desk.strings.en.json';
import { storageName } from '../places/storageName';
import placesStrings from '../places/strings.en.json';
import strings from './strings.en.json';
import { AddStorage, type Opened } from './AddStorage';
import { backendName, choiceLabel, dismissBodyFor, provName, type Key } from './words';
import s from './storage.module.css';
import type { StorageMore, StorageWays } from './ways';

type T = ReturnType<typeof useStrings<typeof strings>>;
export { backendName, choiceLabel, dismissBodyFor, provName } from './words';
/** The name with the end of the id, where one entry must be told from another of the same kind (removal). */
const backendNameId = (t: T, b: Backend): string => t('row.nameId', { name: backendName(t, b.type, b.user), id: b.id.slice(-6) });
// A removal refused after it closed some of the storage's folders (the files program's removal: a folder opened
// elsewhere meanwhile refuses, the ones closed before stay closed, the storage stays): failed, worded as such.
const REMOVE_PARTIAL = new Set(['MOUNT_PATH_CHANGED', 'MOUNT_PATH_IN_USE']);
export const removedInPart = (o: { outcome?: string; kind?: string; code?: string } | null | undefined): boolean =>
  !!o && (o.outcome ?? o.kind) === 'failed' && typeof o.code === 'string' && REMOVE_PARTIAL.has(o.code);
/** Whether a hold may be dismissed here: not one core says another sender made (that sender settles it). */
export const ownHold = (key: string, h: HeldChange | null): boolean => !h || storageHeldBy(key, h) !== 'other';

/** What Storage reads of a computer (the API's computer row has these fields, and more). */
export interface StorageComputer { id: string; status: string; server_expired?: boolean; project_id: string; server_name?: string; name?: string; color?: string | null | undefined }
type Computer = StorageComputer;

/** A file written into a storage folder, in words (Files shows it beside the file; logic.ts writeSync). `storage`:
 *  the storage's name. */
export function SyncWords({ state, storage }: { state: WriteSync; storage: string }) {
  const t = useStrings(strings);
  return <>{state === 'held' ? t('write.held') : state === 'unknown' ? t('write.unknown') : t(`write.${state}`, { name: storage })}</>;
}

/** What the host page adds. `disk`: the computer's own disk use in bytes (Files: its stats read while it runs; the
 *  computer page: its usage read while usage is on), 'reading' before it answers, null when it cannot say; `onStart`:
 *  Start for a stopped computer, given only when the person can start it; `ways`: from each open folder to its files.
 *  `draw`: the page draws the rows itself, in place of the table, the totals and the lede; an empty list, loading, a failed or
 *  partial read and every question stay here. `drawWaiting`: the same for what waits to upload, which then stands under the list. */
export interface StorageExtras {
  disk?: { used: number; total: number } | null | 'reading';
  onStart?: () => void;
  ways?: StorageWays;
  /** The terminal's own additions (ways.ts); the web has none. */
  more?: StorageMore;
  draw?: (rows: readonly StorageRow[]) => ReactNode;
  drawWaiting?: (rows: readonly WaitingRow[], says: ReactNode) => ReactNode;
}

/** One storage, or one folder of it, for a page that draws its own row. `type`: the storage's kind, '' when it is gone. `stateText`:
 *  the state in words ('' where only its storage says it is open). `test`: a test's answer, only on the storage being tested. `note`:
 *  where it is open and how its uploads stand. */
export interface StorageRow {
  readonly key: string; readonly name: string; readonly type: string;
  readonly state: 'open' | 'opening' | 'error' | 'closing' | 'closed' | 'unknown';
  readonly stateText: string; readonly note: ReactNode; readonly actions: readonly RowActionEntry[];
  readonly test?: { readonly word: 'checking' | 'unknown' | 'connected' | 'disconnected'; readonly text: string };
}

/** One row of the storage list: a connected storage with one folder it is open as (or none), or a folder whose
 *  storage is no longer listed. A storage open as two folders is two rows, each with its own folder. */
interface Row { key: string; b: Backend | null; m: Mount | null }

const STORAGE_COL = createColumnHelper<Row>();
const HELD_COL = createColumnHelper<Held>();

/** Show disk use, sharing and unresolved file operations for one computer. */
export function StorageTab({ computer: c, canWrite, disk, onStart, ways, more, draw, drawWaiting }: { computer: Computer; canWrite: boolean } & StorageExtras) {
  const t = useStrings(strings);
  const tp = useStrings(placesStrings);
  const id = c.id;
  const subject = subjectOf(c);
  // The files program's own address (the computers page's programUrl for 'files'): '' when it is not known.
  const base = portAddress({ id: c.project_id }, { id: c.id, server_name: routingNode(c) }, 1, 'files');
  const lifecycle = computerStanding(c);
  const running = lifecycle === 'running';
  const live = running && !!base && placed(c);
  const backends = useBackends(c, live);
  // Read again every few seconds while something on the computer is moving: an upload or delivery of a pending
  // upload, or a folder syncing. Files held for a person (pending) move only when someone acts: the 30 s read.
  const [moving, setMoving] = useState(false);
  const mounts = useMounts(c, live, moving);
  // The clock the "last checked" words read: ticks while shown, so old words say they are old without a new read.
  const now = useNow(true, STALE_MS / 6);
  const held = useHeld(c, live, moving);
  const nowMoving = !!held.data?.items.some((h) => h.state !== 'pending') || !!mounts.data?.items.some((m) => { const st = syncOf(m); return st === 'syncing'; });
  useEffect(() => setMoving(nowMoving), [nowMoving]);
  const pick = (i: Record<string, unknown>) => i.computer === id;
  // core's coreSource mutation keeps its last variables (the keys, in the connect body) until it is reset or the
  // hook unmounts: the add form resets it as soon as the send settles (ConnectDrawer `forget`).
  const connectM = useConnect();
  const connect = useRunner(connectM, { lock: CONNECT_LOCK, pick, vars: (i): ConnectVars => ({ ...subject, type: String(i.type ?? '') as ProviderId, body: {} }) });
  const mount = useRunner(useMount(), { lock: MOUNT_LOCK, pick, vars: (i) => ({ ...subject, backend: String(i.backend ?? ''), label: String(i.label ?? ''), leaf: String(i.leaf ?? '') }) });
  const unmount = useRunner(useUnmount(), { lock: UNMOUNT_LOCK, pick, vars: (i) => ({ ...subject, mount: String(i.mount ?? ''), label: String(i.label ?? '') }) });
  const remove = useRunner(useRemove(), { lock: REMOVE_LOCK, pick, vars: (i) => ({ ...subject, backend: String(i.backend ?? ''), name: String(i.name ?? '') }) });
  const own = {
    connect: ownHold('connect', useHeldChangeOf(CONNECT_LOCK, pick)),
    mount: ownHold('mount', useHeldChangeOf(MOUNT_LOCK, pick)),
    unmount: ownHold('unmount', useHeldChangeOf(UNMOUNT_LOCK, pick)),
    remove: ownHold('remove', useHeldChangeOf(REMOVE_LOCK, pick)),
  };

  // Add storage has one address in the whole Hub (?win=storage), so any page can link to it.
  // Its own place in the address (?win=storage). Closing passes the window's guard: it has asked about typed details itself.
  const [win, setWin] = useSearchParam('win');
  const adding = win === 'storage';
  const setAdding = (on: boolean) => { if (on !== adding) setWin(on ? 'storage' : undefined, on ? undefined : { replace: true, gone: true }); };
  const before = useRef(id);
  const [opening, setOpening] = useState<Backend | null>(null);
  const [closing, setClosing] = useState<Mount | null>(null);
  const [removing, setRemoving] = useState<Backend | null>(null);
  const [testing, setTesting] = useState<string | null>(null);
  // The folder this page opened last, by its own id, and when that was known: its row leads the list, under the message that
  // it is open. `label`: its name until the list has it. `over`: a read had it closed, failed or gone, so the message is over
  // for good; its row keeps its place.
  const [opened, setOpened] = useState<{ id: string; label: string; at: number; over?: true } | null>(null);
  // The computer shown now, for an answer that comes after another one was picked.
  const shownId = useRef(id);
  shownId.current = id;
  // The one storage being tested (a read: no write right needed); its rows show the answer.
  const test = useBackendTest(c, testing ?? '', testing !== null);
  // Nothing kept from another computer: open forms, questions, tests and the last outcomes.
  useEffect(() => {
    // Not on the first drawing: the address may have opened the window.
    if (before.current !== id) setAdding(false);
    before.current = id;
    setOpening(null);
    setClosing(null);
    setRemoving(null);
    setTesting(null);
    setOpened(null);
    setUnread(false);
    connectM.reset();
    connect.reset();
    mount.reset();
    unmount.reset();
    remove.reset();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id]);

  const bItems = useMemo(() => backends.data?.items ?? [], [backends.data]);
  const mItems = useMemo(() => mounts.data?.items ?? [], [mounts.data]);
  const refresh = () => {
    void backends.refetch();
    void mounts.refetch();
    // Closing a folder keeps what it could not upload (uploads=keep): it shows as waiting.
    void held.refetch();
    ways?.again();
  };
  /** The folder an open made whose answer did not say which: in a list read now that has just one it can be. Its form closes
   *  then; with none found nothing is said. */
  const findOpened = async (sent: MountSent) => {
    const l = await mounts.refetch();
    const found = l.isSuccess ? mountFound(l.data.items, sent) : null;
    if (!found || shownId.current !== id) return;
    setOpening(null);
    setOpened({ id: found.id, label: sent.label, at: Date.now() });
  };
  // An open whose answer was lost ends once a list proves it, by Check again or by the read core sends for it: then it ends as
  // any other. One the person stopped tracking may be found the same way, and is open then.
  const lost = mount.held ? JSON.stringify([mount.held.backend, mount.held.leaf, mount.held.label]) : null;
  const lostBefore = useRef<string | null>(null);
  useEffect(() => {
    const was = lostBefore.current;
    lostBefore.current = lost;
    if (lost !== null || was === null) return;
    const [backend, leaf, label] = (JSON.parse(was) as unknown[]).map((x) => (typeof x === 'string' ? x : ''));
    void findOpened({ backend: backend ?? '', leaf: leaf ?? '', label: label ?? '' });
    // eslint-disable-next-line react-hooks/exhaustive-deps -- only the held open's end counts
  }, [lost]);
  const busyRows = !canWrite || !live;
  // Opening and removing wait for each other, and for both lists read whole: whether a folder is open decides
  // whether a removal is offered.
  // A list whose last read failed counts as unread, even with an older copy still shown.
  const backendsWhole = !backends.isError && !!backends.data?.complete;
  const listsWhole = backendsWhole && !mounts.isError && !!mounts.data?.complete;
  // A removal holds this from its confirmation, through its fresh reads, until its send settles.
  const [removeChecking, setRemoveChecking] = useState(false);
  const removeGate = useRef(false);
  const mountLocked = mount.busy || mount.held !== null;
  const unmountLocked = unmount.busy || unmount.held !== null;
  const removeLocked = removeChecking || remove.busy || remove.held !== null;
  const rowLocked = mountLocked || removeLocked || !listsWhole;
  // What the locks are now, for a removal that resumes after its reads (its own render's values are old by then).
  const mountNow = useRef(mountLocked);
  mountNow.current = mountLocked;
  const [unread, setUnread] = useState(false);
  /** false once this tab is left: a removal still reading then sends nothing, whoever else keeps the lists read. */
  const isHere = useRef(true);
  useEffect(() => {
    isHere.current = true;
    return () => { isHere.current = false; };
  }, []);

  // The row's Close rule, also for a confirmation opened before it changed (a fresh read failing meanwhile).
  const closeBlocked = busyRows || unmountLocked || mounts.isError;
  const closeNow = (m: Mount) => {
    setClosing(null);
    if (closeBlocked) return;
    void unmount.run({ ...subject, mount: m.id, label: m.label || m.path }).then((r) => { if (r.outcome === 'done') closedNow(m.id); });
  };
  /** A folder is closed for certain: nothing here says it is open, or shows files of it from before. */
  const closedNow = (gone: string) => {
    setOpened((was) => (was?.id === gone ? null : was));
    ways?.closed();
    refresh();
  };
  const removeNow = async (b: Backend) => {
    setRemoving(null);
    setUnread(false);
    if (rowLocked || removeGate.current) return;
    removeGate.current = true;
    setRemoveChecking(true);
    try {
      // Never a removal of storage with a folder open: both lists are read again first, and it goes only if both
      // reads succeeded, whole, and neither shows a folder of it, and no folder of this page is being opened.
      const still = () => isHere.current;
      const [fb, fm] = await Promise.all([readBeforeSend(backends.refetch, still), readBeforeSend(mounts.refetch, still)]);
      if (!fb?.data.complete || !fm?.data.complete) {
        setUnread(true);
        return;
      }
      const cur = fb.data.items.find((x) => x.id === b.id);
      if (!cur || isMounted(cur, fm.data.items) || mountNow.current) return;
      const r = await remove.run({ ...subject, backend: cur.id, name: backendNameId(t, cur) });
      if (r.outcome === 'done' || removedInPart(r)) { ways?.closed(); refresh(); }
    } finally {
      removeGate.current = false;
      setRemoveChecking(false);
    }
  };

  // One row per storage and the folder it is open as: the same mount is never listed twice.
  const rows = useMemo(() => {
    const out: Row[] = [];
    for (const b of bItems) {
      const ms = mItems.filter((m) => m.backend === b.id);
      if (ms.length === 0) out.push({ key: `b:${b.id}`, b, m: null });
      for (const m of ms) out.push({ key: `m:${m.id}`, b, m });
    }
    for (const m of mItems) if (!bItems.some((b) => b.id === m.backend)) out.push({ key: `m:${m.id}`, b: null, m });
    // The folder just opened comes first: it is what the person looks for next.
    const fresh = opened ? out.filter((r) => r.m?.id === opened.id) : [];
    return fresh.length ? [...fresh, ...out.filter((r) => r.m?.id !== opened?.id)] : out;
  }, [bItems, mItems, opened]);
  // The provider and account do not tell entries apart (two servers, one user name; sign-in storage): where two
  // read the same, the end of the id does.
  const nameOf = (b: Backend): string => {
    const n = backendName(t, b.type, b.user);
    return bItems.some((x) => x.id !== b.id && backendName(t, x.type, x.user) === n) ? backendNameId(t, b) : n;
  };

  // A row says a storage is not open, or a folder's storage is gone, only from a list read whole.
  const foldersWhole = !!mounts.data?.complete;
  const storageWhole = !!backends.data?.complete;
  /** A row's title: its storage's name, and which folder of it where that storage is open as several (logic.ts rowTitles). */
  const titles = rowTitles(rows.map(({ key, b, m }) => ({
    key, name: b ? nameOf(b) : storageWhole ? t('pu.noStorage') : t('row.storageUnread'), plain: b ? backendName(t, b.type, b.user) : '', label: m?.label ?? '', id: m?.id ?? b?.id ?? key,
  })), (name, end) => t('row.nameId', { name, id: end }));
  const rowName = (r: Row): string => titles.get(r.key) ?? '';

  // Every hook sits above the not-running return: a computer that starts or gains its address while shown renders
  // the same hooks in the same order.
  const testWord = !testing ? null : test.isFetching ? 'checking' : test.isError ? 'unknown' : test.data ?? null;
  /** A path as a row shows it: shortened in the middle only where Copy path gives it whole. */
  const pathText = (path: string): string => (ways ? shortPath(path) : path);
  /** The folder's words: where it is, after the name the person gave it where the row's title does not say that one already. */
  const folderText = (r: Row): string => {
    const { b, m } = r;
    if (!m) return b && b.mountPaths.length ? b.mountPaths.map(pathText).join(', ') : foldersWhole ? t('row.notMounted') : t('row.folderUnread');
    const told = !m.label || m.label === m.path || rowName(r).includes(m.label) || (!!b && !ownLabel(m.label, backendName(t, b.type, b.user)));
    return told ? pathText(m.path) : t('row.folder', { label: m.label, path: pathText(m.path) });
  };
  /** A row's own state in words, and the answer of its test while it is tested. */
  const ownState = ({ b, m }: Row): string => {
    const f = m ? FOLDER_PILL[m.status as keyof typeof FOLDER_PILL] : undefined;
    return f ? t(f.key) : !m && !(b && b.mountPaths.length) ? (foldersWhole ? t('row.notMounted') : t('row.folderUnread')) : '';
  };
  const testOf = ({ b }: Row): StorageRow['test'] => (b && b.id === testing && testWord ? { word: testWord, text: t(`test.pill.${testWord}`) } : undefined);
  /** The state column's words, for its width (RowState draws them). */
  const stateText = (r: Row): string => [ownState(r), testOf(r)?.text].filter(Boolean).join(' ');
  /** Line 2: the folder it is open as, its sync in a word or two, and the same folder in the computer's own files program, or
   *  why its files can't be opened; for storage not open yet, what to do. Each part is its own element, so the folder's words
   *  and the sync's words are each found as written. */
  const facts = (r: Row): ReactNode => {
    const { b, m } = r;
    if (m) {
      const sync = m.status === 'active' || m.status === 'mounting' ? syncShort(t, m) : '';
      const way = ways?.of(m);
      return (
        <>
          <RowNote>{folderText(r)}</RowNote>
          {sync ? SEP : null}
          {sync ? <RowNote>{sync}</RowNote> : null}
          {way?.why ? SEP : null}
          {way?.why ? <RowNote>{way.why}</RowNote> : null}
          {way?.url ? SEP : null}
          {ways && way?.url ? <ExtLink url={way.url} secret look="nav">{ways.words.outside}</ExtLink> : null}
        </>
      );
    }
    if (!b || !b.mountPaths.length) return foldersWhole ? t('row.openHint') : null;
    // Its storage says it is open there, and the list of folders, read whole, does not have it.
    return ways && foldersWhole ? <><RowNote>{folderText(r)}</RowNote>{SEP}<RowNote>{ways.words.unlisted}</RowNote></> : folderText(r);
  };
  // The ways are found out folder by folder: the cells are drawn anew when one of them changes, not with every render.
  const waysNow = rows.map(({ m }) => { const w = m ? ways?.of(m) : undefined; return w ? `${w.browse ? 1 : 0} ${w.url} ${w.why ?? ''}` : ''; }).join('|');
  const columns = useMemo(() => [
    // The row's mark: storage; red while its folder is not working.
    STORAGE_COL.display({ id: 'mark', meta: { list: 'lead', table: false }, cell: (x) => <Icon name="database" tone={x.row.original.m?.status === 'error' ? 'danger' : 'muted'} /> }),
    STORAGE_COL.display({ id: 'storage', header: t('col.storage'), meta: { pinned: true, list: 'primary', listWraps: true, label: t('col.storage') }, cell: (x) => rowName(x.row.original) }),
    // One quiet state: the folder's (open, opening, not working, closing), "Not open" for storage with no folder, and
    // a test's answer while its storage is tested.
    STORAGE_COL.display({
      id: 'state',
      header: t('col.state'),
      meta: { list: 'status', label: t('col.state'), size: 'fit', fitText: stateText, fitPad: 32 },
      cell: (x) => {
        const { b, m } = x.row.original;
        return <RowState m={m} closed={!m && !(b && b.mountPaths.length) ? (foldersWhole ? t('row.notMounted') : t('row.folderUnread')) : null} test={b && b.id === testing ? testWord : null} />;
      },
    }),
    // Line 2, one quiet note: where it is open and how its sync stands.
    STORAGE_COL.display({ id: 'folder', header: t('col.folder'), meta: { list: 'meta', listWraps: true, label: t('col.folder'), table: false }, cell: (x) => <RowNote>{facts(x.row.original)}</RowNote> }),
    // eslint-disable-next-line react-hooks/exhaustive-deps -- cell closures read current state when TanStack renders rows
  ], [t, bItems, mItems, testing, testWord, foldersWhole, storageWhole, waysNow, opened]);
  const reread = useCallback(() => { void backends.refetch(); void mounts.refetch(); ways?.again(); }, [backends, mounts, ways]);
  // The folder opened last, as the list has it now. Until a read since then has it, the message says it is opening; a read since
  // then without it, or one in which it failed or closes, ends the message: the row says that.
  const openedRow = opened ? rows.find((r) => r.m?.id === opened.id) : undefined;
  const openedStatus = openedRow?.m?.status;
  const openedOver = !!opened && (opened.over === true
    || (openedRow ? openedStatus === 'error' || openedStatus === 'unmounting' || openedStatus === 'unmounted' : foldersWhole && !mounts.isFetching && mounts.dataUpdatedAt > opened.at));
  useEffect(() => { if (openedOver) setOpened((was) => (was && !was.over ? { ...was, over: true } : was)); }, [openedOver]);
  const openedState = !opened || openedOver ? 'none' : !openedRow ? 'wait' : openedStatus === 'active' ? 'open' : openedStatus === 'mounting' ? 'wait' : 'none';
  // The empty list names the best-known storage kinds the picker connects, by the picker's own names.
  const known = useMemo(() => BEST_KNOWN.map((v) => { const k = choiceOf(v); return k ? choiceLabel(t, k) : v; }), [t]);

  if (!running || !base || !placed(c)) {
    // A paused computer is resumed, not started: it says so and offers no Start. One that is starting, failed, unclear,
    // expired, deleted or on a reinstalled server is not "stopped" either: the shared words for it, and no Start.
    const paused = lifecycle === 'paused';
    if (!running && !paused && lifecycle !== 'stopped') {
      return (
        <AnatomySection id="storage" title={t('backends.title')}>
          <ComputerRequired inline state="stopped" lifecycle={lifecycle} name={c.name} computerId={c.id} action={null} />
        </AnatomySection>
      );
    }
    const start: ActionSpec | undefined = !running && !paused && onStart ? { id: 'start', label: t('start'), icon: 'play', onPress: onStart } : undefined;
    return (
      <AnatomySection
        id="storage"
        title={t('backends.title')}
        state={{ kind: 'notHere', icon: paused ? 'pause' : !running ? 'stop' : 'link', title: paused ? t('paused.title') : !running ? t('notRunning.title') : t('noAddress.title'), body: paused ? t('paused.body') : !running ? t('notRunning') : t('noAddress'), ...(start ? { action: start } : {}) }}
      />
    );
  }

  const writeWhy = !canWrite ? t('noWrite') : !listsWhole ? t('why.unread') : mountLocked || removeLocked ? t('why.busy') : undefined;
  const closeWhy = !canWrite ? t('noWrite') : unmountLocked ? t('why.busy') : mounts.isError ? t('why.unread') : undefined;
  const off = (why: string | undefined) => (why ? { isDisabled: true, disabledReason: why } : {});
  const rowActions = (r: Row): RowActionEntry[] => {
    const { b, m } = r;
    const name = b ? nameOf(b) : '';
    const unknownSync = !!m && syncUnknown(m);
    const way = m ? ways?.of(m) : undefined;
    const browse = way?.browse;
    // Every path the row shows, whole: the folder's own, or those its storage alone tells of.
    const paths = m ? [m.path] : b?.mountPaths ?? [];
    return [
      ...(ways && browse ? [
        { id: 'files', label: ways.words.browseName(rowName(r)), rowOpen: true as const, onAction: browse },
        { id: 'browse', label: ways.words.browseName(rowName(r)), short: ways.words.browse, inline: true, onAction: browse },
      ] : []),
      ...(b ? [{ id: 'open', label: draw && m ? t('row.mount') : t('row.mountName', { name }), short: t('row.mount'), inline: !m, opens: true, onAction: () => { mount.reset(); setOpened(null); setOpening(b); }, ...off(writeWhy) }] : []),
      ...(ways || draw ? paths.map((path) => ({ id: `copy-path:${path}`, label: !ways ? t('row.copyPath') : paths.length > 1 ? ways.words.copyPathOf(shortPath(path)) : ways.words.copyPath, icon: 'copy' as const, copy: path, onAction: () => undefined })) : []),
      // Reads only: the folder list again, and with it whether the folders that couldn't be checked open.
      ...(unknownSync || way?.again ? [{ id: 'check', label: t('held.check'), inline: true, onAction: () => { void mounts.refetch(); ways?.again(); }, ...off(mounts.isFetching ? t('why.reading') : undefined) }] : []),
      ...(b ? [{ id: 'test', label: t('row.test'), onAction: () => (testing === b.id ? void test.refetch() : setTesting(b.id)), ...off(testing === b.id && test.isFetching ? t('test.checking') : undefined) }] : []),
      ...(more?.actions({ b, m, name: rowName(r), open: !!b && isMounted(b, mItems), why: writeWhy }) ?? []),
      ...(m ? ['-' as const, { id: 'close', label: t('m.unmount'), tone: 'danger' as const, opens: true, onAction: () => setClosing(m), ...off(closeWhy) }] : []),
      ...(b ? [...(m ? [] : ['-' as const]), { id: 'remove', label: t('row.remove'), tone: 'danger' as const, opens: true, onAction: () => setRemoving(b), ...off(isMounted(b, mItems) ? t('row.removeBlocked') : writeWhy) }] : []),
    ];
  };

  const openedWay = openedState === 'open' && openedRow?.m ? ways?.of(openedRow.m) : undefined;
  const openedName = openedRow ? rowName(openedRow) : opened?.label ?? '';
  /** A folder was opened on this computer: which one, the program's own answer says (`made`). */
  const openedNow = (sent: MountSent, made: { id: string } | null) => {
    if (shownId.current !== id) return;
    setOpening(null);
    if (made) setOpened({ id: made.id, label: sent.label, at: Date.now() });
    refresh();
    if (!made) void findOpened(sent);
  };
  const checkMount = async () => { if (await mount.check()) refresh(); };
  /** Add storage: what it connected is opened as a folder of the name typed there. A connection the answer does not name is never
   *  guessed from the list: the window closes and the list shows it. One open as a folder already keeps that folder. */
  const openAdded = async (made: { id: string } | null, label: string): Promise<Opened> => {
    const [l, f] = await Promise.all([backends.refetch(), mounts.refetch()]);
    const b = made && l.isSuccess ? l.data.items.find((x) => x.id === made.id) : undefined;
    if (shownId.current !== id || !b) return null;
    const there = f.isSuccess ? f.data.items.find((m) => m.backend === b.id) : undefined;
    if (there) { setOpened({ id: there.id, label: there.label, at: Date.now() }); return { kind: 'open' }; }
    const go = async (): Promise<Opened> => {
      const sent: MountSent = { backend: b.id, label, leaf: folderLeaf(label) };
      const r = await mount.run({ ...subject, ...sent });
      if (r.outcome !== 'done') return { kind: 'half', again: go };
      openedNow(sent, mountMade(r.data));
      return { kind: 'open' };
    };
    return go();
  };

  const unreadB = (backends.isError && !backends.data?.listed) || (!!backends.data && !backends.data.listed);
  const unreadM = (mounts.isError && !mounts.data?.listed) || (!!mounts.data && !mounts.data.listed);
  const fetching = backends.isFetching || mounts.isFetching;
  // Both lists make one table: it is whole only when both are; an older copy still shown says so (Add, Open and
  // Remove wait for a whole fresh read: backendsWhole, listsWhole).
  const state: SectionState = unreadB || unreadM
    ? { kind: 'failed', error: unreadB ? backends.error : mounts.error, onRetry: reread, busy: fetching }
    : !backends.data || !mounts.data
      ? { kind: 'loading', variant: 'table', rows: 2 }
      : backends.isError || mounts.isError
        ? { kind: 'stale', shown: rows.length, error: backends.isError ? backends.error : mounts.error, onRetry: reread, busy: fetching }
        : !backends.data.complete || !mounts.data.complete
          ? { kind: 'partial', shown: rows.length, onRecheck: reread, busy: fetching }
          : { kind: 'ready' };
  const addAction: ActionSpec = { id: 'add', label: t('add'), icon: 'plus', opens: 'dialog', onPress: () => { connect.reset(); setAdding(true); }, ...(!canWrite ? { disabledReason: t('noWrite') } : !listsWhole ? { disabledReason: [backends, mounts].every((q) => q.data || q.isError) ? t('why.unread') : t('why.reading') } : {}) };
  // Show the glance strip only when something is connected, open, waiting, or unread; when empty, show disk use inline.
  const showGlance = bItems.length > 0 || mItems.length > 0 || (held.data?.items.length ?? 0) > 0
    || unreadB || unreadM || backends.isError || mounts.isError
    || (!!backends.data && !backends.data.complete) || (!!mounts.data && !mounts.data.complete);

  /** For a page that draws the rows: the name and the words the Files page has for the same storage. Where the folder lies is said
   *  only by Copy path. */
  const drawn = (r: Row): StorageRow => {
    const test = testOf(r);
    const { name, which } = storageName(tp, t, r.b ?? undefined, r.m ?? undefined, bItems, mItems);
    const sync = r.m && (r.m.status === 'active' || r.m.status === 'mounting') ? syncShort(t, r.m) : '';
    return {
      key: r.key, name: r.b || storageWhole ? name : rowName(r), type: r.b?.type ?? '', stateText: ownState(r), note: r.m ? [which, sync].filter(Boolean).join('\u00a0· ') : facts(r), actions: rowActions(r),
      state: r.m ? FOLDER_STATE[r.m.status as keyof typeof FOLDER_STATE] ?? 'unknown' : !foldersWhole || r.b?.mountPaths.length ? 'unknown' : 'closed',
      ...(test ? { test } : {}),
    };
  };
  const waiting = <PendingSection c={c} canWrite={canWrite} live={live} held={held} backends={bItems} mounts={mItems} storageWhole={backendsWhole} foldersWhole={!mounts.isError && !!mounts.data?.complete} {...(drawWaiting ? { draw: drawWaiting } : {})} />;

  return (
    <Stack>
      {draw ? null : showGlance ? (
        <StorageGlance backends={backends.data} mounts={mounts.data} unreadB={unreadB || backends.isError} unreadM={unreadM || mounts.isError} held={held} disk={disk} kinds={[...new Set(bItems.map((b) => backendName(t, b.type, '')))]} />
      ) : disk !== undefined ? (
        <Facts layout="line" label={t('glance.disk')} items={[diskFact(t, disk)]} />
      ) : null}
      {draw ? null : waiting}
      {more?.under(live)}
      <AnatomySection
        id="storage"
        title={t('backends.title')}
        {...(draw ? {} : { description: t('lede', { name: c.name || t('computer.this') }) })}
        actions={{ primary: addAction }}
        notices={
          <>
            {!canWrite ? <Band size="table">{t('noWrite')}</Band> : null}
            {connect.held && !adding ? (
              <HeldBand overlayId="files-storage-dismiss-confirm-connect"
                text={t('held.connect', { name: backendName(t, String(connect.held.type ?? ''), String(connect.held.user ?? '')) })}
                readOnly={!own.connect}
                dismissBody={dismissBodyFor(t, String(connect.held.type ?? ''))}
                onCheck={async () => { if (await connect.check()) refresh(); }}
                attempt={connect.hold}
                onDismiss={connect.dismiss}
              />
            ) : null}
            {unread ? (
              <Band tone="warn" size="table" /* noDetails: the reads failed, and the table's own state shows their error */>
                {t('remove.unread')}
              </Band>
            ) : null}
            {remove.held ? (
              <HeldBand overlayId="files-storage-dismiss-confirm-remove" text={t('held.remove', { name: String(remove.held.name ?? '') })} readOnly={!own.remove} onCheck={async () => { if (await remove.check()) { ways?.closed(); refresh(); } }} attempt={remove.hold} onDismiss={remove.dismiss} />
            ) : (
              <Outcome outcome={remove.outcome} doneText={t('remove.done')} detail={removedInPart(remove.outcome) ? t('remove.partial') : undefined} />
            )}
            {mount.held && opening === null && !adding ? (
              <HeldBand overlayId="files-storage-dismiss-confirm-mount" text={t('held.mount', { name: String(mount.held.label ?? '') })} readOnly={!own.mount} onCheck={checkMount} attempt={mount.hold} onDismiss={mount.dismiss} />
            ) : null}
            {ways && opened && openedState !== 'none' ? (
              <Band
                tone={openedState === 'open' ? 'ok' : 'neutral'}
                size="table"
                onDismiss={() => setOpened(null)}
                /* noDetails: it says what went well, or waits for a read; no rejection to show */
                actions={openedWay?.browse ? <Button size="sm" literal onPress={openedWay.browse}>{ways.words.browse}</Button> : undefined}
              >
                {[openedState === 'open' ? ways.words.opened(openedName) : ways.words.opening(openedName), openedWay?.why ?? ''].join(' ').trim()}
              </Band>
            ) : null}
            {unmount.held ? (
              <HeldBand overlayId="files-storage-dismiss-confirm-unmount" text={t('held.unmount', { name: String(unmount.held.label ?? '') })} readOnly={!own.unmount} onCheck={async () => { const gone = String(unmount.held?.mount ?? ''); if (await unmount.check()) closedNow(gone); }} attempt={unmount.hold} onDismiss={unmount.dismiss} />
            ) : (
              <Outcome outcome={unmount.outcome} doneText={t('unmount.done')} />
            )}
          </>
        }
        state={state}
        note={mounts.data && staleRead(mounts.dataUpdatedAt, now) ? t('mounts.checked', { time: formatRelative(mounts.dataUpdatedAt, now) }) : undefined}
        flush
      >
        {draw && rows.length > 0 ? draw(rows.map(drawn)) : <DataTable
          label={t('backends.title')}
          data={rows}
          columns={columns}
          getRowId={(r) => r.key}
          fill={false}
          bare
          noViewMenu
          presentation="list"
          railLayout={{ standalone: true }}
          sortParam={false}
          countLabel={(n) => t('rows.count', { count: n })}
          empty={<EmptyState icon="link" size="sm" picture={<Drawing art={artDrive} />} title={t('backends.empty')} body={<EmptyBody names={known} more={STORAGE_KINDS - known.length} />} />}
          actions={rowActions}
        />}
      </AnatomySection>
      {draw ? waiting : null}

      <AddStorage
        key={id}
        c={c}
        isOpen={adding && canWrite && live}
        onClose={() => setAdding(false)}
        connect={{ runner: connect, own: own.connect, check: async () => { if (await connect.check()) refresh(); } }}
        mount={{ runner: mount, own: own.mount, check: checkMount }}
        forget={connectM.reset}
        canSend={canWrite && live && listsWhole && !mountLocked && !removeLocked}
        why={writeWhy}
        mounts={mItems}
        open={(made, _type, label) => openAdded(made, label)}
        show={openedWay?.browse}
      />
      <MountDrawer
        c={c}
        backend={opening}
        mounts={mItems}
        onClose={() => setOpening(null)}
        runner={mount}
        ownHold={own.mount}
        canSend={canWrite && live && listsWhole && !removeLocked}
        name={opening ? nameOf(opening) : ''}
        onDone={(sent, data) => openedNow(sent, mountMade(data))}
        onCheck={checkMount}
      />
      <ConfirmDialog sign="disk"
        overlayId="files-storage-close-confirm"
        isOpen={closing !== null}
        onOpenChange={(o) => !o && setClosing(null)}
        title={t('unmount.title', { name: closing?.label || closing?.path || '' })}
        body={t('unmount.body', { path: closing?.path ?? '', name: c.name || t('computer.this') })}
        confirmIcon="x"
        confirmLabel={t('unmount.go')}
        tone="danger"
        confirmDisabled={closeBlocked}
        onConfirm={() => { if (closing) closeNow(closing); }}
      />
      <ConfirmDialog sign="disk"
        overlayId="files-storage-remove-confirm"
        isOpen={removing !== null}
        onOpenChange={(o) => !o && setRemoving(null)}
        title={t('remove.title', { name: removing ? backendNameId(t, removing) : '' })}
        body={t('remove.body', { name: removing ? backendNameId(t, removing) : '', computer: c.name || t('computer.thisStart'), on: c.name || t('computer.this') })}
        confirmIcon="trash"
        confirmLabel={t('remove.go')}
        tone="danger"
        onConfirm={() => { if (removing) void removeNow(removing); }}
      />
    </Stack>
  );
}

/** "At a glance": counts from the reads the tab already makes, and the computer's own disk when the host gives it.
 *  A list not read says "Can't tell"; one read in part says "At least". */
function StorageGlance({ backends, mounts, unreadB, unreadM, held, disk, kinds }: {
  backends: Listed<Backend> | undefined; mounts: Listed<Mount> | undefined; unreadB: boolean; unreadM: boolean; held: HeldQuery; disk: StorageExtras['disk']; kinds: readonly string[];
}) {
  const t = useStrings(strings);
  const count = (l: Listed<unknown> | undefined, unreadL: boolean, words: (n: number) => string): string =>
    unreadL ? t('glance.cantTell') : !l ? t('glance.reading') : l.complete ? (l.items.length ? words(l.items.length) : t('glance.none')) : t('glance.atLeast', { value: words(l.items.length) });
  const h = held.data;
  const files = h ? h.items.reduce((a, x) => a + x.files, 0) : 0;
  const bytes = h ? h.items.reduce((a, x) => a + x.bytes, 0) : 0;
  // A folder whose sync is not known, or a folder list not read whole, may hold files that wait: the waiting list alone is
  // not the whole of it then.
  const whole = !!h?.complete && !unreadM && !!mounts?.complete && !mounts.items.some(syncUnknown);
  const waiting = held.isError || (h && !h.listed) ? t('glance.cantTell')
    : !h || (!mounts && !unreadM) ? t('glance.reading')
    : h.items.length === 0 ? (whole ? t('glance.nothing') : t('glance.cantTell'))
    : (whole ? (x: string) => x : (x: string) => t('glance.atLeast', { value: x }))(files === 1 ? t('pu.count.one', { size: formatBytes(bytes) }) : t('pu.count.many', { files, size: formatBytes(bytes) }));
  // Under each figure, what it counts (the kinds of storage: the first two, then how many more), or what to do while it is
  // none. Never a row's own name or path again: the list under the plate says those, once.
  const named = (list: readonly string[]): string => (list.length > NAMED ? t('glance.more', { names: list.slice(0, NAMED).join(', '), count: list.length - NAMED }) : list.join(', '));
  // Only a folder the list says is open counts as open (opening, closing or failed ones do not).
  const open = mounts ? mounts.items.filter((m) => m.status === 'active') : [];
  const read = (l: Listed<unknown> | undefined, unreadL: boolean) => !unreadL && !!l;
  const items: PlateStat[] = [
    { label: t('glance.storage'), value: count(backends, unreadB, (n) => t('glance.storage.n', { count: n })), ...(read(backends, unreadB) ? { detail: kinds.length ? t('glance.storage.kinds', { kinds: named(kinds) }) : backends?.complete ? t('glance.storage.hint') : undefined } : {}) },
    { label: t('glance.folders'), value: count(mounts && { ...mounts, items: open }, unreadM, (n) => t('glance.folders.n', { count: n })), ...(read(mounts, unreadM) && !open.length && mounts?.complete ? { detail: t('glance.folders.hint') } : {}) },
    // "Nothing" is the waiting list's own answer, said only while the sync of every folder is known: whether a folder's files
    // have arrived is each row's sync word, never promised here (two lists, read at two times, can't say it for every file).
    { label: t('pu.title'), value: waiting, ...(h && h.listed && !held.isError && h.items.length ? { detail: t('glance.waiting.hint'), dot: 'warn' as const } : {}) },
    ...(disk === undefined ? [] : [diskPlateStat(t, disk)]),
  ];
  return <FeaturePlate id="storage-glance" label={t('glance.title')} items={items} />;
}
/** Between the facts of a row's second line. Its dot stays with the words before it: no line begins with one. */
const SEP = '\u00a0· ';
/** How many names a plate figure spells out before "+N more". */
const NAMED = 2;

/** A reading without a size (logic.ts diskOf): what is used of the server's disk, no meter; 0 of 0 was not measured. */
const diskUnsized = (t: T, used: number): string => (used > 0 ? t('glance.disk.ofServer', { used: formatBinaryBytes(used) }) : t('glance.cantTell'));

/** Format the computer's own disk reading as a FeaturePlate stat (words + meter detail). */
function diskPlateStat(t: T, disk: NonNullable<StorageExtras['disk']> | null): PlateStat {
  if (disk === 'reading') return { label: t('glance.disk'), value: t('glance.reading') };
  if (!disk || disk.total < 0) return { label: t('glance.disk'), value: t('glance.cantTell') };
  if (disk.total === 0) return { label: t('glance.disk'), value: diskUnsized(t, disk.used) };
  // The computer's own disk is sized in 1024s, like the size its plan names: read on that step, used and total alike.
  const words = t('glance.disk.n', { used: formatBinaryBytes(disk.used), total: formatBinaryBytes(disk.total) });
  return { label: t('glance.disk'), value: words, detail: <Meter value={(disk.used / disk.total) * 100} label={words} /> };
}

/** Format the computer's own disk reading as one inline Fact when nothing is connected. */
function diskFact(t: T, disk: NonNullable<StorageExtras['disk']> | null): Fact {
  if (disk === 'reading') return { label: t('glance.disk'), value: t('glance.reading') };
  if (!disk || disk.total < 0) return { label: t('glance.disk'), value: t('glance.cantTell') };
  if (disk.total === 0) return { label: t('glance.disk'), value: diskUnsized(t, disk.used) };
  const words = t('glance.disk.n', { used: formatBinaryBytes(disk.used), total: formatBinaryBytes(disk.total) });
  return { label: t('glance.disk'), value: words, meter: { value: (disk.used / disk.total) * 100, label: words } };
}

/** A row's state: its folder's (open, opening, not working, closing) and, while its storage is tested, the answer. */
function RowState({ m, closed, test }: { m: Mount | null; closed: string | null; test: 'checking' | 'unknown' | 'connected' | 'disconnected' | null }) {
  const t = useStrings(strings);
  const folder = m ? FOLDER_PILL[m.status as keyof typeof FOLDER_PILL] : undefined;
  return (
    <>
      {folder ? <StatusPill plain dot tone={folder.tone}><bdi>{t(folder.key)}</bdi></StatusPill> : null}
      {closed ? <StatusPill plain dot><bdi>{closed}</bdi></StatusPill> : null}
      {test ? ' ' : null}
      {test ? <StatusPill plain dot tone={TEST_TONE[test]}><bdi>{t(`test.pill.${test}`)}</bdi></StatusPill> : null}
    </>
  );
}
const FOLDER_PILL = {
  active: { tone: 'ok', key: 'm.active' },
  mounting: { tone: 'info', key: 'm.mounting' },
  error: { tone: 'danger', key: 'm.error' },
  unmounting: { tone: 'neutral', key: 'm.closing' },
  unmounted: { tone: 'neutral', key: 'm.closing' },
} as const satisfies Record<string, { tone: Tone; key: Key }>;
/** The same states by name, for a page that draws the row itself. */
const FOLDER_STATE = { active: 'open', mounting: 'opening', error: 'error', unmounting: 'closing', unmounted: 'closing' } as const satisfies Record<keyof typeof FOLDER_PILL, StorageRow['state']>;
const TEST_TONE = { checking: 'info', unknown: 'neutral', connected: 'ok', disconnected: 'warn' } as const satisfies Record<string, Tone>;

/** Whether what was written into a folder has arrived is not known: its row says "Sync unknown", or that it is closing or not
 *  working. (A folder that opens behind a waiting delivery is known: that delivery is in the waiting list.) */
const syncUnknown = (m: Mount): boolean => syncOf(m) === 'unknown' && !(m.status === 'mounting' && m.delivery.waitsOn);

/** A folder's sync state in a word or two; the row it stands in names the storage. */
export function syncShort(t: T, m: Mount): string {
  if (m.status === 'mounting' && m.delivery.waitsOn) return t('sync.opening');
  return t(`sync.${syncOf(m)}`);
}

type Runner<V> = ReturnType<typeof useRunner<V>>;

type HeldQuery = ReturnType<typeof useHeld>;
type HeldKind = 'deliver' | 'stop' | 'discard';
const HELD_LOCK = { deliver: DELIVER_LOCK, stop: STOP_LOCK, discard: DISCARD_LOCK } as const satisfies Record<HeldKind, string>;
const HELD_PILL = { pending: 'warn', uploading: 'info', delivering: 'info' } as const satisfies Record<Held['state'], Tone>;

/** What a delivery is about: the storage's account, told apart from another connection of the same one; the folder the files were
 *  written to ('' when it is closed); and how many files it sends, the ones that are whole. */
export interface DeliverNames { readonly account: string; readonly folder: string; readonly files: number }

/** One item that waits, for a page that draws its own row. `type`: its storage's kind, '' when that is gone. */
export interface WaitingRow { readonly h: Held; readonly name: string; readonly type: string; readonly why: string; readonly actions: readonly RowActionEntry[] }

/** What waits on the computer (pending uploads). Deliver, stop and discard are each sent once; a lost answer holds
 *  them all (one change at a time here) until a fresh list proves it or its sender dismisses exactly that hold. A
 *  deliver or stop whose item is gone from the list is not proved: the band then says it was delivered or discarded
 *  and that this page cannot tell which, and only Dismiss ends it. Shown first, and only while
 *  something waits, the list could not be read whole, or one of its changes has something to say; proven empty, the
 *  glance says "Nothing" and the card is not drawn (its runners stay, so a hold is never lost).
 *    `only`: the items this place shows (a page about one storage shows that storage's); the changes that may have gone through
 *  show whatever they are of, as they hold every one. `onDeliver`: asks before a delivery itself, with what it is about and the way
 *  to send it; without it this section asks. `always`: drawn also when empty, and says so (the page that is about nothing else). */
export function PendingSection({ c, canWrite, live, held, backends, mounts, storageWhole, foldersWhole, only, onDeliver, delivery, always = false, draw }: {
  /** The Files page draws the list itself, once it was read whole (places/Waiting.tsx); every question and send stays here. */
  draw?: (rows: readonly WaitingRow[], says: ReactNode) => ReactNode;
  c: Computer; canWrite: boolean; live: boolean; held: HeldQuery; backends: readonly Backend[]; mounts: readonly Mount[]; storageWhole: boolean; foldersWhole: boolean;
  only?: (h: Held) => boolean; onDeliver?: (x: DeliverNames, send: () => void, id: string) => void; delivery?: { id: string | undefined; close: () => void }; always?: boolean;
}) {
  const t = useStrings(strings);
  const id = c.id;
  const subject = subjectOf(c);
  const pick = (i: Record<string, unknown>) => i.computer === id;
  const vars = (i: Record<string, unknown>): HeldVars => ({ ...subject, item: String(i.item ?? ''), name: String(i.name ?? ''), storage: String(i.storage ?? '') });
  const opts = (k: HeldKind) => ({ lock: HELD_LOCK[k], pick, vars, heldBy: (h: HeldChange) => storageHeldBy(k, h) });
  const run = { deliver: useRunner(useDeliver(), opts('deliver')), stop: useRunner(useStopHeld(), opts('stop')), discard: useRunner(useDiscard(), opts('discard')) };
  const [asking, setAsking] = useState<{ kind: HeldKind; item: Held; name: string } | null>(null);
  const [files, setFiles] = useState<{ item: Held; name: string } | null>(null);
  useEffect(() => {
    setAsking(null);
    setFiles(null);
    run.deliver.reset();
    run.stop.reset();
    run.discard.reset();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id]);
  const locked = (['deliver', 'stop', 'discard'] as const).some((k) => run[k].busy || run[k].held !== null);
  const listed = held.data?.items ?? [];
  const items = only ? listed.filter(only) : listed;
  const names = (h: Held): DeliverNames => {
    const b = backends.find((x) => x.id === h.backend);
    const m = mounts.find((x) => x.id === h.mount);
    const twin = !!b && backends.some((x) => x.id !== b.id && x.type === b.type && x.user === b.user);
    return { account: !b ? t('pu.noStorage') : twin ? backendNameId(t, b) : backendName(t, b.type, b.user), folder: m ? m.label || shortPath(m.path) : '', files: Math.max(0, h.files - h.incomplete) };
  };
  /** An item's storage by name ('' when it is no longer listed). */
  const storageOf = (h: Held): string => {
    const b = backends.find((x) => x.id === h.backend);
    return b ? backendName(t, b.type, b.user) : '';
  };
  /** An item by its folder, else its storage; neither found: "no longer connected" only when the storage list was read
   *  whole (else the storage is said not read; never an id). A folder not shown by a whole folder list is closed. */
  const nameOf = (h: Held): string => {
    const m = mounts.find((x) => x.id === h.mount);
    const storage = storageOf(h) || (storageWhole ? t('pu.noStorage') : t('row.storageUnread'));
    // A folder the item names that a folder list read in part (or not at all) did not show: never its storage's name
    // as though it were the folder.
    if (!m && h.mount && !foldersWhole) return t('pu.folderUnread', { storage });
    return m ? m.label || m.path : storage;
  };
  const send = (k: HeldKind, h: Held, name: string) => {
    setAsking(null);
    if (locked) return;
    void run[k].run({ ...subject, item: h.id, name, storage: storageOf(h) });
  };
  // Pressed a while after it was handed out: it goes by what is under way then.
  const sendNow = useRef(send);
  useEffect(() => { sendNow.current = send; });
  const band = (k: HeldKind) => {
    const r = run[k];
    if (!r.held) return <Outcome outcome={r.outcome} doneText={t(`pu.${k}.done`)} error={refusal(r.outcome)} />;
    const name = String(r.held.name ?? '');
    // Gone from the list: not delivered, not discarded, as far as this page can tell.
    const gone = heldGone(String(r.held.item ?? ''), held.data as Listed<Held> | undefined);
    const shown = { text: gone ? t('pu.gone', { storage: String(r.held.storage ?? '') || t('storage.unnamed') }) : t(`pu.held.${k}`, { name }), readOnly: r.elsewhere !== null, onCheck: () => r.check(), onDismiss: r.dismiss };
    // One overlay id per kind: a deliver, a stop and a discard can each be held at once.
    return k === 'deliver' ? <HeldBand overlayId="files-storage-dismiss-confirm-deliver" attempt={r.hold} {...shown} />
      : k === 'stop' ? <HeldBand overlayId="files-storage-dismiss-confirm-stop" attempt={r.hold} {...shown} />
      : <HeldBand overlayId="files-storage-dismiss-confirm-discard" attempt={r.hold} {...shown} />;
  };
  const why = !live ? t('notRunning') : !canWrite ? t('noWrite') : locked ? t('why.busy') : undefined;
  const off = (w: string | undefined) => (w ? { isDisabled: true, disabledReason: w } : {});
  const rowActions = (h: Held): RowActionEntry[] => {
    const name = nameOf(h);
    return [
      ...(h.state === 'pending' && h.deliverable ? [{ id: 'deliver', label: t('pu.deliverName', { name }), short: t('pu.deliver'), inline: true, opens: true, onAction: () => (onDeliver ? onDeliver(names(h), () => sendNow.current('deliver', h, name), h.id) : setAsking({ kind: 'deliver', item: h, name })), ...off(why) }] : []),
      { id: 'files', label: t('pu.files'), opens: true, onAction: () => setFiles({ item: h, name }), ...off(!live ? t('notRunning') : undefined) },
      ...(h.state !== 'pending' ? ['-' as const, { id: 'stop', label: t('pu.stop'), tone: 'danger' as const, opens: true, onAction: () => setAsking({ kind: 'stop', item: h, name }), ...off(why) }] : []),
      ...(h.state === 'pending' ? ['-' as const, { id: 'discard', label: t('pu.discard'), tone: 'danger' as const, opens: true, onAction: () => setAsking({ kind: 'discard', item: h, name }), ...off(why) }] : []),
    ];
  };
  const pendingKey = files ? 'files:' + files.item.id : asking ? asking.kind + ':' + asking.item.id : delivery?.id ? 'deliver:' + delivery.id : null;
  useQuestionAddress('files-waiting-', pendingKey, (key) => {
    if (!live || held.isError) return false;
    const kind = key.slice(0, key.indexOf(':'));
    if (kind !== 'files' && kind !== 'deliver' && kind !== 'stop' && kind !== 'discard') return false;
    const h = items.find((item) => item.id === key.slice(kind.length + 1));
    if (!h) return false;
    const question = rowActions(h).find((a) => a !== '-' && a.id === kind);
    if (!question || question === '-' || question.isDisabled) return false;
    question.onAction();
    return true;
  }, () => { setAsking(null); setFiles(null); delivery?.close(); });
  const whyOf = (h: Held): string => {
    const reasons = HELD_REASONS.filter((r) => h.reasons[r]).map((r) => t(`pu.reason.${r}`));
    return [reasons.length ? reasons.join('; ') : '', h.incomplete > 0 ? t('pu.incomplete', { n: h.incomplete }) : '', h.lastFailed ? t('pu.lastFailed') : ''].filter(Boolean).join(' ');
  };
  const columns = [
    HELD_COL.display({ id: 'mark', meta: { list: 'lead', table: false }, cell: () => <Icon name="upload" tone="warn" /> }),
    HELD_COL.display({ id: 'name', header: t('pu.col.name'), meta: { pinned: true, list: 'primary', listWraps: true, label: t('pu.col.name') }, cell: (x) => nameOf(x.row.original) }),
    HELD_COL.display({ id: 'state', header: t('pu.col.state'), meta: { list: 'status', label: t('pu.col.state') }, cell: (x) => <StatusPill plain dot tone={HELD_PILL[x.row.original.state]}>{t(`pu.pill.${x.row.original.state}`)}</StatusPill> }),
    // Line 2, one quiet note: how much waits and since when, then why it is held.
    HELD_COL.display({
      id: 'facts',
      meta: { list: 'meta', listWraps: true, table: false },
      cell: (x) => {
        const h = x.row.original;
        const why = whyOf(h);
        // Each fact is its own element, so each is found as written.
        return (
          <RowNote>
            <RowNote>{h.files === 1 ? t('pu.count.one', { size: formatBytes(h.bytes) }) : t('pu.count.many', { files: h.files, size: formatBytes(h.bytes) })}</RowNote>
            {SEP}
            <RowNote>{t('pu.since', { date: formatDate(h.since * 1000) })}</RowNote>
            {why ? SEP : null}
            {why ? <RowNote>{why}</RowNote> : null}
          </RowNote>
        );
      },
    }),
  ];
  const unreadH = held.isError || (!!held.data && !held.data.listed);
  const state: SectionState = unreadH
    ? { kind: 'failed', error: held.error, onRetry: () => void held.refetch(), busy: held.isFetching }
    : !held.data
      ? { kind: 'loading', variant: 'table', rows: 1 }
      : !held.data.complete
        ? { kind: 'partial', shown: items.length, onRecheck: () => void held.refetch(), busy: held.isFetching }
        : { kind: 'ready' };
  // Proven empty, with nothing of its own to say: the card is not drawn (the glance says "Nothing").
  const says = (['deliver', 'stop', 'discard'] as const).some((k) => run[k].held !== null || !!run[k].outcome);
  // Nor while the first read is out: a heading that goes away again would make everything under it jump.
  const quiet = !always && !held.isError && items.length === 0 && !says && (!held.data || (held.data.listed && held.data.complete));
  return (
    <>
      {quiet ? null : draw && state.kind === 'ready' ? (
        draw(items.map((h) => ({ h, name: nameOf(h), type: backends.find((x) => x.id === h.backend)?.type ?? '', why: whyOf(h), actions: rowActions(h) })), says ? <>{band('deliver')}{band('stop')}{band('discard')}</> : null)
      ) : (
        <AnatomySection
          id="storage-waiting"
          title={t('pu.title')}
          description={t('pu.lede')}
          notices={says ? <>{band('deliver')}{band('stop')}{band('discard')}</> : undefined}
          state={state}
          flush
        >
          <DataTable
            label={t('pu.title')}
            data={items}
            columns={columns}
            getRowId={(h) => h.id}
            fill={false}
            bare
            noViewMenu
            presentation="list"
            railLayout={{ standalone: true }}
            railTextWord
            sortParam={false}
            onRowAction={false}
            countLabel={(n) => t('pu.rows', { count: n })}
            empty={<EmptyState icon="check" size="compact" title={t('pu.empty')} />}
            actions={rowActions}
          />
        </AnatomySection>
      )}
      <ConfirmDialog sign="disk"
        overlayId="files-storage-pending-confirm"
        isOpen={asking?.kind === 'deliver' || asking?.kind === 'stop'}
        onOpenChange={(o) => !o && setAsking(null)}
        title={asking?.kind === 'stop' ? t('pu.stop.title') : t('pu.deliver.title')}
        body={asking?.kind === 'stop' ? t('pu.stop.body', { name: c.name || t('computer.this') }) : t('pu.deliver.body')}
        confirmIcon={asking?.kind === 'stop' ? 'stop' : 'upload'}
        confirmLabel={asking?.kind === 'stop' ? t('pu.stop.go') : t('pu.deliver.go')}
        tone={asking?.kind === 'stop' ? 'danger' : 'default'}
        onConfirm={() => { if (asking) send(asking.kind, asking.item, asking.name); }}
      />
      <DangerConfirm sign="disk"
        overlayId="files-storage-discard-confirm"
        isOpen={asking?.kind === 'discard'}
        onOpenChange={(o) => !o && setAsking(null)}
        title={t('pu.discard.title', { name: asking?.name ?? '' })}
        lose={[{ sign: 'folder', text: t('pu.discard.c1', { name: c.name || t('computer.this') }) }]}
        safe={t('pu.discard.c2')}
        confirmText={asking?.name ?? ''}
        confirmLabel={t('pu.discard.go')}
        onConfirm={() => { if (asking) send('discard', asking.item, asking.name); }}
      />
      <HeldFilesDrawer c={c} open={files} onClose={() => setFiles(null)} />
    </>
  );
}

/** The files of one pending upload, a page at a time, each downloadable as it is held (reads only). A short list of
 *  names with one small action each, with no footer (the header's x and Esc close it). */
function HeldFilesDrawer({ c, open, onClose }: { c: Computer; open: { item: Held; name: string } | null; onClose: () => void }) {
  const t = useStrings(strings);
  const [pages, setPages] = useState<string[]>(['']);
  const item = open?.item.id ?? '';
  useEffect(() => setPages(['']), [item, c.id]);
  return (
    <Drawer sign="disk" overlayId="files-storage-pending-files" resizeKey="computers-held-files" height="fit" isOpen={open !== null} onOpenChange={(o) => !o && onClose()} title={t('pu.files.title', { name: open?.name ?? '' })} size="md">
      {open ? (
        <>
          <HeldVerdict held={open.item} />
          <ul className={s.rows} aria-label={t('pu.files.title', { name: open.name })}>
            {pages.map((cursor, i) => (
              <HeldFilesPage key={cursor || '-'} c={c} item={item} cursor={cursor} last={i === pages.length - 1} onMore={(next) => setPages((p) => (p.includes(next) ? p : [...p, next]))} />
            ))}
          </ul>
        </>
      ) : null}
    </Drawer>
  );
}

/** The batch at the window's top, in plain lines without a box of its own: where the files are, with the one marked phrase
 *  for those that may be incomplete, then how many, how large and why held. */
function HeldVerdict({ held }: { held: Held }) {
  const t = useStrings(strings);
  const why = HELD_REASONS.filter((r) => (held.reasons[r] ?? 0) > 0).map((r) => t('pu.files.why', { reason: t(`pu.reason.${r}`), n: held.reasons[r] ?? 0 }));
  const facts: Fact[] = [
    { label: t('pu.files.f.files'), value: String(held.files) },
    { label: t('pu.files.f.size'), value: formatBytes(held.bytes) },
    ...(why.length ? [{ label: t('pu.files.f.why'), value: why.join(' · ') }] : []),
  ];
  return (
    <div role="group" aria-label={t('pu.files.verdict')}>
      <Stack gap={3}>
        <span>
      {held.incomplete > 0 ? (
        <>
          {t('pu.files.s.some')}
          <VerdictMark tone="warn">{t('pu.files.s.mark', { n: held.incomplete })}</VerdictMark>
          {t('pu.files.s.end')}
        </>
      ) : <span>{t('pu.files.s.all')}</span>}
        </span>
        <Facts layout="spec" columns={1} label={t('pu.files.verdict')} items={facts} />
      </Stack>
    </div>
  );
}

function HeldFilesPage({ c, item, cursor, last, onMore }: { c: Computer; item: string; cursor: string; last: boolean; onMore: (next: string) => void }) {
  const t = useStrings(strings);
  const q = useHeldFiles(c, item, cursor, true);
  if (q.isError || (q.data && !q.data.listed)) return <li><ErrorState size="compact" title={t('pu.files.error')} error={q.error} onRetry={() => void q.refetch()} retrying={q.isFetching} /></li>;
  if (!q.data) return <li><Skeleton rows={2} /></li>;
  if (!cursor && q.data.complete && !q.data.more && q.data.files.length === 0) return <li><EmptyState size="compact" title={t('pu.files.empty')} /></li>;
  return (
    <>
      {q.data.files.map((f) => <HeldFileRow key={f.key} c={c} item={item} f={f} />)}
      {!q.data.complete ? (
        <li>
          <Band tone="warn" size="table" actions={<Button size="sm" busy={q.isFetching} onPress={() => void q.refetch()}>{t('held.check')}</Button>} /* noDetails: rows the page could not read, not a rejection; no error to show */>
            {t('pu.files.partial')}
          </Band>
        </li>
      ) : null}
      {last && q.data.more ? (
        <li>
          <Button size="sm" variant="ghost" onPress={() => onMore(q.data!.cursor)}>{t('pu.files.more')}</Button>
        </li>
      ) : null}
    </>
  );
}

function HeldFileRow({ c, item, f }: { c: Computer; item: string; f: HeldFile }) {
  const t = useStrings(strings);
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<'' | 'terminal' | 'big' | 'failed'>('');
  const command = (computer: string, held: string) => cliCommand(heldFileArgs(computer, held, f), currentPlatformHosts());
  const get = async () => {
    setBusy(true);
    setNote('');
    const r = await downloadHeld(c, item, f);
    setBusy(false);
    if (r !== 'saved') setNote(r);
  };
  return (
    <li className={s.row}>
      <Stack gap={1}>
        <Row gap={2} align="center" wrap>
          <span className={s.name}>{f.name}</span>
          {!f.complete ? <StatusPill tone="warn">{t('pu.files.pill.incomplete')}</StatusPill> : null}
          {!f.exact ? <Tag>{t('pu.files.pill.inexact')}</Tag> : null}
        </Row>
        <RowNote>{[formatBytes(f.size), f.reason ? t(`pu.reason.${f.reason}`) : ''].filter(Boolean).join(' · ')}</RowNote>
        {!f.exact ? <RowNote>{t('pu.files.inexact')}</RowNote> : null}
        {note ? <RowNote>{note === 'terminal' ? t('pu.files.terminal') : note === 'big' ? t('pu.files.tooBig') : t('pu.files.failed')}</RowNote> : null}
        {note === 'terminal' ? <CodeBlock label={t('pu.files.command')} prompt lang="shell" wrap lines={[{ code: command(maskId(c.id), maskId(item)), copy: command(c.id, item) }]} /> : null}
      </Stack>
      <Button size="sm" variant="ghost" busy={busy} onPress={() => void get()}>{t('pu.files.download')}</Button>
    </li>
  );
}

/** What a folder was opened with: its storage, the folder made for it, and its name. */
interface MountSent { backend: string; leaf: string; label: string }

/** Open a backend as a folder: one name, unique on the computer, so a lost answer can be found again. `name`: the storage's,
 *  as the list calls it; `onDone`: with what was sent, and the program's answer. */
export function MountDrawer({ c, backend, name, mounts, onClose, runner, ownHold: mine, canSend, onDone, onCheck }: {
  c: Computer; backend: Backend | null; name: string; mounts: readonly Mount[]; onClose: () => void; runner: Runner<MountVars>; ownHold: boolean; canSend: boolean; onDone: (sent: MountSent, data: unknown) => void; onCheck: () => Promise<void>;
}) {
  const t = useStrings(strings);
  const td = useStrings(deskStrings);
  const [label, setLabel] = useState('');
  const [edited, setEdited] = useState(false);
  useEffect(() => {
    setLabel(backend ? suggestLabel(backendName(t, backend.type, backend.user), mounts) : '');
    setEdited(false);
    // A new list read never replaces what the person typed: only a new backend or computer does.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [backend?.id, c.id]);
  const clean = label.trim();
  const ok = !!backend && validLabel(clean, mounts);
  return (
    <Drawer sign="disk" overlayId="files-storage-open-folder" resizeKey="computers-storage-mount"
      isOpen={backend !== null}
      onOpenChange={(o) => !o && !runner.busy && onClose()}
      title={t('mount.title', { name })}
      why={t('mount.lede', { name: c.name || t('computer.this') })}
      safe={runner.held ? undefined : td('folder.safe')}
      size="sm" height="fit"
      dirty={edited && !runner.held && !runner.busy}
      guardParams={['win', 'sel', 'tab', 'place', 'a', 'acid']}
      footer={
        runner.held ? undefined : (
          <FormFooter
            dirty={ok}
            requireDirty={false}
            submitDisabled={!ok || !canSend}
            busy={runner.busy}
            busyLabel={t('mount.busy')}
            doneText={t('mount.done')}
            outcome={runner.outcome}
            onCheck={onCheck}
            submitLabel={t('mount.go')}
            onSubmit={() => {
              if (!backend || !ok || !canSend || runner.busy || runner.held) return;
              // Its folder is made now, once: a lost answer is found again by it (logic.ts mountProved).
              const sent: MountSent = { backend: backend.id, label: clean, leaf: folderLeaf(clean) };
              void runner.run({ ...subjectOf(c), ...sent }).then((r) => {
                if (r.outcome === 'done') onDone(sent, r.data);
              });
            }}
          />
        )
      }
    >
      {runner.held ? (
        <HeldBand overlayId="files-storage-dismiss-confirm-mount-form" text={t('held.mount', { name: String(runner.held.label ?? '') })} readOnly={!mine} onCheck={onCheck} attempt={runner.hold} onDismiss={runner.dismiss} />
      ) : (
        <Stack gap={4}>
          {/* The computer alone: where its new folder lies is the files program's to say. */}
          {c.name ? <PlaceLine computer={{ name: c.name, color: c.color }} /> : null}
          <TextField
            label={t('mount.label')}
            value={label}
            onChange={(v) => { setEdited(true); setLabel(v); }}
            // Locked from the press until the answer: what was typed meanwhile would be in neither the folder nor the form.
            isDisabled={runner.busy}
            maxLength={LABEL_MAX}
            description={t('mount.labelHelp', { name: c.name || t('computer.this') })}
            errorMessage={label && !validLabel(clean, mounts) ? t('mount.labelHelp', { name: c.name || t('computer.this') }) : undefined}
          />
        </Stack>
      )}
    </Drawer>
  );
}
