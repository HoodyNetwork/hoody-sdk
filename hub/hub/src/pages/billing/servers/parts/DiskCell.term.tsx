// The Listings Disk cell in a narrow terminal: a machine with two kinds of disk says each on a line of its own
// ("3.84 TB NVMe +" over "16 TB HDD"). One total would hide that most of it is HDD, and one line would push the column off.
import { Box, Text } from '@term/prim';
import type * as Web from './DiskCell';

export const diskCell: typeof Web.diskCell = (kinds) =>
  kinds.length < 2 ? (kinds[0] ?? '') : (
    <Box dir="column" shrink={1} minWidth={0}>
      {kinds.map((x, i) => <Text key={x} truncate>{i < kinds.length - 1 ? `${x} +` : x}</Text>)}
    </Box>
  );
