// DataTable cells for work on its way: a transfer's
// progress in bytes, and an outcome the Hub cannot tell with its Check again. A cell holds text-slot parts only (Meter,
// StatusPill), so Check again is the row's inline RowAction (checkAgainAction), never a button inside the cell.
import { Children, type ReactNode } from 'react';
import { SR_ONLY } from '../controls/SrOnly';
import { InfoTip, type InfoTipProps } from '../overlays/InfoTip';
import { useStrings } from '../strings';
import { Meter } from '../widgets/Widgets';
import { StatusPill } from './Display';
import { useCellPlace } from './cellPlace';
import { latinDir } from './latinDir';
import { pctOf, progressWords, type Progress } from './cells.pure';
import strings from './cells.strings.en.json';
import s from './cells.module.css';

export { progressFit, progressWords, checkAgainAction } from './cells.pure';
export type { Progress, CheckAgainOptions } from './cells.pure';

/** The props of ProgressCell: the progress and the item's name. */
export interface ProgressCellProps extends Progress {
  /** The item moving (its file name): the meter's accessible name starts with it. */
  name: string;
}

/** A transfer's progress cell: a neutral Meter beside the words when the total is known, the words alone when not. */
export function ProgressCell({ name, ...p }: ProgressCellProps) {
  const t = useStrings(strings);
  const text = progressWords(p);
  const pct = pctOf(p);
  return (
    <span className={s.progress}>
      {pct !== null && <Meter value={pct} tone="neutral" label={t('progress.meter', { name, words: text })} />}
      <span>{text}</span>
    </span>
  );
}

/** The props of CellLines. */
export interface CellLinesProps {
  /** The cell's parts, one line each: the name, then its sub-line (a RowNote, a Tag). Null, false and '' make no line. */
  children: ReactNode;
  /** What the cell's value means when its words are not the whole meaning (a plan's Disk value: its disk speed): the
   *  first line becomes an InfoTip term (its words are the trigger, dotted underline), as Tag's and StatusPill's `tip`.
   *  `text` is the InfoTip's (sentences or rows); `subject` is what it explains (the row's label, "Disk"). Write the
   *  first line as words: the terminal draws a first line that is not words with the icon form after it. */
  tip?: Pick<InfoTipProps, 'text' | 'subject'>;
  /** The first line is a thing's name (semibold), what follows says where it is or whose (small, muted): a computer and
   *  its server. The lines are words. */
  named?: boolean;
}

/** Stacks a name and its sub-lines. Each part wraps in a wrapping column and otherwise cuts with its own ellipsis.
 * A RowNote keeps its own rule. It wraps unless `cut`, and a cut one still wraps on keyboard focus or touch.
 * Empty lines leave no gap. */
export function CellLines({ children, tip, named }: CellLinesProps) {
  let first = true;
  return (
    <span className={named ? `${s.lines} ${s.named}` : s.lines}>
      {/* Children.map keys each line by its child's own key or its position, holes included, so a conditional child that
          comes or goes never shifts the lines after it. */}
      {Children.map(children, (c) => {
        if (c === null || c === undefined || typeof c === 'boolean' || c === '') return null;
        const own = tip && first;
        first = false;
        return (
          <span className={s.line} dir={latinDir(c)}>
            {own ? (
              <InfoTip text={tip.text} subject={tip.subject}>
                {c}
              </InfoTip>
            ) : (
              c
            )}
          </span>
        );
      })}
    </span>
  );
}

export interface MarkCellProps {
  /** A small mark before the cell's text (an attention icon); absent = the same empty gutter, so every row's text starts
   *  at the same place whether or not it has a mark. */
  mark?: ReactNode;
  /** The cell's text follows the column's wrap setting. A single line ends in an ellipsis when space runs out. */
  children: ReactNode;
  /** A secondary label after the text (a kind Tag): it gives way first (whole, never cut) so the text keeps its room. */
  after?: ReactNode;
  /** `after` is part of what the cell says (a conversation's "+2"), not a secondary label: it never gives way, and the
   *  text is cut before it. The label stays beside the text. */
  keepAfter?: boolean;
  /** false: no mark gutter before the text (a column that never carries a mark, e.g. one marked only `after`), so its
   *  text starts under the column header. Default true. */
  gutter?: boolean;
  /** The text's weight in a list of read and unread items: 'strong' (unread: semibold, full ink), 'quiet' (read:
   *  regular weight, muted ink). Absent: the cell's own type. */
  weight?: 'strong' | 'quiet';
  /** The cell's complete words where its table column's header says part of them (a price under "From · 30 days"
   *  draws "$29.90"; its words are "$29.90 for 30 days"). In a table column a screen reader hears these instead of
   *  what is drawn; a list row or card, where no header is drawn above the cell, draws them instead of `children`. */
  full?: string;
  /** With `full`: quieter words before the text in a table column, in the small muted type: what the header does not
   *  say for this row ("7 days ·" before a price whose term is not the one the header names). */
  lead?: string;
}

/** A cell whose text may carry a leading mark: the mark sits in a fixed gutter (one icon wide) on every row, so names
 *  line up down the column with or without it. */
export function MarkCell({ mark, children, after, keepAfter, gutter = true, weight, full, lead }: MarkCellProps) {
  const place = useCellPlace();
  const text =
    full === undefined ? children : place === 'table' ? (
      <>
        <span aria-hidden="true">
          {lead ? <><span className={s.markedLead}>{lead}</span>{' '}</> : null}
          {children}
        </span>
        <span className={`${SR_ONLY} ${s.markedHeard}`}>{full}</span>
      </>
    ) : (
      full
    );
  return (
    <span className={weight === 'strong' ? `${s.marked} ${s.markedStrong}` : weight === 'quiet' ? `${s.marked} ${s.markedQuiet}` : s.marked}>
      {gutter || mark ? <span className={s.mark} data-cell-mark="">{mark || null}</span> : null}
      <span className={s.markedText} dir={latinDir(children)} data-weight={weight}>{text}</span>
      {after ? <span className={s.markedAfter} data-keep={keepAfter ? '' : undefined}>{after}</span> : null}
    </span>
  );
}

/** An outcome the Hub cannot tell (a change or download that may have gone through): the kit's words in a warn pill.
 * Pair it with checkAgainAction on the row, and never offer the original verb again on that row. */
export function UnknownCell() {
  const t = useStrings(strings);
  return <StatusPill tone="warn">{t('unknown')}</StatusPill>;
}
