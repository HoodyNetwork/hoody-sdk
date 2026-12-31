// SaidLines: a few sentences under each other in the body of an empty place, read out when they change. The body is one
// paragraph, so they are lines of it and not paragraphs. The terminal sibling (SaidLines.term.tsx) draws one row each.
import { Fragment } from 'react';

/** The sentences, each on a line of its own. */
export function SaidLines({ lines }: { lines: readonly string[] }) {
  return <span role="status">{lines.map((x, i) => <Fragment key={x}>{i > 0 && <br />}{x}</Fragment>)}</span>;
}
