// Terminal WindowColumns: the two parts one under the other, in the same order.
import type * as Web from './WindowColumns';
import { Box } from '@term/prim';

export type { WindowColumnsProps } from './WindowColumns';

export const WindowColumns: typeof Web.WindowColumns = ({ children }) => <Box dir="column" gap={1} shrink={0}>{children}</Box>;

export const WindowColumn: typeof Web.WindowColumn = ({ children }) => (children ? <Box dir="column" gap={1} shrink={0}>{children}</Box> : <></>);
