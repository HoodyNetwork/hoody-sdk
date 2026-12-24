// The address a pressed row opens, in the terminal: one line that ends in "…" where the row is narrow. The kit's address
// wraps by itself, and a host name has no place to break: its second line ran past the row and was cut without a sign.
import { Box, OneLine } from '@term/prim';
import type * as Web from './RowAddress';

export const RowAddress: typeof Web.RowAddress = ({ children }) => (
  <Box dir="row" shrink={1} minWidth={0} sem={{ hidden: true }}>
    <OneLine>{children}</OneLine>
  </Box>
);
