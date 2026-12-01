// The line under the inspector title in the terminal, on ONE line: a second line would push the order's total below
// the fold of a short terminal (80x24). The longest form that fits the room is drawn (the whole line, then without the
// region, then the place alone); when even that does not fit, it ends in "…".
import { Box, Text, cellWidth, useBoxSize } from '@term/prim';
import type * as Web from './placeMeta';
import type { Listing } from '../logic';
import { placeLines } from './Detail.pure';
import type { T } from './words';

function FittedPlace({ t, listing }: { t: T; listing: Listing }) {
  const [size, onSize] = useBoxSize();
  const lines = placeLines(t, listing);
  const room = size?.width ?? 0;
  const fit = room > 0 ? (lines.find((x) => cellWidth(x) <= room) ?? lines[lines.length - 1]) : lines[0];
  return (
    <Box onSize={onSize} grow={1} shrink={1}>
      <Text colour="muted" truncate>{fit ?? ''}</Text>
    </Box>
  );
}

export const placeMeta: typeof Web.placeMeta = (t, l) => <FittedPlace t={t} listing={l} />;
