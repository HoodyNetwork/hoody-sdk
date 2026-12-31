// An agent as a thing's card: whose it is, whether it needs somebody or works, the folder it works in, its computer and when it last
// said something. The page that lists the agents has all of this; the card asks nothing.
import { useCallback } from 'react';
import { formatRelative } from '../format';
import { usePagesOf } from '../pick/usePagesOf';
import { useStrings } from '../strings';
import strings from './strings.en.json';
import type { ThingCardProps } from './Thing';

export interface AgentFacts {
  name: string;
  provider: ThingCardProps['provider'];
  /** Whose agent it is, in place of the word "Agent": "Claude Code", or the Bot that made it. */
  word?: string | undefined;
  state: 'needs' | 'working' | 'rest';
  /** In other words than the card's own: it ended, it was closed. */
  stateWord?: string | undefined;
  /** The folder's whole path; '' where it is not known. */
  folder: string;
  computer: string;
  /** That computer's id, where the row has it. */
  computerId?: string | undefined;
  at: number | null;
  /** Its chat, and its folder's page; '' where there is none. */
  href: string;
  folderHref: string;
}

/** The card of an agent, from what its row knows. */
export function useAgentThing(): (a: AgentFacts) => ThingCardProps {
  const t = useStrings(strings);
  const pages = usePagesOf();
  return useCallback((a) => ({
    kind: 'agent', name: a.name, provider: a.provider, word: a.word,
    state: { tone: a.state, label: a.stateWord || t(a.state === 'needs' ? 'bot.needs' : a.state === 'working' ? 'bot.works' : 'bot.rests') },
    line: a.folder || undefined,
    facts: [
      a.computer ? { label: t('computer'), value: a.computer, sign: 'computer', href: pages.computer({ id: a.computerId, name: a.computer }) } : null,
      // A computer's clock may run a little ahead: never "in 5 seconds".
      a.at === null ? null : { label: t('fact.last'), value: formatRelative(Math.min(a.at, Date.now())), sign: 'clock' },
    ],
    actions: [
      ...(a.href ? [{ label: t('openBot'), sign: 'chat' as const, href: a.href }] : []),
      ...(a.folderHref ? [{ label: t('folder'), sign: 'folder' as const, href: a.folderHref }] : []),
    ],
  }), [t, pages]);
}
