// The pure rules of the places list: what a place is, its addresses, what waits to be uploaded for one, and when a disk is
// nearly full. No React and no words; usePlaces.ts reads and words the places, PlacesPage.tsx draws them.
import type { IconName } from '@kit';
import type { FilesComputer } from '../data';
import { HOME_ITSELF, HOME_PATH } from '../logic';
import { browseHref } from '../reach/reach.pure';
import type { ShareRow } from '../shares/wire';
import { syncOf, type Backend, type Held, type HeldReason, type Mount } from '../storage/logic';
import type { Batch } from '../uploadRun';

/** Everything that holds files is a place: a folder of the computer shown (its home, the whole of it), a storage connected to
 *  it, a folder another computer shares with it, and each other computer. */
export type PlaceKind = 'home' | 'top' | 'storage' | 'shared' | 'computer';
export interface Place {
  /** Names the place in the address (`place=`) and in the list. */
  readonly key: string;
  readonly kind: PlaceKind;
  readonly icon: IconName;
  readonly name: string;
  /** Whose it is or where it comes from, in a few quiet words. */
  readonly who: string;
  /** Its quiet line in the list: `who`, or what its uploads do now. */
  readonly note: string;
  /** What needs the person now, in place of the note: files that wait, a folder that isn't working. '' when nothing does. */
  readonly loud: string;
  /** Where its files are on the computer shown; null while that is not known, or for another computer. */
  readonly path: string | null;
  /** Why its files can't be opened now, whole; '' when they can. */
  readonly why: string;
  /** Files of it that have not reached the storage, and the pending uploads they are in, by id. */
  readonly waiting: number;
  readonly holds: readonly string[];
  /** How its uploads stand, as far as its computer has said. */
  readonly up: Uploads;
  /** What tells this place apart by colour, the same wherever and however it is open. */
  readonly tint: string;
  readonly backend?: Backend | undefined;
  readonly mount?: Mount | undefined;
  readonly share?: ShareRow;
  /** The computer a shared folder comes from, by name. */
  readonly from?: string;
  readonly computer?: FilesComputer;
}

/** Files on their way into one place. `failed`: the upload did not go through; `held`: put aside until the person decides;
 *  `moving`: going now, or `busy` where their number is not said. `told`: whether the computer has said how the place stands at
 *  all; only then does nothing here mean that nothing waits. */
export interface Uploads {
  readonly failed: number;
  readonly held: number;
  readonly moving: number;
  readonly busy: boolean;
  readonly told: 'yes' | 'reading' | 'no';
}
export const NO_UPLOADS: Uploads = { failed: 0, held: 0, moving: 0, busy: false, told: 'yes' };
const TOLD = ['yes', 'reading', 'no'] as const;
export const addUp = (a: Uploads, b: Uploads): Uploads => ({
  failed: a.failed + b.failed, held: a.held + b.held, moving: a.moving + b.moving, busy: a.busy || b.busy,
  told: TOLD[Math.max(TOLD.indexOf(a.told), TOLD.indexOf(b.told))]!,
});
/** The files a person has to do something about: those that did not get through and those put aside. This one number is said of them
 *  everywhere (the line over the list, a place's row, the band over its folder), so no two sentences count the same files apart. */
export const unsent = (u: Uploads): number => u.failed + u.held;

/** The reasons that say an upload was tried and did not go through; the others say it was stopped or cut off. */
const FAILED: ReadonlySet<HeldReason> = new Set<HeldReason>(['upload_failing', 'metadata_unreadable', 'changed_on_storage', 'check_failed', 'cannot_verify']);
/** Pending uploads, as counts. */
export function heldUploads(items: readonly Held[]): Uploads {
  let out = NO_UPLOADS;
  for (const h of items) {
    if (h.state !== 'pending') { out = addUp(out, { ...NO_UPLOADS, moving: h.files }); continue; }
    const named = Object.entries(h.reasons).reduce((n, [reason, files]) => n + (FAILED.has(reason as HeldReason) ? files : 0), 0);
    const failed = h.lastFailed ? h.files : Math.min(h.files, named);
    out = addUp(out, { ...NO_UPLOADS, failed, held: h.files - failed });
  }
  return out;
}

/** How long an answer about uploads holds: three of the reads that repeat it. */
export const TOLD_MS = 90_000;
/** Whether a read has told: `no` when its last try failed or it did not come whole, `reading` before the first answer and once
 *  the last one is too old to speak for now. */
export function toldBy(q: { readonly data?: { readonly complete: boolean } | undefined; readonly isError: boolean; readonly dataUpdatedAt: number }, now: number): Uploads['told'] {
  if (q.isError || (q.data && !q.data.complete)) return 'no';
  return !q.data || now - q.dataUpdatedAt > TOLD_MS ? 'reading' : 'yes';
}

/** The pending uploads of a place (belongs), and how its open folder says it stands: the same files are in both while they are
 *  on their way, so the larger number counts. `list`: the computer's list of pending uploads and whether it has told;
 *  `folders`: whether its list of open folders has. */
export function uploadsAt(list: { readonly items: readonly Held[]; readonly told: Uploads['told'] }, at: At, mounts: readonly Mount[], folders: Uploads['told'] = 'yes'): Uploads {
  const known = heldUploads(list.items.filter((h) => belongs(h, at, mounts)));
  const m = at.mount;
  // A folder that isn't working says nothing of the files written to it.
  if (!m || m.status !== 'active') return { ...known, told: m?.status === 'error' ? 'no' : TOLD[Math.max(TOLD.indexOf(list.told), TOLD.indexOf(folders))]! };
  const sync = syncOf(m);
  const { uploads, pending } = m.delivery;
  const missing = Math.max(0, (pending?.count ?? 0) - known.failed - known.held - known.moving);
  return {
    failed: known.failed, held: known.held + missing, moving: Math.max(known.moving, uploads?.dirty ?? 0), busy: uploads?.state === 'busy',
    told: sync === 'unknown' ? 'no' : folders,
  };
}

/** The files this browser tab is sending: those of its batches into one place. One that may have gone through is not known. */
export function sentHere(batches: readonly Batch[]): Uploads {
  let out = NO_UPLOADS;
  for (const b of batches) for (const x of b.items) {
    const going = b.phase === 'running' && (x.state === 'queued' || x.state === 'hashing' || x.state === 'sending');
    if (going) out = addUp(out, { ...NO_UPLOADS, moving: 1, busy: true });
    else if (x.state === 'refused' || x.state === 'taken' || x.state === 'notSent') out = addUp(out, { ...NO_UPLOADS, failed: 1 });
    else if (x.state === 'unknown') out = addUp(out, { ...NO_UPLOADS, told: 'no' });
  }
  return out;
}

/** What is known of one computer's places: read, being read, not readable, or the computer is not running. `stray`: pending
 *  uploads whose storage is no longer among the places. */
export interface Asked {
  readonly id: string;
  readonly name: string;
  readonly state: 'ready' | 'reading' | 'failed' | 'asleep';
  readonly places: readonly Place[];
  readonly stray: Uploads;
  /** How many folders it gives and gets; null or absent while that is not known. */
  readonly shared?: { readonly given: number; readonly received: number } | null;
}
export interface Standing extends Uploads {
  /** What a person should know first. `none` only when every computer asked has answered for every place. */
  readonly worst: 'failed' | 'held' | 'moving' | 'unknown' | 'reading' | 'none';
  /** The place the worst is about, with its computer: the first one in the list. `place` null: files whose storage is gone. */
  readonly about: { readonly computer: string; readonly place: Place | null } | null;
  /** Everything the worst is about, by name: places, and a computer alone for files whose storage is gone. Where files did not get
   *  through or were put aside, everything that has either. */
  readonly where: readonly { readonly computer: string; readonly place?: string }[];
  /** By name: what gave no answer, a computer or one place of it; and the computers that can't be asked. */
  readonly silent: readonly { readonly computer: string; readonly place?: string }[];
  readonly off: readonly string[];
}
/** How the uploads of all these places stand, in one. */
export function standingOf(asked: readonly Asked[]): Standing {
  let sum = NO_UPLOADS;
  const silent: { computer: string; place?: string }[] = [];
  const off: string[] = [];
  let reading = false;
  for (const a of asked) {
    if (a.state === 'asleep') { off.push(a.name); continue; }
    // A computer that gave no answer has given none for any of its places.
    const mute = a.state === 'failed' || (a.state === 'ready' && a.stray.told === 'no');
    if (mute) silent.push({ computer: a.name });
    if (a.state === 'reading' || a.stray.told === 'reading') reading = true;
    sum = addUp(sum, a.stray);
    for (const p of a.places) {
      sum = addUp(sum, p.up);
      if (p.up.told === 'no' && !mute) silent.push({ computer: a.name, place: p.name });
      if (p.up.told === 'reading') reading = true;
    }
  }
  const worst = sum.failed > 0 ? 'failed' : sum.held > 0 ? 'held' : sum.moving > 0 || sum.busy ? 'moving' : silent.length + off.length > 0 ? 'unknown' : reading ? 'reading' : 'none';
  const has = (u: Uploads): boolean => (worst === 'failed' || worst === 'held' ? unsent(u) > 0 : worst === 'moving' ? u.moving > 0 || u.busy : false);
  // Files whose storage is gone stand in no place: they are the computer's.
  const all = asked.flatMap((a) => [...a.places.filter((p) => has(p.up)), ...(a.state !== 'asleep' && has(a.stray) ? [null] : [])].map((place) => ({ computer: a.id, name: a.name, place, up: place?.up ?? a.stray })));
  const first = all.find((x) => worst !== 'failed' || x.up.failed > 0);
  const about = first ? { computer: first.computer, place: first.place } : null;
  const where = all.map((x) => ({ computer: x.name, ...(x.place ? { place: x.place.name } : {}) }));
  return { ...sum, worst, about, where, silent, off };
}

/** Storages by their kind, their account and their id, whatever order the computer lists them in: nothing in it moves while the
 *  computer runs or after it started again (it tells no time of connecting that would last). */
export const inOrder = (backends: readonly Backend[]): readonly Backend[] => {
  const by = (x: string, y: string): number => (x < y ? -1 : x > y ? 1 : 0);
  return [...backends].sort((x, y) => by(x.type, y.type) || by(x.user, y.user) || by(x.id, y.id));
};

/** Google's services carry Google's own mark; our set has no other storage service's, so the rest take the plain storage sign. */
const GOOGLE = new Set(['drive', 'google-cloud-storage', 'google-photos']);
export const serviceIcon = (type: string): IconName => (GOOGLE.has(type) ? 'google' : 'database');

type Search = Readonly<Record<string, string>>;
/** `place=` of the list itself, where it takes turns with what is open (a phone). */
export const LIST = 'list';
/** `place=` of the page of everything that waits to be uploaded on a computer. It is there whatever is connected: files stay on
 *  the computer when their storage is removed, and this is where they are saved or let go. */
export const WAITING = 'waiting';
/** The page of one place, or one of the pages about places ('add', 'shared'), beside the same list. */
export function pageHref(search: Search, key: string): string {
  const { tab: _tab, side: _side, share: _share, win: _win, ...rest } = search;
  return `/files?${new URLSearchParams({ ...rest, place: key }).toString()}`;
}
/** A tab of the page before beside the list. */
export function tabHref(search: Search, tab: 'transfers' | 'pc'): string {
  const { side: _side, share: _share, place: _place, win: _win, ...rest } = search;
  return `/files?${new URLSearchParams({ ...rest, tab }).toString()}`;
}
/** The list with the page to itself. What was open stays in the address, so a wider window shows it beside the list. */
export const listHref = (search: Search): string => pageHref(search, LIST);
/** The home folder of a computer. */
export const homeHref = (search: Search, c: { readonly id: string; readonly name: string }): string => browseHref('/files', search, c, HOME_ITSELF);
/** Where a computer opens: the folder a person was last in there, else its home folder. */
export const startAt = (search: Search, c: { readonly id: string; readonly name: string }): string => browseHref('/files', search, c, HOME_PATH);
/** The address with its first pane on this computer: as it is where the pane is there already (`open`: the computer it shows),
 *  else as that computer opens. A page about a place is a page of one computer, so its link starts from here. */
export const searchAt = (search: Search, open: string, c: { readonly id: string; readonly name: string }): Search =>
  (c.id === open ? search : Object.fromEntries(new URLSearchParams(startAt(search, c).split('?')[1] ?? '')));
/** Where a press on a place leads: to its files; to its own page, which says why, when they can't be opened. */
export function placeHref(search: Search, c: { readonly id: string; readonly name: string }, p: Place): string {
  if (p.kind === 'home') return homeHref(search, c);
  if (p.kind === 'computer') return startAt(search, p.computer!);
  return p.path !== null && !p.why ? browseHref('/files', search, c, p.path) : pageHref(search, p.key);
}
/** A place as pending uploads know it. */
export interface At { readonly backend?: Backend | undefined; readonly mount?: Mount | undefined; readonly first: boolean }
/** Whether a pending upload belongs to a place: those of its folder; and of its storage, those whose folder is closed, which
 *  only one place of that storage takes (`first`), so nothing is counted twice. */
const belongs = (h: Held, at: At, mounts: readonly Mount[]): boolean =>
  (!!at.mount && h.mount === at.mount.id) || (at.first && !!at.backend && h.backend === at.backend.id && !mounts.some((m) => m.id === h.mount));
export const heldOf = (held: readonly Held[], at: At, mounts: readonly Mount[]): readonly Held[] => held.filter((h) => belongs(h, at, mounts));
export const waitingOf = (held: readonly Held[], at: At, mounts: readonly Mount[]): number => heldOf(held, at, mounts).reduce((n, h) => n + h.files, 0);
/** The pending uploads of no storage that is connected, and of no folder that is open: they stand in no place's line. */
export const strayOf = (held: readonly Held[], backends: readonly Backend[], mounts: readonly Mount[]): readonly Held[] =>
  held.filter((h) => !backends.some((b) => b.id === h.backend) && !mounts.some((m) => m.id === h.mount));

/** From this share of its size on a disk is nearly full. */
export const DISK_NEARLY = 0.9;
export const diskNearlyFull = (d: { readonly used: number; readonly total: number } | null | 'reading' | undefined): d is { readonly used: number; readonly total: number } =>
  !!d && d !== 'reading' && d.total > 0 && d.used / d.total >= DISK_NEARLY;
