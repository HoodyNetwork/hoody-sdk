// SaidLines in the terminal: the same sentences, each wrapping in a row of its own.
import type * as Web from './SaidLines';
import { Box } from '../../term/prim';
import { Flow } from './termFlow';

export const SaidLines: typeof Web.SaidLines = ({ lines }) => (
  <Box dir="column" sem={{ role: 'status' }}>{lines.map((x) => <Flow key={x} colour="muted">{x}</Flow>)}</Box>
);
