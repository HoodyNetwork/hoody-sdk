// When formats a timestamp and exposes its full date for inspection.
import { SR_ONLY } from '../controls/SrOnly';
import { formatDateTime, formatRelative } from '../format';
import { useHoverTip } from '../overlays/hoverTip';
import { usePastWords } from './When.live';
import s from './When.module.css';

export interface WhenProps {
  /** The moment: a Date, an ISO text or epoch milliseconds. */
  at: Date | string | number;
  /** The words to show in place of the relative time ("ends in 3 hours"), for a page that words the moment itself. */
  text?: string;
  /**
   * `'past'`: a moment that has happened (a computer's creation). Its relative words keep themselves current: only
   * this part re-renders, every second while they count seconds, every minute under 30 days, then every hour
   * (When.pure.ts). A moment up to five minutes ahead of this device's clock (clock skew) reads as now, never
   * "in 3 minutes"; one further ahead shows its full date and time (`dateLabel`) until it is within those five
   * minutes. Screen readers get the full date and time in place of the relative words (the words stay on screen,
   * the full date on hover). Ignored with `text`.
   */
  live?: 'past';
  /** With `live`: the phrase around the relative words ("Created {{when}}" filled in with "5 minutes ago"). */
  label?: (when: string) => string;
  /** With `live`: the phrase around the full date and time ("Created {{date}}" filled in with "Dec 21, 2026, 5:40 PM"):
   *  what a screen reader reads, and what shows while the moment is too far ahead for relative words. A sentence of
   *  its own, because a language words a date differently from "5 minutes ago". Without it, the bare date. */
  dateLabel?: (date: string) => string;
  /** The words stand in a HoverCard that says the full date: no tip of their own beside it. A screen reader, which gets no
   *  card, reads the full date and time in place of the words, as with `live`. */
  carded?: boolean;
}

/**
 * A moment in a cell, a fact or a line: the relative time ("3 minutes ago"), with the exact date and time on hover
 * and for assistive technology (`<time dateTime>`). Every "when" a page shows is this part, so the two formats never
 * differ from page to page. A value that is not a date shows the words alone (nothing when there are none).
 */
export function When({ at, text, live, label, dateLabel, carded = false }: WhenProps) {
  const d = at instanceof Date ? at : new Date(at);
  if (Number.isNaN(d.getTime())) return <>{text ?? ''}</>;
  // Keyed by the moment: another moment in the same place (another computer opened) starts its own clock, never
  // reading the last one's time.
  if (live === 'past' && text === undefined) return <LivePast key={d.getTime()} at={d} label={label} dateLabel={dateLabel} />;
  if (carded) {
    return (
      <time className={s.when} dateTime={d.toISOString()}>
        <span aria-hidden="true">{text ?? formatRelative(d)}</span>
        <span className={SR_ONLY}>{formatDateTime(d)}</span>
      </time>
    );
  }
  return <Dated at={d} words={text ?? formatRelative(d)} />;
}

function Dated({ at, words }: { at: Date; words: string }) {
  const { on, tip } = useHoverTip<HTMLTimeElement>(formatDateTime(at));
  return <><time className={s.when} dateTime={at.toISOString()} {...on}>{words}</time>{tip}</>;
}

type Phrase = ((words: string) => string) | undefined;

/** The live past moment: its own clock, so a tick re-renders this part alone. Never empty. */
function LivePast({ at, label, dateLabel }: { at: Date; label: Phrase; dateLabel: Phrase }) {
  const words = usePastWords(at.getTime());
  const full = formatDateTime(at);
  const dated = dateLabel ? dateLabel(full) : full;
  // The screen shows the relative words (the dated phrase while the moment is too far ahead for them); a screen reader
  // reads the dated phrase instead (one reading, not both).
  const shown = words === null ? dated : label ? label(words) : words;
  const { on, tip } = useHoverTip<HTMLTimeElement>(full);
  return (
    <>
      <time className={s.when} dateTime={at.toISOString()} {...on} aria-description={undefined}>
        <span aria-hidden="true">{shown}</span>
        <span className={SR_ONLY}>{dated}</span>
      </time>
      {tip}
    </>
  );
}
