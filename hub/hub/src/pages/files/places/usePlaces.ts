// The places of one computer, read and worded: its home and the whole of it, its connected storage (one place per folder a
// storage is open as; one that is not open yet is a place too), and the folders other computers share with it. The reads are the
// Storage tab's and the shared folders' own (storage/data.ts, shares/data.ts), so both pages always say the same; the one read
// beside them is which folder the home is (homeFolder.ts, once per computer). The order is this file's own (inOrder, then the
// folders' names), never the one the computer happens to answer in, so a place is always where it was.
import { compareNatural, useComputerChoice, useNow, useStrings } from '@kit';
import { useEffect, useMemo, useRef, useState } from 'react';
import { hasAddress, isPaused, stateOf, useServed, type FilesComputer, type FilesComputers } from '../data';
import { useHome } from '../homeFolder';
import { useWhyWords } from '../reach/reach';
import { mountWhy, pathWhy } from '../reach/reach.pure';
import { useShares } from '../shares/data';
import { sharesUiOn } from '../shares/flag';
import { receiverOf, runningOf, shareLine, showsFiles } from '../shares/section';
import { shareState } from '../shares/state';
import shareStrings from '../shares/strings.en.json';
import { mountPathOk, type ShareRow } from '../shares/wire';
import { placed, useBackends, useDisk, useHeld, useMounts } from '../storage/data';
import { ownLabel, syncOf, type Backend, type Held, type Mount } from '../storage/logic';
import { backendName, provName } from '../storage/StorageTab';
import storageStrings from '../storage/strings.en.json';
import { useBatches, type Batch } from '../uploadRun';
import { rootOf, type PlaceRoot } from './frame';
import { addUp, heldOf, heldUploads, inOrder, NO_UPLOADS, sentHere, serviceIcon, strayOf, toldBy, unsent, uploadsAt, waitingOf, type Asked, type Place, type Uploads } from './places.pure';
import strings from './strings.en.json';

export interface KeyedRoot extends PlaceRoot { readonly key: string }
export interface PlacesRead {
  readonly here: readonly Place[];
  /** Where each place of this computer starts, for the folder bar and for which place a folder is in. */
  readonly roots: readonly KeyedRoot[];
  /** The computer's storage: read, being read, not readable, or the computer is not running. */
  readonly storage: 'ready' | 'reading' | 'failed' | 'asleep';
  /** The same, with how the uploads of its places stand, for the line over the list. */
  readonly asked: Asked;
  /** Every read about its uploads has ended, well or not. */
  readonly settled: boolean;
  readonly error: unknown;
  readonly retry: () => void;
  readonly disk: ReturnType<typeof useDisk>;
  readonly live: boolean;
  readonly backends: ReturnType<typeof useBackends>;
  readonly mounts: ReturnType<typeof useMounts>;
  readonly held: ReturnType<typeof useHeld>;
}

const NO_BACKENDS: readonly Backend[] = [];
const NO_MOUNTS: readonly Mount[] = [];
const NO_SHARES: readonly ShareRow[] = [];
const NO_HELD: readonly Held[] = [];
const NO_PATHS: readonly string[] = [];
/** Services whose name in the storage picker says more than a place's name should. */
const SHORT = { s3: 'service.s3', webdav: 'service.webdav', smb: 'service.smb' } as const;

/** The same array while its elements are the same. */
function useSame<T>(list: readonly T[]): readonly T[] {
  const was = useRef(list);
  if (was.current.length !== list.length || was.current.some((x, i) => x !== list[i])) was.current = list;
  return was.current;
}

/** What is said of uploads, in the list and the line over it, under a place's name and on its page: the same words and the same number
 *  for the same files. Files that were stopped among them could not all be said to have failed: together they are "not uploaded yet". */
export function uploadWords(t: ReturnType<typeof useStrings<typeof strings>>, up: Uploads): string {
  if (unsent(up)) return t(up.held ? 'loud.waiting' : 'loud.failed', { count: unsent(up) });
  if (up.moving) return t('up.moving', { count: up.moving });
  if (up.busy) return t('up.busy');
  return t(up.told === 'yes' ? 'up.none' : up.told === 'no' ? 'up.notKnown' : 'up.reading');
}

/** A few names, and how many more. */
export function useNames(most = 2): (names: readonly string[]) => string {
  const ts = useStrings(storageStrings);
  return (names) => (names.length > most ? ts('glance.more', { names: names.slice(0, most).join(', '), count: names.length - most }) : names.join(', '));
}

/** What is read of a computer: `all` of its places again and again, only what says how its `uploads` stand, or nothing (another
 *  reader of this computer hands its answer on). */
export type Reads = 'all' | 'uploads' | 'nothing';
export function usePlaces(c: FilesComputer, computers: FilesComputers, reads: Reads = 'all'): PlacesRead {
  const t = useStrings(strings);
  const say = useWhyWords();
  const ts = useStrings(storageStrings);
  const th = useStrings(shareStrings);
  const running = stateOf(c) === 'running';
  const live = running && hasAddress(c) && placed(c);
  const on = reads !== 'nothing';
  const all = reads === 'all';
  const backends = useBackends(c, live && on);
  const [moving, setMoving] = useState(false);
  const mounts = useMounts(c, live && on, moving);
  const held = useHeld(c, live && on, moving);
  const disk = useDisk(c, running && all);
  // Read again every few seconds while a folder opens or something uploads (as the Storage tab does).
  const nowMoving = !!held.data?.items.some((h) => h.state !== 'pending') || !!mounts.data?.items.some((m) => m.status === 'mounting' || syncOf(m) === 'syncing');
  useEffect(() => setMoving(nowMoving), [nowMoving]);
  const share = sharesUiOn() && all ? c.id : '';
  const received = useShares('received', 'this', share, false);
  const given = useShares('given', 'this', share, false);
  const home = useHome(c, live && all);
  const clock = useNow(true, 30_000);
  const now = Math.floor(clock / 1000);
  const sending: readonly Batch[] = useSame(useBatches(c.id));

  const bs = useMemo(() => inOrder(backends.data?.items ?? NO_BACKENDS), [backends.data]);
  const ms = mounts.data?.items ?? NO_MOUNTS;
  const hs = held.data?.items ?? NO_HELD;
  const heldTold = toldBy(held, clock);
  const foldersTold = toldBy(mounts, clock);
  const rs = received.data?.rows ?? NO_SHARES;
  const listed = computers.rows;
  const whole = !!mounts.data?.complete && !mounts.isError;
  const both = !!backends.data && !!mounts.data;
  // Whether the files program has each open folder at its path (as the Storage tab asks), for the computer whose places are read.
  const asks = useSame(all && live ? [...new Set([...ms.filter((m) => m.status === 'active').map((m) => m.path), ...rs.flatMap((r) => r.mountPath ?? [])])].filter((p) => pathWhy(p, undefined) === 'wait') : NO_PATHS);
  const { of: served } = useServed(c, asks);
  const servedNow = [...served].map(([p, s]) => `${p} ${s}`).join('|');
  /** Why a folder that is open can't be opened here; null while it can, and until its answer is here. */
  const noWay = (path: string) => { const why = pathWhy(path, served.get(path)); return why === 'wait' ? null : why; };

  const read = useMemo((): readonly Place[] => {
    const none = { who: '', loud: '', why: '', waiting: 0, holds: NO_PATHS, up: NO_UPLOADS };
    const out: Place[] = [
      { key: 'home', kind: 'home', icon: 'home', name: t('home'), note: t('home.note', { name: c.name }), path: home, tint: 'home', ...none },
      { key: 'top', kind: 'top', icon: 'server', name: t('disk', { name: c.name }), note: t('top.note', { name: c.name }), path: '/', tint: 'top', ...none },
    ];
    const service = (b: Backend): string => (b.type in SHORT ? t(SHORT[b.type as keyof typeof SHORT]) : provName(ts, b.type));
    const storage = (b: Backend | undefined, m: Mount | undefined, first: boolean): Place => {
      const named = b && m && ownLabel(m.label, backendName(ts, b.type, b.user)) ? m.label : '';
      const base = b ? b.user || service(b) : '';
      // What tells it apart, in words: which connection of the same account, and which folder of the same connection.
      const twins = b ? bs.filter((x) => x.type === b.type && x.user === b.user) : [];
      const same = b && m ? ms.filter((x) => x.backend === b.id) : [];
      const conn = b && twins.length > 1 ? ts('row.nameId', { name: base, id: b.id.slice(-6) }) : named ? base : b?.user ?? '';
      const label = m && same.length > 1 && !named ? (m.label && same.filter((x) => x.label === m.label).length === 1 ? m.label : ts('row.nameId', { name: base, id: m.id.slice(-6) })) : '';
      const which = label && twins.length > 1 ? [conn, label].join(' · ') : label || conn;
      // A row leads to a folder, which reads itself: a list that could not be read again is no reason to lead elsewhere.
      const no = m ? mountWhy(m.status, b?.type ?? null, true) ?? noWay(m.path) : null;
      const at = { backend: b, mount: m, first };
      const up = uploadsAt({ items: hs, told: heldTold }, at, ms, foldersTold);
      const quiet = !m && whole ? t('quiet.closed') : no === 'opening' ? t('quiet.opening') : no === 'closing' ? t('quiet.closing') : which;
      // A storage without a folder: from a whole list, it is not open; else that is not known.
      const why = no ? say(no) : m ? '' : whole ? ts('row.openHint') : mounts.isFetching ? ts('why.reading') : ts('why.unread');
      return {
        key: m ? `m:${m.id}` : `b:${b!.id}`, kind: 'storage', icon: b ? serviceIcon(b.type) : 'database',
        name: named || (b ? service(b) : ts('pu.noStorage')), who: '', note: quiet, loud: no === 'broken' ? t('loud.broken') : '',
        path: m?.path ?? null, why, waiting: waitingOf(hs, at, ms), holds: heldOf(hs, at, ms).map((h) => h.id), up, tint: b?.id ?? m?.backend ?? '', backend: b, mount: m,
      };
    };
    // Storage is listed once both of its lists are here: with one alone, a storage would read as closed and lead nowhere.
    for (const b of both ? bs : NO_BACKENDS) {
      const mine = ms.filter((m) => m.backend === b.id).sort(byName);
      if (mine.length === 0) out.push(storage(b, undefined, true));
      mine.forEach((m, i) => out.push(storage(b, m, i === 0)));
    }
    for (const m of both ? [...ms].sort(byName) : NO_MOUNTS) if (!bs.some((b) => b.id === m.backend)) out.push(storage(undefined, m, false));
    for (const row of [...rs].sort((x, y) => compareNatural(x.sourcePath, y.sourcePath) || compareNatural(x.id, y.id))) {
      const from = listed?.find((x) => x.id === row.sourceComputerId);
      const state = shareState(row, { now, sourceRunning: runningOf(from), targetRunning: running });
      const path = row.mountPath !== null && mountPathOk(row.mountPath) ? row.mountPath : null;
      const words = { from: from?.name ?? th('computer.unknown'), to: c.name };
      // It works, on this very computer, and its files program has it; else its state says why, or the program's answer does.
      const works = path !== null && showsFiles(state) && receiverOf(row, c, c) !== undefined;
      const no = works ? noWay(path) : null;
      const open = works && no === null;
      out.push({
        key: `s:${row.id}`, kind: 'shared', icon: 'share', name: row.sourcePath.split('/').filter(Boolean).at(-1) ?? row.sourcePath, who: '', note: open ? t('from', { name: words.from }) : t('quiet.notNow'), loud: '',
        path, why: open ? '' : no ? say(no) : th(`line.${shareLine(state, row)}`, words), waiting: 0, holds: NO_PATHS, up: NO_UPLOADS, tint: row.id, share: row, from: words.from,
      });
    }
    return out;
    // eslint-disable-next-line react-hooks/exhaustive-deps -- noWay reads what `servedNow` spells out
  }, [bs, ms, hs, heldTold, foldersTold, rs, both, listed, home, whole, mounts.isFetching, servedNow, now, running, c, t, say, ts, th]);

  const roots = useMemo((): KeyedRoot[] => read.flatMap((p) => (p.path === null ? [] : [{ key: p.key, computer: c.id, path: p.path, name: p.kind === 'top' ? c.name : p.name, readOnly: p.share?.mode === 'readonly' }])), [read, c.id, c.name]);
  // What this tab sends stands in the place its folder is in; then each place's line says what a person should know first.
  const here = useMemo((): readonly Place[] => read.map((p) => {
    const up = addUp(p.up, sentHere(sending.filter((b) => rootOf(roots, c.id, b.folder)?.key === p.key)));
    const loud = p.loud || (up.failed || up.held ? uploadWords(t, up) : '');
    const quiet = up.moving || up.busy ? uploadWords(t, up) : up.told === 'no' ? [p.note, uploadWords(t, up)].filter(Boolean).join(' · ') : p.note;
    return { ...p, up, loud, who: p.note, note: quiet };
  }), [read, roots, sending, c.id, t]);

  const failed = (backends.isError && !backends.data?.listed) || (mounts.isError && !mounts.data?.listed);
  const storage = !live ? 'asleep' : failed ? 'failed' : both ? 'ready' : 'reading';
  const gives = given.data?.rows.length;
  const gets = received.data?.rows.length;
  const shared = useMemo(() => (gives !== undefined && gets !== undefined ? { given: gives, received: gets } : null), [gives, gets]);
  const asked = useMemo((): Asked => ({ id: c.id, name: c.name, state: storage, places: here, shared, stray: both ? { ...heldUploads(strayOf(hs, bs, ms)), told: heldTold } : NO_UPLOADS }), [c.id, c.name, storage, here, shared, both, heldTold, hs, bs, ms]);
  return {
    here, roots, live, storage, asked,
    settled: !live || [backends, mounts, held].every((q) => !q.isFetching && (q.data !== undefined || q.isError)),
    error: backends.error ?? mounts.error,
    retry: () => { void backends.refetch(); void mounts.refetch(); void held.refetch(); },
    disk, backends, mounts, held,
  };
}
const byName = (x: Mount, y: Mount): number => compareNatural(x.label, y.label) || compareNatural(x.path, y.path);

/** Computers as places of the list, in the order the realm lists them. */
export function useComputerPlaces(list: readonly FilesComputer[]): readonly Place[] {
  const choice = useComputerChoice();
  const same = useSame(list);
  return useMemo(() => same.map((x): Place => {
    const row = choice(x);
    // A computer that runs says where it stands; one that does not says so.
    const note = row.stateKind === 'running' && !isPaused(x) ? row.city ?? row.state ?? '' : row.state ?? '';
    return { key: `c:${x.id}`, kind: 'computer', icon: 'computer', name: x.name, who: note, note, loud: '', path: null, why: '', waiting: 0, holds: NO_PATHS, up: NO_UPLOADS, tint: x.id, computer: x };
  }), [same, choice]);
}
