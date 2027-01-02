// Vitest: the chat app settings form and the chat settings dialog: the values shown are the agent's effective ones, a change waits in
// a draft until Save and goes out as one change of only what changed, a refused value is kept with its error and never blocks another
// setting's Save, and a lost answer holds the form.
import { answers, bootFixtureCore, reply, type FixtureRequest } from '@core';
import { act, renderPage, render, screen, userEvent, waitFor, within } from '@app/testing';
import { useState } from 'react';
import { beforeAll, describe, expect, it } from 'vitest';
import { ROUTES, channelChangeCall, channelOf, registerTargets, type Change, type Channel, type ChannelChange, type ChannelSettings, type ChannelVars, type ChatRow } from './data';
import { openPart, openPlace, openSetting } from './chatApp.testing';
import { ChatsSection as ChatsBody } from './parts/ChatChats';
import { emptyDraft as noDraft } from './parts/ChatSettings';
import cardWords from './parts/apps/apps.strings.en.json';
import guide from './parts/apps/guide.strings.en.json';
import pages from './parts/apps/pages.strings.en.json';
import openWords from './parts/ChatOpen.strings.en.json';
import calmWords from './parts/ChatSettings.strings.en.json';
import { AllAppsSettings, ChangeFailed, ChannelSettingsSection, draftDirty, emptyDraft, refusalDetail, useSettingsSave } from './parts/ChatSettings';
import page from './page';
import { mount } from './routed';
import strings from './strings.en.json';
// A string that names chat apps reads with the names in place (the kit's ChatNames draws each with its mark, rule 19).
const named = (s: string, app = '') => s.replace('{{app}}', app).replace('{{telegram}}', 'Telegram').replace('{{slack}}', 'Slack').replace('{{discord}}', 'Discord');
// The element whose whole text is `text` (a sentence split around the app marks), not one of its ancestors.
const whole = (text: string) => (_: string, el: Element | null) => !!el && el.textContent === text && ![...el.children].some((c) => c.textContent === text);
const markOf = (el: Element, app: string) => el.querySelector(`[data-chat-app="${app}"] svg`);

// The drawer keeps a chat's settings draft; here a small host does.
function ChatsSection(p: { channel: Channel; change: Change<ChannelChange, ChannelVars> }) {
  const [draft, setDraft] = useState(noDraft);
  return <ChatsBody {...p} draft={draft} onDraft={setDraft} />;
}

beforeAll(async () => {
  await import('./view');
}, 30000);

// One body row of the Chats table (the header row is left out).
const tableRow = (n: number): HTMLElement => within(screen.getByRole('table')).getAllByRole('row')[n + 1] as HTMLElement;

const KEY = 'c-atlas~a1b2c3d4e5f60718293a4b5c~chief';
const open = async (state: string | undefined, app = 'ch-tg') => {
  await renderPage(page, { state, path: `/bots?sel=${encodeURIComponent(KEY)}&tab=apps&app=${app}` });
  await openPart('settings');
};

const eff = (e: Record<string, [unknown, string]>) => Object.fromEntries(Object.entries(e).map(([k, [value, source]]) => [k, { value, source }]));
const channel: Channel = {
  id: 'ch-x', kind: 'telegram', label: 'X', enabled: true, state: 'running', needsOwner: false, people: 0, chats: 2, homeChat: null, reason: '', principals: [],
  chatRows: [
    { id: 'd1', platformChat: '1', kind: 'dm', title: 'Ana', state: 'approved', view: { settings: {}, effective: eff({ mention_only: [true, 'default'], reply_style: ['thread', 'default'], format: ['rich', 'default'], rate_user_per_min: [10, 'default'], rate_user_per_hour: [20, 'default'], rate_user_per_day: [100, 'default'], rate_chat_per_min: [20, 'default'] }) } },
    { id: 'g1', platformChat: '-1', kind: 'group', title: 'Team', state: 'approved', view: { settings: { format: 'plain' }, effective: eff({ mention_only: [true, 'default'], reply_style: ['thread', 'default'], format: ['plain', 'chat'], rate_user_per_min: [10, 'default'], rate_user_per_hour: [20, 'default'], rate_user_per_day: [100, 'default'], rate_chat_per_min: [20, 'default'] }) } },
  ],
  view: {
    settings: { gate_deciders: 'named' },
    effective: eff({
      dm_policy: ['owner', 'default'], group_mode: ['owner_approves', 'default'], gate_deciders: ['named', 'channel'], push_events: [['report'], 'default'], home_chat: [null, 'default'],
      mention_only: [true, 'default'], part_chars: [4096, 'default'], max_parts: [8, 'default'], hide_secrets: [true, 'default'], channel_lease: [true, 'default'], blocked_users: [[], 'default'],
    }),
  },
  notes: [{ code: 'telegram_privacy_on', field: 'mention_only' }],
};

const stub = () => {
  const calls: ChannelVars[] = [];
  const change = {
    run: async (v: ChannelVars) => { calls.push(v); return { outcome: 'done' as const }; },
    outcome: 'idle', data: undefined, code: undefined, details: undefined, idem: undefined, running: false,
    readBack: async () => true, dismiss: () => undefined, reset: () => undefined,
  } as unknown as Change<ChannelChange, ChannelVars>;
  return { calls, change };
};

// The drawer draws Save and Discard in its foot; here a small host draws the same parts under the form.
function Section({ ch, change }: { ch: Channel; change: Change<ChannelChange, ChannelVars> }) {
  const [draft, setDraft] = useState(emptyDraft);
  const foot = useSettingsSave({ channel: ch, change, draft, onDraft: setDraft, active: true });
  return (
    <>
      <ChannelSettingsSection channel={ch} change={change} draft={draft} onDraft={foot.onDraft} />
      <footer>
        {foot.reason}
        {foot.outcome}
        {foot.secondary}
        {foot.primary}
      </footer>
    </>
  );
}
const save = () => screen.getByRole('button', { name: strings['set.save'] });
const querySave = () => screen.queryByRole('button', { name: strings['set.save'] });
/** A setting is one closed row that says its name and its value; the main ones stand first. */
const closedRow = (label: string) => screen.getAllByRole('button').find((b) => b.hasAttribute('aria-expanded') && b.querySelector(':scope > span')?.textContent === label) as HTMLElement;
const rowNamed = (n: string) => closedRow(strings[`set.n.${n}` as keyof typeof strings]);
/** The part of an opened row that holds its control. */
const bodyOf = (n: string) => document.getElementById(rowNamed(n).getAttribute('aria-controls') ?? '') as HTMLElement;
const openRow = async (n: string) => { if (rowNamed(n).getAttribute('aria-expanded') !== 'true') await userEvent.click(rowNamed(n)); };
const openPushEvents = async () => openRow('push_events');
const openChatSettings = async (row: HTMLElement) => {
  await userEvent.click(within(row).getByRole('button', { name: 'Row actions' }));
  await userEvent.click(await screen.findByRole('menuitem', { name: new RegExp(`^${strings['set.chat.open']}`) }));
};
/** Settings for all chat apps is an item of the Apps head menu. */
const openAllApps = async () => {
  const head = (await screen.findByRole('heading', { name: strings['chan.title'] })).closest('header') as HTMLElement;
  await userEvent.click(within(head).getByRole('button', { name: cardWords.menuAll }));
  await userEvent.click(await screen.findByRole('menuitem', { name: new RegExp(`^${strings['set.bot.open']}`) }));
};
/** Support chat's card opens its window; openPart goes on from wherever it opened. */
const manageSupport = async () => { await userEvent.click(await screen.findByRole('button', { name: /: Support chat$/ })); };
/** A new chat app up to its token. */
const toToken = async () => {
  await userEvent.click(await screen.findByRole('button', { name: /^Telegram/ }));
  await userEvent.click(await screen.findByRole('button', { name: guide['telegram.make.next'] }));
};
/** A group of All settings is a closed row too; in it, one setting. */
const groupNamed = (g: string) => closedRow(strings[`set.g.${g}` as keyof typeof strings]);
const openGroup = async (g: string) => { await waitFor(() => expect(groupNamed(g)).toBeDefined()); await userEvent.click(groupNamed(g)); };
const openAll = async (n = 'max_parts', g = 'Format') => { await openGroup(g); await openRow(n); };

type Seen = { method: string; path: string; body: unknown };
function capture(route: (typeof ROUTES)[keyof typeof ROUTES]): Seen[] {
  const seen: Seen[] = [];
  registerTargets([{ id: 'c-atlas', project_id: 'p-1', server_name: 'atlas-srv' }]);
  bootFixtureCore({ rules: [reply(route, (req: FixtureRequest) => { seen.push({ method: req.method, path: req.path, body: req.body }); return answers.ok({ ok: true }); })] });
  return seen;
}

describe('the live sends', () => {
  it('a settings change is one PATCH of the app with home_chat at the top level', async () => {
    const seen = capture(ROUTES.chanPatch);
    await channelChangeCall({ botKey: KEY, channelId: 'ch-tg', action: 'settings', settings: { dm_policy: 'open', home_chat: 'cht-ana', format: null } }, 'k1');
    expect(seen).toHaveLength(1);
    expect(seen[0]?.method).toBe('PATCH');
    expect(seen[0]?.path).toMatch(/\/channels\/ch-tg$/);
    expect(seen[0]?.body).toEqual({ home_chat: 'cht-ana', settings: { dm_policy: 'open', format: null } });
  });

  it('a chat settings change is one PATCH of the chat, and nothing is sent without a chat or a setting', async () => {
    const seen = capture(ROUTES.chatPatch);
    await channelChangeCall({ botKey: KEY, channelId: 'ch-tg', action: 'chatSettings', settings: { mention_only: false } }, 'k2');
    await channelChangeCall({ botKey: KEY, channelId: 'ch-tg', action: 'chatSettings', target: 'cht-ana', settings: { dm_policy: 'open' } }, 'k3');
    expect(seen).toHaveLength(0);
    await channelChangeCall({ botKey: KEY, channelId: 'ch-tg', action: 'chatSettings', target: 'cht-ana', settings: { mention_only: false } }, 'k4');
    expect(seen).toHaveLength(1);
    expect(seen[0]?.path).toContain('/channels/ch-tg/chats/cht-ana');
    expect(seen[0]?.body).toEqual({ settings: { mention_only: false } });
  });
});

describe('the Bot-wide settings', () => {
  const botView: ChannelSettings = {
    ok: true, paused: false, maxChannels: 4, rateBotPerDay: 200,
    view: { settings: { max_channels: 4 }, effective: eff({ lang: ['en', 'default'], max_channels: [4, 'bot'], rate_bot_per_day: [200, 'default'], hide_secrets: [true, 'default'] }) },
  };
  it('is one PATCH of the Bot with its settings at the top level, and pause stays its own action', async () => {
    const seen = capture(ROUTES.chanSettingsPatch);
    await channelChangeCall({ botKey: KEY, channelId: '', action: 'botSettings', settings: { lang: 'de', max_channels: 3, channels_paused: true } }, 'k1');
    expect(seen).toHaveLength(1);
    expect(seen[0]?.method).toBe('PATCH');
    expect(seen[0]?.path).toMatch(/\/channel-settings$/);
    expect(seen[0]?.body).toEqual({ lang: 'de', max_channels: 3 });
    await channelChangeCall({ botKey: KEY, channelId: '', action: 'botSettings', settings: { channels_paused: true } }, 'k2');
    expect(seen).toHaveLength(1);
  });

  it('opens from its button with the values in force, read-only rows marked, and saves one change', async () => {
    const { calls, change } = stub();
    render(<AllAppsSettings settings={botView} change={change} />);
    await userEvent.click(screen.getByRole('button', { name: strings['set.bot.open'] }));
    const dlg = within(await screen.findByRole('dialog', { name: strings['set.bot.title'] }));
    await openGroup('Advanced');
    await openRow('hide_secrets');
    expect(within(bodyOf('hide_secrets')).getByText(strings['set.readOnlyCli'])).toBeInTheDocument();
    expect(rowNamed('max_channels')).toHaveTextContent(/4$/);
    await openRow('max_channels');
    expect(dlg.getByRole('textbox', { name: new RegExp(strings['set.n.max_channels']) })).toHaveValue('4');
    expect(dlg.queryByText(strings['set.n.dm_policy'])).toBeNull();
    const primary = dlg.getByRole('button', { name: strings['set.save'] });
    expect(primary).toBeDisabled();
    const field = dlg.getByRole('textbox', { name: new RegExp(strings['set.n.max_channels']) });
    await userEvent.clear(field);
    await userEvent.type(field, '6');
    await userEvent.click(primary);
    await waitFor(() => expect(calls).toHaveLength(1));
    expect(calls[0]).toEqual({ channelId: '', action: 'botSettings', settings: { max_channels: 6 } });
  });
});

describe('what the form shows', () => {
  it('the main controls show the values in force, in words', async () => {
    const { change } = stub();
    render(<Section ch={channel} change={change} />);
    expect(rowNamed('dm_policy')).toHaveTextContent(strings['set.v.dm_policy.owner']);
    expect(rowNamed('gate_deciders')).toHaveTextContent(strings['set.v.gate_deciders.named']);
    await openPushEvents();
    expect(screen.getByRole('checkbox', { name: strings['set.v.push_events.report'] })).toBeChecked();
    expect(screen.getByRole('checkbox', { name: strings['set.v.push_events.gate'] })).not.toBeChecked();
  });

  it('offers the default only for a value set here, which says where it comes from', async () => {
    const { change } = stub();
    render(<Section ch={channel} change={change} />);
    await openRow('gate_deciders');
    expect(within(bodyOf('gate_deciders')).getByRole('button', { name: strings['set.reset'] })).toBeInTheDocument();
    await openRow('dm_policy');
    expect(within(bodyOf('dm_policy')).queryByRole('button', { name: strings['set.reset'] })).toBeNull();
    // One row is open at a time.
    expect(rowNamed('gate_deciders')).toHaveAttribute('aria-expanded', 'false');
  });

  it('direct messages open to anyone: the row says what a stranger can do, as soon as it is picked and while it is in force', async () => {
    const { calls, change } = stub();
    const { unmount } = render(<Section ch={channel} change={change} />);
    const pick = async (value: 'owner' | 'allowlist' | 'pairing' | 'open') => {
      await openRow('dm_policy');
      await userEvent.click(within(bodyOf('dm_policy')).getByRole('button', { name: new RegExp(strings['set.n.dm_policy']) }));
      await userEvent.click(await screen.findByRole('option', { name: strings[`set.v.dm_policy.${value}`] }));
    };
    expect(screen.queryByText(openWords.warn)).toBeNull();
    for (const other of ['allowlist', 'pairing'] as const) {
      await pick(other);
      expect(screen.queryByText(openWords.warn)).toBeNull();
    }
    await pick('open');
    expect(screen.getAllByText(openWords.warn)).toHaveLength(1);
    // It stands under the row, so closing the row does not hide it.
    await userEvent.click(rowNamed('dm_policy'));
    expect(rowNamed('dm_policy')).toHaveAttribute('aria-expanded', 'false');
    expect(screen.getAllByText(openWords.warn)).toHaveLength(1);
    expect(calls).toHaveLength(0);
    await pick('owner');
    expect(screen.queryByText(openWords.warn)).toBeNull();
    unmount();

    const inForce: Channel = { ...channel, view: { ...channel.view, effective: { ...channel.view.effective, dm_policy: { value: 'open', source: 'channel' } } } };
    render(<Section ch={inForce} change={change} />);
    expect(rowNamed('dm_policy')).toHaveAttribute('aria-expanded', 'false');
    expect(screen.getByText(openWords.warn)).toBeInTheDocument();
  });

  it('any group chat: the row says it too, and with direct messages open as well it stands there once', async () => {
    const { change } = stub();
    const pick = async (name: 'dm_policy' | 'group_mode', option: string) => {
      await openRow(name);
      await userEvent.click(within(bodyOf(name)).getByRole('button', { name: new RegExp(strings[`set.n.${name}`]) }));
      await userEvent.click(await screen.findByRole('option', { name: option }));
    };
    render(<Section ch={channel} change={change} />);
    await pick('group_mode', strings['set.v.group_mode.allowlist']);
    expect(screen.queryByText(openWords.warn)).toBeNull();
    await pick('group_mode', strings['set.v.group_mode.open']);
    expect(screen.getAllByText(openWords.warn)).toHaveLength(1);
    await pick('dm_policy', strings['set.v.dm_policy.open']);
    expect(screen.getAllByText(openWords.warn)).toHaveLength(1);
    // It moved up, to the first of the two rows.
    expect(screen.getByText(openWords.warn).compareDocumentPosition(rowNamed('group_mode')) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });

  it('All settings lists the rest by group, with read-only rows marked and the agent notes beside their setting', async () => {
    const { change } = stub();
    render(<Section ch={channel} change={change} />);
    await openAll();
    expect(screen.getByRole('group', { name: strings['set.g.Format'] })).toBeInTheDocument();
    await openAll('hide_secrets', 'Advanced');
    expect(within(bodyOf('hide_secrets')).getByText(strings['set.readOnlyCli'])).toBeInTheDocument();
    expect(within(bodyOf('hide_secrets')).queryByRole('switch')).toBeNull();
    // A closed group with a warning in it says to look.
    expect(groupNamed('Access')).toHaveTextContent(calmWords.look);
    await openGroup('Access');
    // The note stands under the closed row, the app it names carries its mark, and @BotFather is a link to its chat.
    const access = screen.getByRole('group', { name: strings['set.g.Access'] });
    expect(rowNamed('mention_only')).toHaveAttribute('aria-expanded', 'false');
    expect(access.textContent).toContain(named(strings['set.note.telegram_privacy_on']));
    expect(markOf(access, 'telegram')).not.toBeNull();
    expect(within(access).getByRole('link', { name: '@BotFather' })).toHaveAttribute('href', 'https://t.me/BotFather');
    await openRow('mention_only');
    expect(within(bodyOf('mention_only')).getByRole('switch', { name: strings['set.n.mention_only'] })).toBeInTheDocument();
  });

  it('a Telegram-only row is absent on Slack', async () => {
    const { change } = stub();
    render(<Section ch={{ ...channel, kind: 'slack' }} change={change} />);
    await openAll();
    expect(screen.queryByText(strings['set.n.parse_mode'])).toBeNull();
    await openGroup('Limits');
    expect(screen.getByText(strings['set.n.connection_opens_per_hour'])).toBeInTheDocument();
  });

  it('showing answers while they are written: a switch that says where it applies, and no row on an older agent', async () => {
    const { change, calls } = stub();
    const older = render(<Section ch={channel} change={change} />);
    await openGroup('Format');
    expect(screen.queryByText(strings['set.n.stream_answers'])).toBeNull();
    older.unmount();
    const ch = { ...channel, view: { ...channel.view, effective: { ...channel.view.effective, stream_answers: { value: true, source: 'default' } } } };
    render(<Section ch={ch} change={change} />);
    await openAll('stream_answers');
    const row = within(bodyOf('stream_answers'));
    const on = row.getByRole('switch', { name: strings['set.n.stream_answers'] });
    expect(on).toBeChecked();
    expect(row.getByText(strings['set.h.stream_answers'])).toBeInTheDocument();
    await userEvent.click(on);
    await userEvent.click(save());
    await waitFor(() => expect(calls).toHaveLength(1));
    expect(calls[0]?.settings).toEqual({ stream_answers: false });
  });

  it('an older agent takes over while the switch waits for Save: its change goes with its row, the others are saved', async () => {
    const { change, calls } = stub();
    const ch = { ...channel, view: { ...channel.view, effective: { ...channel.view.effective, stream_answers: { value: true, source: 'default' } } } };
    const { rerender } = render(<Section ch={ch} change={change} />);
    await openAll('stream_answers');
    await userEvent.click(within(bodyOf('stream_answers')).getByRole('switch', { name: strings['set.n.stream_answers'] }));
    expect(save()).toBeEnabled();
    rerender(<Section ch={channel} change={change} />);
    await waitFor(() => expect(querySave()).toBeNull());
    await openPushEvents();
    await userEvent.click(screen.getByRole('checkbox', { name: strings['set.v.push_events.gate'] }));
    await userEvent.click(save());
    await waitFor(() => expect(calls).toHaveLength(1));
    expect(Object.keys(calls[0]?.settings ?? {})).toEqual(['push_events']);
  });
});

describe('what Save sends', () => {
  it('nothing until something changed, then only what changed', async () => {
    const { calls, change } = stub();
    render(<Section ch={channel} change={change} />);
    expect(querySave()).toBeNull();
    await openPushEvents();
    await userEvent.click(screen.getByRole('checkbox', { name: strings['set.v.push_events.gate'] }));
    expect(save()).toBeEnabled();
    await userEvent.click(save());
    await waitFor(() => expect(calls).toHaveLength(1));
    expect(calls[0]).toEqual({ channelId: 'ch-x', action: 'settings', settings: { push_events: ['gate', 'report'].sort((a, b) => ['report', 'gate'].indexOf(a) - ['report', 'gate'].indexOf(b)) } });
  });

  it('changing a value back to what it was is no change', async () => {
    const { change } = stub();
    render(<Section ch={channel} change={change} />);
    await openPushEvents();
    const gate = screen.getByRole('checkbox', { name: strings['set.v.push_events.gate'] });
    await userEvent.click(gate);
    expect(save()).toBeEnabled();
    await userEvent.click(gate);
    expect(querySave()).toBeNull();
  });

  it('Discard drops the draft', async () => {
    const { calls, change } = stub();
    render(<Section ch={channel} change={change} />);
    await openPushEvents();
    await userEvent.click(screen.getByRole('checkbox', { name: strings['set.v.push_events.gate'] }));
    await userEvent.click(screen.getByRole('button', { name: strings['set.discard'] }));
    expect(querySave()).toBeNull();
    expect(screen.getByRole('checkbox', { name: strings['set.v.push_events.gate'] })).not.toBeChecked();
    expect(calls).toHaveLength(0);
  });

  it('use the default is sent as null and says so before it is saved', async () => {
    const { calls, change } = stub();
    render(<Section ch={channel} change={change} />);
    await openRow('gate_deciders');
    await userEvent.click(within(bodyOf('gate_deciders')).getByRole('button', { name: strings['set.reset'] }));
    expect(within(bodyOf('gate_deciders')).getByText(strings['set.willDefault'])).toBeInTheDocument();
    expect(within(bodyOf('gate_deciders')).queryByRole('button', { name: strings['set.reset'] })).toBeNull();
    await userEvent.click(save());
    await waitFor(() => expect(calls).toHaveLength(1));
    expect(calls[0]?.settings).toEqual({ gate_deciders: null });
  });

  it('a number outside its range blocks Save and says the range; a valid one is sent as a number', async () => {
    const { calls, change } = stub();
    render(<Section ch={channel} change={change} />);
    await openAll();
    const field = screen.getByRole('textbox', { name: new RegExp(strings['set.n.max_parts']) });
    await userEvent.clear(field);
    await userEvent.type(field, '99');
    await userEvent.tab();
    expect(save()).toBeDisabled();
    expect(await screen.findByText('Out of range: 1 to 20')).toBeInTheDocument();
    await userEvent.clear(field);
    await userEvent.type(field, '5');
    expect(save()).toBeEnabled();
    await userEvent.click(save());
    await waitFor(() => expect(calls).toHaveLength(1));
    expect(calls[0]?.settings).toEqual({ max_parts: 5 });
  });

  it('a refused value does not block another setting: Save sends the valid change and leaves the refused text and its error', async () => {
    const { calls, change } = stub();
    render(<Section ch={channel} change={change} />);
    await openPushEvents();
    await userEvent.click(screen.getByRole('checkbox', { name: strings['set.v.push_events.gate'] }));
    await openAll();
    const field = screen.getByRole('textbox', { name: new RegExp(strings['set.n.max_parts']) });
    await userEvent.clear(field);
    await userEvent.type(field, '99');
    await userEvent.tab();
    expect(save()).toBeEnabled();
    expect(screen.getByText(strings['set.skipsBad'])).toBeInTheDocument();
    await userEvent.click(save());
    await waitFor(() => expect(calls).toHaveLength(1));
    expect(Object.keys(calls[0]?.settings ?? {})).toEqual(['push_events']);
    // the refused field keeps what was typed and still says why; there is nothing more to save
    expect(screen.getByRole('textbox', { name: new RegExp(strings['set.n.max_parts']) })).toHaveValue('99');
    expect(screen.getByText('Out of range: 1 to 20')).toBeInTheDocument();
    expect(save()).toBeDisabled();
  });

  it('a refused value alone can be discarded', async () => {
    const { calls, change } = stub();
    render(<Section ch={channel} change={change} />);
    await openAll();
    const field = screen.getByRole('textbox', { name: new RegExp(strings['set.n.max_parts']) });
    await userEvent.clear(field);
    await userEvent.type(field, '99');
    expect(save()).toBeDisabled();
    const discard = screen.getByRole('button', { name: strings['set.discard'] });
    expect(discard).toBeEnabled();
    await userEvent.click(discard);
    expect(screen.getByRole('textbox', { name: new RegExp(strings['set.n.max_parts']) })).toHaveValue('8');
    expect(screen.queryByText('Out of range: 1 to 20')).toBeNull();
    expect(calls).toHaveLength(0);
  });

  it('a refused value and its error outlive the form: leaving the section and coming back shows both', async () => {
    const { change } = stub();
    function Host() {
      const [draft, setDraft] = useState(emptyDraft);
      const [shown, setShown] = useState(true);
      return (
        <>
          <button type="button" onClick={() => setShown((x) => !x)}>
            toggle
          </button>
          {shown && <ChannelSettingsSection channel={channel} change={change} draft={draft} onDraft={setDraft} />}
        </>
      );
    }
    render(<Host />);
    await openAll();
    const field = screen.getByRole('textbox', { name: new RegExp(strings['set.n.max_parts']) });
    await userEvent.clear(field);
    await userEvent.type(field, '99');
    await userEvent.tab();
    await userEvent.click(screen.getByRole('button', { name: 'toggle' }));
    await userEvent.click(screen.getByRole('button', { name: 'toggle' }));
    await openAll();
    expect(screen.getByRole('textbox', { name: new RegExp(strings['set.n.max_parts']) })).toHaveValue('99');
    expect(screen.getByText('Out of range: 1 to 20')).toBeInTheDocument();
  });

  it('the home chat is chosen among direct messages and approved groups and sent beside the other changes', async () => {
    const { calls, change } = stub();
    render(<Section ch={channel} change={change} />);
    await openRow('home_chat');
    await userEvent.click(within(bodyOf('home_chat')).getByRole('button', { name: new RegExp(strings['set.n.home_chat']) }));
    await userEvent.click(await screen.findByRole('option', { name: 'Team' }));
    await openPushEvents();
    await userEvent.click(screen.getByRole('checkbox', { name: strings['set.v.push_events.gate'] }));
    await userEvent.click(save());
    await waitFor(() => expect(calls).toHaveLength(1));
    expect(calls[0]?.settings).toMatchObject({ home_chat: 'g1' });
    expect(Object.keys(calls[0]?.settings ?? {}).sort()).toEqual(['home_chat', 'push_events']);
  });

  it('after a saved change the draft is empty and the form says Saved, announced, with the focus kept on Save (off)', async () => {
    const { change } = stub();
    render(<Section ch={channel} change={change} />);
    await openPushEvents();
    await userEvent.click(screen.getByRole('checkbox', { name: strings['set.v.push_events.gate'] }));
    await userEvent.click(save());
    // "Saved." is a status (read out), not a plain footer line.
    expect(await screen.findByRole('status')).toHaveTextContent(strings['set.saved']);
    // Save is still there, holding the focus the press gave it, and off with the reason.
    expect(save()).toHaveFocus();
    expect(save()).toHaveAttribute('aria-disabled', 'true');
    expect(screen.queryByRole('button', { name: strings['set.discard'] })).toBeNull();
    // A new edit turns it back on, and "Saved." goes.
    await userEvent.click(screen.getByRole('checkbox', { name: strings['set.v.push_events.gate'] }));
    expect(save()).toBeEnabled();
    expect(screen.queryByText(strings['set.saved'])).toBeNull();
  });
});

describe('the chat settings dialog', () => {
  const chatRow = (id: string) => channel.chatRows.find((c: ChatRow) => c.id === id) as ChatRow;
  it('shows the chat scope rows with where each value comes from, and sends one change for the chat', async () => {
    const { calls, change } = stub();
    await mount(<ChatsSection channel={channel} change={change} />);
    const rows = within(screen.getByRole('table')).getAllByRole('row').slice(1);
    await openChatSettings(rows[1] as HTMLElement);
    const dlg = within(await screen.findByRole('dialog', { name: /Settings for Team/ }));
    expect(dlg.getAllByText(strings['set.n.format'])[0]).toBeInTheDocument();
    expect(dlg.queryByText(strings['set.n.dm_policy'])).toBeNull();
    expect(dlg.getByText(strings['set.from.chat'])).toBeInTheDocument();
    const primary = dlg.getByRole('button', { name: strings['set.save'] });
    expect(primary).toBeDisabled();
    await userEvent.click(dlg.getByRole('switch', { name: strings['set.n.mention_only'] }));
    await userEvent.click(primary);
    await waitFor(() => expect(calls).toHaveLength(1));
    expect(calls[0]).toEqual({ channelId: 'ch-x', action: 'chatSettings', target: chatRow('g1').id, settings: { mention_only: false } });
  });
});

describe('on the page', () => {
  it('approvals by people with the right: the page leads to where the right is given', async () => {
    await open(undefined);
    const d = within(await openPlace('approvals'));
    await userEvent.click(d.getByRole('button', { name: pages.deciders }));
    expect(await screen.findByRole('table', { name: strings['chan.people.list'].replace('{{name}}', 'Support chat') })).toBeInTheDocument();
  }, 60_000);

  it('the switch and the pencil stand in the head, and renaming is a change of its own', async () => {
    await open(undefined);
    const d = within(await screen.findByRole('dialog'));
    expect(d.getByRole('switch', { name: pages.on.replace('{{name}}', 'Support chat') })).toBeChecked();
    await userEvent.click(d.getByRole('button', { name: pages.rename }));
    const ask = within(await screen.findByRole('dialog', { name: pages['rename.title'] }));
    const name = ask.getByRole('textbox', { name: strings['chan.name.label'] });
    expect(name).toHaveValue('Support chat');
    expect(name).toHaveAccessibleDescription(strings['chan.name.help']);
    expect(ask.getByRole('button', { name: strings['chan.name.save'] })).toBeDisabled();
    await userEvent.type(name, ' two');
    await userEvent.click(ask.getByRole('button', { name: strings['chan.name.save'] }));
    await waitFor(() => expect(screen.queryByRole('dialog', { name: pages['rename.title'] })).toBeNull());
    // Nothing of it waits for the window's Save.
    expect(querySave()).toBeNull();
  }, 60_000);

  it('Save and Discard appear in the drawer foot on edit', async () => {
    await open(undefined);
    // Clean form hides the save footer; an edit reveals Discard, Save and the unsaved status line in the drawer foot.
    expect(querySave()).toBeNull();
    await openSetting('push_events');
    await userEvent.click(screen.getByRole('checkbox', { name: strings['set.v.push_events.gate'] }));
    const foot = screen.getByRole('button', { name: strings['set.save'] }).closest('footer') as HTMLElement;
    expect(foot).not.toBeNull();
    expect(within(foot).getByRole('button', { name: strings['set.discard'] })).toBeEnabled();
    expect(within(foot).getAllByRole('button')).toHaveLength(2);
    expect(within(foot).getByText(strings['set.unsaved'])).toBeInTheDocument();
  }, 60_000);

  it('a change waits while another page is open, the menu says where, and one Save sends them all; a list of people or chats has no Save', async () => {
    await open(undefined);
    await openSetting('push_events');
    await userEvent.click(screen.getByRole('checkbox', { name: strings['set.v.push_events.gate'] }));
    await openPlace('answers');
    expect(save()).toBeEnabled();
    expect(within(screen.getByRole('dialog')).getByRole('button', { name: pages.updates })).toHaveTextContent(strings['chan.edited']);
    await openPart('chats');
    await waitFor(() => expect(screen.queryByRole('button', { name: strings['set.save'] })).toBeNull());
  }, 60_000);

  it('a lost answer holds the form and says the change may have gone through', async () => {
    await open('channelChangePending');
    await openSetting('push_events');
    await userEvent.click(await screen.findByRole('checkbox', { name: strings['set.v.push_events.gate'] }));
    await userEvent.click(screen.getByRole('button', { name: strings['set.save'] }));
    expect(await screen.findAllByText(strings['chan.maybe'])).not.toHaveLength(0);
    await waitFor(() => {
      expect(screen.getByRole('button', { name: strings['set.save'] })).toBeDisabled();
      expect(screen.getByRole('checkbox', { name: strings['set.v.push_events.gate'] })).toBeDisabled();
    });
  }, 60_000);
});

describe('a chat as the agent reports it', () => {
  // The agent lists a chat with only what the chat itself sets; what applies comes from the app's effective values.
  const wire = {
    id: 'ch-w', kind: 'telegram', label: 'W', state: 'connected',
    effective: { mention_only: { value: true, source: 'default' }, reply_style: { value: 'thread', source: 'default' }, format: { value: 'rich', source: 'channel' } },
    chats: [{ id: 'g9', platform_chat: '-9', kind: 'group', state: 'approved', title: 'Nine', settings: { mention_only: false } }],
  };
  it('shows the app value with the chat override on top, marked as set for the chat', () => {
    const chat = channelOf(wire).chatRows[0] as ChatRow;
    expect(chat.view.settings).toEqual({ mention_only: false });
    expect(chat.view.effective.mention_only).toEqual({ value: false, source: 'chat' });
    expect(chat.view.effective.reply_style).toEqual({ value: 'thread', source: 'default' });
    expect(chat.view.effective.format).toEqual({ value: 'rich', source: 'channel' });
  });

  it('the dialog shows the stored override, offers the default for it, and lets it be switched back', async () => {
    const { calls, change } = stub();
    const ch = channelOf(wire);
    await mount(<ChatsSection channel={ch} change={change} />);
    await openChatSettings(tableRow(0));
    const dlg = within(await screen.findByRole('dialog', { name: /Settings for Nine/ }));
    const mention = dlg.getByText(strings['set.n.mention_only']).closest('[data-sg-row]') as HTMLElement;
    expect(within(mention).getByRole('switch')).not.toBeChecked();
    expect(within(mention).getByText(strings['set.from.chat'])).toBeInTheDocument();
    expect(within(mention).getByRole('button', { name: strings['set.reset'] })).toBeInTheDocument();
    const style = dlg.getAllByText(strings['set.n.reply_style']).map((x) => x.closest('[data-sg-row]')).find(Boolean) as HTMLElement;
    expect(within(style).getByRole('button')).toHaveTextContent(strings['set.v.reply_style.thread']);
    await userEvent.click(within(mention).getByRole('switch'));
    await userEvent.click(dlg.getByRole('button', { name: strings['set.save'] }));
    await waitFor(() => expect(calls).toHaveLength(1));
    expect(calls[0]?.settings).toEqual({ mention_only: true });
  });
});

describe('what the agent refused', () => {
  it('the Bot-wide dialog says which setting and why', async () => {
    const { change } = stub();
    const failed = { ...change, outcome: 'failed', code: 'setting_invalid', details: { field: 'max_channels', reason: 'out_of_range' } } as unknown as Change<ChannelChange, ChannelVars>;
    render(<AllAppsSettings settings={{ ok: true, paused: false, maxChannels: 4, rateBotPerDay: 0, view: { settings: {}, effective: eff({ max_channels: [4, 'default'] }) } }} change={failed} />);
    await userEvent.click(screen.getByRole('button', { name: strings['set.bot.open'] }));
    expect(await screen.findByText(`${strings['set.n.max_channels']}: ${strings['set.reason.out_of_range']}`)).toBeInTheDocument();
  });

  it('the Bot-wide dialog names a chat app in the refusal with its mark, and only on a failed outcome', async () => {
    const { change } = stub();
    const settings: ChannelSettings = { ok: true, paused: false, maxChannels: 4, rateBotPerDay: 0, view: { settings: {}, effective: eff({ max_channels: [4, 'default'] }) } };
    const details = { field: 'parse_mode', reason: 'not_available' };
    const said = `${strings['set.n.parse_mode']}: ${strings['set.reason.not_available']}`;
    const { unmount } = render(<AllAppsSettings settings={settings} change={{ ...change, outcome: 'failed', code: 'setting_conflict', details } as unknown as Change<ChannelChange, ChannelVars>} />);
    await userEvent.click(screen.getByRole('button', { name: strings['set.bot.open'] }));
    const line = await screen.findByText(whole(said));
    expect(line.closest('[data-dialog-outcome]')).not.toBeNull();
    expect([...line.querySelectorAll('[data-chat-app]')].map((a) => a.getAttribute('data-chat-app'))).toEqual(['telegram']);
    expect(markOf(line, 'telegram')).not.toBeNull();
    unmount();
    // A pending outcome keeps its unknown-outcome words: the refusal line is never put on it (nor on no outcome, or no line).
    expect(refusalDetail({ kind: 'pending', code: 'setting_conflict' }, said)).toBeUndefined();
    expect(refusalDetail(undefined, said)).toBeUndefined();
    expect(refusalDetail({ kind: 'failed' }, undefined)).toBeUndefined();
  });

  it('a chat settings dialog names a chat app in the refusal with its mark too', async () => {
    function Refused() {
      const [draft, setDraft] = useState(emptyDraft);
      const [failed, setFailed] = useState(false);
      const change = {
        ...stub().change,
        outcome: failed ? 'failed' : 'idle',
        code: failed ? 'setting_conflict' : undefined,
        details: failed ? { field: 'parse_mode', reason: 'not_available' } : undefined,
        run: async () => { setFailed(true); return { outcome: 'failed' as const }; },
      } as unknown as Change<ChannelChange, ChannelVars>;
      return <ChatsBody channel={channel} change={change} draft={draft} onDraft={setDraft} />;
    }
    await mount(<Refused />);
    await openChatSettings(tableRow(1));
    const dlg = within(await screen.findByRole('dialog', { name: /Settings for Team/ }));
    const rate = dlg.getByRole('textbox', { name: new RegExp(strings['set.n.rate_user_per_min']) });
    await userEvent.clear(rate);
    await userEvent.type(rate, '11');
    await userEvent.click(dlg.getByRole('button', { name: strings['set.save'] }));
    const line = await dlg.findByText(whole(`${strings['set.n.parse_mode']}: ${strings['set.reason.not_available']}`));
    expect(line.closest('[data-dialog-outcome]')).not.toBeNull();
    expect(markOf(line, 'telegram')).not.toBeNull();
  });

  it('the drawer banner names the setting and the reason, and only says it was not made when the agent gave none', () => {
    const { change } = stub();
    const failed = (details?: Record<string, unknown>) => ({ ...change, outcome: 'failed', code: 'setting_invalid', details }) as unknown as Change<ChannelChange, ChannelVars>;
    const { rerender } = render(<ChangeFailed change={failed({ field: 'outbound_rate', reason: 'above_ceiling' })} />);
    expect(screen.getByText(`${strings['set.n.outbound_rate']}: ${strings['set.reason.above_ceiling']}`)).toBeInTheDocument();
    rerender(<ChangeFailed change={failed()} />);
    expect(screen.getByText(strings['chan.failed'])).toBeInTheDocument();
    expect(screen.queryByText(strings['set.reason.above_ceiling'], { exact: false })).toBeNull();
    rerender(<ChangeFailed change={{ ...change, outcome: 'done' } as unknown as Change<ChannelChange, ChannelVars>} />);
    expect(screen.queryByText(strings['chan.failed'])).toBeNull();
  });

  it('a reason the page has no words for shows no made-up line', async () => {
    const { change } = stub();
    const failed = { ...change, outcome: 'failed', code: 'setting_invalid', details: { field: 'max_channels', reason: 'something_new' } } as unknown as Change<ChannelChange, ChannelVars>;
    render(<AllAppsSettings settings={{ ok: true, paused: false, maxChannels: 4, rateBotPerDay: 0, view: { settings: {}, effective: eff({ max_channels: [4, 'default'] }) } }} change={failed} />);
    await userEvent.click(screen.getByRole('button', { name: strings['set.bot.open'] }));
    await screen.findByRole('dialog', { name: strings['set.bot.title'] });
    expect(screen.queryByText(/max_channels|Most chat apps:/)).toBeNull();
  });
});

describe('closing a dialog that holds changes', () => {
  const botView: ChannelSettings = { ok: true, paused: false, maxChannels: 4, rateBotPerDay: 200, view: { settings: {}, effective: eff({ max_channels: [4, 'default'] }) } };
  it('the Bot-wide dialog asks before it drops a typed change, and keeps it when told to stay', async () => {
    const { change } = stub();
    render(<AllAppsSettings settings={botView} change={change} />);
    await userEvent.click(screen.getByRole('button', { name: strings['set.bot.open'] }));
    await openAll('max_channels', 'Advanced');
    const field = await screen.findByRole('textbox', { name: new RegExp(strings['set.n.max_channels']) });
    await userEvent.clear(field);
    await userEvent.type(field, '6');
    await userEvent.keyboard('{Escape}');
    expect(await screen.findByRole('alertdialog', { name: strings['set.discardAsk.title'] })).toBeInTheDocument();
    await userEvent.keyboard('{Escape}');
    await waitFor(() => expect(screen.queryByRole('alertdialog')).toBeNull());
    expect(screen.getByRole('textbox', { name: new RegExp(strings['set.n.max_channels']) })).toHaveValue('6');
    await userEvent.keyboard('{Escape}');
    await userEvent.click(await screen.findByRole('button', { name: strings['set.discardAsk.go'] }));
    await waitFor(() => expect(screen.queryByRole('dialog', { name: strings['set.bot.title'] })).toBeNull());
  });

  it('the Bot-wide dialog closes at once when nothing was typed', async () => {
    const { change } = stub();
    render(<AllAppsSettings settings={botView} change={change} />);
    await userEvent.click(screen.getByRole('button', { name: strings['set.bot.open'] }));
    await screen.findByRole('dialog', { name: strings['set.bot.title'] });
    await userEvent.keyboard('{Escape}');
    await waitFor(() => expect(screen.queryByRole('dialog', { name: strings['set.bot.title'] })).toBeNull());
    expect(screen.queryByRole('alertdialog')).toBeNull();
  });

  it('a chat settings dialog asks too, even for a value that is still refused', async () => {
    const { change } = stub();
    await mount(<ChatsSection channel={channel} change={change} />);
    await openChatSettings(tableRow(0));
    const dlg = within(await screen.findByRole('dialog', { name: /Settings for Ana/ }));
    const field = dlg.getAllByRole('textbox')[0] as HTMLElement;
    await userEvent.type(field, '99999');
    await userEvent.keyboard('{Escape}');
    expect(await screen.findByRole('alertdialog', { name: strings['set.discardAsk.title'] })).toBeInTheDocument();
  });
});

describe('one Bot at a time', () => {
  it('a Bot-wide change typed for one Bot does not follow the person to the next Bot', async () => {
    const { router } = await renderPage(page, { state: 'channelsBoth', path: `/bots?sel=${encodeURIComponent(KEY)}&tab=apps` });
    await openAllApps();
    await openAll('max_channels', 'Advanced');
    const field = await screen.findByRole('textbox', { name: new RegExp(strings['set.n.max_channels']) });
    await userEvent.clear(field);
    await userEvent.type(field, '6');
    // Behind the modal the list is inert: go to the next Bot the way Back does, through the URL.
    // The typed change is asked about first; that navigation does not settle until it is answered, so it is not awaited.
    act(() => { void router.navigate({ href: `/bots?sel=${encodeURIComponent('c-atlas~a1b2c3d4e5f60718293a4b5c~support')}&tab=apps` }); });
    await userEvent.click(await screen.findByRole('button', { name: strings['set.discardAsk.go'] }));
    await waitFor(() => expect(screen.queryByRole('dialog', { name: strings['set.bot.title'] })).toBeNull());
  }, 60_000);
});

describe('a Bot-wide change whose answer was lost', () => {
  it('is still held, with Check again and a warned Dismiss, on the chat apps list once its dialog is closed', async () => {
    await renderPage(page, { state: 'channelChangePending', path: `/bots?sel=${encodeURIComponent(KEY)}&tab=apps` });
    await openAllApps();
    await openAll('max_channels', 'Advanced');
    const field = await screen.findByRole('textbox', { name: new RegExp(strings['set.n.max_channels']) });
    await userEvent.clear(field);
    await userEvent.type(field, '6');
    await userEvent.click(screen.getByRole('button', { name: strings['set.save'] }));
    await waitFor(() => expect(within(screen.getByRole('dialog', { name: strings['set.bot.title'] })).getByRole('button', { name: strings['set.save'] })).toBeDisabled());
    // A dialog with a lost answer is left through its Cancel, not Esc.
    await userEvent.click(within(screen.getByRole('dialog', { name: strings['set.bot.title'] })).getByRole('button', { name: 'Cancel' }));
    await userEvent.click(await screen.findByRole('button', { name: strings['set.discardAsk.go'] }));
    const banner = await screen.findByText(strings['chan.maybe']);
    expect(within(banner.closest('[data-outcome]') as HTMLElement).getByRole('button', { name: 'Check again' })).toBeInTheDocument();
    await userEvent.click(within(banner.closest('[data-outcome]') as HTMLElement).getByRole('button', { name: 'Stop tracking' }));
    expect(await screen.findByRole('alertdialog', { name: 'Stop tracking this?' })).toBeInTheDocument();
  }, 60_000);
});

describe('the drawer guards what is typed', () => {
  it('a new name typed asks before its window closes', async () => {
    await open(undefined);
    await userEvent.click(screen.getByRole('button', { name: pages.rename }));
    await userEvent.type(await screen.findByRole('textbox', { name: strings['chan.name.label'] }), ' two');
    await userEvent.keyboard('{Escape}');
    expect(await screen.findByText('Discard changes?')).toBeInTheDocument();
    expect(screen.getByRole('textbox', { name: strings['chan.name.label'] })).toHaveValue('Support chat two');
  }, 60_000);

  it('an unsaved setting asks before the drawer closes', async () => {
    await open(undefined);
    await openSetting('push_events');
    await userEvent.click(screen.getByRole('checkbox', { name: strings['set.v.push_events.gate'] }));
    await userEvent.keyboard('{Escape}');
    expect(await screen.findByText('Discard changes?')).toBeInTheDocument();
  }, 60_000);

  it('a value still refused counts as unsaved too', async () => {
    await open(undefined);
    await openSetting('max_parts');
    const field = await screen.findByRole('textbox', { name: new RegExp(strings['set.n.max_parts']) });
    await userEvent.clear(field);
    await userEvent.type(field, '99');
    await userEvent.keyboard('{Escape}');
    expect(await screen.findByText('Discard changes?')).toBeInTheDocument();
  }, 60_000);

  it('an untouched drawer closes without asking', async () => {
    await open(undefined);
    await userEvent.keyboard('{Escape}');
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
  }, 60_000);
});

describe('a chat dialog after a partial save', () => {
  function Live({ calls }: { calls: ChannelVars[] }) {
    const [ch, setCh] = useState(channel);
    const [draft, setDraft] = useState(emptyDraft);
    const { change } = stub();
    const live = {
      ...change,
      run: async (v: ChannelVars) => {
        calls.push(v);
        // The agent keeps what was sent: the chat stores it, and the refreshed list says so.
        setCh((c) => ({
          ...c,
          chatRows: c.chatRows.map((r) =>
            r.id !== v.target
              ? r
              : { ...r, view: { settings: { ...r.view.settings, ...v.settings }, effective: { ...r.view.effective, ...Object.fromEntries(Object.entries(v.settings ?? {}).map(([k, x]) => [k, { value: x, source: 'chat' }])) } } },
          ),
        }));
        return { outcome: 'done' as const };
      },
    } as unknown as Change<ChannelChange, ChannelVars>;
    return <ChatsBody channel={ch} change={live} draft={draft} onDraft={setDraft} />;
  }

  it('adopts the refreshed chat as its baseline: the saved value shows, and the old value is a change again', async () => {
    const calls: ChannelVars[] = [];
    await mount(<Live calls={calls} />);
    await openChatSettings(tableRow(1));
    const dlg = within(await screen.findByRole('dialog', { name: /Settings for Team/ }));
    const rate = () => dlg.getByRole('textbox', { name: new RegExp(strings['set.n.rate_user_per_min']) });
    await userEvent.clear(rate());
    await userEvent.type(rate(), '11');
    // a second field the agent would refuse stays behind with its error
    const hour = dlg.getByRole('textbox', { name: new RegExp(strings['set.n.rate_user_per_hour']) });
    await userEvent.clear(hour);
    await userEvent.type(hour, '99999');
    await userEvent.tab();
    await userEvent.click(dlg.getByRole('button', { name: strings['set.save'] }));
    await waitFor(() => expect(calls).toHaveLength(1));
    expect(calls[0]?.settings).toEqual({ rate_user_per_min: 11 });
    await waitFor(() => expect(rate()).toHaveValue('11'));
    expect(hour).toHaveValue('99999');
    // 10 was the old value: against the saved 11 it is a change to send
    await userEvent.clear(rate());
    await userEvent.type(rate(), '10');
    expect(dlg.getByRole('button', { name: strings['set.save'] })).toBeEnabled();
    await userEvent.click(dlg.getByRole('button', { name: strings['set.save'] }));
    await waitFor(() => expect(calls).toHaveLength(2));
    expect(calls[1]?.settings).toEqual({ rate_user_per_min: 10 });
  }, 60_000);
});

describe('a field that is back at the agent value', () => {
  it('shows the agent value again, so a later refresh of that value is not hidden behind old text', async () => {
    const { change } = stub();
    const { rerender } = render(<Section ch={channel} change={change} />);
    await openAll();
    const field = () => screen.getByRole('textbox', { name: new RegExp(strings['set.n.max_parts']) });
    await userEvent.clear(field());
    await userEvent.type(field(), '9');
    await userEvent.clear(field());
    await userEvent.type(field(), '8');
    expect(querySave()).toBeNull();
    expect(screen.queryByRole('button', { name: strings['set.discard'] })).toBeNull();
    // the agent now reports 12
    const refreshed: Channel = { ...channel, view: { ...channel.view, effective: { ...channel.view.effective, max_parts: { value: 12, source: 'channel' } } } };
    rerender(<Section ch={refreshed} change={change} />);
    expect(field()).toHaveValue('12');
  });
});

describe('a Discord chat that overrides mention_only', () => {
  // The agent holds a chat's mention_only false at true unless the message content permission is known present. A chat does not
  // report that; the app's answer does, in one way: its own mention_only is false only with the permission known present, and its
  // note says unknown or missing otherwise (so does the state reason message_content_missing).
  const wire = (appMention: boolean, notes: { code: string; field: string }[] = [], extra: Record<string, unknown> = {}) => ({
    id: 'ch-d', kind: 'discord', label: 'D', state: 'connected',
    effective: { mention_only: { value: appMention, source: 'channel' }, reply_style: { value: 'thread', source: 'default' }, notes },
    chats: [{ id: 'g9', platform_chat: '9', kind: 'group', state: 'approved', title: 'Nine', settings: { mention_only: false } }],
    ...extra,
  });
  const unknown = { code: 'mention_only_capability_unknown', field: 'mention_only' };
  const missing = { code: 'mention_only_capability_missing', field: 'mention_only' };

  it("is held at true, with the app's own note, when the app says the permission is not known", async () => {
    const held = channelOf(wire(true, [unknown])).chatRows[0] as ChatRow;
    expect(held.view.settings).toEqual({ mention_only: false });
    expect(held.view.effective.mention_only).toEqual({ value: true, source: 'chat' });
    expect(held.notes).toEqual([unknown]);
    const { change } = stub();
    await mount(<ChatsSection channel={channelOf(wire(true, [unknown]))} change={change} />);
    await openChatSettings(tableRow(0));
    const dlg = within(await screen.findByRole('dialog', { name: /Settings for Nine/ }));
    const mention = dlg.getByText(strings['set.n.mention_only']).closest('[data-sg-row]') as HTMLElement;
    expect(within(mention).getByRole('switch')).toBeChecked();
    expect(within(mention).getByText(strings['set.note.mention_only_capability_unknown'])).toBeInTheDocument();
  });

  it('is held at true with the missing note when the app says the permission is missing, or the app state does', () => {
    expect((channelOf(wire(true, [missing])).chatRows[0] as ChatRow).notes).toEqual([missing]);
    const byState = channelOf(wire(true, [], { state_reason: 'message_content_missing' })).chatRows[0] as ChatRow;
    expect(byState.view.effective.mention_only).toEqual({ value: true, source: 'chat' });
    expect(byState.notes).toEqual([missing]);
  });

  it('is shown as stored, with no note invented, when the app says nothing about the permission (it may be present)', () => {
    const open = channelOf(wire(true)).chatRows[0] as ChatRow;
    expect(open.view.effective.mention_only).toEqual({ value: false, source: 'chat' });
    expect(open.notes).toEqual([]);
  });

  it('is shown as reading every message when the app itself does, and for other platforms as set', () => {
    const open = channelOf(wire(false)).chatRows[0] as ChatRow;
    expect(open.view.effective.mention_only).toEqual({ value: false, source: 'chat' });
    expect(open.notes).toEqual([]);
    const tg = channelOf({ ...wire(true, [unknown]), kind: 'telegram' }).chatRows[0] as ChatRow;
    expect(tg.view.effective.mention_only).toEqual({ value: false, source: 'chat' });
    expect(tg.notes).toEqual([]);
  });
});

describe('the agent reasons the page words', () => {
  it.each([
    ['gate_push_to_group', 'push_events'],
    ['message_content_missing', 'mention_only'],
    ['not_available', 'parse_mode'],
    ['open_rights', 'default_rights'],
  ])('%s is spelled out beside its setting', (reason, field) => {
    const { change } = stub();
    const failed = { ...change, outcome: 'failed', code: 'setting_conflict', details: { field, reason } } as unknown as Change<ChannelChange, ChannelVars>;
    render(<ChangeFailed change={failed} />);
    const said = `${strings[`set.n.${field}` as keyof typeof strings]}: ${strings[`set.reason.${reason}` as keyof typeof strings]}`;
    const line = screen.getByText((_, el) => !!el && el.textContent === said && ![...el.children].some((c) => c.textContent === said));
    // A setting of one app names it with its mark (rule 19); the others name no app.
    expect([...line.querySelectorAll('[data-chat-app]')].map((a) => a.getAttribute('data-chat-app'))).toEqual(field === 'parse_mode' ? ['telegram'] : []);
    if (field === 'parse_mode') expect(markOf(line, 'telegram')).not.toBeNull();
  });

  it('the open-policy reason names group chats as well as direct messages', () => {
    expect(strings['set.reason.open_rights']).toMatch(/direct messages/);
    expect(strings['set.reason.open_rights']).toMatch(/group chats/);
  });
});

describe('the drawer guards a chat dialog draft', () => {
  it('leaving the page with a value typed in a chat dialog asks first', async () => {
    const { router } = await renderPage(page, { state: undefined, path: `/bots?sel=${encodeURIComponent(KEY)}&tab=apps` });
    await manageSupport();
    await openPart('chats');
    const chats = await screen.findByRole('table', { name: /Chats of/ });
    await openChatSettings(within(chats).getAllByRole('row')[1] as HTMLElement);
    const dlg = within(await screen.findByRole('dialog', { name: /Settings for/ }));
    const field = dlg.getAllByRole('textbox')[0] as HTMLElement;
    await userEvent.type(field, '5');
    // A held navigation does not settle until it is answered: not awaited.
    act(() => {
      void router.navigate({ href: '/guide' });
    });
    expect(await screen.findByText('Discard changes?')).toBeInTheDocument();
  }, 60_000);

  it('a chat dialog closed with its changes discarded leaves the drawer clean', async () => {
    await renderPage(page, { state: undefined, path: `/bots?sel=${encodeURIComponent(KEY)}&tab=apps` });
    await manageSupport();
    await openPart('chats');
    const chats = await screen.findByRole('table', { name: /Chats of/ });
    await openChatSettings(within(chats).getAllByRole('row')[1] as HTMLElement);
    const dlg = within(await screen.findByRole('dialog', { name: /Settings for/ }));
    await userEvent.type(dlg.getAllByRole('textbox')[0] as HTMLElement, '5');
    await userEvent.keyboard('{Escape}');
    await userEvent.click(await screen.findByRole('button', { name: strings['set.discardAsk.go'] }));
    await waitFor(() => expect(screen.queryByRole('dialog', { name: /Settings for/ })).toBeNull());
    await userEvent.keyboard('{Escape}');
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(screen.queryByText('Discard changes?')).toBeNull();
  }, 60_000);
});

describe('names the agent would refuse', () => {
  it('a chat app name over 64 characters keeps Rename off and says so', async () => {
    await open(undefined);
    await userEvent.click(screen.getByRole('button', { name: pages.rename }));
    const name = await screen.findByRole('textbox', { name: strings['chan.name.label'] });
    await userEvent.clear(name);
    await userEvent.click(name);
    await userEvent.paste('n'.repeat(65));
    // The pencil in the window's head has the same name: this is the small window's own button.
    const save = () => within(name.closest<HTMLElement>('[role="dialog"]')!).getByRole('button', { name: strings['chan.name.save'] });
    expect(save()).toBeDisabled();
    expect(screen.getByText(strings['chan.nameTooLong'].replace('{{max}}', '64'))).toBeInTheDocument();
    await userEvent.clear(name);
    await userEvent.paste('n'.repeat(64));
    expect(save()).toBeEnabled();
  }, 60_000);

  it('a name over 64 characters keeps a new chat app from being connected, and says so', async () => {
    await renderPage(page, { state: undefined, path: `/bots?sel=${encodeURIComponent(KEY)}&tab=apps&app=new` });
    await toToken();
    await userEvent.type(await screen.findByLabelText(strings['chan.token']), '123456:abc');
    await userEvent.click(screen.getByRole('button', { name: new RegExp(strings['chan.addFlow.options']) }));
    const label = screen.getByRole('textbox', { name: strings['chan.label'] });
    await userEvent.click(label);
    await userEvent.paste('n'.repeat(65));
    expect(screen.getAllByRole('button', { name: new RegExp(`^${strings['chan.connect']}`) }).some((b) => b.getAttribute('aria-disabled') === 'true')).toBe(true);
    expect(screen.getByText(strings['chan.nameTooLong'].replace('{{max}}', '64'))).toBeInTheDocument();
    await userEvent.clear(label);
    await userEvent.paste('n'.repeat(64));
    expect(screen.getByRole('button', { name: strings['chan.connect'] })).toBeEnabled();
  }, 60_000);

  it('the connect step keeps the name and the webhook choice under a closed Options fold', async () => {
    await renderPage(page, { state: undefined, path: `/bots?sel=${encodeURIComponent(KEY)}&tab=apps&app=new` });
    await toToken();
    const fold = await screen.findByRole('button', { name: new RegExp(strings['chan.addFlow.options']) });
    expect(fold).toHaveAttribute('aria-expanded', 'false');
    expect(screen.queryByRole('textbox', { name: strings['chan.label'] })).toBeNull();
    expect(screen.queryByRole('checkbox', { name: new RegExp(strings['chan.webhook.create']) })).toBeNull();
    // the token fields stay in view: the step needs them
    expect(screen.getByLabelText(strings['chan.token'])).toBeInTheDocument();
    await userEvent.click(fold);
    expect(screen.getByRole('textbox', { name: strings['chan.label'] })).toBeInTheDocument();
    expect(screen.getByRole('checkbox', { name: new RegExp(strings['chan.webhook.create']) })).toBeInTheDocument();
  }, 60_000);

  it('the name field of a new chat app says it is a name in this Hub, as the settings one does', async () => {
    await renderPage(page, { state: undefined, path: `/bots?sel=${encodeURIComponent(KEY)}&tab=apps&app=new` });
    await toToken();
    await userEvent.click(await screen.findByRole('button', { name: new RegExp(strings['chan.addFlow.options']) }));
    const label = await screen.findByRole('textbox', { name: 'Name in this Hub' });
    expect(label).toHaveAccessibleDescription('Only you see it. It tells this chat app apart in the list.');
    expect(strings['chan.label']).toBe(strings['chan.name.label']);
  }, 60_000);
});

describe('an ID list being typed', () => {
  const withBlocked = (ids: string[]): Channel => ({ ...channel, view: { ...channel.view, effective: { ...channel.view.effective, blocked_users: { value: ids, source: 'channel' } } } });
  const field = () => screen.getByRole('textbox', { name: new RegExp(strings['set.n.blocked_users']) });

  it('keeps the line break typed after the only ID, so the next ID is a second entry and the first is not replaced', async () => {
    const { calls, change } = stub();
    render(<Section ch={withBlocked(['123'])} change={change} />);
    await openAll('blocked_users', 'Access');
    expect(field()).toHaveValue('123');
    await userEvent.type(field(), '{Enter}');
    // the list still reads as the agent's: nothing to save, but the typed break stays where it was typed
    expect(field()).toHaveValue('123\n');
    expect(querySave()).toBeNull();
    await userEvent.type(field(), '456');
    expect(field()).toHaveValue('123\n456');
    await userEvent.click(save());
    await waitFor(() => expect(calls).toHaveLength(1));
    expect(calls[0]?.settings).toEqual({ blocked_users: ['123', '456'] });
  });

  it('keeps a comma the same way', async () => {
    const { calls, change } = stub();
    render(<Section ch={withBlocked(['123'])} change={change} />);
    await openAll('blocked_users', 'Access');
    await userEvent.type(field(), ',');
    expect(field()).toHaveValue('123,');
    await userEvent.type(field(), '456');
    await userEvent.click(save());
    await waitFor(() => expect(calls).toHaveLength(1));
    expect(calls[0]?.settings).toEqual({ blocked_users: ['123', '456'] });
  });

  it('still follows the agent when the list moves under text that only reads as the old list', async () => {
    const { change } = stub();
    const { rerender } = render(<Section ch={withBlocked(['123'])} change={change} />);
    await openAll('blocked_users', 'Access');
    await userEvent.type(field(), '{Enter}');
    expect(field()).toHaveValue('123\n');
    rerender(<Section ch={withBlocked(['123', '777'])} change={change} />);
    expect(field()).toHaveValue('123\n777');
  });
});

describe('a chat that goes away while its settings are open', () => {
  function Gone({ ch }: { ch: Channel }) {
    const [draft, setDraft] = useState(noDraft);
    return (
      <>
        <ChatsBody channel={ch} change={stub().change} draft={draft} onDraft={setDraft} />
        <output data-testid="draft">{draftDirty(draft) ? 'dirty' : 'clean'}</output>
      </>
    );
  }

  it('closes its dialog and drops its draft, so no hidden draft keeps the drawer dirty', async () => {
    const { rerender } = await mount(<Gone ch={channel} />);
    await openChatSettings(tableRow(1));
    const dlg = within(await screen.findByRole('dialog', { name: /Settings for Team/ }));
    const rate = dlg.getByRole('textbox', { name: new RegExp(strings['set.n.rate_user_per_min']) });
    await userEvent.clear(rate);
    await userEvent.type(rate, '11');
    expect(screen.getByTestId('draft')).toHaveTextContent('dirty');
    await rerender(<Gone ch={{ ...channel, chatRows: channel.chatRows.filter((c) => c.id !== 'g1') }} />);
    await waitFor(() => expect(screen.queryByRole('dialog', { name: /Settings for Team/ })).toBeNull());
    expect(screen.getByTestId('draft')).toHaveTextContent('clean');
  });
});

describe('a partial save answered after its dialog is gone', () => {
  /** A chat whose Save is answered only when `answer()` is called; `drop()` takes the chat away from the list. */
  function Late({ calls, probe }: { calls: ChannelVars[]; probe: { answer: () => void; drop: () => void } }) {
    const [ch, setCh] = useState(channel);
    const [draft, setDraft] = useState(noDraft);
    // one promise for the whole host: a render must not swap the answer the press is waiting on
    const [{ held, release }] = useState(() => {
      let rel: () => void = () => undefined;
      return { held: new Promise<void>((r) => { rel = r; }), release: () => rel() };
    });
    probe.answer = release;
    probe.drop = () => setCh((c) => ({ ...c, chatRows: c.chatRows.filter((r) => r.id !== 'g1') }));
    const change = {
      ...stub().change,
      run: async (v: ChannelVars) => { calls.push(v); await held; return { outcome: 'done' as const }; },
    } as unknown as Change<ChannelChange, ChannelVars>;
    return (
      <>
        <ChatsBody channel={ch} change={change} draft={draft} onDraft={setDraft} />
        <output data-testid="draft">{draftDirty(draft) ? 'dirty' : 'clean'}</output>
      </>
    );
  }

  const fill = async () => {
    await openChatSettings(tableRow(1));
    const dlg = within(await screen.findByRole('dialog', { name: /Settings for Team/ }));
    const rate = dlg.getByRole('textbox', { name: new RegExp(strings['set.n.rate_user_per_min']) });
    await userEvent.clear(rate);
    await userEvent.type(rate, '11');
    const hour = dlg.getByRole('textbox', { name: new RegExp(strings['set.n.rate_user_per_hour']) });
    await userEvent.clear(hour);
    await userEvent.type(hour, '99999');
    await userEvent.tab();
    return dlg;
  };

  it('the chat was removed meanwhile: the answer writes no draft', async () => {
    const calls: ChannelVars[] = [];
    const probe = { answer: () => undefined, drop: () => undefined };
    await mount(<Late calls={calls} probe={probe} />);
    const dlg = await fill();
    await userEvent.click(dlg.getByRole('button', { name: strings['set.save'] }));
    await waitFor(() => expect(calls).toHaveLength(1));
    await act(async () => probe.drop());
    await waitFor(() => expect(screen.queryByRole('dialog', { name: /Settings for Team/ })).toBeNull());
    await act(async () => probe.answer());
    await new Promise((r) => setTimeout(r, 50));
    expect(screen.getByTestId('draft')).toHaveTextContent('clean');
  });

  it('the dialog was closed meanwhile: the answer writes no draft', async () => {
    const calls: ChannelVars[] = [];
    const probe = { answer: () => undefined, drop: () => undefined };
    await mount(<Late calls={calls} probe={probe} />);
    const dlg = await fill();
    await userEvent.click(dlg.getByRole('button', { name: strings['set.save'] }));
    await waitFor(() => expect(calls).toHaveLength(1));
    await userEvent.keyboard('{Escape}');
    await userEvent.click(await screen.findByRole('button', { name: strings['set.discardAsk.go'] }));
    await waitFor(() => expect(screen.queryByRole('dialog', { name: /Settings for Team/ })).toBeNull());
    await act(async () => probe.answer());
    await new Promise((r) => setTimeout(r, 50));
    expect(screen.getByTestId('draft')).toHaveTextContent('clean');
  });
});
