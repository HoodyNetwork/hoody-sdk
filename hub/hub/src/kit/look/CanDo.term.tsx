import { Box, Text } from '@term/prim';
import type * as Web from './CanDo';

export type { CanDoItem, CanDoProps } from './CanDo';

const said = (x: Web.CanDoItem) => [x.name, x.line].join(': ');

/** The heading and a line for each. A terminal has no x here: what a page hides on the web it leaves out itself. */
export const CanDo: typeof Web.CanDo = ({ title, items }) => (
  <Box dir="column"><Text>{title}</Text>{items.map((x) => <Text key={x.id}>{said(x)}</Text>)}</Box>
);
