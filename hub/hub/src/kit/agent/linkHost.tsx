// LinkHost: what a reply's links are read against. A chat host (the AI page, the
// dock, the Board's chat tile: ChatLinkHost) provides the realm, the chat's computers and the realm's computer list, which it reads
// only once a reply shows a link on some computer (`want`); without a host a reply draws its links as plain links (no marks). The kit never imports a page: a host that can put a link on its Board passes
// `boardAdd` (the Board's Add link for a target), and Hub pages, that link included, open through the host's `openHub`.
//
//   markOf(read, host)  the mark one link gets, or null (no mark: outside links, aliases, blocked text, program API paths, a link
//                       with credentials, a family not marked here). Pure, so the own check and the label are tested
//                       without a page.
//
// A script never opens from a mark: its own address and a Hub link to its Board view (`/board/open/<handle>/script…`, which
// frames the script at once) both open the Scripts page; the address runs only from ⋯ "Run it in a new tab", and that only on a
// computer the list proves yours (another computer's script, or one not proven yours, has no way to its address). A script's key holds
// its path, so every route of one computer gets its own mark. A script, a Hub view of one, or a local link a reply leaves
// unmarked is text + Copy on the web and words in the terminal (unmarkedNeverOpens: Reply.tsx, Reply.term.tsx), never a link.
//
// A local address is read on the computer the chat
// runs on: `atlas · port 3000`, its tooltip naming what was written. Open checks that computer's listeners first (one read, when
// pressed: LocalPort.tsx) and offers the real port's address, keeping the path and query, only for a web listener; a program
// listening only inside the computer gets the card that says so, with Ask the agent to fix it where the host has a draft. Without
// a computer the chat runs on, or when that computer is not proven yours, the address stays as written, Copy only.
//
// "Own?": the link's project and computer are a row of the host's list for this realm. Not listed, someone else's and a
// list that failed all read "Another computer" (the masked host shown), never opened in a frame or put on a Board; a failed list
// adds Try again. One of the chat's own computers missing from a whole list is "no longer in this realm". Listed but not running:
// the label says its state.
import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { buildPortUrl, computerSel, computerState, maskAddress, openableAddress, useChatWork, useComputersAll, useCore, type ChatWorkAt, type ComputerState, type LinkRead } from '@core';
import { boardPairOn } from '../boardPair';
import { whoOf, type BoardPlace } from '../path/links.pure';

/** One of the chat's computers: where it lives (its record) and where it runs (its work). On the AI page, the dock and a Board chat
 *  tile both are the chat's binding. */
export interface HostComputer {
  readonly id: string;
  readonly project: string;
  readonly name: string;
  readonly server?: string;
}

/** A row of the realm's computer list as the host holds it (core's ComputerWire fields). */
export interface HostRow {
  readonly id: string;
  readonly project_id?: string;
  readonly name?: string;
  readonly status?: unknown;
  /** The row's routing node (core routingNode): a local address's real port is built on it. */
  readonly server_name?: string;
  /** Who can open its addresses today, as the list says (kit/path whoOf); absent: not known. */
  readonly who?: 'open' | 'rules';
}

export interface HostComputers {
  /** null until the list answers. */
  readonly rows: readonly HostRow[] | null;
  /** The list is whole: a computer missing from rows is not in this realm. */
  readonly complete: boolean;
  /** The last read failed (rows already shown are kept). */
  readonly failed: boolean;
  readonly retry?: () => void;
}

/** What a host's Board button is given. */
export interface LinkTarget {
  readonly href: string;
  readonly label: string;
  readonly family: 'program' | 'port';
  readonly project: string;
  readonly computer: string;
  readonly name: string;
  readonly n: string;
  /** A web port's page below `/` (the Board keeps a plain route only: LinkMark leaves anything else at `/`). */
  readonly path?: string;
  /** What the files program opens on: a folder, a text file in the editor, or a picture, sound or video at its own address. */
  readonly open?: BoardPlace;
}

export interface LinkHostValue {
  readonly realm: string;
  readonly lives: HostComputer | null;
  readonly runs: HostComputer | null;
  /** The realm's computer list, or null when the host holds none (every link then reads "Another computer"). */
  readonly computers: HostComputers | null;
  /** A reply shows a link on some computer: read the list if not read yet. */
  readonly want?: () => void;
  /** The Board's Add link for a target the host's Board can hold (Put on Board in the mark's ⋯ opens it), or ''. */
  readonly boardAdd?: (target: LinkTarget) => string;
  /** Opens a Hub page (`/schedules`, `/scripts`, a Hub link's page) in this Hub. */
  readonly openHub: (path: string) => void;
  /** Puts words in the chat's draft (never sends them): Ask the agent to fix it, on a port that listens only inside. */
  readonly ask?: (text: string) => void;
  /** Opens a checked path of the chat's computer, or a web port's page, beside the chat; absent where there is no such place. */
  readonly beside?: (what: BesideWhat) => void;
  /** Absent: this host asks no Notes, and no note is named by it. The same function for as long as the host stands. */
  readonly noteName?: NoteName;
  /** Asks once more where the chat's work runs: there while that is not known and is not asked by itself any more. */
  readonly again?: () => void;
}
export type BesideWhat = { readonly path: string; readonly folder: boolean; readonly line?: number } | { readonly url: string } | { readonly note: BesideNote } | { readonly thing: SideThing };
/** A note by its computer and its ids, never by an address; `page`: the Hub's own page of it. */
export interface BesideNote { readonly computer: HostComputer; readonly notebook?: string; readonly id: string; readonly name: string; readonly page: string }
/** What a note is called now, as its own Notes says; null: deleted, not for this person, or not known. */
export type NoteName = (computer: HostComputer, notebook: string | undefined, id: string) => Promise<string | null>;
/** A file with its bytes but without a path: one a Bot keeps in its own store. */
export interface SideThing {
  readonly key: string;
  readonly name: string;
  /** Rejects with `code: 'too_large'` over `max`; null: it could not be read. */
  readonly read: (max: number, signal: AbortSignal) => Promise<Uint8Array | null>;
  readonly download: () => void;
  /** Opens it in a tab of its own, where its kind may. */
  readonly tab?: (() => void) | undefined;
}

const Host = createContext<LinkHostValue | null>(null);
/** Provides the host to every reply under it. A function, not `Host.Provider` read at load: a kit module does nothing at
 *  load (kitpure). */
export function LinkHost({ value, children }: { value: LinkHostValue | null; children?: ReactNode }) {
  return <Host.Provider value={value}>{children}</Host.Provider>;
}
/** The host, or null outside one. */
export const useLinkHost = (): LinkHostValue | null => useContext(Host);
/** A link that names the chat's own computer (an edited file's) opens the right file only while the work is known to run there. */
export const worksAtHome = (host: LinkHostValue | null): boolean => host === null || (host.runs !== null && host.runs.id === host.lives?.id);

const READING: HostComputers = { rows: null, complete: false, failed: false };

/** Reads the realm's computer list (core's useComputersAll, the list the Hub already reads) and hands it up. Mounted only once a
 *  reply wants it, so a chat without such links reads nothing. */
function ListReader({ onList }: { onList: (list: HostComputers) => void }) {
  const { rows: wire, complete, failed, retry } = useComputersAll();
  const rows = useMemo(
    () =>
      wire?.flatMap((r): HostRow[] => {
        if (typeof r.id !== 'string') return [];
        const who = whoOf(r);
        return [{ id: r.id, ...(typeof r.project_id === 'string' ? { project_id: r.project_id } : {}), ...(typeof r.name === 'string' ? { name: r.name } : {}), ...(typeof r.server_name === 'string' ? { server_name: r.server_name } : {}), status: r.status, ...(who ? { who } : {}) }];
      }) ?? null,
    [wire],
  );
  useEffect(() => onList({ rows, complete, failed, retry }), [onList, rows, complete, failed, retry]);
  return null;
}

/** What a chat host is given. `chat`, `openHub` and `boardAdd` should be stable (memoised) so replies keep their marks between
 *  draws; the object itself may be new each draw. */
export interface ChatHost {
  readonly chat: HostComputer | null;
  /** Where the work runs, when that may be another computer than the chat's (a Bot's task): the paths and local addresses its text
   *  names are that computer's. Null: not known, so no path of it is checked or opened. Left out: the chat's own computer. */
  readonly runs?: HostComputer | null | undefined;
  /** The chat's id, where the host does not know `runs` itself: the chat's own row then says where its work runs. */
  readonly sid?: string | undefined;
  readonly realm: string;
  readonly openHub: (path: string) => void;
  /** `at`: the computer the work runs on, when that is another one than the chat's. */
  readonly boardAdd?: ((target: LinkTarget, at?: HostComputer) => string) | undefined;
  readonly ask?: LinkHostValue['ask'] | undefined;
  readonly beside?: LinkHostValue['beside'] | undefined;
  readonly noteName?: LinkHostValue['noteName'] | undefined;
}

/** Reads where a chat's work runs and hands it up: undefined for the chat's own computer, null while it is not known; with it the way to
 *  ask once more, when it is not asked by itself any more. */
function WorkReader({ at, onWork }: { at: ChatWorkAt; onWork: (work: HostComputer | null | undefined, again: (() => void) | null) => void }) {
  const { work, again } = useChatWork(at);
  const same = work === 'own' ? '' : JSON.stringify(work);
  // eslint-disable-next-line react-hooks/exhaustive-deps -- the same computer in a new object is no change
  useEffect(() => onWork(work === 'own' ? undefined : work, again), [onWork, same, again]);
  return null;
}

/** A chat host: the chat's one computer both lives and runs there (the AI page, the dock and a Board chat tile hold one computer
 *  per chat), unless `runs` says otherwise. The list is read only when a reply wants it and core reads the chat's realm or All realms, whose list holds that
 *  realm's computers too; otherwise every link reads "Another computer". */
export function ChatLinkHost({ value: { chat, runs: told, sid, realm, openHub, boardAdd: addOf, ask, beside: besideOf, noteName }, children }: { value: ChatHost; children: ReactNode }) {
  const at = useMemo<ChatWorkAt | null>(
    () => (told === undefined && sid && chat?.server ? { project: chat.project, computer: chat.id, server: chat.server, realm, sid } : null),
    [told, sid, chat?.project, chat?.id, chat?.server, realm],
  );
  // Tagged with the chat it was read for: until its own answer is there nothing of it is looked for on any computer.
  const [work, setWork] = useState<{ at: ChatWorkAt; runs: HostComputer | null | undefined; again: (() => void) | null } | null>(null);
  const onWork = useCallback((w: HostComputer | null | undefined, ask: (() => void) | null) => { if (at) setWork({ at, runs: w, again: ask }); }, [at]);
  const again = at && work?.at === at ? work.again : null;
  // A chat whose server is not known can't be asked: nothing is looked for either.
  const read = at ? (work?.at === at ? work.runs : null) : told === undefined && sid ? null : told;
  const runs = read === undefined ? chat : read;
  const away = at !== null && !!runs && runs !== chat;
  const boardAdd = useMemo(() => (addOf && away ? (target: LinkTarget) => addOf(target, runs) : addOf), [addOf, away, runs]);
  // The place beside the chat shows the chat's own computer.
  const beside = away ? undefined : besideOf;
  const shown = useCore().realm;
  const same = shown === realm || shown === 'all';
  const [wanted, setWanted] = useState(false);
  // The list as read, tagged with the realm it was read for (the one shown) so a switch never shows the last realm's rows.
  const [got, setGot] = useState<{ shown: string; list: HostComputers } | null>(null);
  const onList = useCallback((list: HostComputers) => setGot({ shown, list }), [shown]);
  const want = useCallback(() => setWanted(true), []);
  const reading = same && wanted;
  // A list read before is dropped once reading stops (a realm switch away), so coming back shows "checking" until the new
  // reader reports, never the old rows.
  useEffect(() => {
    if (!reading) setGot(null);
  }, [reading]);
  const computers = reading ? (got?.shown === shown ? got.list : READING) : null;
  const value = useMemo<LinkHostValue>(
    () => ({ realm, lives: chat, runs, computers, want, openHub, ...(boardAdd ? { boardAdd } : {}), ...(ask ? { ask } : {}), ...(beside ? { beside } : {}), ...(noteName ? { noteName } : {}), ...(again ? { again } : {}) }),
    [realm, chat, runs, computers, want, openHub, boardAdd, ask, beside, noteName, again],
  );
  return (
    <Host.Provider value={value}>
      {at && <WorkReader key={`${shown}/${at.project}/${at.computer}/${at.server}/${at.realm}/${at.sid}`} at={at} onWork={onWork} />}
      {reading && <ListReader key={shown} onList={onList} />}
      {children}
    </Host.Provider>
  );
}

export type LinkOwner =
  | { readonly k: 'own'; readonly name: string; readonly state: ComputerState }
  | { readonly k: 'gone'; readonly name: string }
  | { readonly k: 'other' }
  | { readonly k: 'failed' }
  | { readonly k: 'reading' };

/** Whose computer a link's host names, by the host's list for its realm. */
export function ownerOf(read: Pick<LinkRead, 'project' | 'computer'>, host: Pick<LinkHostValue, 'computers' | 'lives' | 'runs'>): LinkOwner {
  const { project, computer } = read;
  const list = host.computers;
  if (!project || !computer || !list) return { k: 'other' };
  // A failed read proves nothing, even with rows kept from an earlier one.
  if (list.failed) return { k: 'failed' };
  // The row must name the same project: a row without one proves nothing about the link's project.
  const row = list.rows?.find((r) => r.id === computer && r.project_id === project);
  if (row) return { k: 'own', name: row.name || maskAddress(computer), state: computerState(row.status) };
  if (list.rows === null) return { k: 'reading' };
  const mine = [host.lives, host.runs].find((c) => c && c.id === computer && c.project === project);
  // Gone only when no row has that computer at all: a row that names no project is there, just not proven (another computer).
  if (mine && list.complete && !list.rows?.some((r) => r.id === computer)) return { k: 'gone', name: mine.name };
  return { k: 'other' };
}

/** The Hub page each kit host opens, by its name; a kit host with none is marked for Copy only, but Notifications opens its
 *  own page: the computer's alerts, which the Hub's Notifications page (the account's notices) does not show. */
export const KIT_PAGES: Readonly<Record<string, string>> = { cron: '/schedules', logs: '/logs', tunnel: '/tunnels' };

/** That page for the computer the mark names (core computerSel; its page shows that computer first, shell/LinkedComputer.tsx), never the
 *  top bar's. */
const pageOf = (page: string, id: string | null | undefined, name: string): string =>
  id ? `${page}?computer=${encodeURIComponent(computerSel({ id, name }))}` : page;

export type MarkKind = 'program' | 'place' | 'port' | 'local' | 'script' | 'kit' | 'hub' | 'other';

/** A local address read on the computer the chat runs on: what Open checks (LocalPort.tsx). */
export interface LocalOpen {
  readonly k: 'local';
  readonly computer: string;
  readonly project: string;
  readonly port: number;
  /** The real port's address with the written path, query and fragment: offered only once the check finds a web listener. */
  readonly href: string;
  /** The Board can hold it: an http port (https ports are Copy only on the Board). */
  readonly board: LinkTarget | null;
}

/** What one marked link shows and does. `what` is the thing on the computer (`Terminal 3`, `port 3000`, `/orders/list`); the
 *  component words it. */
export interface Mark {
  readonly kind: MarkKind;
  readonly key: string;
  readonly owner: LinkOwner | null;
  /** The computer's name, for own and gone. */
  readonly name: string;
  readonly what: { readonly k: 'program'; readonly program: string; readonly n: string } | { readonly k: 'place'; readonly place: string } | { readonly k: 'port'; readonly n: string } | { readonly k: 'path'; readonly path: string } | { readonly k: 'kit'; readonly kit: string } | { readonly k: 'hub' } | { readonly k: 'masked'; readonly host: string } | { readonly k: 'written' };
  /** A local address: what was written (`localhost:3000`), shown in the tooltip, or as the label when it is not read. */
  readonly written?: string;
  /** What Open does: a new tab on the address, a Hub page, a local address's check, or nothing (Copy only). */
  readonly open: { readonly k: 'tab'; readonly href: string } | { readonly k: 'hub'; readonly path: string } | LocalOpen | null;
  /** A script's own address, run in a new tab from ⋯ only. */
  readonly runTab: string | null;
  readonly copy: string;
  readonly board: LinkTarget | null;
  readonly retry: boolean;
}

const PLACE_PROGRAMS = ['files', 'notes'];

/** The last segment of a program page's path, or '' (the program's start page). */
function placeOf(href: string): string {
  try {
    const parts = new URL(href).pathname.split('/').filter(Boolean);
    const last = parts[parts.length - 1];
    return last ? decodeURIComponent(last) : '';
  } catch {
    return '';
  }
}

const pathOf = (href: string): string => {
  try { return new URL(href).pathname || '/'; } catch { return '/'; }
};
/** What tells two links to one program or port apart: with the switch board_pair on the whole page (two views of one page are two links),
 *  else its path. */
const placeInKey = (u: URL): string => (boardPairOn() ? u.pathname + u.search + u.hash : u.pathname);
const keyPlace = (href: string): string => {
  try { return placeInKey(new URL(href)); } catch { return '/'; }
};

/** The Hub page path of a Hub link (`/auth/home#/vault?sel=x` → `/vault?sel=x`). */
export function hubPath(href: string): string {
  const i = href.indexOf('#');
  return i >= 0 ? href.slice(i + 1) || '/' : '/';
}

const decodeAll = (s: string): string => {
  let v = s;
  for (let i = 0; i < 4; i++) {
    let next = v;
    try { next = decodeURIComponent(v); } catch { return v; }
    if (next === v) return v;
    v = next;
  }
  return v;
};

/** A Hub page that shows one script (`/board/open/<handle>/script…`): the Board frames the script's address as soon as the view
 *  opens, which runs it. Read as loosely as the router could: any case, encoded any number of times, either way of splitting
 *  a segment that holds an encoded `/`. */
export function hubScriptView(path: string): boolean {
  const page = path.split('?')[0] ?? '';
  const raw = page.split('/').filter(Boolean).map((p) => decodeAll(p).toLowerCase());
  const whole = decodeAll(page).toLowerCase().split(/[\\/]/).filter(Boolean);
  const view = (parts: readonly string[]) => parts[0] === 'board' && parts[1] === 'open' && parts.slice(3).includes('script');
  // The router resolves `.` and `..` segments (an encoded one too) before it opens a page: so is the path here.
  const dots = (parts: readonly string[]): string[] => {
    const out: string[] = [];
    for (const p of parts) {
      if (p === '.') continue;
      if (p === '..') out.pop();
      else out.push(p);
    }
    return out;
  };
  return view(raw) || view(whole) || view(dots(raw)) || view(dots(whole));
}

/** A link a reply never draws as one when it has no mark (streaming, no host, a repeated link, past MARKS_MAX): a script
 *  (opening it runs it), a Hub view of a script (the Board frames the script as soon as the view opens, which runs it the
 *  same), or a local address (the person's own machine, never the chat's computer). Its words and Copy instead. One rule for
 *  the web (Reply.tsx) and the terminal (Reply.term.tsx). */
export function unmarkedNeverOpens(read: LinkRead | null | undefined, href: string): boolean {
  if (!read) return false;
  if (read.family === 'script' || read.family === 'local') return true;
  // An exec host shaped like one outside the proxy domain (a terminal Hub, another cluster) is a script too (markOf).
  if (read.family === 'shaped' && read.name === 'exec') return true;
  return read.family === 'hub' && hubScriptView(hubPath(href));
}

/** The port a local address names (its scheme's own when it names none), or 0 when it is not one a computer can listen on. */
function localPort(u: URL): number {
  const n = u.port === '' ? (u.protocol === 'https:' ? 443 : 80) : Number(u.port);
  return Number.isInteger(n) && n >= 1 && n <= 65535 ? n : 0;
}

/** A local address as written, for the tooltip and the unread label: `localhost:3000`, `127.0.0.1:8080/api`. */
function writtenOf(u: URL): string {
  const path = u.pathname === '/' && !u.search && !u.hash ? '' : u.pathname + u.search + u.hash;
  return u.host + path;
}

/** The mark of a local address: read on the computer the chat runs on, never on the person's own machine. */
function localMark(read: LinkRead, host: Pick<LinkHostValue, 'computers' | 'lives' | 'runs'>): Mark | null {
  let u: URL;
  try { u = new URL(read.href); } catch { return null; }
  const port = localPort(u);
  if (!port) return null;
  const written = writtenOf(u);
  const runs = host.runs;
  const key = `local|${runs?.project ?? ''}|${runs?.id ?? ''}|${boardPairOn() ? u.protocol : ''}${port}|${placeInKey(u)}`;
  const plain = (owner: LinkOwner | null, retry: boolean): Mark => ({ kind: 'local', key, owner, name: '', what: { k: 'written' }, written, open: null, runTab: null, copy: read.href, board: null, retry });
  if (!runs) return plain(null, false);
  const owner = ownerOf({ project: runs.project, computer: runs.id }, host);
  if (owner.k === 'reading') return plain(owner, false);
  if (owner.k !== 'own' && owner.k !== 'gone') return plain(null, owner.k === 'failed');
  // Only a whole list proves the computer is current and yours: a partial walk may keep an old row.
  if (owner.k === 'own' && !host.computers?.complete) return plain(null, false);
  const what = { k: 'port', n: String(port) } as const;
  const base = { kind: 'local', key, owner, name: owner.name, what, written, runTab: null, copy: read.href, retry: false } as const;
  if (owner.k === 'gone' || owner.state !== 'running') return { ...base, open: null, board: null };
  const row = host.computers?.rows?.find((r) => r.id === runs.id && r.project_id === runs.project);
  const scheme = u.protocol === 'https:' ? 'https' : 'http';
  // The address is built from the list row only: the chat's own binding may name an old node.
  const origin = row?.server_name ? buildPortUrl({ id: runs.project }, { id: runs.id, server_name: row.server_name }, scheme, port) : null;
  if (!origin) return { ...base, open: null, board: null };
  const href = origin + u.pathname + u.search + u.hash;
  const board: LinkTarget | null = scheme === 'http' ? { href, label: '', family: 'port', project: runs.project, computer: runs.id, name: 'http', n: String(port), path: u.pathname } : null;
  return { ...base, open: { k: 'local', computer: runs.id, project: runs.project, port, href, board }, board: null };
}

/** The mark of one link read against a host, or null for a link that gets none. */
export function markOf(read: LinkRead, host: Pick<LinkHostValue, 'computers' | 'lives' | 'runs'>): Mark | null {
  if (read.text || read.credentials || read.api) return null;
  if (read.family === 'local') return localMark(read, host);
  const href = read.href;
  // A Hub link to a script's view opens the Scripts page, as a script's own address does: the view would run it.
  if (read.family === 'hub') {
    const path = hubPath(href);
    return { kind: 'hub', key: href, owner: null, name: '', what: { k: 'hub' }, open: { k: 'hub', path: hubScriptView(path) ? '/scripts' : path }, runTab: null, copy: href, board: null, retry: false };
  }
  if (read.family !== 'program' && read.family !== 'port' && read.family !== 'script' && read.family !== 'kit' && read.family !== 'shaped') return null;
  const owner = ownerOf(read, host);
  // A script's key holds its path: each route is its own script, and one left unmarked would open (run) as a plain link.
  // A script: an exec host, under the proxy or shaped like one elsewhere.
  const script = read.family === 'script' || (read.family === 'shaped' && read.name === 'exec');
  const key = `${read.project ?? ''}|${read.computer ?? ''}|${read.name ?? ''}|${read.n ?? ''}|${read.family === 'program' || read.family === 'port' || script ? keyPlace(href) : ''}`;
  if (owner.k !== 'own' && owner.k !== 'gone') {
    // Another computer's script (or one not proven yours) never opens its address: the mark opens the Scripts page only.
    return { kind: 'other', key, owner, name: '', what: { k: 'masked', host: maskAddress(read.host) }, open: script ? { k: 'hub', path: '/scripts' } : { k: 'tab', href }, runTab: null, copy: href, board: null, retry: owner.k === 'failed' };
  }
  const live = owner.k === 'own' && owner.state === 'running';
  const base = { key, owner, name: owner.name, copy: href, retry: false, runTab: null };
  const target = (family: 'program' | 'port'): LinkTarget | null =>
    live && read.project && read.computer && read.name && read.n ? { href, label: '', family, project: read.project, computer: read.computer, name: read.name, n: read.n } : null;
  // A web port keeps its page on the Board: the path only, which the Board's port tile holds.
  const portTarget = (): LinkTarget | null => {
    const t = target('port');
    return t ? { ...t, path: pathOf(href) } : null;
  };
  // A script on a computer of yours, under the proxy or shaped like one elsewhere: the mark opens the Scripts page; its
  // address runs only from "Run it in a new tab", on a computer the list proves yours.
  if (script) return { ...base, kind: 'script', what: { k: 'path', path: pathOf(href) }, open: { k: 'hub', path: pageOf('/scripts', read.computer, owner.name) }, runTab: owner.k === 'own' ? href : null, board: null };
  switch (read.family) {
    case 'program': {
      const place = PLACE_PROGRAMS.includes(read.name ?? '') ? placeOf(href) : '';
      return place
        ? { ...base, kind: 'place', what: { k: 'place', place }, open: { k: 'tab', href }, board: target('program') }
        : { ...base, kind: 'program', what: { k: 'program', program: read.name ?? '', n: read.n ?? '' }, open: { k: 'tab', href }, board: target('program') };
    }
    case 'port':
      // https ports: Copy only until a port tile can hold https.
      return read.name === 'https'
        ? { ...base, kind: 'port', what: { k: 'port', n: read.n ?? '' }, open: null, board: null }
        : { ...base, kind: 'port', what: { k: 'port', n: read.n ?? '' }, open: { k: 'tab', href }, board: portTarget() };
    case 'kit': {
      const page = KIT_PAGES[read.name ?? ''];
      if (read.name === 'notifications') {
        // A reply from before may hold the long address, which no browser finds.
        const at = openableAddress(href);
        return { ...base, copy: at, kind: 'kit', what: { k: 'kit', kit: read.name }, open: { k: 'tab', href: at }, board: null };
      }
      return { ...base, kind: 'kit', what: { k: 'kit', kit: read.name ?? '' }, open: page ? { k: 'hub', path: pageOf(page, read.computer, owner.name) } : null, board: null };
    }
    default:
      return null;
  }
}

/** At most this many marks per reply (keeping noise down). */
export const MARKS_MAX = 8;
