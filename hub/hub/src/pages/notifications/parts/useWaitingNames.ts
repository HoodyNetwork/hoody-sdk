// The chats that wait, each with its name. The shell knows that a chat waits from the open requests alone, and those name
// no chat: its name is in the computer's chat list. While one on the top bar's computer has none, that list is read here,
// once; the shell's own look takes the name from the same read. On another computer the chat is named by its computer.
import { agentHeld, botAtLimit, botKeyOf, botTasksWaiting, botWaiting, chatListReads, chatListRoutes, computerBotsRead, chatListRealm, chatPlace, coreSource, useAgentBackoffRev, useCore, useCurrentComputer, type BotList, type ChatListIn, type ChatSessionPage } from '@core';
import { usePageLink, useShellData, useStrings } from '@kit';
import { chatLink } from '../../ai/links';
import { links as botLinks } from '../../bots/links';
import strings from '../strings.en.json';

/** What each waiting chat asks for, by realm and chat: its command, or the question's own words. The shell's read of the same
 *  list keeps only who waits. */
function wordsOf(raw: unknown): Record<string, string> {
  const items = (raw as { items?: unknown } | null)?.items;
  const out: Record<string, string> = {};
  for (const it of Array.isArray(items) ? (items as Record<string, unknown>[]) : []) {
    const gate = (it.gate ?? {}) as { params?: { command?: unknown } | null; question?: unknown };
    const said = [gate.params?.command, gate.question].find((v): v is string => typeof v === 'string' && v.trim() !== '');
    if (said) out[`${String(it.realm)}/${String(it.session_id)}`] ??= said.trim().slice(0, 160);
  }
  return out;
}
const askReads = {
  'notices.asks': { route: chatListRoutes.gates, input: chatListReads['chats.gates'].input, select: wordsOf },
  'notices.asksHere': { route: chatListRoutes.gatesHere, input: chatListReads['chats.gatesHere'].input, select: wordsOf },
} as const;
const chats = coreSource('ai', { reads: { ...chatListReads, ...askReads } });
const bots = coreSource('bots', { reads: { computerBots: computerBotsRead } });

export interface Ask {
  kind: 'bot' | 'chat';
  name: string;
  href: string;
  /** The Bot's key, for its card. */
  bot?: string;
  /** It waits in another realm than the chosen one: that realm's name. */
  elsewhere?: string | undefined;
  /** Its own words, where the list has them. */
  asks: string;
  /** Why a Bot needs someone, in the order of core's botNeedsYou; a chat always waits for an answer. */
  why: 'answer' | 'tasks' | 'limit' | 'people';
}

export function useWaitingNames() {
  const { waitingChats = [], computers } = useShellData();
  const target = useCurrentComputer();
  const core = useCore();
  useAgentBackoffRev();
  const { here, realm } = chatListRealm(target ? chatPlace(target, core.realm) : '', core.realm);
  const isNameless = waitingChats.some((c) => !c.title && c.id === target?.container.id);
  chats.useQuery<ChatSessionPage, ChatListIn>(here ? 'chats.sessionsHere' : 'chats.sessions',
    { target: target ?? { project: { id: '' }, container: { id: '' } }, realm, page: 1 },
    { enabled: isNameless && target != null && !agentHeld(target), refetchInterval: false });
  const waitsHere = waitingChats.some((c) => c.id === target?.container.id);
  const words = chats.useQuery<Record<string, string>, ChatListIn>(here ? 'notices.asksHere' : 'notices.asks',
    { target: target ?? { project: { id: '' }, container: { id: '' } }, realm, page: 1 },
    { enabled: waitsHere && target != null && !agentHeld(target), refetchInterval: false });
  return waitingChats.map((c) => ({
    ...c, on: computers.find((x) => x.id === c.id)?.name,
    asks: (c.id === target?.container.id && !words.isError && words.data?.[`${c.realm}/${c.sid}`]) || '',
  }));
}

/** Everyone who waits for an answer: the Bots first, with what they ask (from the list the shell has read), then the chats. */
export function useAsks(): Ask[] {
  const t = useStrings(strings);
  const { botsNeedingYou = [] } = useShellData();
  const named = useWaitingNames();
  const botsPage = usePageLink('bots');
  const aiPage = usePageLink('ai');
  const hosts = [...new Set(botsNeedingYou.map((b) => b.computerId))];
  const lists = bots.useQueries<BotList, string>('computerBots', hosts, { enabled: false, refetchInterval: false });
  const said = (b: (typeof botsNeedingYou)[number]): Pick<Ask, 'asks' | 'why' | 'elsewhere'> => {
    if (b.elsewhere) return { asks: b.elsewhere.ask, why: b.elsewhere.why, elsewhere: b.elsewhere.realm };
    const row = lists[hosts.indexOf(b.computerId)]?.data?.items.find((x) => x.id === b.id && x.realm === b.realm);
    const gate = row?.pending_gate as { summary?: unknown } | null | undefined;
    return {
      asks: typeof gate?.summary === 'string' ? gate.summary.trim().slice(0, 160) : '',
      why: !row || botWaiting(row) ? 'answer' : (botTasksWaiting(row) ?? 0) > 0 ? 'tasks' : botAtLimit(row) ? 'limit' : 'people',
    };
  };
  return [
    ...(botsPage ? botsNeedingYou : []).map((b): Ask => {
      const bot = botKeyOf(b.computerId, b.realm, b.id);
      return { kind: 'bot', bot, name: b.name, href: b.elsewhere ? botLinks.elsewhere(bot, b.realm) : botLinks.item(bot), ...said(b) };
    }),
    ...(aiPage ? named : []).flatMap((c): Ask[] => {
      const href = chatLink(c);
      return href ? [{ kind: 'chat', name: c.title || (c.on ? t('waiting.chatOn', { computer: c.on }) : t('waiting.chat')), href, asks: c.asks, why: 'answer', elsewhere: c.elsewhere }] : [];
    }),
  ];
}
