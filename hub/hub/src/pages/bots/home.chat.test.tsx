// Vitest: a chat app's home chat (the agent's home rule). The read's `home` and `last_error` are parsed at the boundary
// (a contradiction is no home); the owner code makes the owner's direct message the home only while none is in force; the
// automatic home is named as automatic in Chats, Settings and Setup; while updates are not sent for want of a home the
// apps list, Setup and Chats say so, with the fix; and the Bot log's [channel] rows read under their own kind.
// eslint-disable-next-line no-restricted-imports -- a router harness for the drawer's URL state, not page code
import { createMemoryHistory, createRootRoute, createRouter, RouterProvider } from '@tanstack/react-router';
import { act, render, renderPage, screen, userEvent, within } from '@app/testing';
import { CoreQueryProvider, answers, bootFixtureCore, reply, type FixtureRequest } from '@core';
import { useState } from 'react';
import { afterEach, beforeAll, describe, expect, it } from 'vitest';
import { badgeCount, homeCanTake, homeLack, lostSend, setupSteps, waitingOf } from './chatFlow';
import { homeListFields } from './parts/HomeField.term';
import { homeListFields as webHomeListFields } from './parts/HomeField';
import guide from './parts/apps/guide.strings.en.json';
import pages from './parts/apps/pages.strings.en.json';
import { openPlace } from './chatApp.testing';
import { resetCodesForTests } from './codes';
import { ROUTES, channelChangeCall, channelOf, homeInForce, logOf, registerTargets, type BotView, type Change, type Channel, type ChannelChange, type ChannelSettings, type ChannelVars } from './data';
import page from './page';
import { ChatAppsTab } from './parts/ChatAppsTab';
import { ChatsSection as ChatsBody } from './parts/ChatChats';
import { emptyDraft as noDraft } from './parts/ChatSettings';
import { mount } from './routed';
import strings from './strings.en.json';

beforeAll(async () => {
  await import('./view');
}, 30000);
afterEach(() => resetCodesForTests());

const KEY = 'c-atlas~a1b2c3d4e5f60718293a4b5c~chief';
const fill = (s: string, v: Record<string, string>) => s.replace(/\{\{(\w+)\}\}/g, (_, k: string) => v[k] ?? '');

// The agent's channel read (openapi: GET /api/v1/agent/bots/{id}/channels/{cid}): one owner, her direct message the only chat.
const raw = (over: Record<string, unknown> = {}): Record<string, unknown> => ({
  id: 'ch-1',
  kind: 'telegram',
  label: 'Support',
  state: 'connected',
  needs_owner: false,
  identity: {},
  settings: {},
  effective: { home_chat: { value: null, source: 'default' }, wake_replies: { value: true, source: 'default' }, notes: [{ code: 'home_chat_default', field: 'home_chat', reason: 'owner_dm' }] },
  principals: [{ id: 'pr-ana', platform_user: '4242', name: 'Ana', owner: true, rights: ['chat', 'control', 'gates'] }],
  chats: [{ id: 'cht-ana', platform_chat: '4242', kind: 'dm', state: 'approved', title: 'Ana' }],
  home: { chat_id: 'cht-ana', platform_chat: '4242', kind: 'dm', source: 'owner_dm' },
  created_at: '2026-12-01T00:00:00Z',
  ...over,
});
const explicitEff = { home_chat: { value: 'cht-ana', source: 'channel' }, notes: [] };
const missingEff = { home_chat: { value: null, source: 'default' }, notes: [{ code: 'home_chat_missing', field: 'home_chat', reason: 'wake_replies' }] };

describe('the read: home and last_error, parsed at the boundary', () => {
  it('the automatic home (owner_dm) and an explicit one (home_chat) are read whole', () => {
    expect(channelOf(raw()).home).toEqual({ chatId: 'cht-ana', platformChat: '4242', kind: 'dm', source: 'owner_dm' });
    expect(channelOf(raw()).homeChat).toBeNull();
    const set = channelOf(raw({ effective: explicitEff, home: { chat_id: 'cht-ana', platform_chat: '4242', kind: 'dm', source: 'home_chat' } }));
    expect(set.home).toEqual({ chatId: 'cht-ana', platformChat: '4242', kind: 'dm', source: 'home_chat' });
    expect(set.homeChat).toBe('cht-ana');
  });

  it('an agent that sends no home: none (today\'s page)', () => {
    const { home: _gone, ...older } = raw({ effective: { home_chat: { value: null, source: 'default' } } });
    expect(channelOf(older).home).toBeUndefined();
  });

  // One malformed row per field read, and the contradictions: each is no home, never a guess.
  const bad: Array<[string, Record<string, unknown>]> = [
    ['chat_id missing', { home: { platform_chat: '4242', kind: 'dm', source: 'owner_dm' } }],
    ['chat_id empty', { home: { chat_id: '', platform_chat: '4242', kind: 'dm', source: 'owner_dm' } }],
    ['platform_chat not a string', { home: { chat_id: 'cht-ana', platform_chat: 4242, kind: 'dm', source: 'owner_dm' } }],
    ['kind unknown', { home: { chat_id: 'cht-ana', platform_chat: '4242', kind: 'channel', source: 'owner_dm' } }],
    ['kind unknown on a home the setting names', { effective: explicitEff, home: { chat_id: 'cht-ana', platform_chat: '4242', kind: 'channel', source: 'home_chat' } }],
    ['source unknown', { home: { chat_id: 'cht-ana', platform_chat: '4242', kind: 'dm', source: 'guess' } }],
    ['source missing', { home: { chat_id: 'cht-ana', platform_chat: '4242', kind: 'dm' } }],
    ['home not an object', { home: 'cht-ana' }],
    ['owner_dm while home_chat is set', { effective: explicitEff }],
    ['home_chat naming another chat', { effective: { home_chat: { value: 'cht-other', source: 'channel' } }, home: { chat_id: 'cht-ana', platform_chat: '4242', kind: 'dm', source: 'home_chat' } }],
    ['home_chat source while nothing is set', { home: { chat_id: 'cht-ana', platform_chat: '4242', kind: 'dm', source: 'home_chat' } }],
    ['a home beside the home_chat_missing note', { effective: missingEff }],
    ['a home the chat list does not hold', { chats: [] }],
    ['owner_dm on a group', { home: { chat_id: 'cht-ana', platform_chat: '4242', kind: 'group', source: 'owner_dm' } }],
    ['platform_chat empty', { home: { chat_id: 'cht-ana', platform_chat: '', kind: 'dm', source: 'owner_dm' } }],
    ['the row is another kind', { chats: [{ id: 'cht-ana', platform_chat: '4242', kind: 'group', state: 'approved', title: 'Ana' }] }],
    ['the row is another platform chat', { chats: [{ id: 'cht-ana', platform_chat: '9999', kind: 'dm', state: 'approved', title: 'Ana' }] }],
    ['owner_dm on a muted direct message', { chats: [{ id: 'cht-ana', platform_chat: '4242', kind: 'dm', state: 'muted', title: 'Ana' }] }],
  ];
  // A home the page cannot trust claims none at all: not the agent's, and not the one the setting names either.
  for (const [why, over] of bad)
    it(`no home: ${why}`, () => {
      const c = channelOf(raw(over));
      expect(c.home).toBeUndefined();
      expect(c.homeUnclear).toBe(true);
      expect(homeInForce(c)).toBeNull();
    });

  it('an explicit home on a group the setting names, read whole (its row matches)', () => {
    const team = { id: 'cht-team', platform_chat: '-100', kind: 'group', state: 'approved', title: 'Team' };
    const c = channelOf(raw({ chats: [team], effective: { home_chat: { value: 'cht-team', source: 'channel' }, notes: [] }, home: { chat_id: 'cht-team', platform_chat: '-100', kind: 'group', source: 'home_chat' } }));
    expect(homeInForce(c)).toEqual({ chatId: 'cht-team', auto: false });
  });

  it('last_error: code and time only; a missing or malformed code is no error', () => {
    expect(channelOf(raw({ last_error: { code: 'no_home_chat', message: 'an update could not be sent', at: '2026-12-02T09:00:00Z' } })).lastError).toEqual({ code: 'no_home_chat', at: '2026-12-02T09:00:00Z' });
    expect(channelOf(raw()).lastError).toBeUndefined();
    expect(channelOf(raw({ last_error: { message: 'x' } })).lastError).toBeUndefined();
    expect(channelOf(raw({ last_error: { code: 7 } })).lastError).toBeUndefined();
    expect(channelOf(raw({ last_error: { code: 'no_home_chat', at: 5 } })).lastError).toBeUndefined();
  });
});

// Real agent answers (GET /bots/chief/channels/{cid} of an agent that reads the home rule, driven over
// a fake Telegram; names and unread fields dropped): the owner
// paired with no make_home (the automatic home), a second person added (no home, home_chat_missing), and an owner code sent with
// make_home true, as the Hub now sends it, redeemed (the explicit home).
const REAL = {
  ownerDm: {'id': 'ch_10eff985', 'kind': 'telegram', 'label': 'crew', 'state': 'connected', 'needs_owner': false, 'settings': {}, 'effective': {'home_chat': {'source': 'default', 'value': null}, 'wake_replies': {'source': 'default', 'value': true}, 'notes': [{'code': 'telegram_privacy_on', 'field': 'group_mode', 'reason': 'groups_get_only_messages_to_the_bot'}, {'code': 'hide_secrets_partial', 'field': 'hide_secrets', 'reason': 'landlock'}, {'code': 'home_chat_default', 'field': 'home_chat', 'reason': 'owner_dm'}]}, 'principals': [{'id': 'prn_3d37959a7b63c0d1', 'platform_user': '4242', 'owner': true, 'rights': ['chat', 'control', 'gates']}], 'chats': [{'id': 'chat_1d04557a81ffb5f9', 'platform_chat': '4242', 'kind': 'dm', 'state': 'approved'}], 'home': {'chat_id': 'chat_1d04557a81ffb5f9', 'kind': 'dm', 'platform_chat': '4242', 'source': 'owner_dm'}},
  missing: {'id': 'ch_10eff985', 'kind': 'telegram', 'label': 'crew', 'state': 'connected', 'needs_owner': false, 'settings': {}, 'effective': {'home_chat': {'source': 'default', 'value': null}, 'wake_replies': {'source': 'default', 'value': true}, 'notes': [{'code': 'telegram_privacy_on', 'field': 'group_mode', 'reason': 'groups_get_only_messages_to_the_bot'}, {'code': 'hide_secrets_partial', 'field': 'hide_secrets', 'reason': 'landlock'}, {'code': 'home_chat_missing', 'field': 'home_chat', 'reason': 'wake_replies'}]}, 'principals': [{'id': 'prn_3d37959a7b63c0d1', 'platform_user': '4242', 'owner': true, 'rights': ['chat', 'control', 'gates']}, {'id': 'prn_b05b2b7b24471e5b', 'platform_user': '4343', 'owner': false, 'rights': ['chat']}], 'chats': [{'id': 'chat_1d04557a81ffb5f9', 'platform_chat': '4242', 'kind': 'dm', 'state': 'approved'}]},
  homeChat: {'id': 'ch_9cdc96eb', 'kind': 'telegram', 'label': 'crew', 'state': 'connected', 'needs_owner': false, 'settings': {'home_chat': 'chat_03b96f86b0fef595'}, 'effective': {'home_chat': {'source': 'channel', 'value': 'chat_03b96f86b0fef595'}, 'wake_replies': {'source': 'default', 'value': true}, 'notes': [{'code': 'telegram_privacy_on', 'field': 'group_mode', 'reason': 'groups_get_only_messages_to_the_bot'}, {'code': 'hide_secrets_partial', 'field': 'hide_secrets', 'reason': 'landlock'}]}, 'principals': [{'id': 'prn_455a6e079466e0ad', 'platform_user': '4242', 'owner': true, 'rights': ['chat', 'control', 'gates']}], 'chats': [{'id': 'chat_03b96f86b0fef595', 'platform_chat': '4242', 'kind': 'dm', 'state': 'approved'}], 'home': {'chat_id': 'chat_03b96f86b0fef595', 'kind': 'dm', 'platform_chat': '4242', 'source': 'home_chat'}},
} as const;

// The agent's wire shapes for a recorded drop,: the channel's last_error, and the [channel] system rows.
const AGENT = {
  lastError: { code: 'no_home_chat', message: 'an update could not be sent: the channel has no home chat', at: '2026-12-02T09:00:00.123456789Z' },
  // The gates-only owner: the automatic home stands, a wake reply dropped.
  gatesOnly: { home: { chat_id: 'cht-ana', platform_chat: '4242', kind: 'dm', source: 'owner_dm' }, last_error: { code: 'no_home_chat', message: 'an update could not be sent: the home chat can no longer receive it', at: '2026-12-02T09:00:00Z' } },
};

describe('the home in force (homeInForce)', () => {
  const v = { settings: {}, effective: {} };
  const ana = { id: 'cht-ana', platformChat: '4242', kind: 'dm' as const, title: 'Ana', state: 'approved', view: v };
  const c0 = { home: undefined, homeChat: null, notes: [], chatRows: [ana] };
  it('the agent\'s home wins; automatic for owner_dm', () => {
    expect(homeInForce({ ...c0, home: { chatId: 'cht-ana', platformChat: '4242', kind: 'dm', source: 'owner_dm' } })).toEqual({ chatId: 'cht-ana', auto: true });
  });
  it('a stale setting beside the agent\'s home_chat_missing note is no home (the note wins)', () => {
    expect(homeInForce({ ...c0, homeChat: 'cht-gone', notes: [{ code: 'home_chat_missing', field: 'home_chat' }] })).toBeNull();
    expect(homeInForce({ ...c0, homeChat: 'cht-ana', notes: [{ code: 'home_chat_missing', field: 'home_chat' }] })).toBeNull();
  });
  it('an agent that does not say: the setting\'s chat while the app still has it, else none', () => {
    expect(homeInForce({ ...c0, homeChat: 'cht-ana' })).toEqual({ chatId: 'cht-ana', auto: false });
    expect(homeInForce({ ...c0, homeChat: 'cht-gone' })).toBeNull();
  });
  it('a stale home_chat from the agent: no home, the Chats hint and Setup\'s home step (never done with the gone chat)', () => {
    const c = channelOf(raw({ settings: { home_chat: 'cht-gone' }, effective: { home_chat: { value: 'cht-gone', source: 'channel' }, wake_replies: { value: true, source: 'default' }, notes: [{ code: 'home_chat_missing', field: 'home_chat', reason: 'wake_replies' }] }, home: undefined }));
    expect(c.homeChat).toBe('cht-gone');
    expect(homeInForce(c)).toBeNull();
    expect(setupSteps(c).find((x) => x.id === 'home')).toMatchObject({ state: 'now', segment: 'limited' });
    expect(waitingOf(c).map((w) => w.kind)).toEqual(['home']);
  });
});

describe('real agent shapes', () => {
  it('the owner\'s direct message as the automatic home: the home, done, nothing waits', () => {
    const c = channelOf(REAL.ownerDm);
    expect(c.home).toEqual({ chatId: 'chat_1d04557a81ffb5f9', platformChat: '4242', kind: 'dm', source: 'owner_dm' });
    expect(c.homeChat).toBeNull();
    expect(setupSteps(c).find((x) => x.id === 'home')).toMatchObject({ state: 'done' });
    expect(waitingOf(c).map((w) => w.kind)).toEqual(['privacy']);
  });
  it('two people, no home chosen: no home, and the home wait', () => {
    const c = channelOf(REAL.missing);
    expect(c.home).toBeUndefined();
    expect(waitingOf(c).map((w) => w.kind)).toEqual(['privacy', 'home']);
  });
  it('a recorded drop (last_error, the agent\'s shape): code and time read, no home in force, the hint in Chats', () => {
    const c = channelOf({ ...REAL.missing, last_error: AGENT.lastError });
    expect(c.lastError).toEqual({ code: 'no_home_chat', at: '2026-12-02T09:00:00.123456789Z' });
    expect(homeLack(c)).toBe('missing');
  });
  it('a drop while the automatic home stands (a gates-only owner): undelivered, the home kept', () => {
    const c = channelOf(raw(AGENT.gatesOnly));
    expect(homeInForce(c)).toEqual({ chatId: 'cht-ana', auto: true });
    expect(homeLack(c)).toBe('undelivered');
    expect(setupSteps(c).find((x) => x.id === 'home')).toMatchObject({ state: 'done' });
  });
  it('the owner code with make_home, redeemed: the explicit home', () => {
    const c = channelOf(REAL.homeChat);
    expect(c.home).toEqual({ chatId: 'chat_03b96f86b0fef595', platformChat: '4242', kind: 'dm', source: 'home_chat' });
    expect(c.homeChat).toBe('chat_03b96f86b0fef595');
  });
});

describe('the owner code and the home chat', () => {
  type Seen = { body: unknown };
  const capture = (): Seen[] => {
    const seen: Seen[] = [];
    registerTargets([{ id: 'c-atlas', project_id: 'p-1', server_name: 'atlas-srv' }]);
    bootFixtureCore({ rules: [reply(ROUTES.pairCreate, (req: FixtureRequest) => { seen.push({ body: req.body }); return answers.ok({ code: 'OWNR-0002' }); })] });
    return seen;
  };

  it('the send carries make_home only when the press asks for it', async () => {
    const seen = capture();
    await channelChangeCall({ botKey: KEY, uid: 'u1', channelId: 'ch-sl', action: 'ownerCode', makeHome: true }, 'h1');
    await channelChangeCall({ botKey: KEY, uid: 'u1', channelId: 'ch-sl', action: 'ownerCode', makeHome: false }, 'h2');
    expect(seen.map((x) => x.body)).toEqual([{ owner: true, make_home: true }, { owner: true }]);
  });

  // The drawer's press: make_home while no home is in force; an existing home (set, or automatic) never moves.
  const ana = { id: 'pr-ana', platformUser: '4242', name: 'Ana', rights: ['chat', 'control', 'gates'] as const, owner: true, lang: '' };
  const base: Channel = {
    id: 'ch-x', kind: 'telegram', label: 'X', enabled: true, state: 'needs_owner', needsOwner: true, people: 0, chats: 0, homeChat: null, reason: '',
    principals: [], chatRows: [], view: { settings: {}, effective: { dm_policy: { value: 'owner', source: 'default' } } }, notes: [],
  };
  const dm = { id: 'cht-ana', platformChat: '4242', kind: 'dm' as const, title: 'Ana', state: 'approved', view: { settings: {}, effective: {} } };
  const press = async (ch: Channel): Promise<ChannelVars | undefined> => {
    const calls: ChannelVars[] = [];
    const change = {
      run: async (v: ChannelVars) => { calls.push(v); return { outcome: 'done', data: { issued: true } }; },
      outcome: 'idle', running: false, readBack: async () => true, dismiss: () => undefined, reset: () => undefined,
    } as unknown as Change<ChannelChange, ChannelVars>;
    const pause = { ...change } as unknown as Change<unknown, { paused: boolean }>;
    const bot = { key: 'c1~global~chief', uid: 'u-chief', id: 'chief', name: 'Chief' } as unknown as BotView;
    const settings = { ok: true, paused: false } as unknown as ChannelSettings;
    function Host() {
      const [list] = useState([ch]);
      return <ChatAppsTab bot={bot} channels={list} settings={settings} loading={false} change={change} pause={pause} />;
    }
    const router = createRouter({ routeTree: createRootRoute({ component: () => <Host /> }), history: createMemoryHistory({ initialEntries: ['/bots?app=ch-x'] }) });
    await act(async () => {
      render(
        <CoreQueryProvider>
          <RouterProvider router={router} />
        </CoreQueryProvider>,
      );
      await router.load();
    });
    const d = await screen.findByRole('dialog');
    await userEvent.click(within(d).getByRole('button', { name: guide['owner.get'] }));
    return calls.find((c) => c.action === 'ownerCode');
  };

  it('no home in force: the owner code makes the owner\'s direct message the home', async () => {
    expect(await press(base)).toMatchObject({ action: 'ownerCode', makeHome: true });
  }, 60_000);

  it('a home chat already set: the owner code leaves it where it is', async () => {
    expect(await press({ ...base, homeChat: 'cht-team', chats: 1, chatRows: [{ ...dm, id: 'cht-team', kind: 'group', title: 'Team', platformChat: '-1' }] })).toMatchObject({ action: 'ownerCode', makeHome: false });
  }, 60_000);

  it('an automatic home (owner_dm): the owner code leaves it where it is too', async () => {
    // The Hub's own rule, pinned on a read that names an automatic home (the agent also refuses an owner code once the app has
    // an owner: bad_request "the channel already has an owner", seen on a real agent).
    const ch: Channel = { ...base, principals: [{ ...ana, owner: false }], people: 1, chats: 1, chatRows: [dm], home: { chatId: 'cht-ana', platformChat: '4242', kind: 'dm', source: 'owner_dm' } };
    expect(await press(ch)).toMatchObject({ action: 'ownerCode', makeHome: false });
  }, 60_000);
});

// The section on its own with a recording change: what it shows and what a click hands to the held change.
function ChatsSection(p: { channel: Channel; change: Change<ChannelChange, ChannelVars>; onSettings?: () => void }) {
  const [draft, setDraft] = useState(noDraft);
  return <ChatsBody {...p} draft={draft} onDraft={setDraft} />;
}
const stub = () => {
  const calls: ChannelVars[] = [];
  const change = {
    run: async (v: ChannelVars) => { calls.push(v); return { outcome: 'done' as const }; },
    outcome: 'idle', data: undefined, code: undefined, details: undefined, idem: undefined, running: false,
    readBack: async () => true, dismiss: () => undefined, reset: () => undefined,
  } as unknown as Change<ChannelChange, ChannelVars>;
  return { calls, change };
};
const owner = { id: 'pr-ana', platformUser: '4242', name: 'Ana', rights: ['chat', 'control', 'gates'] as const, owner: true, lang: '' };
const ben = { id: 'pr-ben', platformUser: '4343', name: 'Ben', rights: ['chat'] as const, owner: false, lang: '' };
const v0 = { settings: {}, effective: {} };
const anaDm = { id: 'cht-ana', platformChat: '4242', kind: 'dm' as const, title: 'Ana', state: 'approved', view: v0 };
const team = { id: 'cht-team', platformChat: '-100', kind: 'group' as const, title: 'Team', state: 'approved', view: v0 };
const chan = (over: Partial<Channel>): Channel => ({
  id: 'ch-x', kind: 'telegram', label: 'X', enabled: true, state: 'running', needsOwner: false, people: 2, chats: 2, homeChat: null, reason: '',
  principals: [owner, ben], chatRows: [anaDm, team], view: v0, notes: [], ...over,
});
const MISSING = [{ code: 'home_chat_missing', field: 'home_chat' }];

describe('Chats: the home chat in force, and the hint while there is none', () => {
  it('the automatic home is marked as automatic; an explicit one as the home chat', async () => {
    const { change } = stub();
    const { rerender } = await mount(<ChatsSection channel={chan({ principals: [owner], chatRows: [anaDm], home: { chatId: 'cht-ana', platformChat: '4242', kind: 'dm', source: 'owner_dm' } })} change={change} />);
    const anaRow = screen.getByRole('row', { name: /Ana/ });
    expect(within(anaRow).getByText(strings['chan.chat.home'])).toBeInTheDocument();
    expect(within(anaRow).getByText(strings['chan.chat.homeAuto'])).toBeInTheDocument();
    await rerender(<ChatsSection channel={chan({ homeChat: 'cht-team', home: { chatId: 'cht-team', platformChat: '-100', kind: 'group', source: 'home_chat' } })} change={change} />);
    expect(screen.queryByText(strings['chan.chat.homeAuto'])).toBeNull();
    expect(within(screen.getByRole('row', { name: /Team/ })).getByText(strings['chan.chat.home'])).toBeInTheDocument();
  }, 60_000);

  it('home_chat_missing with several chats that may be the home: the hint as a warning, and Choose a home chat opens Settings', async () => {
    const { calls, change } = stub();
    let opened = 0;
    await mount(<ChatsSection channel={chan({ notes: MISSING })} change={change} onSettings={() => (opened += 1)} />);
    expect(screen.getByText(new RegExp(strings['chan.home.missing']))).toBeInTheDocument();
    expect(screen.getByRole('alert')).toHaveTextContent(strings['chan.home.missing']);
    await userEvent.click(screen.getByRole('button', { name: strings['chan.home.choose'] }));
    expect(opened).toBe(1);
    expect(calls).toEqual([]);
  }, 60_000);

  it('one chat that may be the home: the hint makes it the home chat (the same send as the row\'s Make home chat)', async () => {
    const { calls, change } = stub();
    await mount(<ChatsSection channel={chan({ notes: MISSING, chatRows: [anaDm, { ...team, state: 'requested' }] })} change={change} />);
    await userEvent.click(screen.getByRole('button', { name: fill(strings['chan.home.makeOne'], { chat: 'Ana' }) }));
    expect(calls).toEqual([{ action: 'homeSet', target: 'cht-ana', channelId: 'ch-x' }]);
  }, 60_000);

  it('a muted direct message is never offered as the home: the only one is unmuted first (the row\'s approve send)', async () => {
    const { calls, change } = stub();
    await mount(<ChatsSection channel={chan({ notes: MISSING, chatRows: [{ ...anaDm, state: 'muted' }, { ...team, state: 'requested' }] })} change={change} />);
    expect(screen.queryByRole('button', { name: fill(strings['chan.home.makeOne'], { chat: 'Ana' }) })).toBeNull();
    expect(screen.getByText(new RegExp(strings['chan.home.approveFirst']))).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: fill(strings['chan.home.unmute'], { chat: 'Ana' }) }));
    expect(calls).toEqual([{ action: 'chatApprove', target: 'cht-ana', channelId: 'ch-x' }]);
  }, 60_000);

  it('a muted direct message beside an approved chat: only the approved one is made the home', async () => {
    const { calls, change } = stub();
    await mount(<ChatsSection channel={chan({ notes: MISSING, chatRows: [{ ...anaDm, state: 'muted' }, team] })} change={change} />);
    await userEvent.click(screen.getByRole('button', { name: fill(strings['chan.home.makeOne'], { chat: 'Team' }) }));
    expect(calls).toEqual([{ action: 'homeSet', target: 'cht-team', channelId: 'ch-x' }]);
  }, 60_000);

  it('no chat at all: the hint says one comes when someone writes, not to approve one below', async () => {
    const { change } = stub();
    await mount(<ChatsSection channel={chan({ notes: MISSING, chatRows: [] })} change={change} />);
    expect(screen.getByText(new RegExp(strings['chan.home.noChats']))).toBeInTheDocument();
    expect(screen.queryByText(new RegExp(strings['chan.home.approveFirst']))).toBeNull();
  }, 60_000);

  it('a drop while a home is in force (the automatic one): said with that home, calm, no fix button', async () => {
    const { change } = stub();
    await mount(<ChatsSection channel={chan({ principals: [owner], chatRows: [anaDm], home: { chatId: 'cht-ana', platformChat: '4242', kind: 'dm', source: 'owner_dm' }, lastError: { code: 'no_home_chat', at: '' } })} change={change} />);
    expect(screen.getAllByRole('status').filter((x) => x.textContent?.includes(fill(strings['chan.home.undelivered'], { chat: 'Ana' })))).toHaveLength(1);
    expect(screen.queryByRole('alert')).toBeNull();
    expect(screen.queryByRole('button', { name: /home chat/ })).toBeNull();
  }, 60_000);

  it('a stale home chat the agent says is missing: the hint, and the stale chat is not marked', async () => {
    const { change } = stub();
    await mount(<ChatsSection channel={chan({ notes: MISSING, homeChat: 'cht-gone' })} change={change} />);
    expect(screen.getByText(new RegExp(strings['chan.home.missing']))).toBeInTheDocument();
    expect(screen.queryByText(strings['chan.chat.home'])).toBeNull();
  }, 60_000);

  it('no chat may be the home yet: the hint says to approve one first, with no button', async () => {
    const { change } = stub();
    await mount(<ChatsSection channel={chan({ notes: MISSING, chatRows: [{ ...team, state: 'requested' }] })} change={change} />);
    expect(screen.getByText(new RegExp(strings['chan.home.approveFirst']))).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: strings['chan.home.choose'] })).toBeNull();
  }, 60_000);

  it('a drop the agent recorded (last_error no_home_chat) is said in plain words, with the same fix', async () => {
    const { calls, change } = stub();
    await mount(<ChatsSection channel={chan({ chatRows: [anaDm], lastError: { code: 'no_home_chat', at: '2026-12-02T09:00:00Z' } })} change={change} />);
    expect(screen.getByText(new RegExp(strings['chan.home.dropped']))).toBeInTheDocument();
    // A past drop (no note now) is calm: a status, never an alert.
    expect(screen.getAllByRole('status').filter((x) => x.textContent?.includes(strings['chan.home.dropped']))).toHaveLength(1);
    expect(screen.queryByRole('alert')).toBeNull();
    await userEvent.click(screen.getByRole('button', { name: fill(strings['chan.home.makeOne'], { chat: 'Ana' }) }));
    expect(calls).toEqual([{ action: 'homeSet', target: 'cht-ana', channelId: 'ch-x' }]);
  }, 60_000);

  it('a result that was not sent (last_error result_not_sent): said with its time and where to read it and why, and no home chat is offered', async () => {
    const { change } = stub();
    const at = new Date(Date.now() - 3 * 60_000).toISOString();
    await mount(<ChatsSection channel={chan({ chatRows: [anaDm], lastError: { code: 'result_not_sent', at } })} change={change} />);
    const line = screen.getAllByRole('status').filter((x) => x.textContent?.includes(fill(strings['chan.lost.result'], { when: '3 minutes ago' })));
    expect(line).toHaveLength(1);
    expect(within(line[0]!).queryByRole('button')).toBeNull();
    expect(screen.queryByRole('button', { name: /home chat/ })).toBeNull();
    expect(screen.queryByRole('alert')).toBeNull();
  }, 60_000);

  it('a last error this page does not know: said plainly with its code and time, and no home chat is offered', async () => {
    const { change } = stub();
    const at = new Date(Date.now() - 3 * 60_000).toISOString();
    await mount(<ChatsSection channel={chan({ chatRows: [anaDm], lastError: { code: 'something_new', at } })} change={change} />);
    expect(screen.getAllByText(fill(strings['chan.lost.other'], { code: 'something_new', when: '3 minutes ago' }))).toHaveLength(1);
    expect(screen.queryByRole('button', { name: /home chat/ })).toBeNull();
  }, 60_000);

  it('an error the chats show themselves, or one without a time, adds no line', () => {
    const at = '2026-12-02T09:00:00Z';
    for (const code of ['chat_refused', 'chat_migrated', 'origin_missing', 'no_home_chat']) expect(lostSend({ lastError: { code, at } }), code).toBeNull();
    expect(lostSend({ lastError: { code: 'result_not_sent', at: '' } })).toBeNull();
    expect(lostSend({})).toBeNull();
    expect(lostSend({ lastError: { code: 'result_not_sent', at } })).toBe('result');
    expect(lostSend({ lastError: { code: 'something_new', at } })).toBe('other');
  });

  it('no hint on an agent that says nothing, with a home in force, or before the app has an owner', async () => {
    const { change } = stub();
    const { rerender } = await mount(<ChatsSection channel={chan({})} change={change} />);
    const none = () => expect(screen.queryByText(new RegExp(strings['chan.home.missing']))).toBeNull();
    none();
    await rerender(<ChatsSection channel={chan({ homeChat: 'cht-team', home: { chatId: 'cht-team', platformChat: '-100', kind: 'group', source: 'home_chat' } })} change={change} />);
    none();
    await rerender(<ChatsSection channel={chan({ notes: MISSING, principals: [ben] })} change={change} />);
    none();
  }, 60_000);
});

describe('a chat the agent would send updates to (homeCanTake)', () => {
  const eff = (e: Record<string, unknown>) => ({ settings: {}, effective: Object.fromEntries(Object.entries(e).map(([k, value]) => [k, { value, source: 'channel' }])) });
  const ch = (e: Record<string, unknown> = {}, principals: Channel['principals'] = [owner, ben]) => ({ view: eff(e), principals });
  const dm = { ...anaDm, requestedBy: 'pr-ana' };
  it('an approved direct message of a person with the chat right: yes', () => expect(homeCanTake(ch(), dm)).toBe(true));
  const no: Array<[string, ReturnType<typeof ch>, typeof dm]> = [
    ['blocked_chats lists it', ch({ blocked_chats: ['4242'] }), dm],
    ['allowed_chats lists others only', ch({ allowed_chats: ['-100'] }), dm],
    ['its person is in blocked_users', ch({ blocked_users: ['4242'] }), dm],
    ['its person lacks the chat right (gates only)', ch({}, [{ ...owner, rights: ['gates'] as const }]), dm],
    ['its person is not known', ch({}, [ben]), dm],
    ['muted', ch(), { ...dm, state: 'muted' }],
    ['asks to be approved', ch(), { ...dm, state: 'requested' }],
  ];
  for (const [why, c, chat] of no) it(`no: ${why}`, () => expect(homeCanTake(c, chat)).toBe(false));
  it('a muted direct message judged as if unmuted (the Unmute offer), still barred by blocked_chats', () => {
    expect(homeCanTake(ch(), { ...dm, state: 'muted' }, true)).toBe(true);
    expect(homeCanTake(ch({ blocked_chats: ['4242'] }), { ...dm, state: 'muted' }, true)).toBe(false);
  });
  it('without requested_by, the person whose user id the direct message is', () => {
    expect(homeCanTake(ch(), anaDm)).toBe(true);
    expect(homeCanTake(ch({}, [ben]), anaDm)).toBe(false);
  });
  it('a group by group_mode: owner_approves and open yes, allowlist only when listed, off never', () => {
    expect(homeCanTake(ch(), team)).toBe(true);
    expect(homeCanTake(ch({ group_mode: 'open' }), team)).toBe(true);
    expect(homeCanTake(ch({ group_mode: 'allowlist' }), team)).toBe(false);
    expect(homeCanTake(ch({ group_mode: 'allowlist', allowed_chats: ['-100'] }), team)).toBe(true);
    expect(homeCanTake(ch({ group_mode: 'off' }), team)).toBe(false);
    expect(homeCanTake(ch({ blocked_chats: ['-100'] }), team)).toBe(false);
  });
  it('requested_by is read from the agent\'s chats', () => {
    expect(channelOf(raw({ chats: [{ id: 'cht-ana', platform_chat: '4242', kind: 'dm', state: 'approved', title: 'Ana', requested_by: 'pr-ana' }] })).chatRows[0]?.requestedBy).toBe('pr-ana');
    expect(channelOf(raw()).chatRows[0]?.requestedBy).toBeUndefined();
  });
});

describe('Chats: the shortcut only for a chat that would take updates', () => {
  const blocked = { settings: {}, effective: { blocked_chats: { value: ['4242'], source: 'channel' } } };
  it('the sole owner\'s approved direct message in blocked_chats: no Make Ana the home chat, the access hint instead', async () => {
    const { calls, change } = stub();
    await mount(<ChatsSection channel={chan({ principals: [owner], notes: MISSING, chatRows: [{ ...anaDm, requestedBy: 'pr-ana' }], view: blocked })} change={change} />);
    expect(screen.queryByRole('button', { name: fill(strings['chan.home.makeOne'], { chat: 'Ana' }) })).toBeNull();
    expect(screen.getByText(new RegExp(strings['chan.home.noneEligible'].replace(/[.()]/g, '\\$&')))).toBeInTheDocument();
    expect(calls).toEqual([]);
  }, 60_000);
  it('a blocked direct message beside an eligible group: the group is the one offered', async () => {
    const { calls, change } = stub();
    await mount(<ChatsSection channel={chan({ notes: MISSING, chatRows: [anaDm, team], view: blocked })} change={change} />);
    await userEvent.click(screen.getByRole('button', { name: fill(strings['chan.home.makeOne'], { chat: 'Team' }) }));
    expect(calls).toEqual([{ action: 'homeSet', target: 'cht-team', channelId: 'ch-x' }]);
  }, 60_000);
});

describe('the terminal list row: the home chat on line 2', () => {
  const words = { set: strings['chan.chat.home'], auto: strings['chan.chat.homeAutoField'], label: strings['chan.chat.home'] };
  const home = (c: { id: string }) => (c.id === 'cht-ana' ? ('auto' as const) : c.id === 'cht-team' ? ('set' as const) : null);
  it('the terminal adds one list-only field; the web adds none (its mark is under the name)', () => {
    const [f, ...rest] = homeListFields(home, words);
    expect(rest).toEqual([]);
    expect(f?.meta).toMatchObject({ table: false, list: 'meta' });
    expect(webHomeListFields(home, words)).toEqual([]);
    const cell = (f as unknown as { cell: (x: { row: { original: { id: string } } }) => unknown }).cell;
    expect([cell({ row: { original: { id: 'cht-ana' } } }), cell({ row: { original: { id: 'cht-team' } } }), cell({ row: { original: { id: 'x' } } })]).toEqual([words.auto, words.set, '']);
  });
});

describe('the apps list and Setup', () => {
  it('home_chat_missing waits on the person (badge, list); a past drop alone, an automatic home and an ownerless app do not', () => {
    expect(waitingOf(chan({ notes: MISSING }))).toEqual([{ kind: 'home', section: 'chats' }]);
    expect(badgeCount([chan({ notes: MISSING })])).toBe(1);
    expect(waitingOf(chan({ lastError: { code: 'no_home_chat', at: '' } }))).toEqual([]);
    expect(waitingOf(chan({ principals: [owner], chatRows: [anaDm], home: { chatId: 'cht-ana', platformChat: '4242', kind: 'dm', source: 'owner_dm' } }))).toEqual([]);
    expect(waitingOf(chan({ notes: MISSING, principals: [] })).map((w) => w.kind)).toEqual(['owner']);
  });

  it('the home step: done with an automatic home, a standing condition while updates are not sent, else optional', () => {
    const home = (c: Channel) => setupSteps(c).find((x) => x.id === 'home');
    expect(home(chan({ home: { chatId: 'cht-ana', platformChat: '4242', kind: 'dm', source: 'owner_dm' } }))).toMatchObject({ state: 'done', segment: 'done' });
    expect(home(chan({ notes: MISSING }))).toMatchObject({ state: 'now', tone: 'warn', segment: 'limited' });
    expect(home(chan({}))).toMatchObject({ state: 'later', segment: 'optional' });
  });

  it('on the page: the list names the wait, Setup says why and names the automatic home', async () => {
    await renderPage(page, { state: 'channelHomeMissing', path: `/bots?sel=${encodeURIComponent(KEY)}&tab=apps` });
    expect((await screen.findByText(strings['flow.wait.home'])).closest('[data-app-card]')).toHaveAttribute('data-app-card', 'ch-tg');
  }, 60_000);

  it('with no home: the window says that updates go nowhere, with the button to choose where', async () => {
    await renderPage(page, { state: 'channelHomeMissing', path: `/bots?sel=${encodeURIComponent(KEY)}&tab=apps&app=ch-tg` });
    const d = await screen.findByRole('dialog');
    // Chats, where the window opens, says it over its list; every other page says it once, above.
    expect(await within(d).findByText(new RegExp(strings['chan.home.missing']))).toBeInTheDocument();
    expect(within(d).queryByRole('button', { name: guide['do.home'] })).toBeNull();
    expect(within(d).getByRole('button', { name: pages.updates })).toHaveTextContent(pages['updates.nowhere']);
    await openPlace('who');
    // The button leads to the choice itself: the agent's note in words, as a warning (only home_chat_default is calm).
    await userEvent.click(within(d).getByRole('button', { name: guide['do.home'] }));
    const note = await within(d).findByText(strings['set.note.home_chat_missing']);
    expect(note.closest('[class*="warn"]')).not.toBeNull();
  }, 60_000);

  it('the window and its Settings with the automatic home: Ana, chosen by itself, and the agent\'s note in words', async () => {
    await renderPage(page, { state: 'channelHomeAuto', path: `/bots?sel=${encodeURIComponent(KEY)}&tab=apps&app=ch-tg` });
    const d = await screen.findByRole('dialog');
    expect(await within(d).findByRole('button', { name: pages.updates })).toHaveTextContent(pages['updates.toYou']); // Ana is the owner: the person reading
    await openPlace('updates');
    const note = await within(d).findByText(strings['set.note.home_chat_default']);
    // The automatic home is how the setting works out, not a fault: the note's band is neutral.
    expect(note.closest('[class*="neutral"]')).not.toBeNull();
    expect(note.closest('[class*="warn"]')).toBeNull();
    expect(within(d).getByRole('button', { name: new RegExp(strings['set.n.home_chat']) })).toHaveTextContent('Ana');
  }, 60_000);
});

describe('the Bot log: a chat app row', () => {
  const row = (text: string, role = 'system', kind = 'channel') => logOf({ items: [{ seq: 1, role, kind, text, at: '2026-12-02T09:00:00Z' }] }).rows[0];

  // Every failure row the agent writes, word for word, and the page's words for it.
  const FAILURES: Array<[string, string, string?]> = [
    ["[channel] An update was not sent on a chat channel: it has no home chat. Choose one in the chat app's settings.", 'log.channel.noHome'],
    ['[channel] An update was not sent on a chat channel: no owner has paired with it yet. Finish pairing in the chat app to get updates there.', 'log.channel.noOwner'],
    ["[channel] An update was not sent on a chat channel: its home chat can no longer receive it. Check the chat app's home chat.", 'log.channel.homeGone'],
    ['[channel] An update was not sent on a chat channel: the chat app refused the message (for example it was too long, or its thread is gone).', 'log.channel.refused'],
    ["[channel] An update was not sent on a chat channel: it could not be delivered within the chat app's delivery_expiry_hours.", 'log.channel.expired', 'delivery_expiry_hours'],
    ["[channel] An update was not sent on a chat channel: it was queued, then wake_replies was turned off in the chat app's settings.", 'log.channel.pushOff', 'wake_replies'],
    ["[channel] An update was not sent on a chat channel: it was queued, then mirror_other_doors was turned off in the chat app's settings.", 'log.channel.pushOff', 'mirror_other_doors'],
    ["[channel] An update was not sent on a chat channel: it was queued, then push_events no longer lists it in the chat app's settings.", 'log.channel.pushOffEvents', 'push_events'],
    ["[channel] An update was not sent on a chat channel: it was queued, then its kind of update was turned off in the chat app's settings.", 'log.channel.pushOffKind'],
    ['[channel] A reply could not be sent on a chat channel: the message it answers is not known there.', 'log.channel.replyMissingOne'],
    ['[channel] Replies could not be sent on a chat channel: the messages they answer are not known there.', 'log.channel.replyMissingMany'],
  ];
  it.each(FAILURES)('a failure row reads as the chat app\'s own kind, its tag dropped, in the page\'s words: %s', (text, key, setting) => {
    for (const role of ['system', 'event']) {
      const r = row(text, role);
      expect([r?.kind, r?.text]).toEqual(['channel', text.slice('[channel] '.length)]);
      expect(r?.say).toEqual(setting ? { key, setting } : { key });
    }
  });

  it('the failure words with an ending the page does not know: still a failure, said as the agent wrote it', () => {
    const r = row('[channel] An update was not sent on a chat channel: something new happened.');
    expect([r?.kind, r?.text, r?.say]).toEqual(['channel', 'An update was not sent on a chat channel: something new happened.', undefined]);
  });

  // The audits the agent writes with the kind `channel` stay notes as written:
  // never a warning.
  const AUDITS = ['[channel] Support chat: a group asked to be approved', '[channel] Support chat: Ana paired', '[channel] Support chat: the owner approved a group', '[channel] Support chat: Ana sent a photo'];
  it.each(AUDITS)('an audit row stays a note as written: %s', (text) => {
    for (const role of ['system', 'event']) {
      const r = row(text, role);
      expect([r?.kind, r?.text, r?.say]).toEqual(['note', text, undefined]);
    }
  });

  it('an older untyped row and the failure words in a message someone sent, or the Bot wrote, stay as they are', () => {
    expect(row('[channel] An older row', 'system', '')).toMatchObject({ kind: 'note', text: '[channel] An older row' });
    const text = FAILURES[0]![0];
    expect(row(text, 'user')).toMatchObject({ kind: 'user', text });
    expect(row(text, 'bot')).toMatchObject({ kind: 'bot', text });
    expect(row(text, 'system', 'note')).toMatchObject({ kind: 'note', text });
  });

  it('on the page: failures under the chat app\'s label in the page\'s words, as warnings; a setting\'s stop calm; an audit a plain note', async () => {
    await renderPage(page, { state: 'logChannel', path: `/bots?sel=${encodeURIComponent(KEY)}` });
    const li = async (words: string) => (await screen.findByText(words)).closest('li') as HTMLElement;
    const noHome = await li(strings['log.channel.noHome']);
    expect(within(noHome).getByText(strings['log.kind.channel'])).toBeInTheDocument();
    expect(noHome.textContent).not.toContain('[channel]');
    expect(noHome.dataset.tone).toBe('warn');
    expect((await li(strings['log.channel.homeGone'])).dataset.tone).toBe('warn');
    // A setting is named by its label in Settings, never its key.
    const off = await li(fill(strings['log.channel.pushOff'], { setting: strings['set.n.wake_replies'] }));
    expect(off.textContent).not.toContain('wake_replies');
    expect(off.dataset.tone).toBeUndefined();
    expect(within(off).getByText(strings['log.kind.channel'])).toBeInTheDocument();
    const audit = await li('Ana paired');
    expect(audit.dataset.tone).toBeUndefined();
    expect(audit.textContent).not.toContain('[channel]');
    expect(within(audit).getByText('Support chat')).toBeInTheDocument();
    expect(within(audit).queryByText(strings['log.kind.channel'])).toBeNull();
  }, 60_000);
});
