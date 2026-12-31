// Vitest: the chat app windows' own rules (parts/apps/guide.ts): the prefilled Slack page, what a pasted token is, what the Bot
// reads in groups, what stops an app, and that every refusal the agent names for a token has its words.
import { describe, expect, it } from 'vitest';
import type { Channel } from './data';
import { glimpse, type GlimpseId } from './parts/apps/glimpses';
import { CONNECT, REFUSED, groupLink, readsOf, refusedAs, slackNewApp, stepCount, stopOf, tokenMix } from './parts/apps/guide';
import words from './parts/apps/guide.strings.en.json';
import { appSamples } from './parts/apps/samples';

const view = (own: Record<string, unknown> = {}, home: string | null = null) => ({ settings: own, effective: { group_mode: { value: own.group_mode ?? 'owner_approves', source: 'default' }, mention_only: { value: own.mention_only ?? true, source: 'default' }, home_chat: { value: home, source: 'channel' } } });
const base = {
  id: 'ch-tg', kind: 'telegram', label: 'T', enabled: true, state: 'running', needsOwner: false, people: 2, chats: 2, homeChat: null, reason: '', identity: { name: 'Helper', username: 'helper_bot', inviteUrl: '' }, notes: [],
  principals: [{ id: 'p1', platformUser: '1', name: 'Ana', rights: ['chat'], owner: true, lang: '' }, { id: 'p2', platformUser: '2', name: 'Ben', rights: ['chat'], owner: false, lang: '' }],
  chatRows: [{ id: 'g1', platformChat: '-1', kind: 'group', title: 'Team', state: 'approved', view: view() }, { id: 'd1', platformChat: '1', kind: 'dm', title: 'Ana', state: 'approved', view: view() }],
  view: view(),
} as unknown as Channel;
const app = (over: Partial<Channel>): Channel => ({ ...base, ...over });
const held = [{ code: 'telegram_privacy_on', field: 'group_mode' }];

describe('the prefilled Slack page', () => {
  it('carries the whole manifest, as Slack documents the address', () => {
    const url = new URL(slackNewApp('{\n  "display_information": { "name": "Hoody Bot" }\n}'));
    expect(`${url.origin}${url.pathname}`).toBe('https://api.slack.com/apps');
    expect(url.searchParams.get('new_app')).toBe('1');
    expect(JSON.parse(url.searchParams.get('manifest_json') ?? '')).toEqual({ display_information: { name: 'Hoody Bot' } });
  });
  it('is none without a manifest, with one that is no JSON, or one too long for an address', () => {
    expect(slackNewApp('')).toBe('');
    expect(slackNewApp('display_information:')).toBe('');
    expect(slackNewApp(JSON.stringify({ a: 'x'.repeat(9000) }))).toBe('');
  });
});

describe('a token pasted where it does not belong', () => {
  it('is named by its own start', () => {
    expect(tokenMix('slack', 'token', 'xapp-not-real')).toBe('isAppToken');
    expect(tokenMix('slack', 'appToken', 'xoxb-not-real')).toBe('isBotToken');
    expect(tokenMix('slack', 'token', ' xoxp-not-real')).toBe('isUserToken');
    expect(tokenMix('telegram', 'token', 'xoxb-not-real')).toBe('isSlack');
    expect(tokenMix('discord', 'token', `0000000000:${'N'.repeat(35)}`)).toBe('isTelegram');
  });
  it('anything it cannot tell is left to the app', () => {
    expect(tokenMix('slack', 'token', 'xoxb-not-real')).toBe('');
    expect(tokenMix('slack', 'appToken', 'xapp-not-real')).toBe('');
    expect(tokenMix('telegram', 'token', 'something')).toBe('');
    expect(tokenMix('discord', 'token', '')).toBe('');
  });
});

describe('what it reads in groups', () => {
  it('Telegram privacy holds messages back, unless the bot is an admin of every group it is in', () => {
    expect(readsOf(app({ notes: held }))).toBe('commands');
    expect(readsOf(app({ notes: held, chatRows: base.chatRows.map((x) => ({ ...x, canRead: true })) }))).toBe('addressed');
    expect(readsOf(app({}))).toBe('addressed');
    expect(readsOf(app({ view: view({ mention_only: false }) as never }))).toBe('all');
    expect(readsOf(app({ view: view({ group_mode: 'off' }) as never, notes: held }))).toBe('off');
  });
  it('Discord without message content and Slack without the history rights see mentions', () => {
    expect(readsOf(app({ kind: 'discord', notes: [{ code: 'message_content_missing', field: 'group_mode' }] }))).toBe('mentions');
    expect(readsOf(app({ kind: 'slack', notes: [{ code: 'slack_history_scopes_missing', field: 'mention_only' }] }))).toBe('mentions');
  });
  it("Telegram's own window for a group, and as an admin for one it is in already", () => {
    expect(groupLink(base)).toBe('https://t.me/helper_bot?startgroup');
    expect(groupLink(base, true)).toBe('https://t.me/helper_bot?startgroup&admin=manage_chat');
    expect(groupLink(app({ kind: 'slack' }))).toBe('');
  });
});

describe('what stops it', () => {
  it.each([
    [{ state: 'stopped', reason: 'webhook_set' }, 'webhook'],
    [{ state: 'auth_failed', reason: 'unauthorized' }, 'token'],
    [{ state: 'auth_failed', reason: 'missing_intent' }, 'intent'],
    [{ state: 'paused' }, 'paused'],
    [{ state: 'paused', reason: 'other_computer' }, 'elsewhere'],
    [{ state: 'conflict', reason: 'other_poller' }, 'poller'],
    [{ state: 'standby', reason: 'identity_in_use' }, 'twin'],
    [{ state: 'needs_owner', needsOwner: true }, 'owner'],
    // On its way: the owner's code would not be heard yet.
    [{ state: 'starting', needsOwner: true }, null],
    [{}, null],
  ] as Array<[Partial<Channel>, string | null]>)('%j', (over, stop) => {
    expect(stopOf(app(over))).toBe(stop);
    if (stop) for (const k of [`stop.${stop}`, `stop.${stop}.say`, `do.${stop}`]) expect(words).toHaveProperty([k]);
  });
});

describe('a refused token', () => {
  it('every reason the agent gives has its words', () => {
    for (const reason of ['unauthorized', 'unreachable', 'missing_scope', 'app_unverified', 'mismatched_app', 'missing_access', 'binding_changed']) expect(refusedAs('channel_credentials_invalid', { reason })).toBe(reason);
    expect(refusedAs('channel_conflict', { reason: 'webhook_set' })).toBe('webhook_set');
    expect(refusedAs('channel_conflict', { reason: 'bot_paused' })).toBe('bot_paused');
    expect(refusedAs('channel_identity_changed', undefined)).toBe('binding_changed');
    expect(refusedAs('channel_identity_in_use', undefined)).toBe('in_use');
    expect(refusedAs('channels_exhausted', undefined)).toBe('most');
    for (const r of REFUSED) expect(words).toHaveProperty([`refused.${r}`]);
  });
  it('any other refusal is not guessed at', () => {
    expect(refusedAs('channel_failed', undefined)).toBeNull();
    expect(refusedAs('channel_credentials_invalid', { reason: 'something_new' })).toBeNull();
    expect(refusedAs('channel_conflict', { reason: 'other_poller' })).toBeNull();
  });
});

describe('the drawings and samples', () => {
  it('hold no value shaped like a real token', () => {
    const ids: GlimpseId[] = ['telegram.token', 'slack.token', 'slack.appToken', 'discord.token'];
    const text = JSON.stringify([ids.map((id) => glimpse(id, { bot: '@b', name: 'B', bind: '/bind' }, (k) => words[k])), appSamples([base], view as never)]);
    expect(text).not.toMatch(/\d{8,}:[A-Za-z0-9_-]{30,}/);
    expect(text).not.toMatch(/xox[bp]-\d|xapp-\d/);
  });
  it('@BotFather is never quoted: no official page gives its sentences, so what it asks stands as a note', () => {
    for (const id of ['telegram.make', 'telegram.token', 'telegram.privacy'] as const) {
      const g = glimpse(id, { bot: '@b', name: 'B', bind: '/bind' }, (k) => words[k]);
      if (g.kind !== 'chat') throw new Error(id);
      expect(g.lines.filter((l) => l.by === 'them' && l.text !== l.mark)).toEqual([]);
      expect(g.lines.some((l) => l.by === 'note')).toBe(true);
    }
  });
  it("Slack's steps name the presses without which nothing is kept", () => {
    expect(words['slack.appToken.say']).toMatch(/Generate Token and Scopes.*Generate\./);
    expect(words['scopes.events.say']).toMatch(/Enable Events.*Add Bot User Event.*Save Changes/);
    for (const k of ['slack.make.say', 'slack.make.sayCopy', 'slack.make.byHandSay'] as const) expect(words[k]).toMatch(/choose your workspace.*Next.*Create/);
    expect(words['scopes.install.say']).toMatch(/Reinstall to Workspace, then Allow/);
  });
  it('the steps are counted with what follows the connect', () => {
    expect([stepCount('telegram'), stepCount('discord'), stepCount('slack')]).toEqual([3, 4, 4]);
    expect(CONNECT.slack).toEqual(['make', 'token', 'appToken']);
  });
});
