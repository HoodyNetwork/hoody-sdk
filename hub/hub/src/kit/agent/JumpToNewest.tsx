// JumpToNewest: the way back to the end of a conversation the reader has scrolled away from. It is a row
// of its own below the transcript, never an overlay: it takes layout space and covers nothing (the geometry rule).
import type { ReactNode } from 'react';
import { Button, cx } from '../controls/Button';
import { useStrings } from '../strings';
import strings from './JumpToNewest.strings.en.json';
import s from './JumpToNewest.module.css';

/** What the conversation's own line says while it is out of sight (ActivityLine): the button says it in the line's place, with
 *  the picture that moves, and leads there. `name`: the button's whole name, since its words may be cut. */
export interface JumpLine {
  mark?: ReactNode;
  words: string;
  name: string;
}

/** Return the transcript to its latest entry. `flush` (a host's dock that sets the gaps between its rows: the Bot chat on the
 *  web): the row at the column's start with no inset of its own, and `rule` a hairline above it that ends the transcript
 *  (left out when another bar of the dock already does, the Waiting-for-you bar right above it). `line`: the same button, with
 *  the conversation's line in place of its label. */
export function JumpToNewest({ onPress, flush = false, rule = false, line }: { onPress: () => void; flush?: boolean; rule?: boolean; line?: JumpLine }) {
  const t = useStrings(strings);
  return (
    <div className={cx(s.row, flush && s.flush, flush && rule && s.rule)} data-jump-newest="">
      <Button size="sm" variant="secondary" chip={false} {...(line ? { iconEnd: 'arrow-down' as const, shrink: true, literal: true, 'aria-label': line.name } : { icon: 'arrow-down' as const })} onPress={onPress}>
        {line ? <span className={s.line}>{line.mark}<span className={s.words}>{line.words}</span></span> : t('jump.label')}
      </Button>
    </div>
  );
}
