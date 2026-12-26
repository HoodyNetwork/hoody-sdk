// NeedsBar: the pinned "Waiting for you" row. It sits between the transcript and the composer, in the
// column's flow, while a gate waits and no part of its card is in sight, or more than one gate waits. It never decides by
// itself: Show brings the card into view and focus goes to the card (one decision surface, one focus owner). Nothing
// draws over it and it draws over nothing.
import type { ReactNode } from 'react';
import { Button } from '../controls/Button';
import { useStrings } from '../strings';
import type { GateEntry } from './source';
import strings from './NeedsBar.strings.en.json';
import s from './NeedsBar.module.css';

import { needsLead, needsText, needsWhat } from './NeedsBar.pure';

export { needsWhat };

export interface NeedsBarProps {
  /** The gates waiting, in the order the conversation shows them; the first is the one named. */
  gates: readonly GateEntry[];
  /** Brings the first gate's card into view and puts focus on it. */
  onShow: () => void;
  /** The host's control after Show (the running turn's Stop, while this bar stands in for the working bar). */
  end?: ReactNode;
  /** Who waits and for what, in place of the label and the first gate's words: "Chief waits for your OK:" and the command (a Bot's
   *  page, which names who asks). `kind` picks the sentence; `what` is untrusted text, cleaned here. */
  who?: { name: string; kind: 'confirm' | 'question'; what: string };
  /** A sentence of the host's own in place of all of that ("Your answer to Chief was not used."). */
  says?: string;
  /** How many wait in all, when `gates` does not hold them all. */
  count?: number;
  /** In a host's dock that sets the gaps between its rows (the Bot chat on the web): the column's whole width, no outer
   *  inset or margin of its own. */
  flush?: boolean;
  /** As wide as the box it stands in, not as a conversation: under a page's tabs. */
  wide?: boolean;
}

/** Summarise outstanding requests that need a decision. */
export function NeedsBar({ gates, onShow, end, flush = false, wide = false, who, says, count }: NeedsBarProps) {
  const t = useStrings(strings);
  const first = gates[0];
  if (!first && !who && !says) return null;
  const more = (count ?? gates.length) - 1;
  return (
    <div className={`${s.bar}${flush ? ` ${s.flush}` : ''}${wide ? ` ${s.wide}` : ''}`} role="region" aria-label={t('needs.aria')} data-needs-bar>
      {/* What waits, as one group: a row beside the buttons, or (a narrow conversation) the label over the request, so the
          buttons never go to a row of their own. */}
      <span className={s.text}>
        {says ? <span className={s.what}>{says}</span> : who ? (
          <>
            <span className={s.lead}>{needsLead(who, t)}</span>
            <bdi className={who.kind === 'confirm' ? `${s.what} ${s.call}` : s.what} translate="no">{needsText(who.what)}</bdi>
          </>
        ) : first && (
          <>
            <span className={s.label}>{t('needs.label')}</span>
            <span className={s.what} translate="no">{needsWhat(first, t)}</span>
          </>
        )}
        {more > 0 && <span className={s.more}>{t('needs.more', { n: more })}</span>}
      </span>
      <Button size="sm" variant="secondary" onPress={onShow}>{t('needs.show')}</Button>
      {end && <span className={s.end}>{end}</span>}
    </div>
  );
}
