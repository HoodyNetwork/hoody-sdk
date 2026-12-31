// Who is asked on a computer's Overview: its agent, or one of its Bots. The choice is kept for this computer. The list is the one the
// shell reads anyway: nothing is asked twice.
import { botKeyOf, botWaiting, computerBotsRead, coreSource, useCore, usePrefUpdate, type BotList } from '@core';
import { compareNatural } from '@kit';
import { useCallback } from 'react';
import { allowedComputers } from '../../../../bots/links';
import type { Computer } from '../../../types';

const bots = coreSource('bots', { reads: { computerBots: computerBotsRead } });
const observe = { enabled: false, refetchInterval: false } as const;

export interface BotHere {
  readonly key: string;
  readonly uid: string;
  readonly name: string;
  readonly realm: string;
  /** It waits with a question or an approval: words for it then stand in its chat, and the person sends them there. */
  readonly asks: boolean;
  readonly working: boolean;
  /** The computers its owner put on its list; null: every one of its realm. */
  readonly allowed: readonly string[] | null;
}

/** The computer's Bots in the realm shown, the last used one first; undefined: not read yet, or it could not be read. */
export function useBotsHere(c: Computer): readonly BotHere[] | undefined {
  const { realm: shown } = useCore();
  const read = bots.useQueries<BotList, string>('computerBots', [c.id], observe)[0];
  const data = read?.data;
  if (!data || read.isError || data.computerId !== c.id) return undefined;
  return data.bots.flatMap((b) => {
    const item = data.items.find((r) => r.id === b.id && r.realm === b.realm);
    if (!item || item.owned_elsewhere === true || item.suspended === true || !b.name || (shown !== 'all' && b.realm !== shown)) return [];
    const at = typeof item.last_activity === 'string' ? Date.parse(item.last_activity) : NaN;
    return [{
      at: Number.isNaN(at) ? 0 : at,
      bot: { key: botKeyOf(c.id, b.realm, b.id), uid: typeof item.uid === 'string' ? item.uid : '', name: b.name, realm: b.realm, asks: botWaiting(item), working: item.turn_running === true, allowed: allowedComputers(item) },
    }];
  }).sort((a, b) => b.at - a.at || compareNatural(a.bot.name, b.bot.name)).map((x) => x.bot);
}

/** A Bot chosen on a computer, with the name it had: the title says it while the list is read. */
interface Kept { readonly bot: string; readonly uid: string; readonly realm: string; readonly name: string }
type AllKept = Readonly<Record<string, Kept>>;
/** The computers whose choice is kept: the last ones it was made on. */
const COMPUTERS = 50;

function parseKept(raw: unknown): AllKept {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return {};
  return Object.fromEntries(Object.entries(raw).filter((x): x is [string, Kept] => (['bot', 'uid', 'realm', 'name'] as const).every((k) => typeof x[1]?.[k] === 'string')).slice(-COMPUTERS));
}

export function useWhoAsked(c: Computer): { kept: Kept | undefined; ready: boolean; keep: (bot: BotHere | null) => void } {
  const { value, update, status } = usePrefUpdate('hub_ask_who_v1', parseKept);
  const mine = value[c.id];
  const keep = useCallback((bot: BotHere | null) => {
    update(({ [c.id]: _was, ...others }) => (bot ? { ...Object.fromEntries(Object.entries(others).slice(1 - COMPUTERS)), [c.id]: { bot: bot.key, uid: bot.uid, realm: bot.realm, name: bot.name } } : others));
  }, [update, c.id]);
  return { kept: mine, ready: status !== 'loading', keep };
}
