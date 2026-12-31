// Samples of the chat app windows: one per thing that can be true of an app, for the pictures and the tests. No token, no real name.
import type { Channel, ChannelKind, ChannelSetup, SettingsViewOf } from './samples.types';

const DISCORD_INVITE = 'https://discord.com/oauth2/authorize?client_id=000000000000000000&scope=bot&permissions=274877991936';
const NAMED: Record<ChannelKind, Channel['identity']> = {
  telegram: { name: 'Atlas helper', username: 'atlas_helper_bot', inviteUrl: '' },
  discord: { name: 'Atlas helper', username: 'atlas-helper', inviteUrl: DISCORD_INVITE },
  slack: { name: 'Atlas helper', username: 'atlas-helper', inviteUrl: '', team: 'my-app' },
};

/** What an app is called here before anybody named it. */
const UNNAMED: Record<ChannelKind, string> = { telegram: 'Telegram', discord: 'Discord', slack: 'Slack' };
const NOBODY = { name: '', username: '', inviteUrl: '' };

const MANIFEST =JSON.stringify({
  display_information: { name: 'Hoody Bot' },
  features: { app_home: { messages_tab_enabled: true, messages_tab_read_only_enabled: false }, bot_user: { display_name: 'Hoody Bot', always_online: true } },
  oauth_config: { scopes: { bot: ['chat:write', 'im:history', 'im:read', 'im:write', 'app_mentions:read', 'users:read', 'channels:read', 'groups:read'] } },
  settings: { event_subscriptions: { bot_events: ['message.im', 'app_mention'] }, socket_mode_enabled: true },
}, null, 2);
export const slackManifestSetup: ChannelSetup = { kind: 'slack', steps: ['Create a Slack app from the manifest.'], needs: ['token', 'app_token'], available: true, manifest: MANIFEST };
export const discordSetup: ChannelSetup = { kind: 'discord', steps: ['Create an application.'], needs: ['token'], available: true, manifest: '' };

/** The states of one app each, by name. `list` is the page's own sample list, `view` its settings. */
export function appSamples(list: readonly Channel[], view: SettingsViewOf): Record<string, { id: string; channels: Channel[] }> {
  const tg = list.find((c) => c.id === 'ch-tg');
  if (!tg) return {};
  const only = (c: Channel) => ({ id: c.id, channels: [c] });
  const fresh = (kind: ChannelKind, id: string, more: Partial<Channel> = {}): Channel => ({
    id, kind, label: 'Atlas helper', enabled: true, state: 'needs_owner', needsOwner: true, people: 0, chats: 0, homeChat: null, reason: '', principals: [], chatRows: [], notes: [], identity: NAMED[kind],
    view: view(kind === 'telegram' ? {} : { command_prefix: '!' }), ...more,
  });
  // Set up and at work: the owner, one more person, a private chat and a group.
  const works = (kind: ChannelKind, id: string, more: Partial<Channel> = {}): Channel => ({
    ...fresh(kind, id), state: 'running', needsOwner: false, people: 2, chats: 2, principals: tg.principals.slice(0, 2), homeChat: 'cht-ana',
    view: view(kind === 'telegram' ? {} : { command_prefix: '!' }, 'cht-ana'),
    chatRows: tg.chatRows.map((x) => (x.kind === 'group' ? { ...x, title: kind === 'telegram' ? 'Team' : '#team' } : x)), ...more,
  });
  const note = (code: string) => [{ code, field: 'group_mode' }];
  return {
    appTelegramOwner: only(fresh('telegram', 'ch-tg')),
    appDiscordOwner: only(fresh('discord', 'ch-dc')),
    appSlackOwner: only(fresh('slack', 'ch-sl')),
    appConnecting: only(fresh('telegram', 'ch-tg', { state: 'starting' })),
    appTelegramWorks: only(works('telegram', 'ch-tg')),
    appTelegramHeld: only(works('telegram', 'ch-tg', { notes: note('telegram_privacy_on') })),
    appTelegramPrivate: only(works('telegram', 'ch-tg', { notes: note('telegram_privacy_on'), chats: 1, chatRows: tg.chatRows.filter((x) => x.kind === 'dm') })),
    appDiscordWorks: only(works('discord', 'ch-dc')),
    appDiscordHeld: only(works('discord', 'ch-dc', { notes: note('message_content_missing') })),
    appSlackWorks: only(works('slack', 'ch-sl')),
    appSlackHeld: only(works('slack', 'ch-sl', { notes: note('slack_history_scopes_missing') })),
    appTokenRefused: only(works('telegram', 'ch-tg', { state: 'auth_failed', reason: 'unauthorized' })),
    appIntentRefused: only(works('discord', 'ch-dc', { state: 'auth_failed', reason: 'missing_intent' })),
    // Not named, and the app has told nothing yet: one is connecting, one was refused.
    appNameless: { id: 'ch-tg', channels: [fresh('telegram', 'ch-tg', { state: 'starting', needsOwner: false, label: UNNAMED.telegram, identity: NOBODY }), fresh('discord', 'ch-dc', { state: 'auth_failed', reason: 'unauthorized', needsOwner: false, label: UNNAMED.discord, identity: NOBODY })] },
    appPoller: only(works('telegram', 'ch-tg', { state: 'conflict', reason: 'other_poller' })),
    appTwin: only(works('telegram', 'ch-tg', { state: 'standby', reason: 'identity_in_use' })),
    appPaused: only(works('discord', 'ch-dc', { state: 'paused', enabled: false })),
    appTrouble: only(works('slack', 'ch-sl', { state: 'degraded' })),
  };
}
