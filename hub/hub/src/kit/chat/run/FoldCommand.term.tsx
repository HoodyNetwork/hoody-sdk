// FoldCommand in the terminal: one line, cut at the edge; a press shows the whole command. The terminal does not say whether a line was
// cut, so a command wider than the narrowest column of a table is a press as well.
import { useState } from 'react';
import type * as Web from './FoldCommand';
import { Text, cellWidth } from '@term/prim';
import { focusInk } from '@term/kit';
import { BIDI } from '../../controls/Link.pure';
import { SoftPress } from '../../controls/termPress';

export type { FoldCommandProps } from './FoldCommand';

/** A table's first column is never narrower (DataTableTermLayout TERM_PINNED_MIN). */
const NARROW = 16;

/** Terminal FoldCommand — a command on one line, whole on a press. It is the person's own command and no address, so a long number in it
 *  (a commit, a digest) is shown as it is. */
export const FoldCommand: typeof Web.FoldCommand = ({ text, inList }) => {
  const [open, setOpen] = useState(false);
  const whole = text.replace(BIDI, ''), lines = whole.trim().split('\n');
  const line = lines.length > 1 ? `${lines[0]!.trimEnd()} …` : whole;
  if (inList || (lines.length === 1 && cellWidth(whole) <= NARROW)) return <Text truncate>{line}</Text>;
  return (
    <SoftPress off={false} soft={false} shrink onPress={() => setOpen(!open)} sem={{ name: whole, expanded: open }}>
      {({ focused }) => <Text truncate={!open} {...focusInk(focused)}>{(open ? '▾ ' : '▸ ') + (open ? whole : line)}</Text>}
    </SoftPress>
  );
};
