// What a person sees in Telegram, Discord or Slack at each step. Menu entries, buttons and headings are the apps' own words as their
// official pages write them in English (data, never translated: a person looks for these very words there). Where an official page
// tells what happens but not in which words, the drawing says it in ours, as a note (`sketch.*`). Names of the person's own things
// are handed in. Tokens are obviously false.
import type { Sketch } from '../../../../kit/steps/AppSketch';
import type { ChannelKind } from '../../data';

const FALSE_TELEGRAM = '0000000000:NOT-A-REAL-TOKEN';
const DISCORD_MENU = ['General Information', 'Installation', 'OAuth2', 'Bot'] as const;
const SLACK_MENU = ['Basic Information', 'Install App', 'OAuth & Permissions'] as const;
const SLACK_EVENTS = [...SLACK_MENU, 'Event Subscriptions'] as const;
/** What the Bot itself answers to the bind command. */
const ASKED = 'I asked the owner to approve this group. Until then I do not read it.';

export type GlimpseId =
  | 'telegram.make' | 'telegram.token' | 'telegram.owner' | 'telegram.join' | 'telegram.bind' | 'telegram.admin' | 'telegram.privacy' | 'telegram.again'
  | 'discord.make' | 'discord.token' | 'discord.server' | 'discord.owner' | 'discord.bind' | 'discord.content'
  | 'slack.make' | 'slack.token' | 'slack.appToken' | 'slack.owner' | 'slack.join' | 'slack.bind' | 'slack.scopes' | 'slack.events' | 'slack.install';
export type NoteKey = 'sketch.asksName' | 'sketch.asksUsername' | 'sketch.sendsToken' |'sketch.disable';

export interface Names {
  /** The bot as its app names it: @name, or its plain name. */
  bot: string;
  /** What the person calls their Bot. */
  name: string;
  /** The command as this app takes it. */
  bind: string;
}

export const appOf = (id: GlimpseId): ChannelKind => id.split('.')[0] as ChannelKind;

export function glimpse(id: GlimpseId, n: Names, say: (k: NoteKey) => string): Sketch {
  const note = (k: NoteKey) => ({ by: 'note' as const, text: say(k) });
  const me = (text: string) => ({ by: 'me' as const, text });
  switch (id) {
    case 'telegram.make':
      return { kind: 'chat', with: '@BotFather', lines: [me('/newbot'), note('sketch.asksName'), me(n.name), note('sketch.asksUsername'), me('my_new_bot')] };
    case 'telegram.token':
      return { kind: 'chat', with: '@BotFather', lines: [note('sketch.sendsToken'), { by: 'them', text: FALSE_TELEGRAM, mark: FALSE_TELEGRAM }] };
    case 'telegram.owner':
      return { kind: 'chat', with: n.name, lines: [], start: 'Start' };
    case 'telegram.join':
    case 'telegram.again':
      return { kind: 'window', title: n.bot, items: ['Team', 'Release talk', 'Beta testers'] };
    case 'telegram.admin':
      return { kind: 'window', title: n.bot, items: ['Team', 'Release talk'] };
    case 'telegram.bind':
      return { kind: 'chat', with: 'Team', lines: [me(n.bind), { by: 'them', text: ASKED }] };
    case 'telegram.privacy':
      return { kind: 'chat', with: '@BotFather', lines: [me('/setprivacy'), note('sketch.disable')] };
    case 'discord.make':
      return { kind: 'window', title: 'Discord', field: n.name, button: 'Create' };
    case 'discord.token':
      return { kind: 'page', title: n.name, menu: DISCORD_MENU, at: 'Bot', head: 'Token', rows: [{ text: '', button: 'Reset Token' }] };
    case 'discord.server':
      return { kind: 'window', title: 'Discord', items: ['My server'] };
    case 'discord.content':
      return { kind: 'page', title: n.name, menu: DISCORD_MENU, at: 'Bot', head: 'Privileged Gateway Intents', rows: [{ text: 'Message Content', on: true }] };
    case 'discord.owner':
      return { kind: 'chat', with: n.name, lines: [me('XXXX-XXXX')] };
    case 'discord.bind':
      return { kind: 'chat', with: '# general', lines: [me(n.bind), { by: 'them', text: ASKED }] };
    case 'slack.make':
      return { kind: 'window', title: 'Slack', items: ['Your workspace'], button: 'Next' };
    case 'slack.token':
      return { kind: 'page', title: n.name, menu: SLACK_MENU, at: 'OAuth & Permissions', head: 'OAuth Tokens', rows: [{ text: '', field: 'xoxb-…' }] };
    case 'slack.appToken':
      return { kind: 'page', title: n.name, menu: SLACK_MENU, at: 'Basic Information', head: 'App-Level Tokens', rows: [{ text: '', button: 'Generate Token and Scopes' }, { text: '', field: 'connections:write' }, { text: '', button: 'Generate' }] };
    case 'slack.owner':
      return { kind: 'chat', with: n.name, lines: [me('XXXX-XXXX')] };
    case 'slack.join':
      return { kind: 'chat', with: '# team', lines: [me(`/invite ${n.bot}`)] };
    case 'slack.bind':
      return { kind: 'chat', with: '# team', lines: [me(n.bind), { by: 'them', text: ASKED }] };
    case 'slack.scopes':
      return { kind: 'page', title: n.name, menu: SLACK_MENU, at: 'OAuth & Permissions', head: 'Bot Token Scopes', rows: [{ text: '', button: 'Add an OAuth Scope' },{ text: '', field: 'channels:history' }, { text: '', field: 'groups:history' }] };
    case 'slack.events':
      return { kind: 'page', title: n.name, menu: SLACK_EVENTS, at: 'Event Subscriptions', head: 'Subscribe to bot events', rows: [{ text: '', button: 'Add Bot User Event' },{ text: '', field: 'message.channels' }, { text: '', field: 'message.groups' }, { text: '', button: 'Save Changes' }] };
    case 'slack.install':
      return { kind: 'page', title: n.name, menu: SLACK_MENU, at: 'Install App', head: 'Install App', rows: [{ text: '', button: 'Reinstall to Workspace' }] };
  }
}
