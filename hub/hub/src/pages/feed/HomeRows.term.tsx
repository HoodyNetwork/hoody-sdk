// The Feed's rows on Home in the terminal: an empty row under them, so the next card does not stand against them.
import { Box } from '@term/prim';
import type * as Web from './HomeRows';

export const HomeRows: typeof Web.HomeRows = ({ children }) => <Box dir="column" shrink={0} pad={{ bottom: 1 }}>{children}</Box>;
