// The left menu of a person who has no chat yet: it says so plainly with the way to the first one, asks for no new reading as if
// something had failed, and offers to stop something only where something may be at work. Real core on the fixture transport.
import { act, cleanup, render, screen, waitFor } from '@testing-library/react';
// eslint-disable-next-line no-restricted-imports -- a test harness for the view, not page code
import { QueryClientProvider } from '@tanstack/react-query';
// eslint-disable-next-line no-restricted-imports -- a router harness for the menu, not page code
import { createMemoryHistory, createRootRoute, createRouter, RouterProvider } from '@tanstack/react-router';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { answers, bootFixtureCore, chooseComputer, containersRoute, fixtureWorld, PATIENCE, queryClient, reply } from '@core';
import { interpolate, type ShellData } from '@kit';
// eslint-disable-next-line no-restricted-imports -- the shell's data provider, a test harness for the computer name, not page code
import { ShellDataProvider } from '@shell/context';
import '@app/fixtures';
import states from '@kit/states/Heard.strings.en.json';
import { links } from '../links';
import { ChatsMenu } from '../menu';
import { chatRules, chatWorld, type ChatRuleOpts } from '../parts/fixtures.chats';
import pane from '../parts/Pane.strings.en.json';
import foot from './foot.strings.en.json';
import type { MenuBot, Show } from './list.logic';
import { setMenuScope } from './menuScope';
import strings from './menu.strings.en.json';

const atlas = fixtureWorld.computers[0]!;
const SLOW = { timeout: 5000 };
const flags = { has: () => false, toggle: () => {} };
const go = vi.fn();
const busy: MenuBot = { key: 'b', name: 'Scout', href: '/bots?sel=b', computer: atlas.id, computerName: atlas.name, role: '', ask: '', at: 1, waiting: false, running: true };

/** `own`: the person has one computer, chosen in the top bar unless `chosen` is false; else none at all. `chats`: the ones there, by id. */
async function show(own: boolean, o: ChatRuleOpts = {}, { path = '/bots', bots = [] as readonly MenuBot[], kinds = 'all' as Show, chosen = true, realm = 'all', chats = [] as readonly string[], botsRead = true } = {}) {
  const computers = own ? [atlas] : [];
  const full = chatWorld();
  const world = { ...full, gates: full.gates.filter((g) => chats.includes(g.session_id)), bots: [], sessions: full.sessions.filter((c) => chats.includes(c.id)), elsewhere: {} };
  bootFixtureCore({
    rules: [...(own ? [] : [reply(containersRoute, () => answers.ok({ data: { computers: [] } }))]), ...chatRules({ world, computersOnly: computers.map((c) => c.name), ...o })],
    realm,
    // The fixture world starts with a computer chosen; here only the line below chooses one.
    target: null,
  });
  if (own && chosen) act(() => chooseComputer(atlas));
  const shell = { realms: [], realmId: realm, computers: computers.map((c) => ({ id: c.id, name: c.name, running: true })) as ShellData['computers'] } as ShellData;
  const Menu = () => <ChatsMenu query="" path={path} search={{}} go={go} follow={() => {}} flags={flags} touch={false} bots={bots as MenuBot[]} botsRead={botsRead} show={kinds} />;
  const router = createRouter({ routeTree: createRootRoute({ component: Menu }), history: createMemoryHistory({ initialEntries: ['/'] }) });
  await act(async () => {
    render(<ShellDataProvider value={shell}><QueryClientProvider client={queryClient}><RouterProvider router={router} /></QueryClientProvider></ShellDataProvider>);
    await router.load();
  });
}

afterEach(() => { cleanup(); vi.useRealTimers(); queryClient.clear(); go.mockClear(); setMenuScope('all'); });

describe('no chats yet', () => {
  it('a new account: said plainly, the way to the first one beside it, nothing to refresh and nothing to stop', async () => {
    await show(false);
    expect(await screen.findByText(strings['none.yet'], undefined, SLOW)).toBeInTheDocument();
    expect(screen.queryByText(pane['empty.none'])).toBeNull();
    expect(screen.queryByRole('button', { name: pane['list.refresh'] })).toBeNull();
    expect(screen.queryByRole('button', { name: foot.stop })).toBeNull();
    const first = screen.getByRole('link', { name: pane['pane.newChat'] });
    expect(first).toHaveAttribute('href', expect.stringContaining(links.newChat));
    await userEvent.click(first);
    expect(go).toHaveBeenCalledWith(links.newChat, expect.anything());
  });

  it('on New itself no link leads to where the person is', async () => {
    await show(false, {}, { path: links.newChat });
    expect(await screen.findByText(strings['none.yet'], undefined, SLOW)).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: pane['pane.newChat'] })).toBeNull();
  });

  it('a Bot is at work: Stop everything stays, though no chat is listed', async () => {
    await show(false, {}, { bots: [busy] });
    expect(await screen.findByText(strings['none.yet'], undefined, SLOW)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: foot.stop })).toBeInTheDocument();
  });

  it('one computer without a chat: its name is in the sentence, and its agents can still be paused', async () => {
    await show(true);
    const none = interpolate(strings['none.here'], { computer: atlas.name });
    expect(await screen.findByText(none, undefined, SLOW)).toBeInTheDocument();
    expect(await screen.findByRole('button', { name: foot.control }, SLOW)).toBeInTheDocument();
    // Under all realms no change feed ever answers: after the list's own grace the words are still these.
    await act(() => new Promise((r) => { setTimeout(r, 1800); }));
    expect(screen.getByText(none)).toBeInTheDocument();
    // The line above says the same: read whole, and nothing works.
    expect(screen.queryByText(strings['working.none.seen'])).toBeNull();
    expect(screen.getByText(strings['working.none.agents'])).toBeInTheDocument();
  });

  it('one realm is chosen: the other realms may have chats, so nothing says "yet"', async () => {
    await show(true, {}, { realm: fixtureWorld.realms[0]!.id });
    expect(await screen.findByText(pane['empty.none'], undefined, SLOW)).toBeInTheDocument();
    await act(() => new Promise((r) => { setTimeout(r, 1800); }));
    expect(document.body.textContent).not.toMatch(/No chats[^.]* yet/);
  });

  it('what waits for the person is not read yet: no "yet"', async () => {
    await show(true, { stall: { gates: 'pending' } });
    expect(await screen.findByText(pane['empty.none'], undefined, SLOW)).toBeInTheDocument();
    expect(document.body.textContent).not.toMatch(/No chats[^.]* yet/);
  });

  it.each(['all', 'here'] as const)('the computer does not answer (chats of "%s"): it is waited for, then named, and nothing says that there are no chats', async (scope) => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    setMenuScope(scope);
    await show(true, { stall: { sessions: 'pending' } });
    expect(await screen.findByText(strings.loading, undefined, SLOW)).toBeInTheDocument();
    expect(document.body.textContent).not.toMatch(/No chats/);
    await act(() => vi.advanceTimersByTimeAsync(PATIENCE));
    expect(await screen.findByText(states.missing.replace('{{names}}', atlas.name), undefined, SLOW)).toBeInTheDocument();
    expect(document.body.textContent).not.toMatch(/No chats/);
  });

  it('the first read failed and the next one hangs: the computer has still said nothing', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    const stall: NonNullable<ChatRuleOpts['stall']> = { sessions: 'failed' };
    await show(true, { stall });
    await screen.findByText(strings.recent, undefined, SLOW);
    await waitFor(() => expect(screen.queryByText(strings.loading)).toBeNull(), SLOW);
    stall.sessions = 'pending';
    act(() => { void queryClient.refetchQueries(); });
    expect(await screen.findByText(strings.loading, undefined, SLOW)).toBeInTheDocument();
    expect(document.body.textContent).not.toMatch(/No chats/);
    await act(() => vi.advanceTimersByTimeAsync(PATIENCE));
    expect(await screen.findByText(states.missing.replace('{{names}}', atlas.name), undefined, SLOW)).toBeInTheDocument();
    expect(document.body.textContent).not.toMatch(/No chats/);
  });

  it('only Bots are listed and not all of them are read: nothing says that there are none', async () => {
    await show(true, {}, { kinds: 'bots', botsRead: false });
    await screen.findByText(strings.recent, undefined, SLOW);
    expect(screen.queryByText(strings.noBots)).toBeNull();
  });

  it('what waits for the person could not be read: no "yet", and the way to read again', async () => {
    await show(true, { stall: { gates: 'failed' } });
    expect(await screen.findByRole('button', { name: pane['list.refresh'] }, SLOW)).toBeInTheDocument();
    expect(document.body.textContent).toContain(pane['list.partial']);
    expect(document.body.textContent).not.toMatch(/No chats[^.]* yet/);
  });

  it('chats that could not be read are never "no chats yet"', async () => {
    await show(true, { stall: { sessions: 'failed' } });
    await waitFor(() => expect(screen.getByRole('button', { name: strings['notRead.again'] })).toBeInTheDocument(), SLOW);
    expect(document.body.textContent).not.toMatch(/No chats/);
  });
});

describe('Stop everything, no computer chosen', () => {
  const stop = () => screen.queryByRole('button', { name: foot.stop });
  const title = (words: string) => screen.findByText(words, undefined, SLOW);

  it('goes only when all chats were read and rest', async () => {
    await show(true, {}, { chosen: false, chats: ['s-old'] });
    await title('Plan the backup job');
    await waitFor(() => expect(stop()).toBeNull(), SLOW);
  });

  it('a computer that runs and has no chat: nothing to stop, and both lines say so', async () => {
    await show(true, {}, { chosen: false });
    await title(strings['none.yet']);
    await waitFor(() => expect(stop()).toBeNull(), SLOW);
    expect(screen.getByText(strings['working.none.agents'])).toBeInTheDocument();
    expect(screen.queryByText(strings['working.none.seen'])).toBeNull();
  });

  it('stays: the Bots of a computer could not be read, so one may be at work', async () => {
    await show(true, {}, { chosen: false, chats: ['s-old'], botsRead: false });
    await title('Plan the backup job');
    await act(() => new Promise((r) => { setTimeout(r, 1000); }));
    expect(stop()).toBeInTheDocument();
  });

  it.each([
    ['an agent works, and the list shows the Bots alone', ['s-today'], 'bots', {}],
    ['an agent waits in the middle of its work', ['c-approve'], 'all', {}],
    ['what waits could not be read', ['s-old'], 'all', { stall: { gates: 'failed' } }],
    ['what waits is still being read', ['s-old'], 'all', { stall: { gates: 'pending' } }],
    ['a computer in the list could not be made out', ['s-old'], 'all', { unbuildable: 1 }],
  ] as const)('stays: %s', async (_why, chats, kinds, rules) => {
    await show(true, rules as ChatRuleOpts, { chosen: false, chats, kinds: kinds as Show });
    if (kinds === 'all') await title(chats[0] === 's-old' ? 'Plan the backup job' : 'Find out why the game server stutters');
    await act(() => new Promise((r) => { setTimeout(r, 1000); }));
    expect(stop()).toBeInTheDocument();
  });
});
