// The title line of a way to start, in the terminal: "(•)" before the picked one and "( )" before the others, as every
// choice card here (the kit's RadioGroup). The button already says its pressed state to a reader, so the mark is a text
// of its own and hidden (a name reads a whole run of text); a long title wraps under its own first word.
import { Box } from '@term/prim';
import type * as Web from './WayTitle';

const PICKED = '(•)';
const NOT_PICKED = '( )';

export const WayTitle: typeof Web.WayTitle = ({ title, on }) => (
  // The row gives way to the card's width (a box does not by itself), and the column gives the words that width, so they
  // wrap there; without either they kept their full width and lost their last letters at the card's edge ("Start from an i").
  <Box dir="row" gapX={1} shrink={1} minWidth={0}>
    <Box shrink={0}><span aria-hidden="true">{on ? PICKED : NOT_PICKED}</span></Box>
    <Box dir="column" shrink={1} minWidth={0}><span>{title}</span></Box>
  </Box>
);
