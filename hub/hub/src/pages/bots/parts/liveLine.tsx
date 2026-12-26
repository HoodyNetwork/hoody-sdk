// The living phrase and the time left in the conversation's one line (ActivityTab). Only where the line names one task at work, and
// only about that very task: "Reading the code: Rework the site" in place of "Working on: Rework the site". With no phrase that
// fits, the line keeps its own words. Nothing is asked while the line is out of sight.
import type { ReactNode } from 'react';
import { LiveTime, useStrings } from '@kit';
import type { Delegate, LogRow } from '../data';
import { useBotLiveStatus } from '../liveInput';
import strings from '../strings.en.json';
import type { LineSaid } from './ActivityTab';

export interface LiveLineFacts {
  /** The Bot's uid. */
  bot: string;
  tasks: readonly Delegate[] | undefined;
  log: readonly LogRow[] | undefined;
  /** The line is in sight. */
  seen: boolean;
}

/** What the line says, with the living phrase of the task it names, and about how long that task still takes. */
export function useLiveLine(said: LineSaid | null, f: LiveLineFacts): { said: LineSaid | null; left: ReactNode } {
  const t = useStrings(strings);
  const one = said?.task;
  const now = useBotLiveStatus({ bot: f.bot, tasks: one ? f.tasks : undefined, log: f.log, onScreen: f.seen });
  if (!said || !one || !now || now.task.sessionId !== one.sessionId) return { said, left: null };
  const { phrase, eta } = now.live;
  return {
    // Beside a request that waits on the person the words are cut short on a phone, and "Waiting f…" would say something else.
    said: phrase && said.name && said.more === '' ? { ...said, words: t('line.doing', { phrase, task: said.name }) } : said,
    left: eta?.left ? <LiveTime eta={eta} /> : null,
  };
}
