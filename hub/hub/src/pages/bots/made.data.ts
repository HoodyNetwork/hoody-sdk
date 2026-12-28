// The reads behind a Bot's Files tab, put together: the files the Bot shared and was sent (GET /bots/{id}/files), the tasks they
// came from (the Bot's own lists of tasks) and the folders of its sessions (GET /sessions/{id}). What the agent does not answer (a
// file's place, what was made and not shared, a site's port) is not drawn; AGENT-NEEDS.md of this change names the fields.
//
// Contract, in plain words:
//   - The list is read as long as the Bot's page is open, for "3 files" under a report too; again when the Bot's log brings a report
//     or a file, and while the tab itself is open also with every new row, on opening it and on a timer (data.ts FILES_POLL_MS).
//   - Titles of finished tasks and the folders are read only while the tab is open.
//   - A sample state can bring the lists ready made (`botFiles`): a drawing of what the tab shows once the agent says more.
import { FIXTURE_TARGET, fixtureModeActive, pageFixtures } from '@core';
import { createContext, useEffect, useMemo, useRef } from 'react';
import { restartTarget, useFileList, useFinishedDelegates, useSessionFolders, type BotView, type Computer, type Delegate, type LogRow } from './data';
import { parseBotKey } from './logic';
import { botFilesOf, folderSessions, type BotFiles, type FileHost } from './made.logic';

const sample = pageFixtures('bots');
const nothing = { useQuery: <T,>(): { data: T | undefined } => ({ data: undefined }) } as const;
/** The sample's ready-made lists; never on a live Hub. */
function useSampleFiles(botKey: string): BotFiles | undefined {
  const from = sample !== undefined && fixtureModeActive() ? sample : nothing;
  return from.useQuery<Record<string, BotFiles>>('botFiles').data?.[botKey];
}

/** Tasks whose folder is read: the newest that shared a file. */
const FOLDER_TASKS = 6;
/** Older pages of finished tasks read by themselves for the title of a file's task. */
const TITLE_PAGES = 8;

export interface FilesHere {
  /** What the tab shows; undefined until the first answer. */
  files: BotFiles | undefined;
  /** The computer's agent keeps no files for a Bot. */
  tooOld: boolean;
  /** The last read's error; what was read before stays. */
  error: unknown;
  retry: () => void;
  /** Files of the answer that could not be read. */
  unread: number;
  /** Older files are not in the list. */
  more: boolean;
  /** The list is a whole one: it also holds what was made and not shared (the sample's ready-made lists only). */
  whole: boolean;
}

const NONE: readonly Delegate[] = [];

/** The files of the Bot on the page. `open`: its Files tab is shown. */
export function useBotFiles({ botKey, bot, computer, tasks, rows, open }: {
  botKey: string; bot: Pick<BotView, 'uid' | 'sessionId'> | undefined; computer: Pick<Computer, 'state'> | undefined; tasks: readonly Delegate[]; rows: readonly LogRow[] | undefined; open: boolean;
}): FilesHere {
  const uid = bot?.uid;
  const botSession = bot?.sessionId ?? '';
  const ownComputer = parseBotKey(botKey)?.computerId ?? '';
  const ready = useSampleFiles(botKey);
  // A computer that does not run is not asked; what was read of it stays.
  const runs = computer?.state === 'running';
  const list = useFileList(botKey, uid, { runs, open });
  const listed = list.listed;

  // A report or a file in the conversation: the list may hold more now. While the tab is open any row may be about one.
  const mark = (rows ?? []).reduce((m, r) => (r.seq > m && (open || r.kind === 'report' || (r.files?.length ?? 0) > 0) ? r.seq : m), 0);
  const read = useRef(list.refetch);
  useEffect(() => { read.current = list.refetch; });
  const last = useRef({ botKey, open, mark });
  useEffect(() => {
    const was = last.current;
    last.current = { botKey, open, mark };
    // Another Bot reads its own list by itself.
    if (was.botKey !== botKey) return;
    if ((open && !was.open) || mark > was.mark) read.current();
  }, [botKey, open, mark]);

  // The titles: of the open tasks at once, of the finished ones page by page until every file's task has its name.
  const known = useMemo(() => new Map(tasks.map((d) => [d.sessionId, d])), [tasks]);
  const wanted = useMemo(() => new Set((listed?.files ?? []).flatMap((f) => (f.source === 'delegate' && f.sessionId !== undefined && f.sessionId !== botSession && !known.has(f.sessionId) ? [f.sessionId] : []))), [listed, known, botSession]);
  const asks = open && uid !== undefined && wanted.size > 0;
  const finished = useFinishedDelegates(asks ? botKey : undefined, asks, uid, runs);
  const closed = asks ? finished.rows : NONE;
  const asked = useRef({ botKey, pages: 0 });
  if (asked.current.botKey !== botKey) asked.current = { botKey, pages: 0 };
  const missing = asks && [...wanted].some((id) => !closed.some((d) => d.sessionId === id));
  const { canMore, more } = finished;
  const goOn = missing && canMore && asked.current.pages < TITLE_PAGES;
  const next = useRef(more);
  useEffect(() => { next.current = more; });
  const have = closed.length;
  useEffect(() => {
    if (!goOn) return;
    asked.current.pages += 1;
    next.current();
  }, [goOn, have]);

  const closedKey = closed.map((d) => `${d.sessionId}\t${d.title}\t${d.computerId}`).join('\n');
  // eslint-disable-next-line react-hooks/exhaustive-deps -- by what the rows say: the list is built anew on every draw
  const all = useMemo(() => new Map([...closed.map((d) => [d.sessionId, d] as const), ...known]), [closedKey, known]);
  const bare = useMemo(() => (listed ? botFilesOf(listed.files, { ownComputer, botSession, tasks: all, folders: new Map() }) : undefined), [listed, ownComputer, botSession, all]);
  const sessions = useMemo(() => (open ? folderSessions(bare?.made ?? [], { ownComputer, botSession }, FOLDER_TASKS) : []), [open, bare, ownComputer, botSession]);
  const folders = useSessionFolders(botKey, uid, sessions, runs);
  const foldersKey = [...folders].map(([id, path]) => `${id}\t${path}`).join('\n');
  // eslint-disable-next-line react-hooks/exhaustive-deps -- by what the folders say: the map is built anew on every draw
  const files = useMemo(() => (listed ? botFilesOf(listed.files, { ownComputer, botSession, tasks: all, folders }) : undefined), [listed, ownComputer, botSession, all, foldersKey]);

  return {
    files: ready ?? files,
    tooOld: ready === undefined && list.tooOld,
    error: ready === undefined ? list.error : null,
    retry: list.refetch,
    unread: ready === undefined ? listed?.unread ?? 0 : 0,
    more: ready === undefined && listed?.more === true,
    whole: ready !== undefined,
  };
}

/** The newest report of each task in the conversation: the one its files are named under, so no two lines say the same. */
export function newestReports(rows: readonly LogRow[] | undefined): ReadonlyMap<string, number> {
  const out = new Map<string, number>();
  for (const r of rows ?? []) if (r.kind === 'report' && r.sessionId && r.seq > (out.get(r.sessionId) ?? -1)) out.set(r.sessionId, r.seq);
  return out;
}

/** The computer a file lies on, as Files and Hoody Files are asked for it; null while its address is not known. */
export function hostOf(computerId: string | undefined, computers: readonly Computer[]): FileHost | null {
  const c = computers.find((x) => x.id === computerId);
  if (!c) return null;
  const target = restartTarget(c.id);
  if (target) return { target, name: c.name };
  // The sample computers other than atlas have no address of their own: one in the same shape, so their rows can be pressed.
  if (__HUB_FIXTURES__ && fixtureModeActive()) return { target: { project: FIXTURE_TARGET.project, container: { id: c.id, server_name: c.server } }, name: c.name };
  return null;
}

/** The files of the Bot on the page, for the places that name a task's files (parts/MadeOf.tsx); null outside a Bot's page. */
export interface MadeHere {
  files: BotFiles;
  botKey: string;
  computers: readonly Computer[];
  /** The Bot's own computer. */
  own: Computer | undefined;
  /** The Files tab with one task's files. */
  taskHref: (taskId: string) => string;
  /** The row of each task's newest report. */
  reports: ReadonlyMap<string, number>;
}
export const MadeContext = createContext<MadeHere | null>(null);
