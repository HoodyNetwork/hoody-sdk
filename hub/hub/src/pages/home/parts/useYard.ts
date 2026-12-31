// What the yard of Home knows, from reads the Hub makes anyway: the computer list and the side bar's own Bot lists. Nothing is
// guessed: a stopped computer's Bots are not known, a list that failed says so.
import { computerBotsRead, coreSource, useBotActivity, type BotList } from '@core';
import type { HomeComputer, Overview } from '../data';

const lists = coreSource('bots', { reads: { computerBots: computerBotsRead } });

export interface YardBot {
  readonly key: string;
  readonly name: string;
  /** It needs the person. */
  readonly waits: boolean;
  /** What it asks, in its own line. */
  readonly asks?: string;
  /** When it last did something; null: nobody wrote to it yet; undefined: not said. */
  readonly at: number | null | undefined;
}
export interface YardPlace {
  readonly computer: HomeComputer;
  /** 'off': it does not run, so its Bots are not known. */
  readonly state: 'loading' | 'failed' | 'ok' | 'off';
  readonly bots: readonly YardBot[];
  readonly again: () => void;
}

const rec = (v: unknown): Record<string, unknown> | undefined => (v && typeof v === 'object' && !Array.isArray(v) ? (v as Record<string, unknown>) : undefined);
const asksOf = (raw: unknown): string | undefined => {
  const line = rec(rec(raw)?.pending_gate)?.summary;
  return typeof line === 'string' && line.trim() ? line.trim().slice(0, 120) : undefined;
};
const none = () => undefined;

/** The computers as they stand in the yard: the current one, then those with a Bot that waits, then the running ones. */
export function useYard(ov: Overview): readonly YardPlace[] {
  const activity = useBotActivity();
  const ids = (activity ?? []).filter((a) => a.state === 'ok' && a.bots.some((b) => b.waits)).map((a) => a.computer);
  // What the waiting ones ask, from the same entries the side bar's badge holds, not asked again here.
  const raws = lists.useQueries<BotList, string>('computerBots', ids, { enabled: false, refetchInterval: false });
  const places = ov.computers.map((computer): YardPlace => {
    if (!computer.running) return { computer, state: 'off', bots: [], again: none };
    const a = activity?.find((x) => x.computer === computer.id);
    if (!a) return { computer, state: 'loading', bots: [], again: none };
    const items = raws[ids.indexOf(computer.id)]?.data?.items ?? [];
    const bots = a.bots.map((b): YardBot => {
      const asks = b.waits ? asksOf(items.find((x) => x.id === b.id && x.realm === b.realm)) : undefined;
      return { key: b.key, name: b.name, waits: b.waits, at: b.at, ...(asks ? { asks } : {}) };
    });
    bots.sort((x, y) => Number(y.waits) - Number(x.waits) || (y.at ?? 0) - (x.at ?? 0));
    return { computer, state: a.state, bots, again: a.again };
  });
  const rank = (p: YardPlace) => (p.computer.id === ov.pickedId ? 0 : p.bots.some((b) => b.waits) ? 1 : p.computer.running ? 2 : 3);
  return places.sort((a, b) => rank(a) - rank(b));
}
