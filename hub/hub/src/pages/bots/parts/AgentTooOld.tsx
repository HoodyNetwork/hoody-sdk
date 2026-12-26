// "This computer's agent is too old for this" in Bots: the words with the restart that brings the new one (kit RestartLine), for the
// computer the Bot is on, which is often not the top bar's.
import { Band, PageLinkTo, RestartLine, useStrings } from '@kit';
import { computerSel } from '@core';
import { useState, type ReactNode } from 'react';
import { links as computerLinks } from '../../computers/links';
import { restartTarget, type Computer } from '../data';
import strings from '../strings.en.json';

interface Place {
  /** The capability this place waits for; without one it reads again and sees. */
  needs?: string;
  onReady?: () => unknown;
  /** The Bot that is in the middle of its work: the question before the restart names it. */
  works?: string;
}

const at = (computerId: string, name: string | undefined) => {
  const target = restartTarget(computerId);
  return { computer: { id: target?.container.id ?? computerId, ...(name ? { name } : {}) }, target };
};

/** The words and the restart in a line: for a band, a note or a form that has its own place on the page. */
export function TooOldLine({ computerId, name, children, ...place }: Place & { computerId: string; /** Where the place knows it; the top bar's list has it otherwise. */ name?: string; children?: ReactNode }) {
  return <RestartLine {...at(computerId, name)} {...place}>{children}</RestartLine>;
}

/** The restart behind words about a save that is over: after it the person saves again, and nothing is said against the server. */
export function TooOldAnswer({ computerId, name }: { computerId: string; name: string }) {
  const [saidAt] = useState(() => Date.now());
  return <RestartLine {...at(computerId, name)} saidAt={saidAt} />;
}

/** The Bot page's own band: the restart, and the way to the computer beside it. */
export function AgentTooOld({ computer, words, ...place }: Place & { computer: Computer; /** What it is too old for. */ words: string }) {
  const t = useStrings(strings);
  return (
    <Band size="table" actions={<PageLinkTo page="computers" href={computerLinks.item(computerSel(computer))} variant="inline">{t('row.openComputer')}</PageLinkTo>}>
      <RestartLine {...at(computer.id, computer.name)} {...place}>{words}</RestartLine>
    </Band>
  );
}
