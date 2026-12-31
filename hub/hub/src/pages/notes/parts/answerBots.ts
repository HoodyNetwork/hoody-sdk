// The Bots that can answer a question about the notes, from the lists the shell reads anyway: nothing is asked a second time.
import { agentHeld, botKeyOf, botWaiting, computerBotsRead, coreSource, useAgentBackoffRev, useCore, type BotList } from '@core';
import { useShellData } from '@kit/hooks';

const bots = coreSource('bots', { reads: { computerBots: computerBotsRead } });
const observe = { enabled: false, refetchInterval: false } as const;

export interface AnswerBot {
  key: string;
  uid: string;
  name: string;
  computer: string;
  /** It waits with a question or an approval: a message would answer that. */
  asks: boolean;
}

export function useAnswerBots(): AnswerBot[] {
  const core = useCore();
  const data = useShellData();
  useAgentBackoffRev();
  const hosts = (data.botHosts ?? []).filter((c) => c.addressed && !agentHeld({ project: { id: c.project }, container: { id: c.id } }));
  const lists = bots.useQueries<BotList, string>('computerBots', hosts.map((c) => c.id), observe);
  if (!core.account || core.loggingOut) return [];
  return lists.flatMap(({ data: list, isError }, i): AnswerBot[] => {
    const id = hosts[i]?.id;
    if (!id || isError || !list || list.computerId !== id) return [];
    return list.bots.flatMap((b) => {
      const item = list.items.find((r) => r.id === b.id && r.realm === b.realm);
      if (!item || item.owned_elsewhere === true || item.suspended === true || !b.name || (core.realm !== 'all' && b.realm !== core.realm)) return [];
      return [{ key: botKeyOf(id, b.realm, b.id), uid: typeof item.uid === 'string' ? item.uid : '', name: b.name, computer: id, asks: botWaiting(item) }];
    });
  });
}
