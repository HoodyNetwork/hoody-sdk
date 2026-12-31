// Vitest: a chat app on a computer that is a copy. The agent pauses it there (state paused, state_reason other_computer) and
// still calls it enabled: the app belongs to the computer this one was copied from. The drawer says why and what to do first
// (turn it off on the original computer), and its button sends enabled: true, the one change that makes the app run here.
// A reason this page does not know keeps the plain paused words and never shows its code.
// eslint-disable-next-line no-restricted-imports -- a router harness for the drawer's URL state, not page code
import { createMemoryHistory, createRootRoute, createRouter, RouterProvider } from '@tanstack/react-router';
import { act, cleanup, render, screen, userEvent, within } from '@app/testing';
import { answers, bootFixtureCore, CoreQueryProvider, reply, type FixtureRequest } from '@core';
import { afterEach, describe, expect, it } from 'vitest';
import { drawnForTerminal } from './chatApp.testing';
import { badgeCount } from './chatFlow';
import { ROUTES, channelChangeCall, channelOf, registerTargets, type BotView, type Change, type Channel, type ChannelChange, type ChannelSettings, type ChannelVars } from './data';
import { ChatAppsTab } from './parts/ChatAppsTab';
import strings from './strings.en.json';

afterEach(cleanup);
// The browser's own words for it are in apps.guide.page.test.tsx.
drawnForTerminal();

const KEY = 'c-atlas~global~chief';
const bot = { key: KEY, uid: 'u-chief', id: 'chief', name: 'Chief' } as unknown as BotView;
/** The app as the agent sends it, read by the page's own parser. */
const wire = (state: string, reason: string, enabled = true): Channel => channelOf({
  id: 'ch-x', kind: 'telegram', label: 'Support', state, state_reason: reason, needs_owner: false,
  settings: {}, effective: { enabled: { value: enabled, source: 'channel' }, dm_policy: { value: 'pairing', source: 'default' } },
  principals: [{ id: 'pr-1', platform_user: '1001', name: 'Ana', rights: ['chat', 'control', 'gates'], owner: true }], chats: [],
});
const copied = () => wire('paused', 'other_computer');

function harness(over: Record<string, unknown> = {}) {
  const calls: ChannelVars[] = [];
  const change = {
    run: async (v: ChannelVars) => { calls.push(v); return { outcome: 'done' }; },
    outcome: 'idle', running: false, readBack: async () => true, dismiss: () => undefined, reset: () => undefined, ...over,
  } as unknown as Change<ChannelChange, ChannelVars>;
  return { calls, change };
}
const pause = harness().change as unknown as Change<unknown, { paused: boolean }>;
const settings = { ok: true, paused: false } as unknown as ChannelSettings;

async function open(channel: Channel, change = harness().change) {
  const router = createRouter({
    routeTree: createRootRoute({ component: () => <ChatAppsTab bot={bot} channels={[channel]} settings={settings} loading={false} change={change} pause={pause} /> }),
    history: createMemoryHistory({ initialEntries: ['/bots?app=ch-x'] }),
  });
  await act(async () => {
    render(
      <CoreQueryProvider>
        <RouterProvider router={router} />
      </CoreQueryProvider>,
    );
    await router.load();
  });
  return screen.findByRole('dialog');
}
const section = async (drawer: HTMLElement, name: string) => userEvent.click(within(drawer).getByRole('button', { name: new RegExp(`^${name}`) }));
const theSwitch = (drawer: HTMLElement) => within(drawer).getByRole('switch', { name: strings['chan.enabled'].replace('{{name}}', 'Support') });

describe('a chat app that belongs to the computer this one was copied from', () => {
  it('says why it is paused and to turn it off on the original computer first, right before the button', async () => {
    const drawer = await open(copied());
    const words = within(drawer).getByText(strings['setup.elsewhere']);
    expect(strings['setup.elsewhere']).toMatch(/is a copy.*paused here.*off on the original computer first, then turn it on here/);
    const go = within(drawer).getByRole('button', { name: strings['setup.elsewhere.go'] });
    expect(words.compareDocumentPosition(go) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    // Setup's own sentence gives the same reason, not "until you resume it".
    expect(within(drawer).getByText(strings['setup.mark.elsewhere'])).toBeInTheDocument();
    expect(within(drawer).queryByText(strings['setup.mark.paused'])).toBeNull();
  });

  it('Turn on here sends one enable of this app', async () => {
    const { calls, change } = harness();
    const drawer = await open(copied(), change);
    await userEvent.click(within(drawer).getByRole('button', { name: strings['setup.elsewhere.go'] }));
    expect(calls).toEqual([{ channelId: 'ch-x', action: 'enable' }]);
  });

  it('that enable is one PATCH with enabled: true and nothing else', async () => {
    const bodies: unknown[] = [];
    registerTargets([{ id: 'c-atlas', project_id: 'p-1', server_name: 'atlas-srv' }]);
    bootFixtureCore({ rules: [reply(ROUTES.chanPatch, (req: FixtureRequest) => { bodies.push(req.body); return answers.ok({ id: 'ch-x' }); })] });
    await channelChangeCall({ botKey: KEY, channelId: 'ch-x', action: 'enable' }, 'idem-1');
    expect(bodies).toEqual([{ enabled: true }]);
  });

  it('in Settings the words stay above the switch, which is off (nothing runs here) and turns the app on, never off', async () => {
    const { calls, change } = harness();
    const drawer = await open(copied(), change);
    await section(drawer, strings['chan.rail.settings']);
    const sw = theSwitch(drawer);
    expect(sw).not.toBeChecked();
    expect(within(drawer).getByText(strings['setup.elsewhere']).compareDocumentPosition(sw) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    await userEvent.click(sw);
    expect(calls).toEqual([{ channelId: 'ch-x', action: 'enable' }]);
  });

  it('an enable that may have gone through is not offered again, by the button or by the switch', async () => {
    const drawer = await open(copied(), harness({ outcome: 'pending' }).change);
    expect(within(drawer).getByRole('button', { name: strings['setup.elsewhere.go'] })).toBeDisabled();
    await section(drawer, strings['chan.rail.settings']);
    expect(theSwitch(drawer)).toBeDisabled();
  });

  it('puts no count on the tab: a copy may well leave the app to the original computer', () => {
    expect(badgeCount([copied()])).toBe(0);
  });
});

describe('every other paused app keeps its words', () => {
  it.each(['', 'channel_disabled', 'bot_paused', 'not_running', 'a_reason_of_tomorrow'])('reason "%s": the plain paused words, no offer to turn it on here, no code on the page', async (reason) => {
    const drawer = await open(wire('paused', reason, reason !== 'channel_disabled'));
    expect(within(drawer).getByText(strings['setup.mark.paused'])).toBeInTheDocument();
    expect(within(drawer).queryByText(strings['setup.elsewhere'])).toBeNull();
    expect(within(drawer).queryByRole('button', { name: strings['setup.elsewhere.go'] })).toBeNull();
    if (reason !== '') expect(document.body.textContent).not.toContain(reason);
    await section(drawer, strings['chan.rail.settings']);
    if (reason === 'channel_disabled') expect(theSwitch(drawer)).not.toBeChecked();
    else expect(theSwitch(drawer)).toBeChecked();
  });

  it('the reason beside another state claims nothing: only a paused app is on the other computer', async () => {
    const drawer = await open(wire('connected', 'other_computer'));
    expect(within(drawer).queryByText(strings['setup.elsewhere'])).toBeNull();
    expect(document.body.textContent).not.toContain('other_computer');
  });
});
