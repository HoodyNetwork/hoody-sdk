// What a computer's pages show of its server (its Overview and its head): the server's own name and the link to its panel.
import { links } from '../links';
import { serverKey, serverLabel } from '../logic';
import type { Computer, Server } from '../types';

/** The server's own name, as Servers lists it (a paid plan's or a free slice's own name, never the name of the machine
 *  it runs on, which every server on that machine shares): the found server's (useServerOf) when it is the row's
 *  server by id, else the slice's own name the computer row gives, else the row's server name. `href`: its panel in
 *  Servers by the row's server id (a name can belong to more than one server; Servers reads an id no row holds by
 *  itself), by the name only when the row gives no id; null when the row gives neither. */
/** The words a picker or a filter names a computer's server by: its own name (serverShown), else its place (a paid
 *  plan's server before its own name is known), never the machine's name. `server`: the computer's server, when known. */
export function serverWordsOf(c: Computer, server: Server | undefined): string {
  return serverShown(c, server).name || serverLabel(c).place;
}

/** The list's Server filter: one option per server the listed computers are on (by key), named by serverWordsOf; the
 *  servers (`known`: the placement servers) are matched by the computer's server id. */
export function serverFilterOptions(list: readonly Computer[] | undefined, known: readonly Server[] | undefined, fallback: string): { key: string; name: string }[] {
  const byId = new Map((known ?? []).map((x) => [x.id, x]));
  const seen = new Map<string, string>();
  for (const c of list ?? []) seen.set(serverKey(c), serverWordsOf(c, byId.get(c.server_id || c.server?.id || '')) || fallback);
  return [...seen].map(([key, name]) => ({ key, name }));
}

/** The server's own name alone (serverShown's `name`). */
export function serverNameOf(c: Computer, server: Server | undefined): string {
  return serverShown(c, server).name;
}

export function serverShown(c: Computer, server: Server | undefined): { name: string; href: string | null } {
  const id = c.server_id || c.server?.id || '';
  // Without an id a server found by name is taken only for a row that is not a paid plan's (its name is the machine's).
  const found = server && (id ? server.id === id : c.server?.paid_subserver !== true) ? server : undefined;
  // A paid plan's server with no own name known yet: no name, never the machine's (its link by id stays).
  const name = found?.name || c.subserver_name || (c.server?.paid_subserver === true ? '' : serverLabel(c).name);
  return { name, href: id ? links.server(id) : name ? links.server(name) : null };
}
