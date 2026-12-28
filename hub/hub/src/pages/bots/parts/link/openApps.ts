// Which chat apps still let everyone in. The link's Visitors switch closes the Bot's page and the visitor keys only: a chat
// app keeps its own settings, so with visitors off the Link tab names each app that stays open.
import type { Channel, ChannelKind } from '../../data';
import { effectiveOf } from '../../chatSettings';

/** What the page has read of the Bot's chat apps. `channels` undefined: not read, still on its way while `reading`. */
export interface ChatAppsRead {
  channels: readonly Channel[] | undefined;
  /** Every app of the Bot is paused: nobody gets an answer there. */
  paused: boolean;
  reading: boolean;
}

export interface OpenApp {
  id: string;
  kind: ChannelKind;
  /** The app's own name, given only when two open apps are of one kind. */
  label: string;
  /** direct: anyone who finds it can write; groups: any group chat it is added to gets answers. */
  way: 'direct' | 'groups';
}

const DIRECT = ['owner', 'allowlist', 'pairing', 'open'];
const GROUPS = ['off', 'owner_approves', 'allowlist', 'open'];

/** The open apps, and whether an app's access could not be read (then nothing is said about the others being closed). */
export function openApps({ channels, paused, reading }: ChatAppsRead): { open: readonly OpenApp[]; unread: boolean } {
  if (channels === undefined) return { open: [], unread: !reading };
  if (paused) return { open: [], unread: false };
  let unread = false;
  const open: OpenApp[] = [];
  for (const c of channels) {
    if (!c.enabled) continue;
    const only = effectiveOf(c.view, 'allowed_chats');
    // Named chats only: the agent serves no other one, direct messages included.
    if (Array.isArray(only) && only.length > 0) continue;
    const direct = effectiveOf(c.view, 'dm_policy');
    const groups = effectiveOf(c.view, 'group_mode');
    if (direct === 'open' || groups === 'open') open.push({ id: c.id, kind: c.kind, label: c.label, way: direct === 'open' ? 'direct' : 'groups' });
    else if (!DIRECT.includes(direct as string) || !GROUPS.includes(groups as string)) unread = true;
  }
  return { open: open.map((a) => (open.filter((b) => b.kind === a.kind).length > 1 ? a : { ...a, label: '' })), unread };
}
