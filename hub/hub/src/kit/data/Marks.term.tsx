// The small row marks in the terminal. The web's are filled shapes a few pixels wide: here they drew an empty coloured
// block, and the unread dot printed its screen-reader word ("Unread") in front of the row's text.
//   UnreadMark: a "•" named by its label; on a read row a blank cell, so the rows keep one start column.
//   NeedsMark: a "■" in the accent. Decoration only, as on the web: the words beside it say what waits.
//   IconMark: the terminal draws no icon that only repeats the row's words, so a small tile is blank cells (the names of a
//     list keep one start column beside rows with a letter tile) and a header's tile (md) is nothing: the title starts at the
//     pane's edge. A badge stands in its place.
import type * as Web from './Marks';
import { Box, Text } from '../../term/prim';
import { useStrings } from '../strings';
import kitStrings from '../strings.en.json';

export type { IconMarkProps, UnreadMarkProps } from './Marks';

/** A small tile's cells: the web's 24 px. */
const TILE = 3;

/** Terminal IconMark — hold the place of a row's icon tile, or show its badge. */
export const IconMark: typeof Web.IconMark = ({ size = 'sm', badge }) => {
  const has = badge !== undefined && badge !== null && badge !== false;
  if (size === 'md' && !has) return <></>;
  return <Box dir="row" shrink={0} width={TILE}>{has ? badge : null}</Box>;
};

/** Terminal NeedsMark — mark what waits for the person. */
export const NeedsMark: typeof Web.NeedsMark = () => <Text shrink={0} colour="acc" sem={{ hidden: true }}>■</Text>;

/** Terminal UnreadMark — mark an unread row, or keep its slot on a read one. */
export const UnreadMark: typeof Web.UnreadMark = ({ unread, label }) => {
  const t = useStrings(kitStrings);
  if (!unread) return <Text shrink={0} sem={{ hidden: true }}>{' '}</Text>;
  return <Text shrink={0} colour="ink" sem={{ role: 'img', name: label ?? t('mark.unread') }}>•</Text>;
};

/** Something new, beside a face in a menu: the terminal's menu says it in its own row (term/shell/Sidebar.tsx), so this is the sign alone. */
export const NewDot: typeof Web.NewDot = () => <Text shrink={0} colour="ink" sem={{ hidden: true }}>•</Text>;
export const NewSaid: typeof Web.NewSaid = () => <></>;
export const newName: typeof Web.newName = () => '';
