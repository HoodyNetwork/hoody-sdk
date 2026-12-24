// When in the terminal: the same relative words ("3 minutes ago"), with the exact date and time as the semantics
// description (the web's `<time dateTime>` and hover title; a terminal has no hover). Differs from the web file only
// because a raw `<time>` element has no terminal drawing; inside running text it is the words alone (an inline span).
// `live="past"` keeps the words current with the web's clock (When.live.ts, When.pure.ts).
import type * as Web from './When';
import { Text, useInText } from '../../term/prim';
import { formatDateTime, formatRelative } from '../format';
import { usePastWords } from './When.live';

export type { WhenProps } from './When';

/** Terminal When — format a timestamp and keep the full date accessible. */
export const When: typeof Web.When = ({ at, text, live, label, dateLabel }) => {
  const inText = useInText();
  const d = at instanceof Date ? at : new Date(at);
  if (Number.isNaN(d.getTime())) return <>{text ?? ''}</>;
  // Keyed by the moment, as on the web: another moment in the same place starts its own clock.
  if (live === 'past' && text === undefined) return <LivePast key={d.getTime()} at={d} label={label} dateLabel={dateLabel} inText={inText} />;
  const words = text ?? formatRelative(d);
  // The role and name carry the description: the semantics tree keeps no description on a node without a role.
  return inText ? <>{words}</> : <Text sem={{ role: 'text', name: words, description: formatDateTime(d) }}>{words}</Text>;
};

type Phrase = ((words: string) => string) | undefined;

/** The live past moment: its own clock, so a tick redraws this part alone. Never empty: a moment too far ahead for
 *  relative words shows its dated phrase, as on the web. */
function LivePast({ at, label, dateLabel, inText }: { at: Date; label: Phrase; dateLabel: Phrase; inText: boolean }) {
  const words = usePastWords(at.getTime());
  const full = formatDateTime(at);
  const shown = words === null ? (dateLabel ? dateLabel(full) : full) : label ? label(words) : words;
  return inText ? <>{shown}</> : <Text sem={{ role: 'text', name: shown, description: full }}>{shown}</Text>;
}
