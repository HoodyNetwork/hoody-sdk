// The work of all Bots and AI chats: what waits for the person, what runs, what finished since they were last here. It reads what
// the two pages read anyway (the Bots of every running computer, the chats of every followed one) and says nothing no source gives.
import { botKeyOf, stillUnseen, useBotsAwaitingDecision, useCore, useReportsSeenRev } from '@core';
import { formatRelative, shutComputerOf, useStrings } from '@kit';
import { useMemo, type ReactNode } from 'react';
import { chatLink } from '../../ai/links';
import { useAllChats } from '../../ai/parts/AllReads';
import type { ChatRow } from '../../ai/parts/chats.logic';
import type { ChatsAt } from '../../ai/parts/data';
import { useBots, useComputers, type BotRow } from '../data';
import { botLinks } from '../links';
import { compareBots, needsYou } from '../logic';
import type { BotAskRef } from '../parts/BotAsk';
import { reportAbout } from '../reportWords';
import { rowActiveTasks } from '../task.logic';
import { useSince } from './since';
import strings from './start.strings.en.json';

export type Stage = 'waits' | 'runs' | 'done' | 'rests';

export interface WorkItem {
  readonly id: string;
  readonly stage: Stage;
  readonly name: string;
  /** What it does or did, in a few words. */
  readonly line: string;
  readonly computer: string;
  /** Runs: a chat's turn began then. Done: it finished then. 0: not known. */
  readonly at: number;
  readonly href: string;
  readonly bot?: BotRow;
  readonly chat?: ChatRow;
  /** The Bot's own request, which can be answered in place. */
  readonly ask?: BotAskRef;
  /** A finished one that went wrong. */
  readonly bad?: boolean;
  /** `line` is the result itself: nothing more is read. */
  readonly said?: boolean;
}

export interface Work {
  readonly waits: readonly WorkItem[];
  readonly runs: readonly WorkItem[];
  readonly done: readonly WorkItem[];
  /** Every Bot that can take a message. */
  readonly bots: readonly BotRow[];
  readonly computerName: (id: string) => string;
  readonly reading: boolean;
  /** A running computer gave no list of its Bots: that nothing waits or runs cannot be said. */
  readonly unsure: boolean;
  /** The computers whose access rules keep this Hub out, while no running computer could be read. */
  readonly shut: readonly { readonly computer: string; readonly name: string }[];
  /** Finished "today", as no earlier visit is known. */
  readonly today: boolean;
  /** The followed computer a chat runs on. */
  readonly targetOf: ReturnType<typeof useAllChats>['targetOf'];
  /** The hidden readers of the chats: rendered once by whoever shows the work. */
  readonly readers: ReactNode;
}

const time = (v: string | number | null | undefined): number => (typeof v === 'number' ? v : v ? Date.parse(v) || 0 : 0);
const newest = (a: WorkItem, b: WorkItem) => b.at - a.at;

export function useWork(): Work {
  const t = useStrings(strings);
  const { realm } = useCore();
  const since = useSince();
  const at = useMemo<ChatsAt>(() => ({ target: { project: { id: '' }, container: { id: '' } }, realm }), [realm]);
  const all = useAllChats(at);
  const botsQ = useBots();
  const computersQ = useComputers();
  const { gates } = useBotsAwaitingDecision();
  const seen = useReportsSeenRev();
  const names = useMemo(() => new Map((computersQ.data ?? []).map((c) => [c.id, c.name])), [computersQ.data]);
  const rows = all.rows;
  const followed = all.followed;

  const chats = useMemo(() => (rows ?? []).map((r): WorkItem => {
    const ended = r.mark === 'ended' || r.mark === 'closed' || r.mark === 'notDecided';
    const stage: Stage = r.mark === 'needs' ? 'waits' : r.mark === 'running' ? 'runs' : ended || (r.at !== null && r.at > since.from) ? 'done' : 'rests';
    return {
      id: `chat:${r.computer ?? ''}:${r.key}`, stage, name: r.title || t('untitled'), at: r.at ?? 0, chat: r,
      computer: followed?.find((c) => c.id === r.computer)?.name ?? '',
      href: chatLink({ computer: r.handle ?? '', realm: r.realm, sid: r.sid, ...(r.computer ? { id: r.computer } : {}) }),
      line: stage === 'waits' ? t('waits.asks')
        : stage === 'runs' ? (r.bot === undefined ? t('runs.forYou') : t('runs.forBot', { bot: r.bot || t('runs.someBot') }))
          : r.mark === 'closed' ? t('done.closed') : r.mark === 'notDecided' ? t('done.notDecided') : t('done.turn'),
      ...(r.mark === 'notDecided' ? { bad: true, said: true } : {}),
    };
  }), [rows, followed, since.from, t]);

  const bots = useMemo(() => [...(botsQ.data ?? [])].filter((r) => !r.locked).sort(compareBots).map((r): WorkItem => {
    const tasks = rowActiveTasks(r);
    const report = r.report && stillUnseen(r.key, r.uid, r.report) ? r.report : undefined;
    const base = { id: `bot:${r.key}`, name: r.name, computer: names.get(r.computerId) ?? '', bot: r, href: botLinks.item(r.key), at: 0 };
    if (needsYou(r)) {
      const gate = gates.get(r.key);
      const own = r.status === 'waiting' && !r.ownStatus && gate ? { key: r.key, gate } : undefined;
      return {
        ...base, stage: 'waits', ...(own ? { ask: own } : {}),
        href: r.ownStatus ? botLinks.tab(r.key, 'work') : r.status !== 'paused' && r.chatsWaiting > 0 && r.status !== 'waiting' ? botLinks.tab(r.key, 'apps') : base.href,
        line: r.status === 'paused' ? t('waits.limit') : r.ownStatus ? t('waits.task') : r.status === 'waiting' ? t('waits.asks') : t('waits.group'),
      };
    }
    if (r.status === 'working' || r.status === 'queued' || tasks > 0) {
      const line = r.status === 'queued' ? t('runs.queued')
        : r.status !== 'working' ? t('runs.tasks', { count: tasks })
          : r.lastActivityAt ? t('runs.replySince', { when: formatRelative(r.lastActivityAt) }) : t('runs.reply');
      return { ...base, stage: 'runs', line };
    }
    if (report) return { ...base, stage: 'done', at: time(report.at), said: true, line: reportAbout(report) || t(report.failed ? 'done.failed' : 'done.report'), ...(report.failed ? { bad: true } : {}) };
    return { ...base, stage: 'rests', line: '' };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- `seen` is what stillUnseen reads
  }), [botsQ.data, names, gates, seen, t]);

  const { unsure, shut } = useMemo(() => {
    const running = (computersQ.data ?? []).filter((c) => c.state === 'running');
    const none = running.every((c) => c.listState !== 'ok') && (botsQ.data ?? []).length === 0;
    return {
      unsure: running.some((c) => c.listState !== 'ok'),
      shut: none ? running.filter((c) => shutComputerOf(c.readError) !== null).map((c) => ({ computer: c.id, name: c.name })) : [],
    };
  }, [computersQ.data, botsQ.data]);

  return useMemo(() => {
    const items = [...bots, ...chats];
    const of = (s: Stage) => items.filter((x) => x.stage === s);
    // The menu's rule: a Bot counts once, together with the agents it started. Its own question comes first, then its agents' one
    // by one, then what is only a word (its limit, a group that asks): the next takes the place of the one answered.
    const owner = (x: WorkItem) => {
      const o = x.chat?.origin;
      const key = o && x.chat?.bot && x.chat.computer ? botKeyOf(x.chat.computer, o.realm, o.botId) : '';
      return key && bots.some((b) => b.bot!.key === key) ? key : '';
    };
    const once = new Map<string, WorkItem>();
    for (const x of of('waits')) {
      const key = x.bot?.key ?? (owner(x) || x.id);
      const had = once.get(key);
      if (!had || (x.chat && had.bot && had.bot.status !== 'waiting')) once.set(key, x);
    }
    return {
      // A Bot stands here once, for itself and for the agents it started.
      waits: [...once.values()], runs: of('runs').filter((x) => !x.chat?.origin), done: of('done').sort(newest),
      bots: bots.map((x) => x.bot!), computerName: (id: string) => names.get(id) ?? '',
      reading: botsQ.isPending || all.isPending, unsure, shut, today: since.today, targetOf: all.targetOf, readers: all.readers,
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- `all` is rebuilt on each render; its rows and state are named
  }, [bots, chats, names, unsure, shut, since.today, botsQ.isPending, all.isPending, all.followed, all.readers]);
}
