// A computer's server by its own name, wherever the computers page names it (ServerLabel: list rows, the widget).
import { serverShown } from './serverShown';
import { useServerOf } from './useServerOf';
import type { Computer } from '../types';

/** The server's own name (a paid plan's or a free slice's, never the machine's it runs on): the placement servers' row
 *  with the computer's server id, else the slice's own name the row gives, else the row's server name. */
export function useServerName(c: Computer): string {
  return serverShown(c, useServerOf(c)).name;
}
