// What a computer's pages show of its server (its Overview and its head): the server's own name and the link to its panel.
import { links } from '../links';
import { computerPresentation, serverDisplay, serverFragment } from '@core';
import { serverOf } from './upgrade';
import { serverKey, serverLabel, serverPresentation, serverWords, sizeParts } from '../logic';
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

/** The server among facts that say its place and size on lines of their own: its own name (`named`), else its plan alone
 *  ("Plus"), with the end of its id where another server of the same plan, place and size stands beside it. Empty where
 *  neither is known: the word "Server" would only say its label again. */
export function serverAmongFacts(c: Computer, server: Server | undefined): { name: string; named: boolean } {
  const found = server && serverOf(c, [server]);
  const shown = placementDisplay(c, found);
  if (shown.named) return { name: shown.label, named: true };
  // The computer's own row knows a free server even where the servers list does not say it.
  const row = computerPresentation(c);
  const of = found && row.kind !== 'free' ? serverPresentation(found) : row;
  const plan = serverFragment(of.plan) || (of.kind ?? 'server') !== 'server' ? serverDisplay({ ...of, city: '', cpu: null, ram: null }).label : '';
  return { name: [plan, shown.collision?.suffix].filter(Boolean).join(' · '), named: false };
}

/** The size beside serverAmongFacts: of a server without a name of its own, what the computer's row leaves out (a count,
 *  or what the cores are) comes from the server itself. 0 says nothing. */
export function sizeAmongFacts(c: Computer, server: Server | undefined): ReturnType<typeof sizeParts> {
  const row = sizeParts(c);
  const found = server && serverOf(c, [server]);
  if (!found || serverAmongFacts(c, found).named) return row;
  const count = (own: number | null, its: number | null | undefined) => [own, its].find((n) => typeof n === 'number' && Number.isFinite(n) && n > 0) ?? null;
  const its = serverPresentation(found).kind;
  const kind = its === 'dedicated' ? 'dedicated' : its === 'free' || its === 'paid' ? 'shared' : 'unknown';
  return { cores: count(row.cores, found.cpu), ramGb: count(row.ramGb, found.ram), kind: row.kind === 'unknown' ? kind : row.kind };
}

export function serverShown(c: Computer, server: Server | undefined): { name: string; href: string | null } {
  const id = c.server_id || c.server?.id || '';
  const found = server && serverOf(c, [server]);
  const name = placementDisplay(c, found).label;
  const link = id || found?.id;
  return { name, href: link ? links.server(link) : null };
}
