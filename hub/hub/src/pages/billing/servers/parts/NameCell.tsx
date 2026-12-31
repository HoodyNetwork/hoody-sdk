// The Listings title cell, as a function (the name carries an InfoTip with the CPU score and cores when known) the Processor column's cell calls: the row's name (the processor model; it
// wraps in a narrow column, never cut), then its tags on a line of their own, so they never squeeze the name. The
// terminal draws NameCell.term.tsx.
import { InfoTip, Row, SignText } from '@kit';
import type { ReactNode } from 'react';
import css from '../View.module.css';

export interface NameCellProps {
  /** What names the row: the processor model. */
  name: string;
  /** The row's tags (Pre-order, Featured, "N left"), already chosen; none means no tag line. */
  tags: ReactNode[];
  /** What a hover, focus or tap on the name shows (the CPU score and the cores and threads); '' or none: no tip. */
  tip?: string;
  hero?: boolean;
}

/** The name, then the tag line when there are tags. */
export function nameCell({ name, tags, tip, hero }: NameCellProps): ReactNode {
  return (
    <div className={hero ? css.hero : css.nameCell}>
      <span className={css.name}>
        <SignText sign={hero ? { pixel: 'server' } : undefined}>
          {tip ? <InfoTip text={tip} subject={name}>{name}</InfoTip> : name}
        </SignText>
      </span>
      {tags.length > 0 ? (
        <Row gap={1} align="center" wrap>
          {tags}
        </Row>
      ) : null}
    </div>
  );
}
