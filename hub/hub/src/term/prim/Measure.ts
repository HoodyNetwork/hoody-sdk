// Reading text at a reading width: a column box capped at MEASURE cells (look.ts), at the start edge of what it stands
// in. A sentence that runs the whole width of a 200-column screen is hard to read back to its next line; a page's
// description, a notice's words, a help line and a state's body stand in one of these. Tables, code and logs are not
// reading text and take the room they are given.
import { createElement, type ReactElement, type ReactNode } from 'react';
import { Box } from './Box';
import { MEASURE } from './look';

export interface MeasureProps {
  children?: ReactNode;
  /** Another cap, in cells. */
  max?: number;
}

/** Limits prose to a readable number of columns. */
export function Measure({ children, max = MEASURE }: MeasureProps): ReactElement {
  return createElement(Box, { dir: 'column', shrink: 0, maxWidth: max, alignSelf: 'start' }, children);
}
