// What a Bot shared, what it was sent and where it works, for its Files tab (parts/FilesTab.tsx), a finished task's row and a
// report in the conversation. Pure: no React, no reads.
//
// Contract, in plain words:
//   - `listedOf` reads one answer of GET /bots/{id}/files. A row that is not whole is counted, never guessed; an answer without its
//     list or its cursor is no answer. The answer says neither where a file lies nor what was made and not shared.
//   - A field the agent does not say is absent, and the page then offers nothing that needs it: no path, no way to the folder;
//     no computer, no computer named. Nothing here fills one in from a name, a report's words or a task's folder.
//   - A file has at most two ways: to itself (`openWay`) and to the folder it lies in (`placeWay`). Both name the one computer
//     by its handle and its id, so Files opens exactly that one.
import { computerHandle, encodePathParts, partsOfPath, portAddress, type Target } from '@core';
import type { IconName } from '@kit';
import { links as filesLinks } from '../files/links';
import type { Computer, Delegate } from './data';
import { fileGone, fileRefOf, objectOf, type FileKind, type FileState } from './files.logic';
import { LISTED_COMPUTERS } from './parts/computerAway';

/** `site` and `app` are not files: they open at their own address. */
export type MadeKind = 'image' | 'text' | 'table' | 'document' | 'code' | 'archive' | 'other' | 'site' | 'app';

export interface BotFile {
  id: string;
  name: string;
  kind: MadeKind;
  at: string;
  /** The task it came from ('' for a title no list names); absent: the Bot itself made it, or (a file the person sent) no task is
   *  behind it. */
  task?: { id: string; title: string };
  /** The computer it lies on, or its task ran on; absent while the agent does not say. */
  computerId?: string;
  /** Its whole path there; absent while the agent does not say. */
  path?: string;
  /** The port a site or an app answers on. Its address is built here from the computer, never taken from an answer. */
  port?: number;
  /** The Bot keeps a copy of it (it was shared or sent): the copy opens also where the file itself cannot. */
  copy?: true;
  /** A small picture of it (the sample's; a live one is read from the Bot's copy, parts/filePicture.ts). */
  picture?: string;
  /** `gone`: it is not at its path any more. `expired`: the Bot's copy was kept for its days and is deleted. `deleted`: somebody
   *  deleted the Bot's copy. */
  lost?: 'gone' | 'expired' | 'deleted';
}

export interface BotFolder {
  path: string;
  computerId?: string;
  /** The tasks that work there; empty: the Bot's own folder. */
  tasks: readonly { id: string; title: string }[];
}

export interface BotFiles {
  made: readonly BotFile[];
  sent: readonly BotFile[];
  folders: readonly BotFolder[];
}

// ── the answers ─────────────────────────────────────────────────────────────────────

/** One row of GET /bots/{id}/files, as far as the tab reads it. */
export interface ListedFile {
  id: string;
  name: string;
  kind: FileKind;
  state: FileState;
  /** Who added it: the person, or an agent of the Bot (the wire's `delegate`). */
  source: 'owner' | 'delegate';
  /** The session that shared it; absent when the agent names none. */
  sessionId?: string;
  at: string;
}
export interface ListedFiles {
  files: readonly ListedFile[];
  /** Rows of the answer that could not be read. */
  unread: number;
  /** Older files follow that this answer does not hold. */
  more: boolean;
}

function listedFileOf(raw: unknown): ListedFile | null {
  const b = objectOf(raw);
  const file = fileRefOf(raw);
  if (!b || !file) return null;
  const { source, session_id: sessionId, created_at: at } = b;
  if ((source !== 'owner' && source !== 'delegate') || typeof at !== 'string' || !Number.isFinite(Date.parse(at))) return null;
  if (sessionId !== undefined && (typeof sessionId !== 'string' || sessionId === '')) return null;
  return { id: file.id, name: file.name, kind: file.kind, state: file.state, source, at, ...(sessionId !== undefined ? { sessionId } : {}) };
}

/** One answer of GET /bots/{id}/files; throws for one that is not. */
export function listedOf(raw: unknown): ListedFiles {
  const b = objectOf(raw);
  if (!b || !Array.isArray(b.items) || typeof b.next_cursor !== 'string') throw new Error('no files');
  const seen = new Set<string>();
  const files: ListedFile[] = [];
  for (const item of b.items) {
    const file = listedFileOf(item);
    if (!file || seen.has(file.id)) continue;
    seen.add(file.id);
    files.push(file);
  }
  return { files, unread: b.items.length - files.length, more: b.next_cursor !== '' };
}

/** The folder a session of this Bot works in (GET /sessions/{id}, `session.cwd`): its own conversation or one of its tasks. null
 *  when the answer is of another session or Bot, or names no whole path. */
export function sessionFolderOf(raw: unknown, who: { sessionId: string; botId: string; uid: string }): string | null {
  const session = objectOf(objectOf(raw)?.session);
  const origin = objectOf(session?.origin);
  if (!session || session.id !== who.sessionId || !origin || origin.kind !== 'bot' || origin.bot_id !== who.botId || origin.bot_uid !== who.uid) return null;
  return typeof session.cwd === 'string' && session.cwd.startsWith('/') && partsOfPath(session.cwd) !== null ? session.cwd : null;
}

const KIND: Readonly<Record<Exclude<FileKind, 'other'>, MadeKind>> = { image: 'image', text: 'text', markdown: 'text', csv: 'table', json: 'code', pdf: 'document' };
/** The mark of a file the agent only calls "other", by its name's ending. It picks an icon and is said nowhere. */
const otherKind = (name: string): MadeKind => (/\.(?:pdf|docx?|odt|rtf)$/iu.test(name) ? 'document' : /\.(?:zip|tar|t?gz|bz2|xz|7z|rar)$/iu.test(name) ? 'archive' : 'other');

export interface FilesWorld {
  /** The Bot's own computer. */
  ownComputer: string;
  /** The Bot's own conversation; '' while there is none. */
  botSession: string;
  /** The tasks read so far. */
  tasks: ReadonlyMap<string, Delegate>;
  /** The folders read so far, by session. */
  folders: ReadonlyMap<string, string>;
}

/** The tab's lists from the answers. */
export function botFilesOf(files: readonly ListedFile[], w: FilesWorld): BotFiles {
  const made: BotFile[] = [];
  const sent: BotFile[] = [];
  for (const f of files) {
    // Only uploaded, not attached to a message or shared yet.
    if (f.state === 'staged') continue;
    const lost = fileGone(f.state) ? { lost: f.state === 'expired' ? 'expired' as const : 'deleted' as const } : {};
    const base: BotFile = { id: f.id, name: f.name, kind: f.kind === 'other' ? otherKind(f.name) : KIND[f.kind], at: f.at, copy: true, ...lost };
    if (f.source === 'owner') { sent.push(base); continue; }
    if (f.sessionId === undefined || f.sessionId === w.botSession) { made.push({ ...base, computerId: w.ownComputer }); continue; }
    const task = w.tasks.get(f.sessionId);
    // An empty computer on a task is the Bot's own.
    made.push({ ...base, task: { id: f.sessionId, title: task?.title ?? '' }, ...(task ? { computerId: task.computerId || w.ownComputer } : {}) });
  }
  return { made, sent, folders: foldersOf(made, w) };
}

/** The sessions whose folder the tab asks for: the Bot's own, then those of the newest tasks that shared a file. A task on another
 *  computer is left out: the answer does not say on which of the two its folder lies. */
export function folderSessions(made: readonly BotFile[], w: Pick<FilesWorld, 'ownComputer' | 'botSession'>, max: number): string[] {
  const own = w.botSession ? [w.botSession] : [];
  const tasks = new Set<string>();
  for (const f of newestFirst(made)) if (f.task && f.computerId === w.ownComputer && tasks.size < max) tasks.add(f.task.id);
  return [...own, ...tasks];
}

function foldersOf(made: readonly BotFile[], w: FilesWorld): BotFolder[] {
  const out = new Map<string, { path: string; computerId: string; tasks: { id: string; title: string }[]; own: boolean }>();
  const own = w.folders.get(w.botSession);
  if (own !== undefined) out.set(own, { path: own, computerId: w.ownComputer, tasks: [], own: true });
  const seen = new Set<string>();
  for (const f of newestFirst(made)) {
    if (!f.task || f.computerId !== w.ownComputer || seen.has(f.task.id)) continue;
    seen.add(f.task.id);
    const path = w.folders.get(f.task.id);
    if (path === undefined) continue;
    const at = out.get(path);
    if (at === undefined) out.set(path, { path, computerId: w.ownComputer, tasks: [f.task], own: false });
    else if (!at.own) at.tasks.push(f.task);
  }
  return [...out.values()].map(({ path, computerId, tasks }) => ({ path, computerId, tasks }));
}

// ── the ways ────────────────────────────────────────────────────────────────────────

/** Whether what lies on a computer can be reached now: `away` is a computer this account does not see; one that does not run is told
 *  by its own state. */
export type Reach = 'here' | Off | 'away' | 'unknown';
/** The states of a computer that does not run: nothing on it is read or opened. */
export type Off = Exclude<Computer['state'], 'running'>;
export const isOff = (reach: Reach): reach is Off => reach === 'stopped' || reach === 'starting' || reach === 'attention';

export function reachOf(computerId: string | undefined, computers: readonly Computer[]): Reach {
  if (computerId === undefined) return 'unknown';
  const c = computers.find((x) => x.id === computerId);
  // The page lists its first computers only: one that is missing from a full list may just be further down.
  if (c === undefined) return computers.length < LISTED_COMPUTERS ? 'away' : 'unknown';
  return c.state === 'running' ? 'here' : c.state;
}

/** A computer as an address names it. */
export interface FileHost { target: Target; name: string }

const handleOf = (h: FileHost): string => computerHandle({ id: h.target.container.id, name: h.name });

/** The folder `path` in Files; null for a path that names no folder. */
export function folderWay(h: FileHost | null, path: string, select?: string): string | null {
  if (h === null || partsOfPath(path) === null) return null;
  const at = filesLinks.at(handleOf(h), path);
  return `${at}&cid=${encodeURIComponent(h.target.container.id)}${select ? `&select=${encodeURIComponent(select)}` : ''}`;
}

/** A file's own folder in Files, with the file marked there; null without its path. */
export function placeWay(h: FileHost | null, file: Pick<BotFile, 'path'>): string | null {
  if (file.path === undefined) return null;
  const cut = file.path.lastIndexOf('/');
  return folderWay(h, file.path.slice(0, cut) || '/', file.path.slice(cut + 1));
}

/** The folder in Hoody Files, the computer's own files address; null while that address is not known. */
export function hoodyFilesWay(h: FileHost | null, path: string): string | null {
  const parts = partsOfPath(path);
  if (h === null || parts === null) return null;
  const base = portAddress(h.target.project, h.target.container, 1, 'files');
  const at = encodePathParts('GET', parts, true);
  return base && at !== null ? `${base.replace(/\/+$/, '')}/${at}` : null;
}

export type OpenWay =
  /** A page of the Hub: Files, at the file. */
  | { k: 'files'; href: string }
  /** A site or an app, at its own address. */
  | { k: 'web'; url: string }
  /** The Bot's copy of a picture, shown large on this page. */
  | { k: 'view' }
  /** The Bot's copy is saved to the person's device. */
  | { k: 'copy' };

/** The one way a press opens it; null: it cannot be opened now, and its row says why. `botRuns`: the Bot's own computer runs; the
 *  Bot's copies lie there, so without it none can be read. */
export function openWay(f: BotFile, reach: Reach, h: FileHost | null, botRuns: boolean): OpenWay | null {
  if (f.kind === 'site' || f.kind === 'app') {
    const url = f.port !== undefined && reach === 'here' && h !== null ? portAddress(h.target.project, h.target.container, f.port) : '';
    return url ? { k: 'web', url } : null;
  }
  if (f.path !== undefined && reach === 'here' && f.lost !== 'gone' && h !== null) return { k: 'files', href: filesLinks.file(handleOf(h), f.path, h.target.container.id) };
  if (!canSave(f, botRuns)) return null;
  return { k: f.kind === 'image' ? 'view' : 'copy' };
}

/** Whether the Bot's copy can be saved to the device now. */
export const canSave = (f: Pick<BotFile, 'copy' | 'lost'>, botRuns: boolean): boolean => f.copy === true && botRuns && f.lost !== 'expired' && f.lost !== 'deleted';

export const KIND_ICON: Readonly<Record<MadeKind, IconName>> = {
  image: 'file-image', text: 'notes', table: 'columns', document: 'file', code: 'file-code', archive: 'file-archive', other: 'file', site: 'globe', app: 'programs',
};

export const newestFirst = (files: readonly BotFile[]): BotFile[] => [...files].sort((a, b) => Date.parse(b.at) - Date.parse(a.at));

/** The files of one task, newest first. */
export const ofTask = (files: readonly BotFile[], taskId: string): BotFile[] => newestFirst(files.filter((f) => f.task?.id === taskId));
