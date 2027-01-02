// Observe the reads the shell already owns. Opening a menu must never start a
// second poll, wake a held agent or reuse rows after a change of context.
import { useLayoutEffect, useRef, useSyncExternalStore } from 'react';
import {
  agentHeld, answerTimes, type AnswerRows, botAtLimit, botKeyOf, botNeedsYou, botTasksWaiting, botWaiting, chatListReads, chatListRealm, chatPlace, chatWaits,
  computerBotsRead, computerHandle, coreSource, isRealmOrGlobal, onPinned, pinnedRev,
  useAgentBackoffRev, useCore, useCurrentComputer, type BotList, type ChatListIn, type ChatSessionPage,
} from '@core';
import { chatTitle } from '@kit/ask.pure';
import { useShutComputers } from '@kit/data/ShutOut';
import { usePanelGate } from '../ask/dockState';
import { shownStateOf, useShellData, type ShellBot, type ShellData } from './context';
import { OPEN_REALM } from './realmParam';
import { NOW_MS, readAgain } from './waitingChats';

const bots = coreSource('bots', { reads: { computerBots: computerBotsRead } });
const chats = coreSource('ai', { reads: chatListReads });
// A dozen places of the shell show these lists, of every computer: they share one subscription.
const observe = { enabled: false, refetchInterval: false, shared: true } as const;
const NO_BOTS: BotHosts = [];

// Bots and Notifications open the composite key. A different realm needs the
// shell's switch parameter too, unless the current view already covers all realms.
export function botHref(base: string, key: string, realm: string, shown: string) {
  const href = base + '?sel=' + encodeURIComponent(key);
  return shown === 'all' || shown === realm ? href : href + '&' + OPEN_REALM + '=' + (realm === 'global' ? 'all' : realm);
}

// The account-wide waiting dot can belong to another computer, or to a saved
// chat. Inspect only the panel's existing engine, without creating one.
export function usePanelWaiting(waiting: boolean) {
  const data = useShellData();
  const core = useCore();
  const gate = usePanelGate(waiting && core.account && !core.loggingOut && data.computerId && core.target
    ? { account: core.account, project: core.target.project.id, computer: data.computerId, realm: core.realm } : null);
  return gate !== null && !data.waitingChats?.some((c) => c.id === data.computerId && `${c.realm}/${c.sid}` === gate);
}

type BotHosts = NonNullable<ShellData['botHosts']>;

function useMenuBotLists(hosts?: BotHosts) {
  const data = useShellData();
  const core = useCore();
  useAgentBackoffRev();
  const running = hosts ?? data.botHosts ?? data.computers.flatMap((c) => c.project && shownStateOf(c) === 'running'
    ? [{ id: c.id, project: c.project, addressed: true, name: c.name }] : []);
  const computers = running.filter((c) => c.addressed &&
    !agentHeld({ project: { id: c.project }, container: { id: c.id } }));
  const lists = bots.useQueries<BotList, string>('computerBots', computers.map((c) => c.id), observe);
  return { computers, lists, running, on: !!core.account && !core.loggingOut };
}

/** The running computers that did not answer, by id and in their own order: what works there is not known. One that is asked again stays
 *  among them until it answers. A read that never had an answer is "pending" while it is asked again: without this every silent computer
 *  would come and go at each poll, and all that shows them would be drawn each time. `hosts`: as in useBotRows, for the shell. */
export function useSilentComputers(hosts?: BotHosts): string[] {
  const { running, computers, lists, on } = useMenuBotLists(hosts);
  if (!on) return [];
  const asked = new Map(computers.map((c, i) => [c.id, lists[i]]));
  return running.filter((c) => {
    const read = asked.get(c.id);
    return !asked.has(c.id) || !!read && (read.isError || (read.isPending && read.errorUpdateCount > 0));
  }).map((c) => c.id);
}

/** Those that did not answer, in two parts: how many are just silent, and the ones whose access rules keep this Hub out, by id. */
export function useUnanswered(): { silent: number; shut: readonly { computer: string }[] } {
  const ids = useSilentComputers(), shut = useShutComputers(ids);
  return { silent: ids.length - shut.length, shut: shut.map((computer) => ({ computer })) };
}

/** Whether the Bots of every running computer were read: only then does "no Bot works" mean that none does. */
export function useBotsRead(): boolean {
  const { running, computers, lists, on } = useMenuBotLists();
  return on && computers.length === running.length && lists.every((l) => !!l.data && !l.isError);
}

/** Whether a Bot's key names one that is known to be gone: its computer answered and does not list it, or there is no such
 *  computer. A computer that has not answered says nothing. */
export function useBotGone(): (key: string) => boolean {
  const known = useShellData().computers;
  const { computers, lists, on } = useMenuBotLists();
  return (key) => {
    const [computer = '', realm, id] = key.split('~');
    if (!on || !id) return false;
    const i = computers.findIndex((c) => c.id === computer);
    if (i < 0) return known.length > 0 && !known.some((c) => c.id === computer);
    const read = lists[i];
    return !!read?.data && !read.isError && read.data.computerId === computer && !read.data.items.some((r) => r.id === id && r.realm === realm);
  };
}

/** The Bots as every list shows them. Under the live shell its own reading, a list of one's own to sort. */
export function useMenuBots(): ShellBot[] {
  const read = useShellData().menuBots;
  // The shell's reading is there: nothing is looked up a second time.
  const own = useBotRows(read ? NO_BOTS : undefined);
  return read ? [...read] : own;
}

/** The reading itself. `hosts`: the running computers, for the shell, which makes the data the others look at (live.tsx). */
export function useBotRows(hosts?: BotHosts): ShellBot[] {
  const { computers, lists, on } = useMenuBotLists(hosts);
  if (!on) return [];
  return lists.flatMap(({ data: list, isError }, i) => {
    const { id, name: computerName = '' } = computers[i] ?? {};
    if (!id || isError || !list || list.computerId !== id) return [];
    // Only unambiguous, named rows from the parsed list are addressable.
    return list.bots.flatMap((b) => {
      const item = list.items.find((r) => r.id === b.id && r.realm === b.realm);
      if (!item || item.owned_elsewhere === true || !b.name) return [];
      return [{ name: b.name, realm: b.realm, key: botKeyOf(id, b.realm, b.id), computer: id, computerName, ...botSays(item) }];
    });
  });
}

const countOf = (v: unknown): number | undefined => (typeof v === 'number' && Number.isInteger(v) && v >= 0 ? v : undefined);

/** What one Bot's row (GET /bots) says: whether it needs someone and why, whether it works, its role and its last sign of life.
 *  The menu, Search, "What is going on" and the phone's list all take it from here. */
export function botSays(item: Readonly<Record<string, unknown>>): Pick<ShellBot, 'waiting' | 'running' | 'ask' | 'why' | 'tasks' | 'open' | 'needs' | 'role' | 'at'> {
  const waiting = botNeedsYou(item);
  const gate = item.pending_gate as { summary?: unknown } | null | undefined;
  const ask = waiting && typeof gate?.summary === 'string' ? gate.summary.trim().slice(0, 120) : '';
  // Why it needs someone, in the order of botNeedsYou; the row says it where the Bot itself asks nothing.
  const why = !waiting ? '' : botWaiting(item) ? 'answer' : (botTasksWaiting(item) ?? 0) > 0 ? 'tasks' : botAtLimit(item) ? 'limit' : 'people';
  const last = typeof item.last_activity === 'string' ? Date.parse(item.last_activity) : NaN;
  // A message that waits to be taken up is work too, as on the Bots page, and so are the agents that work for it.
  const tasks = typeof item.working_delegates === 'number' && item.working_delegates > 0 ? Math.floor(item.working_delegates) : 0;
  const running = item.turn_running === true || (typeof item.queued === 'number' && item.queued > 0) || tasks > 0;
  return { waiting, running, ask, why, tasks, open: countOf(item.open_delegates), needs: countOf(item.waiting_delegates), role: typeof item.role === 'string' ? item.role.trim().slice(0, 120) : '', at: Number.isNaN(last) ? null : last };
}

// The same address as a notification's ChatRef. The shell cannot import a page.
// `elsewhere`: it is in another realm than the chosen one, so the press takes the shell there, as botHref does.
export function chatTail({ computer, id, realm, sid, elsewhere }: { computer: string; id: string; realm: string; sid: string; elsewhere?: string }) {
  if (!isRealmOrGlobal(realm) || !/^[A-Za-z0-9][A-Za-z0-9._:-]{0,127}$/.test(sid) ||
      !/^[^\s/?#]{1,80}$/.test(computer) || /[\uD800-\uDFFF]/u.test(computer)) return '';
  const query = new URLSearchParams({ computer, realm });
  if (/^[a-f0-9]{13,}$/.test(id)) query.set('idend', id.slice(-12));
  if (elsewhere) query.set(OPEN_REALM, realm === 'global' ? 'all' : realm);
  return '/c/' + encodeURIComponent(sid) + '?' + query.toString();
}

/** The chats of one computer's list, as the menu shows them: without a Bot's own, each once. `agents`: with the ones a Bot
 *  started, each naming its Bot (`bot`, the Bot's key). `asks`: the open chats that wait now (context.tsx openGates). `old`: the
 *  list was read too long ago to say who works or waits now. */
function chatsOf(page: ChatSessionPage, computer: { id: string; name: string }, shown: string, asks: ShellData['openGates'], agents = false, old = false) {
  const handle = computerHandle(computer);
  const seen = new Set<string>();
  return page.sessions.flatMap((row) => {
    // An origin without `ref` is the Bot's own talk, never a chat of its own here.
    if (row.agent === 'bot' || (row.origin && !(agents && row.origin.ref)) || (shown !== 'all' && row.realm !== shown)) return [];
    const tail = chatTail({ computer: handle, id: computer.id, realm: row.realm, sid: row.id });
    if (!tail) return [];
    const title = chatTitle(row.name, row.firstMessage);
    const key = row.realm + '/' + row.id;
    if (!title || seen.has(key)) return [];
    seen.add(key);
    const waiting = (!old && chatWaits(row)) ||!!asks?.has(computer.id + '|' + key);
    // Whose program it is, where the row says so; otherwise a face without a mark, never a guessed one.
    // The same rule as providerOf in pages/ai/menu/list.logic.ts, which the shell cannot import.
    const maker = row.model?.split('/')[0] ?? '';
    const provider = row.claude || maker === 'anthropic' ? 'claude' as const : row.agy || maker === 'google' ? 'google' as const
      : maker === 'hoody-ai' ? 'hoody' as const : maker === 'openai' || maker === 'openai-codex' ? 'openai' as const : 'other' as const;
    return [{ id: computer.id + '|' + key, title, tail, provider, bot: row.origin ? botKeyOf(computer.id, row.origin.realm, row.origin.botId) : '', at: row.lastAt ?? row.startedAt ?? 0, waiting, active: waiting || (!old && row.state === 'running'), old, realm: row.realm, sid: row.id, turn: row.lastTurn, unseen: row.unseen === true, computer: { id: computer.id, name: computer.name } }];
  });
}

/** What every running computer's chat list last answered (the same reads as waitingChats.ts). None without an account. `old`: the caller
 *  goes only by which lists are too old beside the newest one (tooOld); else by the time of each. */
function useChatReads(old?: (computer: string, readAt: number, newest: number) => boolean) {
  const core = useCore();
  // When each list was read, of the two sets of reads below: the newest may be in either.
  const times = useRef<[number[], number[]]>([[], []]);
  const { chatHosts: hosts = [] } = useShellData();
  useAgentBackoffRev();
  useSyncExternalStore(onPinned, pinnedRev, pinnedRev);
  const reads = hosts.filter((h) => h.node && !agentHeld({ project: { id: h.project }, container: { id: h.id } })).map((h) => {
    const target = { project: { id: h.project }, container: { id: h.id, server_name: h.node } };
    const { here, realm } = chatListRealm(chatPlace(target, core.realm), core.realm);
    return { h, here, ask: { target, realm, page: 1 } satisfies ChatListIn };
  });
  // An agent that refused all realms at once is asked for its own: another read, under another name.
  const plain = reads.filter((r) => r.here), wide = reads.filter((r) => !r.here);
  const timesOf = (rows: readonly { data: unknown; isError: boolean; dataUpdatedAt: number }[]) => rows.map((r) => (r.data && !r.isError ? r.dataUpdatedAt : 0));
  let drawn: Parameters<typeof timesOf>[0] = [];
  // Before the two below note what this drawing took from the times: each looks at both sets.
  useLayoutEffect(() => { times.current = [timesOf(drawn.slice(0, wide.length)), timesOf(drawn.slice(wide.length))]; });
  const heeds = (part: 0 | 1) => (old ? (rows: AnswerRows) => {
    times.current[part] = timesOf(rows);
    const newest = Math.max(0, ...times.current.flat());
    return [wide, plain].flatMap((set, n) => set.filter(({ h }, i) => { const at = times.current[n as 0 | 1][i]; return !!at && old(h.id, at, newest); }).map(({ h }) => h.id)).join();
  } : answerTimes);
  const answers = [
    ...chats.useQueries<ChatSessionPage, ChatListIn>('chats.sessions', wide.map((r) => r.ask), { ...observe, heeds: heeds(0) }),
    ...chats.useQueries<ChatSessionPage, ChatListIn>('chats.sessionsHere', plain.map((r) => r.ask), { ...observe, heeds: heeds(1) }),
  ];
  drawn = answers;
  if (!core.account || core.loggingOut) return [];
  return [...wide, ...plain].flatMap(({ h }, i) => {
    const read = answers[i];
    return read?.data && !read.isError ? [{ h, page: read.data, readAt: read.dataUpdatedAt }] : [];
  });
}

/** The chats of every running computer whose list the Hub has read. Each names its own computer: whoever acts on one must use
 *  that, never the top bar's. `agents`: also the ones a Bot started. */
export function useAllMenuChats(agents = false) {
  const { realm, target } = useCore();
  const { openGates, chatHosts = [] } = useShellData();
  // The shell reads some computers again and again: theirs hold, also while they come back one after the other when a hidden page is
  // shown again. Another one, read once by a page or the search, says who works only for a while, measured by the newest read.
  const again = readAgain(chatHosts, target?.container.id);
  const tooOld = (computer: string, readAt: number, newest: number) => !again.has(computer) && newest - readAt > NOW_MS;
  const reads = useChatReads(tooOld);
  const newest = Math.max(0, ...reads.map((r) => r.readAt));
  return reads.flatMap(({ h, page, readAt }) => chatsOf(page, h, realm, openGates, agents, tooOld(h.id, readAt, newest))).sort((a, b) => b.at - a.at);
}

/** Whether a chat is known to be deleted: its computer's whole list was read after `since` and does not hold it. A list that goes on
 *  past its first page, or that nobody has read since, says nothing. */
export function useChatGone(): (computer: string, realm: string, sid: string, since: number) => boolean {
  const reads = useChatReads();
  return (computer, realm, sid, since) => {
    const read = reads.find((r) => r.h.id === computer);
    if (!read || read.readAt <= since || read.page.total === null || read.page.total > read.page.sessions.length) return false;
    return !read.page.sessions.some((x) => x.id === sid && x.realm === realm);
  };
}

/** The chats of the computer in the top bar. */
export function useMenuChats() {
  const target = useCurrentComputer();
  const core = useCore();
  const data = useShellData();
  const computer = data.computers.find((c) => c.id === data.computerId);
  useAgentBackoffRev();
  useSyncExternalStore(onPinned, pinnedRev, pinnedRev);
  const { here, realm } = chatListRealm(target ? chatPlace(target, core.realm) : '', core.realm);
  const read = chats.useQuery<ChatSessionPage, ChatListIn>(here ? 'chats.sessionsHere' : 'chats.sessions',
    { target: target ?? { project: { id: '' }, container: { id: '' } }, realm, page: 1 }, observe);
  if (!core.account || core.loggingOut || !target || !computer || target.container.id !== computer.id ||
      agentHeld(target) || !read.data || read.isError) return [];
  return chatsOf(read.data, computer, core.realm, data.openGates).sort((a, b) => b.at - a.at);
}
