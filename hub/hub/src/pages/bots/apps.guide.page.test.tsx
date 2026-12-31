// Vitest: the chat app windows in a browser. One step at a time, each with one main button; a finished step folds and can be opened
// again; a refused token says what happened beside the field; afterwards the window says how the app stands and its settings are rows.
// eslint-disable-next-line no-restricted-imports -- a router harness for the drawer's URL state, not page code
import { createMemoryHistory, createRootRoute, createRouter, RouterProvider } from '@tanstack/react-router';
import { act, cleanup, render, screen, userEvent, waitFor, within } from '@app/testing';
import { CoreQueryProvider } from '@core';
import { useState } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { offerCode, resetCodesForTests } from './codes';
import type { BotView, Change, Channel, ChannelChange, ChannelSettings, ChannelVars } from './data';
import { appSamples } from './parts/apps/samples';
import { ChatAppsTab } from './parts/ChatAppsTab';
import steps from '../../kit/steps/steps.strings.en.json';
import w from './parts/apps/guide.strings.en.json';
import pages from './parts/apps/pages.strings.en.json';
import strings from './strings.en.json';

const bot = { key: 'c1~global~chief', uid: 'u-chief', id: 'chief', name: 'Chief' } as unknown as BotView;
const settings = { ok: true, paused: false, view: { settings: {}, effective: {} } } as unknown as ChannelSettings;
const view = (own: Record<string, unknown> = {}, home: string | null = null) => ({ settings: own, effective: { dm_policy: { value: 'owner', source: 'default' }, group_mode: { value: 'owner_approves', source: 'default' }, mention_only: { value: true, source: 'default' }, command_prefix: { value: own.command_prefix ?? '/', source: 'default' }, chat_commands: { value: ['status', 'bind'], source: 'default' }, home_chat: { value: home, source: 'channel' } } });
const seed = {
  id: 'ch-tg', kind: 'telegram', label: 'T', enabled: true, state: 'running', needsOwner: false, people: 2, chats: 2, homeChat: null, reason: '', notes: [], view: view(),
  principals: [{ id: 'p1', platformUser: '1', name: 'Ana', rights: ['chat'], owner: true, lang: '' }, { id: 'p2', platformUser: '2', name: 'Ben', rights: ['chat'], owner: false, lang: '' }],
  chatRows: [{ id: 'cht-team', platformChat: '-1', kind: 'group', title: 'Team', state: 'approved', view: view() }, { id: 'cht-ana', platformChat: '1', kind: 'dm', title: 'Ana', state: 'approved', view: view() }],
} as unknown as Channel;
const SAMPLES = appSamples([seed], view as never);
const sample = (name: string): Channel => SAMPLES[name]!.channels[0]!;
const say = (s: string, v: Record<string, string | number> = {}) => s.replace(/\{\{(\w+)\}\}/g, (_, k: string) => String(v[k] ?? ''));

interface Result { outcome: string; code?: string; details?: Record<string, unknown>; data?: unknown }
let setList: (c: Channel[]) => void = () => undefined;
let calls: ChannelVars[] = [];
let answer: Result = { outcome: 'done' };

function Live({ first }: { first: Channel[] }) {
  const [list, set] = useState(first);
  const [last, setLast] = useState<Result>({ outcome: 'idle' });
  setList = set;
  const change = {
    outcome: last.outcome, code: last.code, details: last.details, running: false, readBack: async () => true, dismiss: () => undefined, reset: () => setLast({ outcome: 'idle' }), held: () => undefined,
    run: async (v: ChannelVars) => { calls.push(v); setLast(answer); return answer; },
  } as unknown as Change<ChannelChange, ChannelVars>;
  const pause = { ...change, outcome: 'idle' } as unknown as Change<unknown, { paused: boolean }>;
  return <ChatAppsTab bot={bot} channels={list} settings={settings} loading={false} change={change} pause={pause} />;
}

async function show(path: string, list: Channel[] = []) {
  const router = createRouter({ routeTree: createRootRoute({ component: () => <Live first={list} /> }), history: createMemoryHistory({ initialEntries: [path] }) });
  await act(async () => {
    render(<CoreQueryProvider><RouterProvider router={router} /></CoreQueryProvider>);
    await router.load();
  });
  return screen.findByRole('dialog');
}
const one = (name: string) => show(`/bots?app=${sample(name).id}`, [sample(name)]);
const press = (d: HTMLElement, name: string | RegExp) => userEvent.click(within(d).getByRole('button', { name }));
const title = (d: HTMLElement) => d.querySelector('[data-guide-step] h3')?.textContent;
const step = (d: HTMLElement) => d.querySelector('[data-guide-step]')?.getAttribute('data-guide-step');
const field = (d: HTMLElement, key: 'chan.token' | 'chan.appToken') => within(d).getAllByLabelText(strings[key]).find((el) => el.tagName === 'INPUT') as HTMLInputElement;

beforeEach(() => { calls = []; answer = { outcome: 'done' }; });
afterEach(() => { cleanup(); resetCodesForTests(); vi.restoreAllMocks(); });

describe('connecting an app, a step at a time', () => {
  it('Telegram: one press picks it, then the bot, then the token, and only Connect sends', async () => {
    const d = await show('/bots?app=new');
    await press(d, /^Telegram/);
    expect(title(d)).toBe(w['telegram.make']);
    expect(within(d).getByText('Step 1 of 3')).toBeVisible();
    expect(within(d).getByRole('button', { name: w.copyCommand })).toBeVisible();
    expect(within(d).getByRole('link', { name: new RegExp(w['telegram.make.open']) })).toHaveAttribute('href', 'https://t.me/BotFather');
    expect(within(d).queryByLabelText(strings['chan.token'])).toBeNull();
    await press(d, w['telegram.make.next']);
    expect(title(d)).toBe(w['telegram.token']);
    expect(document.activeElement).toBe(d.querySelector('[data-guide-step] h3'));
    await userEvent.type(field(d, 'chan.token'), 'not-a-real-token');
    expect(calls).toEqual([]);
    await press(d, strings['chan.connect']);
    expect(calls).toEqual([expect.objectContaining({ action: 'create:telegram', token: 'not-a-real-token' })]);
  });

  it('a finished step is a row that opens again, and the arrow goes one step back', async () => {
    const d = await show('/bots?app=new');
    await press(d, /^Discord/);
    await press(d, w['discord.make.next']);
    expect(title(d)).toBe(w['discord.token']);
    await press(d, say(steps.again, { step: w['discord.make'] }));
    expect(title(d)).toBe(w['discord.make']);
    await press(d, w['discord.make.next']);
    await press(d, w.stepBack);
    expect(title(d)).toBe(w['discord.make']);
    await press(d, w.stepBack);
    expect(within(d).getByRole('group', { name: w.pick })).toBeVisible();
  });

  it('Slack asks for its two tokens one after the other and says when they are swapped', async () => {
    const d = await show('/bots?app=new');
    await press(d, /^Slack/);
    await press(d, w['slack.make.next']);
    await userEvent.type(field(d, 'chan.token'), 'xapp-not-real');
    expect(within(d).getAllByText(w['mix.isAppToken']).length).toBeGreaterThan(0);
    await userEvent.clear(field(d, 'chan.token'));
    await userEvent.type(field(d, 'chan.token'), 'xoxb-not-real');
    expect(within(d).queryByLabelText(strings['chan.appToken'])).toBeNull();
    await press(d, w['slack.token.next']);
    expect(title(d)).toBe(w['slack.appToken']);
    await userEvent.type(field(d, 'chan.appToken'), 'xapp-not-real');
    await press(d, strings['chan.connect']);
    expect(calls).toEqual([expect.objectContaining({ action: 'create:slack', token: 'xoxb-not-real', appToken: 'xapp-not-real' })]);
  });

  it.each([
    ['channel_credentials_invalid', 'unauthorized', 'refused.unauthorized'],
    ['channel_credentials_invalid', 'unreachable', 'refused.unreachable'],
    ['channel_conflict', 'webhook_set', 'refused.webhook_set'],
  ] as const)('refused (%s, %s): it says so beside the empty field, and nothing more general', async (code, reason, key) => {
    answer = { outcome: 'failed', code, details: { kind: 'telegram', reason } };
    const d = await show('/bots?app=new');
    await press(d, /^Telegram/);
    await press(d, w['telegram.make.next']);
    await userEvent.type(field(d, 'chan.token'), 'not-a-real-token');
    await press(d, strings['chan.connect']);
    expect(await within(d).findByText(say(w[key], { app: 'Telegram' }))).toBeVisible();
    expect(within(d).queryByText(strings['chan.failed'])).toBeNull();
    expect(title(d)).toBe(w['telegram.token']);
    expect(field(d, 'chan.token').value).toBe('');
    // The way past a webhook is in sight without a press.
    expect(within(d).queryByRole('checkbox', { name: new RegExp(strings['chan.webhook.create']) }) !== null).toBe(reason === 'webhook_set');
  });

  it('refused while the Bot\'s apps are paused: Resume all stands beside the words, and after it they are gone', async () => {
    answer = { outcome: 'failed', code: 'channel_conflict', details: { kind: 'telegram', reason: 'bot_paused' } };
    const d = await show('/bots?app=new');
    await press(d, /^Telegram/);
    await press(d, w['telegram.make.next']);
    await userEvent.type(field(d, 'chan.token'), 'not-a-real-token');
    await press(d, strings['chan.connect']);
    expect(await within(d).findByText(w['refused.bot_paused'])).toBeVisible();
    expect(calls).toHaveLength(1);
    answer = { outcome: 'done' };
    await press(d, strings['chan.resumeAll']);
    // One press resumes and connects nothing by itself; the person connects again in the same step.
    expect(calls.slice(1)).toEqual([{ paused: false }]);
    await waitFor(() => expect(within(d).queryByText(w['refused.bot_paused'])).toBeNull());
    expect(title(d)).toBe(w['telegram.token']);
  });

  it('a refusal for another reason offers no Resume all', async () => {
    answer = { outcome: 'failed', code: 'channels_exhausted' };
    const d = await show('/bots?app=new');
    await press(d, /^Telegram/);
    await press(d, w['telegram.make.next']);
    await userEvent.type(field(d, 'chan.token'), 'not-a-real-token');
    await press(d, strings['chan.connect']);
    expect(await within(d).findByText(w['refused.most'])).toBeVisible();
    expect(within(d).queryByRole('button', { name: strings['chan.resumeAll'] })).toBeNull();
    // No app is connected in this list, so the settings for all apps have no window yet: no button that opens nothing.
    expect(within(d).queryByRole('button', { name: strings['set.bot.open'] })).toBeNull();
  });

  it('the limit is reached: the settings for all chat apps open from the words, without the refusal', async () => {
    answer = { outcome: 'failed', code: 'channels_exhausted' };
    const d = await show('/bots?app=new', [sample('appTelegramWorks')]);
    await press(d, /^Discord/);
    await press(d, w['discord.make.next']);
    await userEvent.type(field(d, 'chan.token'), 'not-a-real-token');
    await press(d, strings['chan.connect']);
    expect(await within(d).findByText(w['refused.most'])).toBeVisible();
    await press(d, strings['set.bot.open']);
    const all = await screen.findByRole('dialog', { name: strings['set.bot.title'] });
    expect(screen.queryByText(w['refused.most'])).toBeNull();
    expect(within(all).queryByText(strings['chan.failed'])).toBeNull();
    expect(calls).toHaveLength(1);
  });

  it('the new token is another bot\'s: Add a chat app starts one of the same kind, without the refusal', async () => {
    answer = { outcome: 'failed', code: 'channel_identity_changed' };
    const d = await one('appTokenRefused');
    await press(d, w['do.token']);
    await userEvent.type(field(d, 'chan.token'), 'not-a-real-token');
    await press(d, strings['chan.replaceGo']);
    expect(await within(d).findByText(w['refused.binding_changed'])).toBeVisible();
    await press(d, strings['chan.add']);
    await waitFor(() => expect(title(screen.getByRole('dialog'))).toBe(w['telegram.make']));
    expect(screen.queryByText(w['refused.binding_changed'])).toBeNull();
    expect(calls).toHaveLength(1);
  });

  it('a token typed again is asked about before the settings for all chat apps: Keep editing keeps it and the refusal', async () => {
    answer = { outcome: 'failed', code: 'channels_exhausted' };
    const d = await show('/bots?app=new', [sample('appTelegramWorks')]);
    await press(d, /^Discord/);
    await press(d, w['discord.make.next']);
    await userEvent.type(field(d, 'chan.token'), 'not-a-real-token');
    await press(d, strings['chan.connect']);
    expect(await within(d).findByText(w['refused.most'])).toBeVisible();
    await userEvent.type(field(d, 'chan.token'), 'typed-again');
    await press(d, strings['set.bot.open']);
    await userEvent.click(await within(d).findByRole('button', { name: 'Keep editing' }));
    expect(field(d, 'chan.token').value).toBe('typed-again');
    expect(within(d).getByText(w['refused.most'])).toBeVisible();
    expect(screen.queryByRole('dialog', { name: strings['set.bot.title'] })).toBeNull();
    await press(d, strings['set.bot.open']);
    await userEvent.click(await within(d).findByRole('button', { name: 'Discard' }));
    expect(await screen.findByRole('dialog', { name: strings['set.bot.title'] })).toBeVisible();
    expect(screen.queryByText(w['refused.most'])).toBeNull();
    expect(calls).toHaveLength(1);
  });

  it('a token typed again is asked about before another app is added: Keep editing keeps it and the refusal', async () => {
    answer = { outcome: 'failed', code: 'channel_identity_changed' };
    const d = await one('appTokenRefused');
    await press(d, w['do.token']);
    await userEvent.type(field(d, 'chan.token'), 'not-a-real-token');
    await press(d, strings['chan.replaceGo']);
    expect(await within(d).findByText(w['refused.binding_changed'])).toBeVisible();
    await userEvent.type(field(d, 'chan.token'), 'typed-again');
    await press(d, strings['chan.add']);
    await userEvent.click(await within(d).findByRole('button', { name: 'Keep editing' }));
    expect(field(d, 'chan.token').value).toBe('typed-again');
    expect(within(d).getByText(w['refused.binding_changed'])).toBeVisible();
    await press(d, strings['chan.add']);
    await userEvent.click(await within(d).findByRole('button', { name: 'Discard' }));
    await waitFor(() => expect(title(screen.getByRole('dialog'))).toBe(w['telegram.make']));
    expect(screen.queryByText(w['refused.binding_changed'])).toBeNull();
    expect(calls).toHaveLength(1);
  });
});

describe('becoming the owner', () => {
  it('Telegram: one button makes the code; then the link leads, and the code is nowhere in an address', async () => {
    const d = await one('appTelegramOwner');
    // The window opens on the step itself; its settings are one step back, and say what is missing.
    await press(d, /^Back to/);
    expect(within(d).getByText(w['stop.owner'])).toBeVisible();
    await press(d, w['do.owner']);
    await press(d, w['owner.get']);
    expect(calls).toEqual([expect.objectContaining({ action: 'ownerCode', makeHome: true })]);
    act(() => { offerCode('u-chief', 'ch-tg', calls[0]!.ticket!, { code: 'FALS-ECOD', expiresAt: Date.now() + 900_000, kind: 'owner' }); });
    expect(await within(d).findByRole('button', { name: new RegExp(w['owner.telegram.open']) })).toBeVisible();
    expect(within(d).getByText(say(w['owner.waits'], { app: 'Telegram' }))).toBeVisible();
    expect(d.innerHTML).not.toContain('FALS-ECOD');
  });

  it('Discord: the server comes first, because nobody can write to a bot they share no server with', async () => {
    const d = await one('appDiscordOwner');
    expect(step(d)).toBe('discord-server');
    await press(d, w['server.next']);
    expect(step(d)).toBe('discord-owner');
  });

  it('the pressed button turns into the code: the keyboard goes on at the step, not at the start of the window', async () => {
    const d = await one('appSlackOwner');
    within(d).getByRole('button', { name: w['owner.get'] }).focus();
    await userEvent.keyboard('{Enter}');
    act(() => { offerCode('u-chief', 'ch-sl', calls[0]!.ticket!, { code: 'FALS-ECOD', expiresAt: Date.now() + 900_000, kind: 'owner' }); });
    expect(await within(d).findByText(say(w['owner.waits'], { app: 'Slack' }))).toBeVisible();
    expect(document.activeElement).toBe(d.querySelector('[data-guide-step] h3'));
  });

  it('once the code was used the window goes on by itself and the step never comes back', async () => {
    const d = await one('appTelegramOwner');
    expect(step(d)).toBe('telegram-owner');
    act(() => setList([{ ...sample('appTelegramWorks') }]));
    expect(step(d)).toBeUndefined();
    expect(within(d).getByRole('heading', { name: pages.who })).toBeVisible();
    expect(within(d).getByText(pages.connected)).toBeVisible();
  });

  it('an app on its way waits: no code can be made before it hears one', async () => {
    const d = await one('appConnecting');
    expect(within(d).getByText(say(w['stands.connecting'], { app: 'Telegram' }))).toBeVisible();
    expect(within(d).queryByRole('button', { name: w['do.owner'] })).toBeNull();
  });
});

describe('afterwards: how it stands, and its settings', () => {
  it('Telegram privacy is a fact in plain words, not a warning and not a button', async () => {
    const d = await one('appTelegramPrivate');
    expect(d.querySelector('[data-app-stands]')).toBeNull();
    expect(within(d).getByRole('button', { name: w['row.reads'] })).toHaveAccessibleDescription(w['row.reads.commands']);
  });

  it('every deeper page is a row with its answer, and the arrow leads back to the page it stands on', async () => {
    const d = await one('appTelegramWorks');
    for (const [place, row, heading] of [['who', w['row.people'], strings['chan.rail.people']], ['who', w['row.chats'], strings['chan.rail.chats']], ['limits', w['row.token'], w['token.title']]] as const) {
      await press(d, pages[place]);
      await press(d, row);
      expect(within(d).getAllByRole('region', { name: heading }).length).toBeGreaterThan(0);
      await press(d, `Back to ${pages[place]}`);
      expect(within(d).getByRole('heading', { name: pages[place] })).toBeVisible();
    }
    await press(d, pages.who);
    for (const row of [w['row.join'], w['row.reads']]) expect(within(d).getByRole('button', { name: row })).toBeVisible();
    expect(within(d).getByRole('button', { name: w['row.people'] })).toHaveAccessibleDescription('Ana (owner) and 1 more');
  });

  it('pausing is a switch, disconnecting asks first', async () => {
    const d = await one('appTelegramWorks');
    await userEvent.click(within(d).getByRole('switch', { name: say(pages.on, { name: sample('appTelegramWorks').label }) }));
    expect(calls).toEqual([expect.objectContaining({ action: 'disable' })]);
    await press(d, pages.limits);
    await press(d, w.disconnect);
    expect(await screen.findByRole('alertdialog')).toBeVisible();
    expect(calls).toHaveLength(1);
  });

  it.each([
    ['appTokenRefused', 'stop.token', 'do.token'],
    ['appIntentRefused', 'stop.intent', 'do.intent'],
    ['appPoller', 'stop.poller', 'do.poller'],
    ['appTwin', 'stop.twin', 'do.twin'],
    ['appPaused', 'stop.paused', 'do.paused'],
  ] as const)('%s: one line for what happened and one button for the way on', async (name, line, go) => {
    const d = await one(name);
    const stands = d.querySelector('[data-app-stands]') as HTMLElement;
    const kind = sample(name).kind;
    expect(stands).toHaveTextContent(say(w[line], { app: kind === 'telegram' ? 'Telegram' : 'Discord' }));
    expect(within(stands).getAllByRole('button').map((b) => b.textContent)).toEqual([w[go]]);
  });

  it('a new token in: the refused one is not said again while the app starts with it', async () => {
    const d = await one('appTokenRefused');
    await press(d, w['do.token']);
    await userEvent.type(field(d, 'chan.token'), 'not-a-real-token');
    await press(d, strings['chan.replaceGo']);
    expect(calls).toEqual([expect.objectContaining({ action: 'credentials' })]);
    expect(await within(d).findByText(say(w['stands.connecting'], { app: 'Telegram' }))).toBeVisible();
    expect(within(d).queryByText(say(w['stop.token'], { app: 'Telegram' }))).toBeNull();
    act(() => setList([sample('appTelegramWorks')]));
    expect(d.querySelector('[data-app-stands]')).toBeNull();
    expect(within(d).getByText(pages.connected)).toBeVisible();
  });
});

describe('groups', () => {
  it('Telegram: its own window adds the bot, then one message, then the request shows by itself', async () => {
    const d = await one('appTelegramWorks');
    await press(d, w['row.join']);
    expect(within(d).getByRole('link', { name: new RegExp(w['join.telegram.open']) })).toHaveAttribute('href', 'https://t.me/atlas_helper_bot?startgroup');
    await press(d, w['join.next']);
    expect(title(d)).toBe(w['bind.title']);
    act(() => setList([{ ...sample('appTelegramWorks'), chatRows: [...seed.chatRows, { ...seed.chatRows[0]!, id: 'cht-new', title: 'Release talk', state: 'requested' }] }]));
    expect(title(d)).toBe('Release talk asks to join');
  });

  it('reading everything in Telegram: an admin in one group, or privacy off, where the groups are joined again before the check', async () => {
    const d = await one('appTelegramHeld');
    await press(d, w['row.reads']);
    expect(within(d).getByRole('link', { name: new RegExp(w['reads.one.open']) })).toHaveAttribute('href', 'https://t.me/atlas_helper_bot?startgroup&admin=manage_chat');
    await press(d, w['reads.all.go']);
    expect(title(d)).toBe(w['privacy.off']);
    await press(d, w['privacy.off.next']);
    expect(within(d).getByText(w['privacy.again.say'])).toBeVisible();
    await press(d, w['privacy.again.next']);
    await press(d, w['check.go']);
    expect(calls).toEqual([expect.objectContaining({ action: 'restart' })]);
    // Off now: the page says so by itself.
    act(() => setList([sample('appTelegramWorks')]));
    expect(within(d).getByText(w['reads.ok'])).toBeVisible();
  });

  it('Discord and Slack name the switch and the rights that are missing', async () => {
    const d = await one('appDiscordHeld');
    await press(d, w['row.reads']);
    expect(title(d)).toBe(w['content.on']);
    cleanup();
    const e = await one('appSlackHeld');
    await press(e, w['row.reads']);
    expect(title(e)).toBe(w['scopes.add']);
  });
});
