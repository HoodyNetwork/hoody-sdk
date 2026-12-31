// The computer an open chat runs on, found by the chat's own reference (its link's handle, name.last4), never the top bar's:
// a chat on any computer of the shown realm is read, sent to, stopped and decided on that computer while the top bar keeps
// its own. Contract, in plain words:
//   - Nothing is taken before the shown realm's list (core useComputersAll, the list All computers follows) has been walked
//     whole: every page in, none failed, not capped, none being read again (a page still out could hold a second computer
//     with the handle; rows a failed or capped walk keeps from before are never proof; a cached answer being refreshed is
//     the earlier answer, not the list of now). The top bar's computer waits for that walk too.
//   - Then the top bar's computer, when its handle is the chat's, the list holds it and no other listed computer has that
//     handle: that computer as the top bar names it (`here`). It is known without the list, so a walk that ended but cannot
//     say whether it is there (a page failed, capped, several pages) takes it too, unless a row read shows a second computer
//     with the handle: its own chats never wait on a list that cannot be read. Only a list that came whole in one read
//     without it refuses it.
//   - Otherwise exactly one computer of the list whose handle is the chat's: its project, id, name, routing server and status.
//     Two with the same handle (the top bar's and another, or two listed ones, a row without a project included) name none
//     (`missing`, ambiguous): nothing opens on a guess.
//   - A computer taken stays taken, for that chat only, while the list is read again (a later page, a retry, a failed re-read,
//     its row between two pages): an open chat never drops to `reading`. Only a list that came whole in ONE read without it
//     ends it (`missing`; it opens again on the same computer once a whole walk shows it, or the top bar has it while the list
//     cannot be read). A list of several pages that misses it does not, on any page (its row can move between two offset pages
//     while they are read): the chat stays, and its own agent says when it is gone. Another chat with the same handle waits
//     for the list as any chat does.
//   - An open chat NEVER takes a second computer, whatever the list says of its own (read whole or in pages, its computer
//     deleted or renamed) and wherever the second one shows (a row without a project, one on a page another row makes
//     unreadable, the top bar moving to it): what is typed for one computer would go to the other. Its own computer is
//     never forgotten, not even when another realm in the top bar starts the page anew (`lastOpen`). It is looked up afresh once
//     another chat, or AI without a chat, was shown in between, or a link that names another computer (`tail`) was followed: its
//     row in the chat list has one, so pressed while the chat is open on no computer, it opens on the row's.
//   - What is said meanwhile is what the list says of its own computer: `renamed` when it is listed under another name, plainly
//     `missing` when a list that came whole in one read does not hold it, ambiguous while two may have the handle.
//   - A link made now also carries the end of the computer's id (`tail`, links.ts): only that computer is the chat's, however many
//     have the handle; listed under another name it is `renamed`, not listed `missing`.
//   - Known limit: a link from before holds only the handle. It opens on the one computer that has it now, also when the chat's
//     own was deleted since; and when the list cannot be read and no second computer was seen, the top bar's computer is taken
//     without proof that it is the only one.
//   - Not taken: `reading` while the list (or a later page of it) is still out; `offline` while its read is held back offline
//     (it goes on by itself once back online, so there is nothing to press); `unread` when a page failed, or the list took
//     several pages or was capped (a computer missing from it is unknown then, never gone), with retry(); `missing` only when
//     the whole list came in one read and does not hold it.
//   - One answer per open chat: the AI layout looks it up once (Pane.tsx) and the chat and the chat list's marked row read that
//     one (useOpenChatComputer), so a list drawn anew while the computers are read again still marks the open chat.
//   - A list of several pages is walked whole but cannot prove that no second computer was skipped between two offset pages
//     (core power.ts "unproven"): the one computer it shows is taken. Ids are unique; two computers sharing both a name and
//     the last four characters of their ids is the only way a handle names two.
//   - `at` and `target` are the same objects while the computer's project, id, routing server and name are: a hold or a
//     store keyed on them is not made again by a re-render or a change of status.
import { computerHandle, computersByHandle, hostEnv, isOffline, routingNode, stringOrEmpty as str, useComputersAll, useCore, type ChatOrigin, type ComputerWire, type Target } from '@core';
import { idTail } from '../links';
import type { ShownComputer } from '@kit';
import { createContext, useContext, useEffect, useLayoutEffect, useMemo, useRef, useSyncExternalStore } from 'react';
import { onChatChanged } from './chatChanged';
import { titleOf, type Session } from './chats.logic';
import { source, type OneIn } from './data.pure';
import type { AiChats } from './Pane.pure';

export type ChatComputer =
  /** `here`: the top bar's own computer. `status`: the list row's status word ('' when the list has no row for it yet).
   *  `retry`: read the list again (its status words follow; the chat stays open on the same computer). */
  | { k: 'found'; at: ShownComputer; target: Target; name: string; handle: string; status: string; here: boolean; retry: () => void }
  | { k: 'reading' }
  | { k: 'offline' }
  /** `failed`: a page of the list failed (else the list is whole but cannot prove the computer absent). */
  | { k: 'unread'; failed: boolean; retry: () => void }
  /** `ambiguous`: two computers have the chat's handle. `renamed`: the computer this chat was opened on is listed under another
   *  name (its chats have a new handle then, and so a new link). Neither: the list does not hold it. */
  | { k: 'missing'; ambiguous: boolean; renamed: boolean; retry: () => void };

/** The open chat's computer, looked up once by the AI layout (Pane.tsx) for the chat and the chat list; `reading` with no chat open. */
export const OpenComputerContext = createContext<ChatComputer>({ k: 'reading' });
export const useOpenChatComputer = (): ChatComputer => useContext(OpenComputerContext);

interface Row { id: string; name: string; project: string; server: string; status: string }
const rowOf = (w: ComputerWire): Row | null => {
  const id = str(w.id), project = str(w.project_id);
  return id && project ? { id, name: str(w.name) || id.slice(-4), project, server: routingNode(w), status: str(w.status) } : null;
};

/** What was taken for one chat: `key` names the chat and the list it was found in; `row`: its list
 *  row then, or the top bar's words for a computer the list did not show. `gone`: a list that came whole in one read since
 *  then did not hold it. */
interface Kept { key: string; id: string; row: Row; gone?: true }

/** The computer the open chat was last found on, kept outside the page: another realm in the top bar starts the page anew under the
 *  same address (shell/switch.tsx), and that realm may hold a second computer with the handle. It only refuses such a one; it never
 *  opens the chat. One chat's: forgotten when another chat, or AI without a chat, is shown. `key`: the account, handle and chat. */
let lastOpen: { key: string; id: string } | null = null;
let forgets = 0;
const onForget = new Set<() => void>();
const watchForgets = (cb: () => void) => { onForget.add(cb); return () => { onForget.delete(cb); }; };

/** AI is shown without a chat (AiLayout): the next chat is looked up afresh, as if none had been open. */
export function forgetOpenChat(): void {
  lastOpen = null;
  forgets++;
  for (const cb of [...onForget]) cb();
}

/** The chat's computer by its handle (see the contract). `c`: the top bar's chat context (useAiChats), null without one. `chat`:
 *  the open chat (its realm and session id): another chat is looked up afresh, even with the same handle. `on` false reads
 *  nothing (no chat open): `reading`. `tail`: the end of the computer's id its link carries (links.ts idTail), '' for a link from
 *  before: a computer whose id ends otherwise is none of this chat's, whatever its handle. */
export function useChatComputer(handle: string, c: AiChats | null, chat = '', on = true, tail = ''): ChatComputer {
  const fits = (id: string): boolean => tail === '' || idTail(id) === tail;
  const list = useComputersAll({ enabled: on });
  const { account, gen, realm: listRealm } = useCore();
  const forgotten = useSyncExternalStore(watchForgets, () => forgets, () => forgets);
  const key = JSON.stringify([account, gen, listRealm, handle, chat, forgotten]);
  const rows = useMemo(() => (list.rows ?? []).map(rowOf).filter((r): r is Row => r !== null), [list.rows]);
  // Every listed computer with the chat's handle, one without a project (that cannot be routed to) and one on an unreadable page
  // included, each once: two name none.
  const named = useMemo(() => {
    const byId = new Map<string, { id: string; name: string }>();
    for (const w of [...(list.rows ?? []), ...list.doubtful]) { const id = str(w.id); if (id && !byId.has(id)) byId.set(id, { id, name: str(w.name) || id.slice(-4) }); }
    return [...byId.values()];
  }, [list.rows, list.doubtful]);
  const twins = computersByHandle(named, handle).filter((r) => fits(r.id));
  const hits = computersByHandle(rows, handle).filter((r) => fits(r.id));
  // A page still out could hold a second computer with the handle; a failed or capped walk shows rows kept from before (never
  // proof); a page being read again shows its earlier answer (a cached one, perhaps from before a second computer with the
  // handle was made). A computer is taken from a whole walk of answers of now only; one taken before stays (`kept`).
  const walking = list.loading || list.more || list.refreshing;
  const whole = !walking && !list.failed && !list.capped && (list.complete || list.unproven);
  // Only a list that came whole in one read says that a computer is gone; one of several pages may have skipped its row.
  const proven = whole && list.complete;
  const topHas = c && c.handle !== '' && c.handle === handle && fits(c.at.target.container.id) ? c.at.target : null;
  // The computer taken for this chat, remembered as long as the chat is open. Another chat (another key) starts with none.
  // Written once a render is committed. `open`: it, unless a list that came whole in one read did not hold it (`gone`): then
  // it no longer keeps the chat open, but the chat still takes no other computer (see the contract).
  const kept = useRef<Kept | null>(null);
  const held = kept.current?.key === key && fits(kept.current.id) ? kept.current : null;
  const open = held && !held.gone ? held : null;
  const chatKey = JSON.stringify([account, handle, chat]);
  // Never open yet: the listed computer the link means (`tail`), which may have another name by now.
  const own = held?.id ?? (lastOpen?.key === chatKey && fits(lastOpen.id) ? lastOpen.id : null) ?? (tail ? named.find((r) => fits(r.id))?.id ?? null : null);
  // The top bar's computer has the chat's handle: it is the chat's, unless another computer with that handle is known: one of
  // the list, or the one this chat was opened on (`own`). `moved`: what has the handle now (the top bar's, else the list's) is a
  // twin of the computer this chat was opened on. A list that proves that one gone changes nothing: the twin is not the chat's.
  const moved = own !== null && (topHas ? own !== topHas.container.id : twins.some((r) => r.id !== own));
  const listClash = !!topHas && twins.some((r) => r.id !== topHas.container.id);
  const clash = listClash || moved;
  // An ended walk refuses the top bar's computer only when it proves it absent (`complete`: whole, in one read).
  const topOk = !!topHas && !clash && (walking ? topHas.container.id === open?.id : !list.complete || twins.some((r) => r.id === topHas.container.id));
  const top = topOk ? topHas : null;
  const only = twins.length === 1 && hits.length === 1 ? hits[0]! : null;
  // Taken before and not among the rows now, by a list that does not prove it gone (partly read again, or read in several
  // pages): its row as it was.
  const away = !proven && twins.every((r) => r.id === open?.id) ? open?.row ?? null : null;
  const one = topHas || moved ? null : only && (whole || only.id === open?.id) ? only : away;
  // A top bar's computer the list does not show is kept as the top bar has it, so the chat stays when the top bar moves on.
  const row = top ? hits.find((r) => r.id === top.container.id) ?? { id: top.container.id, name: c!.computerName, project: top.project.id, server: top.container.server_name ?? '', status: '' } : one;
  const taken: Kept | null = row && { key, id: row.id, row };
  // Gone, never forgotten: a chat that forgot its computer would open on a second one with the handle next. A row that cannot be
  // routed to (no project) ends it too, unless the top bar has the computer (`taken`: it knows the project).
  const ended = proven && !!held && !hits.some((r) => r.id === held.id);
  useLayoutEffect(() => {
    if (taken) lastOpen = { key: chatKey, id: taken.id };
    else if (lastOpen && (lastOpen.key !== chatKey || !fits(lastOpen.id))) lastOpen = null;
    // A link that names another computer (`tail`) forgets the one before, also while its own is not found.
    if (taken) kept.current = taken;
    else if (!held) kept.current = null;
    else if (ended) kept.current = { ...held, gone: true };
  });
  const name = top ? c!.computerName : one?.name ?? '';
  // The computer's identity as one key: `at` and `target` are made again only when it changes.
  const id = top
    ? `here|${top.project.id}|${top.container.id}|${top.container.server_name ?? ''}|${name}`
    : one ? `own|${one.project}|${one.id}|${one.server}|${one.name}` : '';
  const ids = useMemo(() => {
    if (top) return { target: top, at: { project: top.project.id, id: top.container.id, name, ...(top.container.server_name ? { server: top.container.server_name } : {}) } };
    if (!one) return null;
    const target: Target = { project: { id: one.project }, container: { id: one.id, ...(one.server ? { server_name: one.server } : {}) } };
    return { target, at: { project: one.project, id: one.id, name: one.name, ...(one.server ? { server: one.server } : {}) } };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- `id` names every field read here (the row objects are rebuilt each read)
  }, [id]);
  // The status word of the computer taken: the list's row for it (the top bar's included).
  const status = (top ? hits.find((r) => r.id === top.container.id) : one)?.status ?? '';
  // What the page says of a chat that is open on no computer follows what the list says of the chat's own (`own`), not of the
  // second one: listed under another name (`renamed`); or not in this list (`absent`: it came whole in one read without it, or
  // the chat is not open on it any more and nothing shows it), so the second one alone does not make it two.
  const listed = own !== null && named.some((r) => r.id === own);
  // Not open since this page is here: only a whole walk of answers of now says `renamed`. An older answer (another realm's list too)
  // may still have the name from before, the link the new one: then the list is waited for, or can be read again.
  const renamed = listed && !twins.some((r) => r.id === own) && (held !== null || whole);
  const absent = own !== null && !listed && (proven || (!open && topHas?.container.id !== own));
  const state = ids ? 'found' : renamed ? 'renamed' : (clash || twins.length > 1) && !absent ? 'ambiguous'
    : walking ? (list.paused ? 'offline' : 'reading')
      : list.failed ? 'failed' : list.unproven || list.capped || !list.complete ? 'unread' : 'missing';
  const retry = list.retry;
  return useMemo<ChatComputer>(() => {
    if (state === 'found' && ids) {
      return { k: 'found', here: id.startsWith('here|'), name: ids.at.name, handle: computerHandle({ id: ids.at.id, name: ids.at.name }), status, target: ids.target, at: ids.at, retry };
    }
    if (state === 'reading' || state === 'offline') return { k: state };
    if (state === 'failed' || state === 'unread') return { k: 'unread', failed: state === 'failed', retry };
    return { k: 'missing', ambiguous: state === 'ambiguous', renamed: state === 'renamed', retry };
  }, [state, ids, id, status, retry]);
}

/** What the open chat's header takes from the chat's row. `origin`: the Bot it belongs to, null for a chat of no Bot, undefined
 *  where the row does not say (an older agent's). */
export interface ChatOwnRow { readonly title: string; readonly folder: string; readonly agent: string; readonly origin: ChatOrigin | null | undefined }

const onLine = (changed: () => void) => {
  const offs = [hostEnv().onLifecycle('online', changed), hostEnv().onLifecycle('offline', changed)];
  return () => { for (const off of offs) off(); };
};
/** Whether reads are held back because the browser is offline: what they would say is not on its way then. */
export const useReadsHeld = (): boolean => useSyncExternalStore(onLine, isOffline, isOffline);

/** Whether that row is still on its way: neither answered nor failed. It only looks at useChatSessionRow's read and starts none. */
export function useChatRowUnread(target: Target | null, realm: string, sid: string): boolean {
  const input = useMemo<OneIn>(() => ({ at: { target: target as Target, realm }, realm, id: sid }), [target, realm, sid]);
  const q = source.useQuery<Session | null, OneIn>('chats.session', input, { enabled: false });
  return target !== null && q.data === undefined && !q.isError;
}

/** The chat's own row read on its own computer, whatever the top bar shows. Null while unread, when the
 *  read fails, and for no target. Read again when this chat is renamed, closed or deleted (chatChanged). */
export function useChatSessionRow(target: Target | null, realm: string, sid: string): ChatOwnRow | null {
  // The read's input is built even while it is off (the source reads it for the key); with no target it names none, and
  // nothing is sent.
  const input = useMemo<OneIn>(() => ({ at: { target: target as Target, realm }, realm, id: sid }), [target, realm, sid]);
  const q = source.useQuery<Session | null, OneIn>('chats.session', input, { enabled: !!target });
  // A rename, close or delete of THIS chat (its menu, or a list row's) reads it again: the header never keeps an old title.
  const refetch = useRef(q.refetch);
  refetch.current = q.refetch;
  // Whether the read has a target NOW: a notice arriving after a render took the target away, before this effect's cleanup,
  // reads nothing (a disabled read's refetch would still run, with no computer).
  const on = useRef(!!target);
  on.current = !!target;
  // A notice while a read is out (the first one above all: TanStack joins a refetch to a first read in flight, whose answer
  // may predate the change) reads once more after it answers: the header never settles on the answer from before the change.
  const fetching = useRef(q.isFetching);
  fetching.current = q.isFetching;
  const again = useRef(false);
  const tid = target?.container.id ?? '';
  useEffect(() => {
    if (!tid) return undefined;
    const off = onChatChanged((chat) => {
      if (!on.current || chat.target !== tid || chat.sid !== sid || chat.realm !== realm) return;
      if (fetching.current) again.current = true;
      else void refetch.current();
    });
    // Another chat (or none): a read owed to this one is not carried over.
    return () => { off(); again.current = false; };
  }, [tid, sid, realm]);
  useEffect(() => {
    if (q.isFetching || !again.current) return;
    again.current = false;
    if (on.current) void refetch.current();
  }, [q.isFetching]);
  const s = target ? q.data : undefined;
  return useMemo(() => (s ? { title: titleOf(s), folder: s.cwd, agent: s.agent ?? '', origin: s.origin ?? (s.state === undefined ? undefined : null) } : null), [s]);
}
