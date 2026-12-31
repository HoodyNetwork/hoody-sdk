// A computer's server by its own name, wherever the computers page names it (ServerLabel: list rows, the widget).
import { placementDisplay, serverShown } from './serverShown';
import { sizeParts } from '../logic';
import { useServerOf } from './useServerOf';
import type { Computer } from '../types';

/** The matching placement's label, any computer specs it has yet to show, and the way to the server's panel. */
export function useServerName(c: Computer) {
  const server = useServerOf(c);
  const shown = placementDisplay(c, server);
  const size = sizeParts(c);
  if (shown.includesSize) {
    if (!server || (server.cpu ?? 0) > 0) size.cores = null;
    if (!server || (server.ram ?? 0) > 0) size.ramGb = null;
  }
  return { name: shown.label, size, href: serverShown(c, server).href };
}
