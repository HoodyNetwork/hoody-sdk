// The Chat apps table's Kind cell: the app's own logo right before its name ("Telegram"). A render function the column's
// cell callback calls with its translator (as TaskCell), in its own module so the terminal sibling (KindCell.term.tsx) can
// leave out a logo the terminal does not draw. Icon is a text-slot part (ChatNames is not): the mark, then the name, as
// ChatNames draws them.
import { Icon, type Translate } from '@kit';
import type { ChannelKind } from '../data';
import type strings from '../strings.en.json';

export function kindCell(kind: ChannelKind, t: Translate<typeof strings>) {
  return (
    <>
      <Icon name={kind} size="sm" />
      {` ${t(`chan.kind.${kind}`)}`}
    </>
  );
}
