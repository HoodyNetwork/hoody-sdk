// How many Bots live in each realm. No list of the account says it: every running computer is asked for its Bots, with the
// same request the side bar and the Bots page share. A computer that does not run cannot answer, so its realms say "at least".
import { agentHeld, computerBotsRead, coreSource, noteBotTarget, runningTargets, useAgentBackoffRev, useVisible, type BotList } from '@core';
import type { PickRow } from './logic';

const source = coreSource('bots', { reads: { computerBots: computerBotsRead } });

/** More running computers than this are not asked: a count is not worth that many requests. */
export const MOST_ASKED = 30;

/** `least`: a computer of the realm did not answer, so there may be more. */
export interface BotCount { n: number; least: boolean }

/** The Bots of one realm; undefined: nothing can be said (a count of none that may be wrong is not a count). */
export function botsIn(realm: string, computers: readonly PickRow[], lists: ReadonlyMap<string, BotList>): BotCount | undefined {
  let n = 0;
  for (const list of lists.values()) {
    n += list.items.filter((b) => b.realm === realm && b.owned_elsewhere !== true).length;
  }
  const least = computers.some((c) => { const list = lists.get(c.id); return !list || list.hasMore || !list.counted; });
  return n === 0 && least ? undefined : { n, least };
}

/** The Bot lists of the running computers among `raw` (rows of GET /computers), by computer. */
export function useBotLists(raw: readonly unknown[] | undefined): ReadonlyMap<string, BotList> {
  const visible = useVisible();
  useAgentBackoffRev();
  const all = runningTargets(raw);
  // A computer that asks for its own password is not asked again from here.
  const ids = all.length > MOST_ASKED ? [] : all.filter((x) => !agentHeld(x)).map((x) => { noteBotTarget(x); return x.container.id; });
  const reads = source.useQueries<BotList, string>('computerBots', ids, { enabled: visible, refetchInterval: false });
  const out = new Map<string, BotList>();
  reads.forEach((r, i) => { const id = ids[i]; if (id && r.data && !r.isError) out.set(id, r.data); });
  return out;
}
