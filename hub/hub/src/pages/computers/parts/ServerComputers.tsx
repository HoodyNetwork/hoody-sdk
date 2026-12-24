// The computers on one server, each a link to it, as the kit's shared computer rows: a line a computer here, one wrapping
// line in the terminal (ServerComputers.term.tsx). The panel names the server, so a row does not.
import { ComputerRows } from '@kit';
import type { Computer } from '../types';
import { computerRowOf } from './computerRow';

export interface ServerComputersProps {
  /** The computers known to be on the server, at least one. */
  computers: readonly Computer[];
}

/** List the server's computers as links to them. */
export function ServerComputers({ computers }: ServerComputersProps) {
  return <ComputerRows computers={computers.map(computerRowOf)} />;
}
