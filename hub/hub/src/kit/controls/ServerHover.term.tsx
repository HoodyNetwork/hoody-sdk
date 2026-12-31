// ServerHover in the terminal: nothing hovers there. The words stay as they are; with `info` the server's plan and size stand
// under them as one quiet line.
import { Box, cellWidth } from '@term/prim';
import type * as Web from './ServerHover';
import { RowNote } from '../data/Display';
import { useOnServer, useServerWords } from '../thing/serverThing';

export type { ServerHoverProps } from './ServerHover';

/** The facts' width: with a copy button after them they fit the value of the narrower card at 120 columns (33 cells). */
const FACT_CELLS = 26;

/** Terminal ServerHover: the words, and with `info` one quiet line of facts. */
export const ServerHover: typeof Web.ServerHover = ({ computer, server, info = false, children }) => {
  const c = useOnServer({ computer, server });
  const words = useServerWords();
  const say = info && c?.serverFacts && c.server ? words(c.serverFacts, c.server.name) : undefined;
  if (!say) return <>{children}</>;
  const facts = [say.state?.label, say.word, say.size?.value].filter(Boolean).join(' · ');
  // Under the name, never behind it: a value's row (a computer's Server) does not wrap, and the facts would cut the name. They
  // wrap at FACT_CELLS, or at the name with its flag where that is longer: the row gives its items their whole width.
  return (
    <Box dir="column" shrink={1} minWidth={0} maxWidth={Math.max(FACT_CELLS, cellWidth(c?.server?.name ?? '') + 4)}>
      <Box dir="row" shrink={0} maxWidth="100%">{children}</Box>
      <RowNote>{facts}</RowNote>
    </Box>
  );
};
