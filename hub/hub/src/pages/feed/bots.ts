// The Feed's Bots: their names, what waits for the person at them, and which of them are open to visitors.
//
// The list is core's own read of a computer's Bots (computerBotsRead), named under the same source as the side bar and the
// Bots page name it, so all of them share one request. It reads itself anew every 15 s, and every 10 s while something waits.
import { botTasksWaiting, botWaiting, computerBotsRead, coreSource, defineRoute, noteBotTarget, type BotList } from '@core';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { At } from './data';

const source = coreSource('bots', { reads: { computerBots: computerBotsRead } });

type Raw = Record<string, unknown>;
const isObj = (v: unknown): v is Raw => !!v && typeof v === 'object' && !Array.isArray(v);

export interface FeedBot { id: string; name: string }

/** What waits at one Bot: its own approval, and how many of its tasks ask for the person. */
export interface BotWait { id: string; name: string; approval: boolean; tasks: number }

export interface Waits {
  /** Everything that waits, counted; 0 with `known` false says nothing. */
  count: number;
  bots: BotWait[];
  /** false: the list, or the row of a Bot of this Feed, could not be read. Then "nothing waits" is never said. */
  known: boolean;
}

/** What waits at the Bots `ids` of `realm`, out of a computer's list. A Bot another program serves asks nothing here. */
export function waitsOf(list: BotList | undefined, ids: readonly string[], realm: string): Waits {
  // A Feed without Bots is normal: nothing can wait there, whatever could be read.
  if (ids.length === 0) return { count: 0, bots: [], known: true };
  if (!list) return { count: 0, bots: [], known: false };
  let known = true;
  const bots: BotWait[] = [];
  for (const id of ids) {
    const row = list.items.find((r) => r.id === id && r.realm === realm);
    if (!row) {
      // Not among those read. A list that says there are more did not answer for it; else the Bot is gone.
      if (list.hasMore) known = false;
      continue;
    }
    if (row.owned_elsewhere === true) continue;
    if (!('pending_gate' in row)) known = false;
    const approval = botWaiting(row);
    const tasks = botTasksWaiting(row) ?? 0;
    if (approval || tasks > 0) bots.push({ id, name: typeof row.name === 'string' && row.name.trim() !== '' ? row.name.trim() : id, approval, tasks });
  }
  return { count: bots.reduce((n, b) => n + (b.approval ? 1 : 0) + b.tasks, 0), bots, known };
}

/** A task's request that was answered on a card here, and how many tasks of that Bot waited then. */
export interface AnsweredTask { bot: string; tasks: number }

/** What waits, without the task that was just answered: the list of Bots goes on naming it for some seconds. Once the list has fewer, it
 *  knows of the answer, and says it alone. */
export function withoutAnswered(w: Waits, answered: AnsweredTask | null): Waits {
  const row = answered && w.bots.find((b) => b.id === answered.bot);
  if (!row || row.tasks === 0 || row.tasks < answered.tasks) return w;
  const bots = w.bots.map((b) => (b === row ? { ...b, tasks: b.tasks - 1 } : b)).filter((b) => b.approval || b.tasks > 0);
  return { ...w, bots, count: w.count - 1 };
}

/** As long as a list read just before the answer, and one more, can take. */
const ANSWERED_MS = 20_000;

/** What waits at the Bots of a Feed, and what a card says when a task's request on it was answered. */
export function useWaits(read: Waits): [waits: Waits, onAnswered: (bot: string) => void] {
  const [answered, setAnswered] = useState<AnsweredTask | null>(null);
  const now = useRef(read);
  useEffect(() => { now.current = read; });
  useEffect(() => {
    if (!answered) return undefined;
    const end = setTimeout(() => setAnswered(null), ANSWERED_MS);
    return () => clearTimeout(end);
  }, [answered]);
  const onAnswered = useCallback((bot: string): void => {
    const tasks = now.current.bots.find((b) => b.id === bot)?.tasks ?? 0;
    if (tasks > 0) setAnswered({ bot, tasks });
  }, []);
  return [withoutAnswered(read, answered), onAnswered];
}

export interface FeedBots {
  list: FeedBot[];
  /** false: not read yet, so an empty list says nothing. */
  read: boolean;
  failed: boolean;
  retry: () => void;
  /** null: no Bot of this name's list (none asked, or it was deleted since): then the Feed itself speaks. */
  nameOf: (id: string) => string | null;
  waits: (ids: readonly string[]) => Waits;
}

/** The Bots of the shown computer and realm. */
export function useBots(at: At | null): FeedBots {
  if (at) noteBotTarget(at.target);
  const q = source.useQuery<BotList, string>('computerBots', at?.target.container.id ?? '', { enabled: at !== null });
  const { refetch, isError } = q;
  const realm = at?.realm ?? '';
  // Names stay readable while a refresh fails.
  const all = q.data;
  return useMemo(() => {
    const list = (all?.bots ?? []).filter((b) => b.realm === realm).map((b) => ({ id: b.id, name: b.name || b.id }));
    const names = new Map(list.map((b) => [b.id, b.name]));
    return {
      list, read: all !== undefined, failed: isError, retry: () => void refetch(),
      nameOf: (id) => names.get(id) ?? null,
      // Before the first answer nothing is said at all. While a refresh fails the last known number stays; a last known zero
      // is then no zero any more.
      waits: (ids) => {
        if (!all && !isError) return { count: 0, bots: [], known: true };
        const w = waitsOf(all, ids, realm);
        return isError && ids.length > 0 ? { ...w, known: false } : w;
      },
    };
  }, [all, isError, refetch, realm]);
}

// ── visitors ─────────────────────────────────────────────────────────────────────

/** Every public address of the account's Bots, as the Bots page reads it. */
export const botUrlsRoute = defineRoute<unknown>({ method: 'GET', path: '/bot-urls', scope: 'realm', query: ['computer_id', 'limit', 'cursor'] });
const PAGE = 100;
const PAGES_MOST = 20;

/** The Bots (`realm~id`) one page of addresses names as open to visitors, and where the next page begins. */
export function openBotsOf(raw: unknown, computer: string): { open: string[]; next: string | null } {
  const o = isObj(raw) && isObj(raw.data) ? raw.data : raw;
  if (!isObj(o) || !Array.isArray(o.bot_urls)) throw new Error('feed: unreadable addresses');
  const open = o.bot_urls.flatMap((u: unknown) => {
    const bot = isObj(u) && isObj(u.bot) ? u.bot : null;
    // Only a plain false says that visitors are off.
    return isObj(u) && bot && u.computer_id === computer && u.visitors_enabled !== false && typeof bot.realm === 'string' && typeof bot.id === 'string' ? [`${bot.realm}~${bot.id}`] : [];
  });
  return { open, next: typeof o.next_cursor === 'string' && o.next_cursor !== '' ? o.next_cursor : null };
}

type OpenPage = ReturnType<typeof openBotsOf>;
interface PageOf { computer: string; cursor: string }
const openPage = {
  route: botUrlsRoute,
  input: ({ computer, cursor }: PageOf) => ({ query: { computer_id: computer, limit: PAGE, ...(cursor ? { cursor } : {}) } }),
  select: (raw: unknown, { computer }: PageOf): OpenPage => openBotsOf(raw, computer),
  staleTime: 60_000,
};
const addresses = coreSource('feed', { reads: { openPage } });

/** Whether a Bot is known to be open to visitors. Unknown, or a read that failed, is no: the agent then decides. */
export function useOpenToVisitors(at: At): (bot: string) => boolean {
  const computer = at.target.container.id;
  // The addresses come in pages; each page read names the next one, so the list of them grows until the last.
  const [cursors, setCursors] = useState<readonly string[]>(['']);
  const pages = addresses.useQueries<OpenPage, PageOf>('openPage', cursors.map((cursor) => ({ computer, cursor })));
  const next = pages.at(-1)?.data?.next ?? null;
  useEffect(() => {
    if (next !== null) setCursors((all) => (all.includes(next) || all.length >= PAGES_MOST ? all : [...all, next]));
  }, [next]);
  const open = pages.flatMap((p) => p.data?.open ?? []);
  return (bot) => open.includes(`${at.realm}~${bot}`);
}
