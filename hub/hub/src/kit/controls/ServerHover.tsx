// Stands around a link that names a server: pointing at it, or the keyboard's focus, opens the server's card (kit/thing
// serverThing). A finger opens the server itself; with `info`, for a name that stands as a fact, a small sign after it shows the
// same lines where nothing hovers. The caller keeps its own link and its own words; it says only which server is meant.
import type { ReactNode } from 'react';
import { InfoTip } from '../overlays/InfoTip';
import { useMedia } from '../media';
import { ThingHover } from '../thing/Thing';
import { useOnServer, useServerDisk, useServerThing, useServerWords } from '../thing/serverThing';

export interface ServerHoverProps {
  /** A computer on it, by its full id: the surest, also where the server's own id is not known. */
  computer?: string | undefined;
  /** Else the server's id. A server that no listed computer stands on has no card. */
  server?: string | undefined;
  /** Shows the lines on a touch screen too. Not inside a link or a button. */
  info?: boolean;
  /** The name is a part of a link or a button (kit HoverCard). */
  within?: boolean;
  /** The card stands under the name first: the server's computers stand beside it. */
  under?: boolean;
  /** One link: the server's name. */
  children: ReactNode;
}

export function ServerHover({ computer, server, info = false, within = false, under = false, children }: ServerHoverProps) {
  const c = useOnServer({ computer, server });
  const thing = useServerThing()(c);
  const touch = useMedia('(hover: none)');
  // The holder stands also while there is nothing to say: the link keeps its element and the focus when the list answers.
  return <><ThingHover thing={thing ?? { kind: 'server', name: '' }} within={within} under={under}>{children}</ThingHover>{info && touch && c && thing && <ServerInfo c={c} />}</>;
}

function ServerInfo({ c }: { c: NonNullable<ReturnType<typeof useOnServer>> }) {
  const words = useServerWords();
  const says = c.serverFacts && c.server ? words(c.serverFacts, c.server.name) : undefined;
  const disk = useServerDisk(c.serverFacts, says?.disk);
  if (!says || !c.server) return null;
  const { word, state, size, paid } = says;
  const rows = [size, disk, paid].filter((r) => !!r);
  return rows.length ? <InfoTip subject={c.server.name} title={[word, state?.label].filter(Boolean).join(' · ')} text={rows} /> : null;
}
