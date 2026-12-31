// The left menu's list of agents, over several computers: it holds the same chats whatever computer the top bar shows, a row opens its
// chat on its own computer, the open one is marked, the old ones and the next page can be reached, and a computer that could not be
// read says so by its name. Real core on the fixture transport.
import { act, cleanup, render, screen, waitFor, within } from '@testing-library/react';
// eslint-disable-next-line no-restricted-imports -- a test harness for the view, not page code
import { QueryClientProvider } from '@tanstack/react-query';
// eslint-disable-next-line no-restricted-imports -- a router harness for the menu, not page code
import { createMemoryHistory, createRootRoute, createRouter, RouterProvider } from '@tanstack/react-router';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { agent, answers, bootFixtureCore, botKeyOf, chooseComputer, computerHandle, containersRoute, fixtureWorld, queryClient, reply, type FixtureRequest, type FixtureRule } from '@core';
import { interpolate, type ShellData } from '@kit';
import pauseStrings from '@kit/agent/Pause.strings.en.json';
import unread from '@kit/data/UnreadComputers.strings.en.json';
// eslint-disable-next-line no-restricted-imports -- the shell's data provider, a test harness for the computer name, not page code
import { ShellDataProvider } from '@shell/context';
import '@app/fixtures';
import { ChatsMenu } from '../menu';
import { chatRules, chatWorld, type ChatRuleOpts, type ChatWorld } from '../parts/fixtures.chats';
import pane from '../parts/Pane.strings.en.json';
import foot from './foot.strings.en.json';
import { RECENT_MAX, RECENT_MIN, type MenuBot } from './list.logic';
import { setMenuScope } from './menuScope';
import strings from './menu.strings.en.json';

const atlas = fixtureWorld.computers[0]!;
const borealis = fixtureWorld.computers.find((c) => c.name === 'borealis')!;
const [PERSONAL, ACME] = fixtureWorld.realms.map((r) => r.id) as [string, string];
const SLOW = { timeout: 5000 };
const DAY = 24 * 60;
const ago = (min: number) => new Date(Date.now() - min * 60_000).toISOString();
const shellOf = (list: readonly { id: string; name: string }[]): ShellData =>
  ({ realms: [], realmId: 'all', computers: list.map((c) => ({ id: c.id, name: c.name, running: true })) as ShellData['computers'] });
const flags = { has: () => false, toggle: () => {} };
const HERE = 'Fix the sign-up tests', THERE = 'Add an offline mode';

function world(over: Partial<ChatWorld> = {}): ChatWorld {
  return {
    ...chatWorld(), gates: [], bots: [],
    sessions: [{ id: 's-atl', realm: PERSONAL, first_message: HERE, last_request_at: ago(50) }],
    elsewhere: { [borealis.id]: [{ id: 's-bor', realm: ACME, first_message: THERE, last_request_at: ago(90) }] },
    ...over,
  };
}

const go = vi.fn();
interface At { path?: string; search?: Record<string, string>; computers?: readonly { id: string; name: string }[]; first?: FixtureRule[]; realm?: string; bots?: readonly MenuBot[]; kinds?: 'all' | 'bots' }
let sent: FixtureRequest[] = [];
async function show(o: ChatRuleOpts = {}, { path = '/ai/new', search = {}, computers = [atlas, borealis], first = [], realm = 'all', bots = [], kinds = 'all' }: At = {}) {
  sent = [];
  bootFixtureCore({ rules: [...first, ...chatRules({ world: world(), computersOnly: computers.map((c) => c.name), ...o, onSend: (r) => sent.push(r) })], realm });
  act(() => chooseComputer(atlas));
  const Menu = () => <ChatsMenu query="" path={path} search={search} go={go} follow={() => {}} flags={flags} touch={false} bots={bots} show={kinds} />;
  const router = createRouter({ routeTree: createRootRoute({ component: Menu }), history: createMemoryHistory({ initialEntries: ['/ai/new'] }) });
  await act(async () => {
    render(<ShellDataProvider value={shellOf(computers)}><QueryClientProvider client={queryClient}><RouterProvider router={router} /></QueryClientProvider></ShellDataProvider>);
    await router.load();
  });
}
const both = () => {
  expect(screen.getByText(HERE)).toBeInTheDocument();
  expect(screen.getByText(THERE)).toBeInTheDocument();
};
const rowLink = (title: string) => screen.getByText(title).closest('a')!;
const reread = () => act(async () => { await queryClient.refetchQueries(); });

beforeEach(() => go.mockClear());
afterEach(() => { cleanup(); queryClient.clear(); setMenuScope('all'); });

describe('the same list whatever the top bar shows', () => {
  it('a chat of another computer opened: every chat that stood in the list still does', async () => {
    await show();
    await waitFor(both, SLOW);
    act(() => chooseComputer(borealis));
    both();
    // Also once the new computer's own reads have answered.
    await act(async () => { await new Promise((r) => setTimeout(r, 400)); });
    both();
  });

  it('only the person\'s own choice narrows it to this computer, and widens it again', async () => {
    await show();
    await waitFor(both, SLOW);
    await userEvent.click(screen.getByRole('button', { name: strings.options }));
    await userEvent.click(await screen.findByRole('menuitemradio', { name: interpolate(pane['scope.here'], { computer: atlas.name }) }));
    await waitFor(() => expect(screen.queryByText(THERE)).toBeNull(), SLOW);
    expect(await screen.findByText(HERE, undefined, SLOW)).toBeInTheDocument();
    act(() => setMenuScope('all'));
    await waitFor(both, SLOW);
  });

  it('the card of a chat names its own computer, also while another one is chosen', async () => {
    await show();
    await waitFor(both, SLOW);
    expect(rowLink(HERE)).toHaveAccessibleDescription(expect.stringContaining(`Computer: ${atlas.name}`));
    expect(rowLink(THERE)).toHaveAccessibleDescription(expect.stringContaining(`Computer: ${borealis.name}`));
    // The menu key looks for the "..." in the row's line (shell/AreasMenu.tsx); it stands outside of what opens the card.
    expect(rowLink(HERE).closest('[data-line]')!.querySelector(':scope > [data-more] button')).not.toBeNull();
    expect(rowLink(HERE).parentElement!.querySelector('button')).toBeNull();
  });

  it('one realm chosen, and the server answers with every computer: only that realm\'s are read, as "Stop everything" counts them', async () => {
    const all = reply(containersRoute, answers.ok({ data: { computers: [atlas, borealis] } }));
    await show({}, { realm: PERSONAL, first: [all] });
    expect(await screen.findByText(HERE, undefined, SLOW)).toBeInTheDocument();
    await act(async () => { await new Promise((r) => setTimeout(r, 400)); });
    expect(screen.queryByText(THERE)).toBeNull();
    expect(sent.some((r) => r.target?.container.id === borealis.id)).toBe(false);
  });

  it('Pause and Stop everything are one control, which names the computer the pause is for', async () => {
    const asked: unknown[] = [];
    await show({}, { first: [reply(agent.pauseRoutes.set, (r: FixtureRequest) => { asked.push(r.target?.container.id); return answers.ok({ paused: true, since_ms: 1000, gen: 2 }); })] });
    await waitFor(both, SLOW);
    await userEvent.click(screen.getByRole('button', { name: foot.control }));
    const pause = await screen.findByRole('menuitem', { name: new RegExp(foot.pause.replace('{{computer}}', atlas.name)) });
    await waitFor(() => expect(pause).not.toHaveAttribute('aria-disabled'), SLOW);
    expect(screen.getByRole('menuitem', { name: new RegExp(foot.stop) })).not.toHaveAttribute('aria-disabled');
    expect(asked).toEqual([]);
    await userEvent.click(pause);
    await waitFor(() => expect(asked).toEqual([atlas.id]), SLOW);
  });

  it('while the agents are paused the same one button says so, and its menu has Resume and Stop everything', async () => {
    const asked: unknown[] = [];
    await show({}, { first: [reply(agent.pauseRoutes.get, () => answers.ok({ paused: true, since_ms: 1000, gen: 3 })),
      reply(agent.pauseRoutes.set, (r: FixtureRequest) => { asked.push(r.body); return answers.ok({ paused: false, since_ms: 0, gen: 4 }); })] });
    await userEvent.click(await screen.findByRole('button', { name: foot['state.paused'] }, SLOW));
    expect(screen.queryByRole('button', { name: foot.control })).toBeNull();
    expect(screen.getByRole('menuitem', { name: new RegExp(foot.stop) })).not.toHaveAttribute('aria-disabled');
    await userEvent.click(screen.getByRole('menuitem', { name: foot.resume.replace('{{computer}}', atlas.name) }));
    // Under the same button again, so nothing below it moves.
    expect(await screen.findByRole('button', { name: foot.control }, SLOW)).toBeInTheDocument();
    expect(asked).toHaveLength(1);
  });

  it('a refused Resume says so once: one button "Paused", no second Resume beside it', async () => {
    await show({}, { first: [reply(agent.pauseRoutes.get, () => answers.ok({ paused: true, since_ms: 1000, gen: 3 })), reply(agent.pauseRoutes.set, () => answers.refused(403, 'forbidden'))] });
    await userEvent.click(await screen.findByRole('button', { name: foot['state.paused'] }, SLOW));
    await userEvent.click(screen.getByRole('menuitem', { name: foot.resume.replace('{{computer}}', atlas.name) }));
    expect(await screen.findByText(pauseStrings['pause.refusedStrip'], { exact: false }, SLOW)).toBeInTheDocument();
    expect(screen.getAllByText(/Paused/)).toHaveLength(1);
    expect(screen.queryByRole('button', { name: pauseStrings['pause.resume'] })).toBeNull();
  });

  it('a pause that was refused says so, and the button stays', async () => {
    await show({}, { first: [reply(agent.pauseRoutes.set, () => answers.refused(403, 'forbidden'))] });
    await waitFor(both, SLOW);
    await userEvent.click(screen.getByRole('button', { name: foot.control }));
    const pause = await screen.findByRole('menuitem', { name: new RegExp(foot.pause.replace('{{computer}}', atlas.name)) });
    await waitFor(() => expect(pause).not.toHaveAttribute('aria-disabled'), SLOW);
    await userEvent.click(pause);
    expect(await screen.findByText(pauseStrings['pause.refusedStrip'], { exact: false }, SLOW)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: foot.control })).toBeInTheDocument();
  });
});

describe('chats that could not be read', () => {
  it.each(['here', 'all'] as const)('scope %s: says so with the reason and Try again, never that there are none', async (scope) => {
    act(() => setMenuScope(scope));
    await show({ stall: { sessions: 'failed' } }, { computers: scope === 'here' ? [atlas] : [atlas, borealis] });
    if (scope === 'here') {
      await waitFor(() => expect(screen.getAllByText(/could not be read/).length).toBeGreaterThan(0), SLOW);
      expect(screen.queryByText(pane['empty.none'])).toBeNull();
      expect(screen.getAllByRole('button', { name: strings['notRead.again'] }).length).toBeGreaterThan(0);
      return;
    }
    // Several computers are one row; its panel has the reason and the Refresh of each.
    const row = await screen.findByRole('button', { name: unread['row.fault_other'].replace('{{count}}', '2') }, SLOW);
    expect(screen.queryByText(pane['empty.none'])).toBeNull();
    await userEvent.click(row);
    expect(await screen.findByRole('heading', { name: unread['group.noAnswer'] })).toBeInTheDocument();
    for (const c of [atlas, borealis]) expect(screen.getByRole('button', { name: `${unread.refresh}: ${c.name}` })).toBeInTheDocument();
  });
});

describe('a row', () => {
  it('leads to its chat on its own computer, also when that one is renamed and another has its old name', async () => {
    const twin = { ...borealis, id: `${borealis.id.slice(0, -5)}9${borealis.id.slice(-4)}` };
    const renamed = { ...borealis, name: 'borealis-old' };
    let rows: unknown[] = [atlas, borealis];
    const list = reply(containersRoute, () => answers.ok({ data: { computers: rows } }));
    await show({}, { first: [list] });
    await waitFor(both, SLOW);
    const addressOf = () => new URLSearchParams(rowLink(THERE).getAttribute('href')!.split('?')[1]);
    expect(rowLink(THERE).getAttribute('href')).toContain('/ai/c/s-bor?');
    expect(addressOf().get('computer')).toBe(computerHandle(borealis));
    // The last letters of its id go with the link, so that a second computer of the same name is never taken for it.
    expect(borealis.id.endsWith(addressOf().get('idend')!)).toBe(true);
    rows = [atlas, renamed, twin];
    await act(async () => { await queryClient.invalidateQueries(); });
    await waitFor(() => expect(addressOf().get('computer')).toBe(computerHandle(renamed)), SLOW);
    expect(borealis.id.endsWith(addressOf().get('idend')!)).toBe(true);
  });

  it('of the open chat is the one marked, and stays it while the computers are read again', async () => {
    const search = { computer: computerHandle(borealis), realm: ACME, idend: borealis.id.slice(-12) };
    await show({}, { path: '/ai/c/s-bor', search });
    await waitFor(both, SLOW);
    const marked = () => [...document.querySelectorAll('[aria-current="page"]')].map((x) => x.textContent ?? '');
    expect(marked()).toEqual([expect.stringContaining(THERE)]);
    await reread();
    expect(marked()).toEqual([expect.stringContaining(THERE)]);
  });
});

describe('what is not in sight', () => {
  it('older chats stand behind one line with their number', async () => {
    const old = Array.from({ length: 3 }, (_, i) => ({ id: `old-${i}`, realm: PERSONAL, first_message: `An old task ${i}`, last_request_at: ago((40 + i) * DAY) }));
    // Enough of this week: with fewer, the newest old ones fill the list up.
    const fresh = Array.from({ length: RECENT_MIN }, (_, i) => ({ id: `new-${i}`, realm: PERSONAL, first_message: `A new task ${i}`, last_request_at: ago(100 + i) }));
    await show({ world: world({ sessions: [...world().sessions, ...fresh, ...old] }) });
    await waitFor(both, SLOW);
    expect(screen.queryByText('An old task 0')).toBeNull();
    await userEvent.click(screen.getByText(strings.older_other.replace('{{count}}', '3')));
    expect(screen.getByText('An old task 0')).toBeInTheDocument();
    expect(screen.getByText('An old task 2')).toBeInTheDocument();
  });

  it('the next page of a computer is read by Show more', async () => {
    const many = Array.from({ length: 51 }, (_, i) => ({ id: `s-${i}`, realm: PERSONAL, first_message: `Task ${i}.`, last_request_at: ago(i + 1) }));
    await show({ world: world({ sessions: many }) });
    await waitFor(() => expect(screen.getByText('Task 0.')).toBeInTheDocument(), SLOW);
    const behind = (n: number) => screen.findByText(strings.older_other.replace('{{count}}', String(n)), undefined, SLOW);
    // The first page of fifty, and the one chat of the other computer.
    await userEvent.click(await behind(51 - RECENT_MAX));
    expect(screen.getByText('Task 49.')).toBeInTheDocument();
    expect(screen.queryByText('Task 50.')).toBeNull();
    await userEvent.click(await screen.findByText(pane['all.showMore']));
    await waitFor(() => expect(screen.getByText('Task 50.')).toBeInTheDocument(), SLOW);
    expect(sent.some((r) => r.method === 'GET' && r.path.endsWith('/sessions') && r.query.page === '2')).toBe(true);
  });
});

describe('what could not be read', () => {
  const say = (key: keyof typeof unread, with_: Record<string, string>) => Object.entries(with_).reduce((t, [k, v]) => t.replace(`{{${k}}}`, v), unread[key] as string);
  const again = (name: string) => screen.queryByRole('button', { name: say('on', { action: unread.refresh, name }) });

  it('two computers whose reads fail are one row, and its panel has each with its own Refresh; the chats read before stay', async () => {
    const stall: NonNullable<ChatRuleOpts['stall']> = {};
    await show({ stall });
    await waitFor(both, SLOW);
    stall.sessions = 'failed';
    await reread();
    const row = await screen.findByText(say('row.fault_other', { count: '2' }), undefined, SLOW);
    both();
    // The list itself names none of them.
    expect(again('atlas')).toBeNull();
    await userEvent.click(row);
    await waitFor(() => { for (const c of ['atlas', 'borealis']) expect(again(c)).toBeInTheDocument(); }, SLOW);
    delete stall.sessions;
    await userEvent.click(again('borealis')!);
    await waitFor(() => expect(again('borealis')).toBeNull(), SLOW);
    expect(again('atlas')).toBeInTheDocument();
  });

  it('a computer that was never made, or that an admin archived, is not told: nothing can be on it', async () => {
    const rows = [atlas, { ...borealis, status: 'failed', failure_reason: { code: 'CREATE_FAILED', message: 'x' } }, { ...borealis, id: 'cd00000000000000000000f1', name: 'cedar-old', status: 'deleted' }];
    await show({}, { first: [reply(containersRoute, () => answers.ok({ data: { computers: rows } }))] });
    expect(await screen.findByText(HERE, undefined, SLOW)).toBeInTheDocument();
    await act(async () => { await new Promise((r) => setTimeout(r, 400)); });
    expect(document.body.textContent).not.toMatch(/borealis|cedar-old|could not be read/);
  });

  it('that no agent is at work is said only where every running computer was read', async () => {
    const stall: NonNullable<ChatRuleOpts['stall']> = {};
    await show({ stall });
    await waitFor(both, SLOW);
    expect(await screen.findByText(strings['working.none.agents'], undefined, SLOW)).toBeInTheDocument();
    stall.sessions = 'failed';
    await reread();
    expect(await screen.findByText(strings['working.none.seen'], undefined, SLOW)).toBeInTheDocument();
    expect(screen.queryByText(strings['working.none.agents'])).toBeNull();
  });

  it('while a Bot or an agent it started works, no line says that the agents are idle', async () => {
    const chief: MenuBot = { key: botKeyOf(atlas.id, PERSONAL, 'chief'), name: 'Chief', href: '/bots', computer: atlas.id, computerName: atlas.name, role: '', ask: '', at: null, waiting: false, running: false };
    const sessions = (state: 'running' | 'idle') => [...world().sessions, { id: 's-kid', realm: PERSONAL, first_message: 'Read the deploy log', last_request_at: ago(1), state }] as ChatWorld['sessions'];
    const bots = [{ id: 'chief', name: 'Chief', delegates: ['s-kid'] }];
    // Its agent works, and the Bot itself says nothing of it.
    await show({ world: world({ bots, sessions: sessions('running') }) }, { bots: [chief] });
    await waitFor(both, SLOW);
    expect(await screen.findByText(strings['working.bots'], undefined, SLOW)).toBeInTheDocument();
    expect(screen.queryByText(strings['working.none.agents'])).toBeNull();
    // Only the Bot itself works.
    cleanup();
    queryClient.clear();
    await show({ world: world({ bots, sessions: sessions('idle') }) }, { bots: [{ ...chief, running: true }] });
    await waitFor(both, SLOW);
    expect(await screen.findByText(strings['working.bots'], undefined, SLOW)).toBeInTheDocument();
    // Neither does.
    cleanup();
    queryClient.clear();
    await show({ world: world({ bots, sessions: sessions('idle') }) }, { bots: [chief] });
    await waitFor(both, SLOW);
    expect(await screen.findByText(strings['working.none.agents'], undefined, SLOW)).toBeInTheDocument();
    // The list on Bots alone: an agent of the person's own works, the Bot and its agent rest.
    cleanup();
    queryClient.clear();
    const own = sessions('idle')!.map((x) => (x.id === 's-atl' ? { ...x, state: 'running' as const } : x));
    await show({ world: world({ bots, sessions: own }) }, { bots: [chief], kinds: 'bots' });
    expect(await screen.findByText(strings['working.none'], undefined, SLOW)).toBeInTheDocument();
    expect(screen.queryByText(strings['working.bots'])).toBeNull();
  });

  it('a stopped computer is named, and never read as "no chats"', async () => {
    const rows = [atlas, { ...borealis, status: 'stopped' }];
    await show({}, { first: [reply(containersRoute, () => answers.ok({ data: { computers: rows } }))] });
    expect(await screen.findByText(say('row.off_one', { name: 'borealis' }), undefined, SLOW)).toBeInTheDocument();
    expect(await screen.findByText(HERE, undefined, SLOW)).toBeInTheDocument();
  });

  it('the list of computers cannot be read again: no chat goes', async () => {
    const down = { on: false };
    await show({ computersDown: down });
    await waitFor(both, SLOW);
    down.on = true;
    await reread();
    both();
  });

  it('the only computer is signed out: its sign-in stands in place of the chats', async () => {
    await show({ signedOut: { on: true }, world: world({ elsewhere: {} }) }, { path: '/ai', computers: [atlas] });
    expect(await screen.findByRole('button', { name: /^Sign the agent in/ }, SLOW)).toBeInTheDocument();
  });

  it('a pause that could not be read is said in the menu, with Check again in place of Pause', async () => {
    await show({}, { first: [reply(agent.pauseRoutes.get, () => answers.refused(503, 'unavailable'))] });
    await waitFor(both, SLOW);
    await userEvent.click(screen.getByRole('button', { name: foot.control }));
    expect(await screen.findByText(foot['unread.help'], undefined, SLOW)).toBeInTheDocument();
    expect(screen.getByRole('menuitem', { name: new RegExp(foot.again) })).not.toHaveAttribute('aria-disabled');
    expect(screen.queryByRole('menuitem', { name: new RegExp(foot.pause.replace('{{computer}}', atlas.name)) })).toBeNull();
    expect(screen.getByRole('menuitem', { name: new RegExp(foot.stop) })).toBeInTheDocument();
  });
});
