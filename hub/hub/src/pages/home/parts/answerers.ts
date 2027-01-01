// Who can get what is written on Home: the person's Bots and their latest chats, from the lists the shell reads anyway (nothing is
// asked twice), and which Bot is the first one.
import {
  agentHeld, botAtLimit, botKeyOf, botWaiting, chatListReads, chatListRealm, chatPlace, computerBotsRead, computerHandle, coreSource, onPinned, pinnedRev,
  useAgentBackoffRev, useCore, usePatience, type BotList, type ChatListIn, type ChatSessionPage,
} from '@core';
import { chatTitle } from '@kit/ask.pure';
import { useShellData } from '@kit/hooks';
import { useSyncExternalStore } from 'react';
import { chatLink } from '../../ai/links';
import { allowedComputers } from '../../bots/links';

const bots = coreSource('bots', { reads: { computerBots: computerBotsRead } });
const chats = coreSource('ai', { reads: chatListReads });
const observe = { enabled: false, refetchInterval: false, shared: true } as const;

export interface BotAnswerer {
  readonly id: string;
  readonly key: string;
  readonly uid: string;
  readonly name: string;
  readonly realm: string;
  readonly computer: string;
  readonly computerName: string;
  /** It waits with a question or an approval: a message would answer that. */
  readonly asks: boolean;
  readonly working: boolean;
  readonly atLimit: boolean;
  /** The computers its owner put on its list; null: every one of its realm. */
  readonly allowed: readonly string[] | null;
  readonly at: number;
}
export interface ChatAnswerer {
  readonly id: string;
  readonly name: string;
  readonly computer: string;
  readonly computerName: string;
  readonly realm: string;
  readonly sid: string;
  readonly href: string;
  /** Whose program answers there, for its mark: 'other' where the row does not say. */
  readonly provider: 'claude' | 'openai' | 'google' | 'hoody' | 'other';
  readonly at: number;
}
const providerOf = (row: { model?: string; claude: boolean; agy?: true }): ChatAnswerer['provider'] => {
  const maker = row.model?.split('/')[0] ?? '';
  return row.claude || maker === 'anthropic' ? 'claude' : row.agy || maker === 'google' ? 'google' : maker === 'hoody-ai' ? 'hoody' : maker === 'openai' || maker === 'openai-codex' ? 'openai' : 'other';
};
export interface Answerers {
  readonly bots: readonly BotAnswerer[];
  readonly chats: readonly ChatAnswerer[];
  /** A running computer has not answered yet: a Bot that is missing here may still come. One that takes too long is not waited for. */
  readonly reading: boolean;
  /** Which computers there are is known. */
  readonly told: boolean;
  /** Not every list was read: one failed, its computer is held or not reachable yet, or the computers are not told. Whoever is first
   *  among the others may not be the first one. */
  readonly partial: boolean;
  /** Whether the list a choice stands in is one of those: it is not known to be gone. */
  readonly unread: (id: string) => boolean;
  /** Whether that list may still come: it was asked for a moment ago, or the computers are not listed yet. */
  readonly awaited: (id: string) => boolean;
}
const unheard = (read: { data?: unknown; isError: boolean; errorUpdateCount: number } | undefined): boolean => !read?.data && !read?.isError && !read?.errorUpdateCount;

const idOfBot = (key: string): string => `bot:${key}`;
const idOfChat = (computer: string, realm: string, sid: string): string => `chat:${computer}/${realm}/${sid}`;
/** The computer a remembered choice lives on: '' for a new chat. */
export const computerOfChoice = (id: string): string => /^bot:([^~]+)~/.exec(id)?.[1] ?? /^chat:([^/]+)\//.exec(id)?.[1] ?? '';

/** The chats offered beside the Bots: the latest ones. The menu and the search have them all. */
const CHATS_SHOWN = 12;

export function useAnswerers(): Answerers {
  const core = useCore();
  const data = useShellData();
  useAgentBackoffRev();
  useSyncExternalStore(onPinned, pinnedRev, pinnedRev);
  const on = !!core.account && !core.loggingOut;
  const hosts = (data.botHosts ?? []).filter((c) => c.addressed && !agentHeld({ project: { id: c.project }, container: { id: c.id } }));
  const lists = bots.useQueries<BotList, string>('computerBots', hosts.map((c) => c.id), observe);
  const asked = (data.chatHosts ?? []).filter((h) => h.node && !agentHeld({ project: { id: h.project }, container: { id: h.id } })).map((h) => {
    const target = { project: { id: h.project }, container: { id: h.id, server_name: h.node } };
    const { here, realm } = chatListRealm(chatPlace(target, core.realm), core.realm);
    return { h, here, ask: { target, realm, page: 1 } satisfies ChatListIn };
  });
  const wide = asked.filter((r) => !r.here), plain = asked.filter((r) => r.here);
  const answers = [
    ...chats.useQueries<ChatSessionPage, ChatListIn>('chats.sessions', wide.map((r) => r.ask), observe),
    ...chats.useQueries<ChatSessionPage, ChatListIn>('chats.sessionsHere', plain.map((r) => r.ask), observe),
  ];
  // One that failed and is asked again has had its wait: without that every poll of a silent computer would begin a new one.
  const out = [
    ...hosts.filter((_, i) => unheard(lists[i])).map((c) => `bot:${c.id}`),
    ...[...wide, ...plain].filter((_, i) => unheard(answers[i])).map(({ h }) => `chat:${h.id}`),
  ];
  const over = usePatience(on ? out : []);
  if (!on) return { bots: [], chats: [], reading: false, told: false, partial: false, unread: () => false, awaited: () => false };
  const named = new Map(data.computers.map((c) => [c.id, c] as const));
  const found = lists.flatMap(({ data: list, isError }, i): BotAnswerer[] => {
    const id = hosts[i]?.id;
    if (!id || isError || !list || list.computerId !== id) return [];
    return list.bots.flatMap((b) => {
      const item = list.items.find((r) => r.id === b.id && r.realm === b.realm);
      if (!item || item.owned_elsewhere === true || item.suspended === true || !b.name || (core.realm !== 'all' && b.realm !== core.realm)) return [];
      const key = botKeyOf(id, b.realm, b.id);
      const at = typeof item.last_activity === 'string' ? Date.parse(item.last_activity) : NaN;
      return [{
        id: idOfBot(key), key, uid: typeof item.uid === 'string' ? item.uid : '', name: b.name, realm: b.realm, computer: id, computerName: named.get(id)?.name ?? '',
        asks: botWaiting(item), working: item.turn_running === true, atLimit: botAtLimit(item), allowed: allowedComputers(item), at: Number.isNaN(at) ? 0 : at,
      }];
    });
  });
  const talks = [...wide, ...plain].flatMap(({ h }, i): ChatAnswerer[] => {
    const read = answers[i];
    if (!read?.data || read.isError) return [];
    return read.data.sessions.flatMap((row) => {
      // One a Bot began is the Bot's matter: the person writes to the Bot.
      if (row.agent === 'bot' || row.origin || (core.realm !== 'all' && row.realm !== core.realm)) return [];
      const name = chatTitle(row.name, row.firstMessage);
      const href = chatLink({ computer: computerHandle(h), id: h.id, realm: row.realm, sid: row.id });
      return name && href ? [{ id: idOfChat(h.id, row.realm, row.id), name, computer: h.id, computerName: h.name, realm: row.realm, sid: row.id, href, provider: providerOf(row), at: row.lastAt ?? row.startedAt ?? 0 }] : [];
    });
  }).sort((a, b) => b.at - a.at);
  const told = data.botHosts !== undefined && data.computersRead === undefined;
  const botsRead = new Set(hosts.filter((h, i) => lists[i]?.data?.computerId === h.id && !lists[i]?.isError).map((h) => h.id));
  const chatsRead = new Set([...wide, ...plain].filter((_, i) => !!answers[i]?.data && !answers[i]?.isError).map(({ h }) => h.id));
  const missing = (all: readonly { id: string }[] | undefined, read: ReadonlySet<string>, computer: string): boolean =>
    !told || (all ?? []).some((h) => h.id === computer && !read.has(h.id));
  return {
    bots: found, chats: talks.slice(0, CHATS_SHOWN), reading: out.some((x) => x.startsWith('bot:') && !over(x)), told,
    awaited: (id) => { const x = `${id.startsWith('chat:') ? 'chat' : 'bot'}:${computerOfChoice(id)}`; return data.botHosts === undefined || (out.includes(x) && !over(x)); },
    partial: !told || (data.botHosts ?? []).some((h) => !botsRead.has(h.id)),
    unread: (id) => (id.startsWith('chat:') ? missing(data.chatHosts, chatsRead, computerOfChoice(id)) : id.startsWith('bot:') && missing(data.botHosts, botsRead, computerOfChoice(id))),
  };
}

/** The Bot that gets a message while the person has chosen nobody: the one called Chief (on the computer in use before another), else
 *  the one that did something last. */
export function firstBot(list: readonly BotAnswerer[], computer: string | undefined): BotAnswerer | undefined {
  const chiefs = list.filter((b) => b.name.trim().toLowerCase() === 'chief');
  const from = chiefs.length > 0 ? chiefs : list;
  return [...from].sort((a, b) => Number(b.computer === computer) - Number(a.computer === computer) || b.at - a.at || a.name.localeCompare(b.name))[0];
}
