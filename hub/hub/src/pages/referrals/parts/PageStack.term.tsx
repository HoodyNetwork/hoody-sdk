// The page body's stack in the terminal: one blank row between blocks (the web's large step was two blank rows here,
// which pushed the next card off a short terminal's first screen).
import { Box } from '@term/prim';
import { BLOCK_GAP } from '../layout';
import type * as Web from './PageStack';

export const PageStack: typeof Web.PageStack = ({ children }) => {
  return (
    <Box dir="column" gap={BLOCK_GAP} shrink={0}>
      {children}
    </Box>
  );
};
