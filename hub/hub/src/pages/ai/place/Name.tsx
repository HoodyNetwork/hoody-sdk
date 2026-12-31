// A name out of code (a project, a skill, a workflow) in a narrow cell: it breaks after "_", "-", ".", "/" and before a capital inside
// it, never in the middle of a word. No sign is added, so a copy holds the name as it is.
import { Fragment } from 'react';

const PARTS = /(?<=[_\-./])(?=[^_\-./])|(?<=[a-z0-9])(?=[A-Z])/;

export function Name({ children }: { children: string }) {
  const parts = children.split(PARTS);
  if (parts.length < 2) return <>{children}</>;
  // One node: a cell that gives each child its own line keeps the name on one.
  return <span>{parts.map((p, i) => <Fragment key={i}>{i > 0 && <wbr />}{p}</Fragment>)}</span>;
}
