// What a computer's pages show of its server (its Overview and its head): the server's own name and the link to its panel.
import { links } from '../links';
import { computerPresentation, serverDisplay } from '@core';
import { serverOf } from './upgrade';
import { serverKey, serverLabel, serverWords, sizeParts } from '../logic';
import type { Computer, Server } from '../types';

/** The words a picker or a filter names a computer's server by: its own name (serverShown), else its place (a paid
 *  plan's server before its own name is known), never the machine's name. `server`: the computer's server, when known. */
export function serverWordsOf(c: Computer, server: Server | undefined): string {
  return serverShown(c, server).name || serverLabel(c).place;
}

/** The list's Server filter: one option per server the listed computers are on (by key), named by serverWordsOf; the
 *  servers (`known`: the placement servers) are matched by the computer's server id. */
export function serverFilterOptions(list: readonly Computer[] | undefined, known: readonly Server[] | undefined, fallback: string): { key: string; name: string }[] {
  const seen = new Map<string, string>();
  for (const c of list ?? []) {
    const key = serverKey(c);
    if (key && (!seen.has(key) || !c.server_expired)) seen.set(key, serverWordsOf(c, serverOf(c, known)) || fallback);
  }
  return [...seen].map(([key, name]) => ({ key, name }));
}

/** The server's own name alone (serverShown's `name`). */
export function serverNameOf(c: Computer, server: Server | undefined): string {
  return serverShown(c, server).name;
}

/** Keep the included facts with the label chosen for this computer's matched placement. */
export function placementDisplay(c: Computer, found: Server | undefined) {
  const own = serverDisplay(computerPresentation(c));
  const fresh = found && serverWords(found);
  return fresh && (fresh.named || !own.named) ? fresh : own;
}

/** The computer's size facts its server label does not already say: a fallback label that names the server's CPU or
 *  memory (old API, no display name) drops that part here, so a row never repeats it after the label. */
export function sizeBeyondLabel(c: Computer, server: Server | undefined) {
  const found = server && serverOf(c, [server]);
  const shown = placementDisplay(c, found);
  const size = sizeParts(c);
  // The label's size came from the matched server when there is one, else from the computer's own row.
  if (shown.includesSize) {
    if (!found || (found.cpu ?? 0) > 0) size.cores = null;
    if (!found || (found.ram ?? 0) > 0) size.ramGb = null;
  }
  return { shown, size };
}

export function serverShown(c: Computer, server: Server | undefined): { name: string; href: string | null } {
  const id = c.server_id || c.server?.id || '';
  const found = server && serverOf(c, [server]);
  const name = placementDisplay(c, found).label;
  const link = id || found?.id;
  return { name, href: link ? links.server(link) : null };
}
