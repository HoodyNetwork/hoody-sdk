// The chat app's owner as shown in sentences. Its own module (no CSS) so the terminal's Setup step (ChatSetup.tsx)
// reads it without reaching ChatFlow.tsx, which is web-only (pane.module.css).
import type { Channel, ChatRow } from '../data';

/** The owner's own direct message, while the app has one owner: the settings call that person "me", so the lists say "You". */
export const isOwnChat = (c: Channel, x: ChatRow): boolean => {
  const owners = c.principals.filter((p) => p.owner);
  const o = owners.length === 1 ? owners[0] : undefined;
  return x.kind === 'dm' && o !== undefined && (x.requestedBy !== undefined ? x.requestedBy === o.id : o.platformUser !== '' && o.platformUser === x.platformChat);
};

export const ownerName = (c: Channel): string => {
  const o = c.principals.find((p) => p.owner);
  return o ? o.name || o.platformUser : '';
};
