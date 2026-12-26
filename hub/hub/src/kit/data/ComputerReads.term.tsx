import type * as Web from './ComputerReads';
import { Icon } from '../icons';
import { Inline } from '../layouts/termParts';
import { Box, Text } from '../../term/prim';
import { ReadList, type ReadLineProps } from './ComputerReads.shared';

export type { ComputerReadsProps } from './ComputerReads';

/** `announce` comes with a group: its words are the fold with the list in it, a block that wraps by itself. A single line's words
 *  that are no string are a sentence with its restart button, which flow. */
function ReadLine({ context, previous, words, actions, main, wait, announce }: ReadLineProps) {
  return (
    <Box dir="row" wrap shrink={0} gapX={2} gapY={0} sem={main ? { role: 'status' } : undefined}>
      {main && <Text colour="warn" bold shrink={0}><Icon name="warn" /></Text>}
      <Box dir="column" grow={1} shrink={1} basis={28} minWidth={0}>
        {context && <Text bold>{context}</Text>}
        {typeof words === 'string' ? <Text>{wait ? `${words} ${wait}` : words}</Text> : announce !== undefined ? words : <Inline>{words}</Inline>}
        {previous && <Inline colour="muted">{previous}</Inline>}
      </Box>
      {actions && <Box dir="row" wrap gapX={2} gapY={0}>{actions}</Box>}
    </Box>
  );
}

export const ComputerReads: typeof Web.ComputerReads = ({ failures, words }) => <ReadList failures={failures} words={words} Line={ReadLine} />;
