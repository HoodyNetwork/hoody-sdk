// The chat app windows' own rules, pure: the steps that connect each app, what a pasted token looks like, what the Bot reads in
// groups, and which of the agent's reasons this page has words for. Everything is read from the channel list the page has already.
import { botAddress, groupMode, mentionOnly, privacyOn } from '../../chatFlow';
import { ownerless, type Channel, type ChannelKind } from '../../data';

/** What a person does before the app is connected, one thing at a time. `token` and `appToken` hold a field each. */
export type ConnectStep = 'make' | 'token' | 'appToken';
export const CONNECT: Record<ChannelKind, readonly ConnectStep[]> = {
  telegram: ['make', 'token'],
  discord: ['make', 'token'],
  slack: ['make', 'token', 'appToken'],
};

/** What follows once it is connected. A Discord bot can be written to only from a server it is in, so that comes before the owner. */
export type AfterStep = 'server' | 'owner';
export const AFTER: Record<ChannelKind, readonly AfterStep[]> = { telegram: ['owner'], discord: ['server', 'owner'], slack: ['owner'] };

export const stepCount = (kind: ChannelKind): number => CONNECT[kind].length + AFTER[kind].length;

/** Where each app is set up. Fixed addresses of the apps themselves, nothing of the person or the Bot in them. */
export const DISCORD_NEW = 'https://discord.com/developers/applications?new_application=true';
export const DISCORD_BOT = 'https://discord.com/developers/applications/select/bot';
export const SLACK_APPS = 'https://api.slack.com/apps';

// An address longer than this is cut or refused on its way; the manifest is then copied by hand.
const MAX_LINK = 6000;

/** Slack's page for a new app with the manifest filled in, or '' when it cannot be carried in an address. The manifest is no secret:
 *  it holds the app's name and the rights it asks for. */
export function slackNewApp(manifest: string): string {
  if (manifest.trim() === '') return '';
  let short: string;
  try {
    short = JSON.stringify(JSON.parse(manifest));
  } catch {
    return '';
  }
  const url = `${SLACK_APPS}?new_app=1&manifest_json=${encodeURIComponent(short)}`;
  return url.length > MAX_LINK ? '' : url;
}

/** What a pasted value surely is, by the start its app gives every token: '' when it fits or cannot be told. */
export type TokenMix = '' | 'isAppToken' | 'isBotToken' | 'isUserToken' | 'isSlack' | 'isTelegram';
export function tokenMix(kind: ChannelKind, field: 'token' | 'appToken', value: string): TokenMix {
  const v = value.trim();
  if (v === '') return '';
  const app = /^(xoxe\.)?xapp-/.test(v);
  const bot = /^(xoxe\.)?xoxb-/.test(v);
  if (kind === 'slack') {
    if (field === 'token' && app) return 'isAppToken';
    if (field === 'appToken' && bot) return 'isBotToken';
    if (/^(xoxe\.)?xoxp-/.test(v)) return 'isUserToken';
    return '';
  }
  if (app || bot) return 'isSlack';
  if (kind === 'discord' && /^\d{6,}:[A-Za-z0-9_-]{30,}$/.test(v)) return 'isTelegram';
  return '';
}

/** What reaches the Bot in groups now. `commands`: commands and replies to it (Telegram's privacy); `mentions`: messages that mention
 *  it; `addressed`: messages meant for it; `all`: every message; `off`: it takes no part in groups. */
export type Reads = 'off' | 'commands' | 'mentions' | 'addressed' | 'all';
export const CONTENT_NOTE = 'message_content_missing';
export const HISTORY_NOTE = 'slack_history_scopes_missing';
const approvedGroups = (c: Pick<Channel, 'chatRows'>) => c.chatRows.filter((x) => x.kind === 'group' && x.state === 'approved');

/** The app itself keeps messages from the Bot: Telegram's privacy, Discord's message content, Slack's rights. A Telegram bot that is an
 *  admin of every group it is in gets everything there, whatever its privacy says. */
export function heldBack(c: Channel): boolean {
  if (privacyOn(c)) {
    const groups = approvedGroups(c);
    return groups.length === 0 || groups.some((g) => g.canRead !== true);
  }
  return c.notes.some((n) => n.code === CONTENT_NOTE || n.code === HISTORY_NOTE);
}

export function readsOf(c: Channel): Reads {
  if (groupMode(c) === 'off') return 'off';
  if (heldBack(c)) return c.kind === 'telegram' ? 'commands' : 'mentions';
  return mentionOnly(c) ? 'addressed' : 'all';
}

/** Telegram's own window to add the bot to a group the person picks. `admin`: as an admin with no right but being one, which also
 *  works for a group it is in already. '' while the bot's name is not known. */
export function groupLink(c: Pick<Channel, 'kind' | 'identity'>, admin = false): string {
  const link = c.kind === 'telegram' ? botAddress(c)?.link : undefined;
  return link ? `${link}?startgroup${admin ? '&admin=manage_chat' : ''}` : '';
}

/** What stops the app now and needs the person, most urgent first; null: nothing does. */
export const HEARS: ReadonlySet<Channel['state']> = new Set(['running', 'needs_owner', 'degraded']);
export type Stop ='webhook' | 'token' | 'intent' | 'elsewhere' | 'paused' | 'owner' | 'poller' | 'twin';
export function stopOf(c: Channel): Stop | null {
  if (c.reason === 'webhook_set') return 'webhook';
  if (c.state === 'auth_failed') return c.reason === 'missing_intent' ? 'intent' : 'token';
  if (c.state === 'paused') return c.reason === 'other_computer' ? 'elsewhere' : 'paused';
  if (c.reason === 'other_poller') return 'poller';
  if (c.reason === 'identity_in_use') return 'twin';
  // Only an app that is connected can hear the owner's code: one on its way there, or stopped, says that first.
  if (ownerless(c) && HEARS.has(c.state)) return 'owner';
  return null;
}

/** The refusals of a token, a webhook or a second use that this page has words for (guide.strings `refused.*`). */
export const REFUSED = ['unauthorized', 'unreachable', 'missing_scope', 'app_unverified', 'mismatched_app', 'missing_access', 'binding_changed', 'webhook_set', 'bot_paused', 'in_use', 'most'] as const;
export type Refused = (typeof REFUSED)[number];
export function refusedAs(code: string | undefined, details: Readonly<Record<string, unknown>> | undefined): Refused | null {
  if (code === 'channel_identity_in_use' || code === 'channel_exists') return 'in_use';
  if (code === 'channel_identity_changed') return 'binding_changed';
  if (code === 'channels_exhausted') return 'most';
  if (code !== 'channel_credentials_invalid' && code !== 'channel_conflict') return null;
  return REFUSED.find((r) => r === details?.reason) ?? null;
}
