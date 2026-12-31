// The computers picked in a window, in the terminal: the closed field says only how many, so the first names stand under it, each with
// its colour mark, and a button opens the rest. No inner scroll: the window scrolls, so every name can be reached with the keys.
import { Button, ComputerMark, useStrings } from '@kit';
import { Box, Text } from '@term/prim';
import { useState } from 'react';
import strings from '../strings.en.json';
import type * as Web from './PickedList';

export type { PickedListProps } from './PickedList';

/** So many names stand there at once; one more than these is shown too, instead of a button for it alone. */
const FIRST = 6;

export const PickedList: typeof Web.PickedList = ({ items }) => {
  const t = useStrings(strings);
  const [open, setOpen] = useState(false);
  if (items.length < 2) return null;
  const long = items.length > FIRST + 1;
  const shown = long && !open ? items.slice(0, FIRST) : items;
  return (
    <Box dir="column" shrink={0}>
      {shown.map((r) => (
        <Box dir="row" gap={1} key={r.id} shrink={0}>
          <ComputerMark color={r.color} />
          <Text>{r.name}</Text>
        </Box>
      ))}
      {long ? <Box dir="row" shrink={0}><Button size="sm" variant="ghost" onPress={() => setOpen((o) => !o)}>{open ? t('summary.less') : t('summary.andMore', { n: items.length - FIRST })}</Button></Box> : null}
    </Box>
  );
};
