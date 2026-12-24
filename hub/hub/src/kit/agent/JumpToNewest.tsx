// JumpToNewest: the way back to the end of a conversation the reader has scrolled away from. It is a row
// of its own below the transcript, never an overlay: it takes layout space and covers nothing (the geometry rule).
import { Button, cx } from '../controls/Button';
import { useStrings } from '../strings';
import strings from './JumpToNewest.strings.en.json';
import s from './JumpToNewest.module.css';

/** Return the transcript to its latest entry. `flush` (a host's dock that sets the gaps between its rows: the Bot chat on the
 *  web): the row at the column's start with no inset of its own, and `rule` a hairline above it that ends the transcript
 *  (left out when another bar of the dock already does, the Waiting-for-you bar right above it). */
export function JumpToNewest({ onPress, flush = false, rule = false }: { onPress: () => void; flush?: boolean; rule?: boolean }) {
  const t = useStrings(strings);
  return (
    <div className={cx(s.row, flush && s.flush, flush && rule && s.rule)}>
      <Button size="sm" variant="secondary" chip={false} icon="arrow-down" onPress={onPress}>{t('jump.label')}</Button>
    </div>
  );
}
