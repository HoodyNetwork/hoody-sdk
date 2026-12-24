// LaneReading in the terminal: one row that never shrinks, the percent end-aligned in the cells a full one takes ("100%":
// four; "100 %" in some languages: five) and then the bar, so the bars of a column start under each other. The percent
// and the blocks take twelve cells together (eight blocks beside "100%"), and a high or full bar its mark after them: 15
// cells at most with the gap, the least width of the column (Allowance.tsx), so the table never cuts a bar.
import { Meter, useStrings } from '@kit';
import { Box, Text, cellWidth, padCells } from '@term/prim';
import strings from './Allowance.strings.en.json';
import type * as Web from './LaneReading';

/** The percent and the bar's blocks together. */
const READING_CELLS = 12;
/** A toned fill meter keeps two of its cells for its mark (kit Meter: a blank and the sign). */
const MARK_CELLS = 2;

export const LaneReading: typeof Web.LaneReading = ({ pct, label, tone }) => {
  const t = useStrings(strings);
  const words = t('aiu.pct', { pct });
  const percent = cellWidth(t('aiu.pct', { pct: 100 }));
  const blocks = READING_CELLS - percent;
  return (
    <Box dir="row" gap={1} shrink={0}>
      <Text>{padCells(words, Math.max(percent, cellWidth(words)), 'end')}</Text>
      <Box dir="row" shrink={0} width={tone === 'neutral' ? blocks : blocks + MARK_CELLS}>
        <Meter value={pct} size="fill" label={label} tone={tone} />
      </Box>
    </Box>
  );
};
