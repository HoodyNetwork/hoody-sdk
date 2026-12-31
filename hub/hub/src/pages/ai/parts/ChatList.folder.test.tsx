// The list of a folder's chats, as the folder's page draws it (folders/FolderPage.tsx), on real core (fixture transport): who needs you
// first, what is left out, the marks and tags, the waiting chats read page by page, the re-reads, what it says while something could
// not be read, and Rename and Delete of a row. The menu's list of all chats is menu/list.logic.test.ts and menu/recent.test.tsx.
import { agent, answers, bootFixtureCore, chooseComputer, fixtureWorld, queryClient, reply, type FixtureRequest, type FixtureRule } from '@core';
// eslint-disable-next-line no-restricted-imports -- a router harness for the list, not page code
import { createMemoryHistory, createRootRoute, createRouter, RouterProvider } from '@tanstack/react-router';
// eslint-disable-next-line no-restricted-imports -- a test harness for the list, not page code
import { onlineManager, QueryClientProvider } from '@tanstack/react-query';
import { act, cleanup, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import '@app/fixtures';
import { setRealm } from '@core/ctx';
import { ChatList, PENDING_NOTE_MS } from './ChatList';
import { chatRules, chatWorld, type ChatRuleOpts, type ChatWorld } from './fixtures.chats';
import { chatRoutes, FEED_MS, SLOW_MS, useChats, useChatsAt, type ChatsAt } from './data';
import menuStrings from './ConvMenu.strings.en.json';
import strings from './Pane.strings.en.json';

const atlas = fixtureWorld.computers[0]!;
const [PERSONAL, ACME] = fixtureWorld.realms.map((r) => r.id) as [string, string];
const BOT = fixtureWorld.bots[0]!.name;
const HANDLE = `atlas.${atlas.id.slice(-4)}`;
const FOLDER = '/home/ada';
const k = (sid: string) => `${PERSONAL}/${sid}`;
const ago = (ms: number) => new Date(Date.now() - ms).toISOString();

let sent: FixtureRequest[] = [];
const gets = (suffix: string) => sent.filter((r) => r.method === 'GET' && r.path.endsWith(suffix));
const stateReads = () => sent.filter((r) => r.method === 'GET' && /\/sessions\/[^/]+\/state$/.test(r.path));
const goneReads = () => sent.filter((r) => /\/sessions\/gone-\d+$/.test(r.path)).length;

/** Every sample chat in the one folder. */
function world(over: Partial<ChatWorld> = {}): ChatWorld {
  const w = chatWorld();
  return { ...w, sessions: w.sessions.map((s) => ({ ...s, cwd: FOLDER })), gates: [{ session_id: 's-wait' }], elsewhere: {}, ...over };
}

function List({ at, handle }: { at: ChatsAt; handle: string }) {
  return <ChatList at={at} chats={useChats(at)} handle={handle} computerName="atlas" folder={FOLDER} />;
}

async function open(o: ChatRuleOpts = {}, { realm, first = [], handle = HANDLE }: { realm?: string; first?: FixtureRule[]; handle?: string } = {}) {
  sent = [];
  bootFixtureCore({ rules: [...first, ...chatRules({ world: world(), ...o, onSend: (r) => sent.push(r) })], ...(realm ? { realm } : {}) });
  act(() => chooseComputer(atlas));
  function Harness() {
    const at = useChatsAt();
    return at ? <List at={at} handle={handle} /> : null;
  }
  const router = createRouter({ routeTree: createRootRoute({ component: Harness }), history: createMemoryHistory({ initialEntries: ['/ai'] }) });
  await act(async () => {
    render(<QueryClientProvider client={queryClient}><RouterProvider router={router} /></QueryClientProvider>);
    await router.load();
  });
  return router;
}

/** Top to bottom: '# Label' for a group's header, the row's key for a row. */
const drawn = () => [...document.querySelectorAll('tbody tr')].flatMap((tr) => {
  if (tr.hasAttribute('data-row-id')) return [tr.getAttribute('data-row-id')!];
  const b = tr.querySelector('button[aria-expanded]');
  return b ? [`# ${(b.textContent ?? '').replace(/\d+$/, '').trim()}`] : [];
});
const rows = () => drawn().filter((x) => !x.startsWith('#'));
const shows = (sid: string) => waitFor(() => expect(rows()).toContain(k(sid)), { timeout: 5000 });
const rowEl = (sid: string) => document.querySelector(`tr[data-row-id="${k(sid)}"]`) as HTMLElement;
const partial = () => screen.queryByText(strings['list.partial']);
const NO_CHATS = /^No chats (yet|on these computers)/;

function browserOnline(on: boolean) {
  Object.defineProperty(window.navigator, 'onLine', { value: on, configurable: true });
  window.dispatchEvent(new Event(on ? 'online' : 'offline'));
}

beforeEach(() => {
  Object.defineProperty(HTMLElement.prototype, 'clientWidth', { configurable: true, get: () => 1300 });
});
afterEach(() => {
  cleanup();
  queryClient.clear();
  vi.useRealTimers();
  browserOnline(true);
  onlineManager.setOnline(true);
  delete (HTMLElement.prototype as { clientWidth?: number }).clientWidth;
});

describe('the rows', () => {
  it("Needs you first, then the days; a Bot's own chat and drafts are not listed, and no total is claimed", async () => {
    await open();
    await shows('s-today');
    await shows('s-wait');
    const d = drawn();
    expect(d.slice(0, 2)).toEqual([`# ${strings['group.needs']}`, k('s-wait')]);
    expect(d).toContain(`# ${strings['group.today']}`);
    expect(d).toContain(`# ${strings['group.older']}`);
    for (const hidden of ['s-bot', 's-botown', 's-draft']) expect(rows()).not.toContain(k(hidden));
    expect(screen.queryByText(/Showing \d+ of/)).toBeNull();
    // Its one filter would be the folder itself.
    expect(screen.queryByRole('button', { name: /filter/i })).toBeNull();
  });

  it('a chat of another folder is not listed', async () => {
    const w = world();
    w.sessions = w.sessions.map((s) => (s.id === 's-claude' ? { ...s, cwd: '/srv/other' } : s));
    await open({ world: w });
    await shows('s-today');
    expect(rows()).not.toContain(k('s-claude'));
  });

  it('a saved approval is in Needs you, while a missed one has only a quiet label', async () => {
    await open({ world: world({ gates: [], sessions: [
      { id: 'saved', first_message: 'Review edits', card_status: 'waiting', cwd: FOLDER },
      { id: 'late', first_message: 'List files', card_status: 'not_decided', cwd: FOLDER },
    ] }) });
    expect(await screen.findByText(strings['mark.notDecided'])).toBeInTheDocument();
    expect(screen.getAllByRole('img', { name: strings['mark.needs'] })).toHaveLength(1);
    expect(rows()[0]).toBe(k('saved'));
  });

  it("marks and tags: running, waiting, the Bot's name, Claude Code; no chat is read by itself for them, paged by last activity", async () => {
    await open();
    expect((await screen.findAllByRole('img', { name: strings['mark.running'] })).length).toBeGreaterThan(0);
    expect(screen.getByRole('img', { name: strings['mark.needs'] })).toBeInTheDocument();
    expect(await screen.findByText(strings['tag.bot'].replace('{{name}}', BOT))).toBeInTheDocument();
    expect(within(rowEl('s-claude')).getByText(strings['tag.claude'])).toBeInTheDocument();
    await act(async () => { await new Promise((r) => setTimeout(r, 300)); });
    expect(stateReads()).toHaveLength(0);
    expect(sent.filter((r) => /\/bots\/[^/]+\/delegates$/.test(r.path))).toHaveLength(0);
    expect(gets('/sessions').length).toBeGreaterThan(0);
    for (const r of gets('/sessions')) expect(r.query.order).toBe('last_active');
  });

  it('a chat of a Bot that the Bots read does not name is tagged Bot, without a name', async () => {
    await open({ world: world({ bots: [{ id: 'ghost', name: 'Ghost', delegates: ['s-delegate'], unlisted: true }] }) });
    expect(await screen.findByText(strings['tag.botUnnamed'], { exact: true })).toBeInTheDocument();
  });

  it('a row opens its chat by the one link: the computer, its realm and the chat', async () => {
    const router = await open();
    await shows('s-today');
    await userEvent.click(within(rowEl('s-today')).getByText('Fix the failing sign-up tests'));
    await waitFor(() => expect(router.state.location.pathname).toBe('/ai/c/s-today'));
    expect(router.state.location.search).toMatchObject({ computer: HANDLE, realm: PERSONAL });
  });
});

describe('waiting chats beyond those read', () => {
  it('a page that left some out says "and more"; Show more waiting reads again', async () => {
    const w = world({ gates: [{ session_id: 's-wait' }, { session_id: 's-old' }], omitted: 1 });
    await open({ world: w });
    expect(await screen.findByText(strings['group.needsMore'].trim())).toBeInTheDocument();
    // The words run on into the line about what may be missing; the button stands after both.
    const text = document.body.textContent ?? '';
    expect(text).toContain(strings['group.needsMore'] + strings['list.partial']);
    expect(text.indexOf(strings['group.needsMoreShow'])).toBeGreaterThan(text.indexOf(strings['list.partial']));
    const before = gets('/gates').length;
    w.omitted = 0;
    await userEvent.click(screen.getByRole('button', { name: strings['group.needsMoreShow'] }));
    await waitFor(() => expect(gets('/gates').length).toBeGreaterThan(before));
    await waitFor(() => expect(screen.queryByText(strings['group.needsMore'].trim())).toBeNull());
    expect(rows().slice(0, 2).sort()).toEqual([k('s-old'), k('s-wait')].sort());
  });

  it('each press of Show more waiting reads 20 more, then the next page; chats that are gone are no failure', async () => {
    await open({ world: world({ gates: Array.from({ length: 101 }, (_, i) => ({ session_id: i === 100 ? 's-old' : `gone-${i}` })) }) });
    const paged = () => gets('/gates').some((r) => r.query.page === '2');
    await waitFor(() => expect(goneReads()).toBe(20));
    for (let press = 1; press <= 5 && !paged(); press++) {
      const before = goneReads();
      await userEvent.click(await screen.findByRole('button', { name: strings['group.needsMoreShow'] }));
      await waitFor(() => expect(goneReads() > before || paged()).toBe(true));
      expect(goneReads() - before).toBeLessThanOrEqual(20);
    }
    await waitFor(() => expect(paged()).toBe(true));
    expect(screen.queryByText(strings['group.needsUnknown'].trim())).toBeNull();
  });
});

describe('what is read, and when again', () => {
  it('an older agent (rows without a state): reads the state of at most 20 chats of the last 30 minutes, and marks them from it', async () => {
    const w = world({ older: true });
    for (let i = 0; i < 25; i++) w.sessions.push({ id: `busy-${i}`, first_message: `task ${i}`, cwd: FOLDER, last_request_at: ago(i * 1000) });
    await open({ world: w });
    await waitFor(() => expect(stateReads().length).toBe(20));
    const ids = stateReads().map((r) => r.path.split('/').slice(-2)[0]);
    expect(new Set(ids).size).toBe(20);
    expect(ids).not.toContain('s-old');
    expect(ids).not.toContain('s-wait');
  });

  it('an older agent: the running mark comes from that read', async () => {
    await open({ world: world({ older: true }) });
    expect((await screen.findAllByRole('img', { name: strings['mark.running'] })).length).toBeGreaterThan(0);
    expect(stateReads().length).toBeGreaterThan(0);
  });

  it('the chats are read again when their token moves, the waiting ones when theirs moves; an unchanged token reads nothing', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    const w = world();
    await open({ world: w });
    await waitFor(() => expect(gets('/changes').length).toBe(1));
    await waitFor(() => expect(gets('/sessions').length).toBe(1));
    const s0 = gets('/sessions').length, g0 = gets('/gates').length;
    const tick = () => act(async () => { await vi.advanceTimersByTimeAsync(FEED_MS + 10); });
    await tick();
    await waitFor(() => expect(gets('/changes').length).toBe(2));
    expect([gets('/sessions').length, gets('/gates').length]).toEqual([s0, g0]);
    w.tokens = { ...w.tokens, sessions: 'c1:s2' };
    await tick();
    await waitFor(() => expect(gets('/sessions').length).toBe(s0 + 1));
    expect(gets('/gates').length).toBe(g0);
    w.tokens = { ...w.tokens, gates: 'c1:g2' };
    await tick();
    await waitFor(() => expect(gets('/gates').length).toBe(g0 + 1));
  });

  it('All realms: no change feed (it takes one realm), so the list is read again every 30 s', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    await open({}, { realm: 'all' });
    await waitFor(() => expect(gets('/sessions').length).toBe(1));
    expect(gets('/changes')).toHaveLength(0);
    await act(async () => { await vi.advanceTimersByTimeAsync(SLOW_MS + 10); });
    await waitFor(() => expect(gets('/sessions').length).toBe(2));
  });

  it('an agent bound to one realm that refuses "all" is read again in its own', async () => {
    await open({ pinned: true }, { realm: 'all' });
    expect((await screen.findAllByText('Fix the failing sign-up tests')).length).toBeGreaterThan(0);
    expect(sent.some((r) => r.route === chatRoutes.sessionsHere)).toBe(true);
    await waitFor(() => expect(sent.some((r) => r.route === chatRoutes.gatesHere)).toBe(true));
  });
});

describe('what it says while something could not be read: never "No chats"', () => {
  type Stall = NonNullable<ChatRuleOpts['stall']>;
  type Want = 'none' | 'partial' | 'clean';
  interface Case { name: string; world: Partial<ChatWorld>; stall?: Stall; before?: Want; then?: (stall: Stall) => Promise<void>; want: Want; more?: boolean }
  const chat = (id: string, i: number, cwd = FOLDER) => ({ id, first_message: `chat ${i}`, cwd, last_request_at: ago((i + 1) * 60_000) });
  const none = { sessions: [], gates: [] }, one = { sessions: [chat('s-1', 1)], gates: [] };
  const drafts = { sessions: Array.from({ length: 51 }, (_, i) => ({ id: `d-${i}`, cwd: FOLDER, started_at: ago(i * 1000), last_request_at: ago(i * 1000) })), gates: [] };
  const ghost = [{ session_id: 's-ghost' }];
  const late = { sessions: [], gates: [...Array.from({ length: 20 }, (_, i) => ({ session_id: `gone-${i}` })), { session_id: 's-late' }], unlisted: [{ ...chat('s-late', 0), first_message: 'late chat' }] };
  const reread = () => act(async () => { void queryClient.refetchQueries(); await new Promise((r) => setTimeout(r, 80)); });
  const showMore = () => screen.findByRole('button', { name: strings['all.showMore'] });
  const paged = () => waitFor(() => expect(gets('/sessions').some((r) => r.query.page === '2')).toBe(true));

  const cases: Case[] = [
    { name: 'every read answered, no chat', world: none, want: 'none' },
    { name: 'every read answered, one chat', world: one, want: 'clean' },
    { name: 'the next page still read', world: drafts, stall: { pages: 'pending' }, want: 'none', more: true },
    { name: 'the next page failed', world: drafts, stall: { pages: 'failed' }, want: 'none', more: true },
    { name: 'the waiting ones still read', world: none, stall: { gates: 'pending' }, want: 'none' },
    { name: 'the waiting ones failed', world: none, stall: { gates: 'failed' }, want: 'none' },
    { name: 'a waiting chat still read', world: { ...none, gates: ghost }, stall: { waiting: 'pending' }, want: 'none' },
    { name: 'a waiting chat failed', world: { ...none, gates: ghost }, stall: { waiting: 'failed' }, want: 'none' },
    { name: 'a waiting chat gone', world: { ...none, gates: ghost }, want: 'none' },
    { name: 'the waiting ones read again, still out', world: one, before: 'clean', then: async (s) => { s.gates = 'pending'; await reread(); }, want: 'partial' },
    { name: 'the chats read again, still out', world: one, before: 'clean', then: async (s) => { s.sessions = 'pending'; await reread(); }, want: 'partial' },
    { name: 'a waiting chat gone, then failed', world: { ...one, gates: ghost }, before: 'clean', then: async (s) => { s.waiting = 'failed'; await act(async () => { await queryClient.refetchQueries(); }); }, want: 'partial' },
    { name: 'chats shown, the next page failed', world: { sessions: Array.from({ length: 51 }, (_, i) => chat(`s-${i}`, i)), gates: [] }, stall: { pages: 'failed' }, then: async () => { await userEvent.click(await showMore()); await paged(); }, want: 'partial' },
    { name: 'a re-read paused offline', world: one, before: 'clean', then: async () => { onlineManager.setOnline(false); await reread(); }, want: 'partial' },
    { name: 'offline while nothing is read', world: one, before: 'clean', then: async () => { act(() => browserOnline(false)); }, want: 'partial' },
    { name: 'no chat, a next page, and the waiting ones failed', world: drafts, stall: { gates: 'failed' }, want: 'none', more: true },
    { name: 'the 21st waiting chat is the first to show: Refresh reads it', world: late, before: 'none', then: async () => {
      await userEvent.click(screen.getByRole('button', { name: strings['list.refresh'] }));
      await waitFor(() => expect(sent.some((r) => r.path.endsWith('/sessions/s-late'))).toBe(true));
    }, want: 'clean' },
    { name: 'the change feed fails', world: one, stall: { feed: 'failed' }, want: 'partial' },
    { name: 'the change feed fails after a whole answer', world: one, before: 'clean', then: async (s) => { s.feed = 'failed'; await reread(); }, want: 'partial' },
  ];

  async function says(want: Want, more = false) {
    if (want === 'none') {
      expect(await screen.findByText(strings['empty.none'])).toBeInTheDocument();
      expect(screen.getByRole('button', { name: strings['list.refresh'] })).toBeInTheDocument();
      if (more) await showMore();
    } else {
      await waitFor(() => expect(rows().length).toBeGreaterThan(0));
      if (want === 'clean') await waitFor(() => expect(partial()).toBeNull());
      else {
        const line = (await screen.findByText(strings['list.partial'], undefined, { timeout: PENDING_NOTE_MS + 3000 })).closest('[role="status"]') as HTMLElement;
        expect(within(line).getByRole('button', { name: strings['list.refresh'] })).toBeInTheDocument();
        // Under the list, once.
        expect(screen.getByRole('table').compareDocumentPosition(line) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
        expect(screen.getAllByText(strings['list.partial'])).toHaveLength(1);
      }
    }
    expect(screen.queryByText(NO_CHATS)).toBeNull();
  }

  it.each(cases)('$name: $want', async (c) => {
    const stall: Stall = { ...c.stall };
    await open({ world: world(c.world), stall });
    if (c.before) await says(c.before);
    if (c.then) await c.then(stall);
    await says(c.want, c.more);
    // Every chance for a wrong claim: the reads settle, the list is drawn again.
    await act(async () => { await new Promise((r) => setTimeout(r, 120)); });
    expect(screen.queryByText(NO_CHATS)).toBeNull();
    if (c.want === 'partial') expect(partial()).toBeInTheDocument();
  });

  it('a re-read in flight says nothing for the first second and a half, then the line, announced', async () => {
    const stall: Stall = {};
    await open({ world: world(one), stall });
    await says('clean');
    stall.sessions = 'pending';
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
    await act(async () => { void queryClient.refetchQueries(); await vi.advanceTimersByTimeAsync(80); });
    expect(partial()).toBeNull();
    await act(async () => { await vi.advanceTimersByTimeAsync(PENDING_NOTE_MS - 90); });
    expect(partial()).toBeNull();
    await act(async () => { await vi.advanceTimersByTimeAsync(10); });
    expect(partial()?.closest('[role="status"]')).not.toBeNull();
  });

  it('a failed read, or going offline, is said at once', async () => {
    await open({ world: world(one), stall: { gates: 'failed' } });
    await waitFor(() => expect(rows().length).toBeGreaterThan(0));
    expect(await screen.findByText(strings['list.partial'], undefined, { timeout: PENDING_NOTE_MS - 300 })).toBeInTheDocument();
    cleanup();
    queryClient.clear();
    await open({ world: world(one) });
    await says('clean');
    act(() => browserOnline(false));
    await reread();
    expect(await screen.findByText(strings['list.partial'], undefined, { timeout: PENDING_NOTE_MS - 300 })).toBeInTheDocument();
  });

  it('waiting chats that could not be checked are said, and Refresh ends it', async () => {
    const down = { on: true };
    await open({ gatesDown: down });
    const words = await screen.findByText(strings['group.needsUnknown'].trim());
    down.on = false;
    await userEvent.click(within(words.closest('[role="status"]') as HTMLElement).getByRole('button', { name: strings['list.refresh'] }));
    await waitFor(() => expect(screen.queryByText(strings['group.needsUnknown'].trim())).toBeNull());
  });

  const split = { sessions: Array.from({ length: 51 }, (_, i) => chat(`s-${i}`, i, i === 0 || i === 50 ? FOLDER : '/srv/other')), gates: [] };
  it.each([
    { name: 'nothing waits', over: {} as Partial<ChatWorld>, stall: undefined, words: null },
    { name: 'more wait than were read', over: { gates: Array.from({ length: 21 }, (_, i) => ({ session_id: `gone-${i}` })) }, stall: undefined, words: strings['group.needsMore'] },
    { name: 'the waiting ones failed', over: {}, stall: { gates: 'failed' } as Stall, words: strings['group.needsUnknown'] },
  ])('the next page is offered in the one line, $name', async ({ over, stall, words }) => {
    await open({ world: world({ ...split, ...over }), ...(stall ? { stall } : {}) });
    await waitFor(() => expect(rows()).toEqual([k('s-0')]));
    const line = (await screen.findByText(strings['list.partial'], undefined, { timeout: 5000 })).closest('[role="status"]') as HTMLElement;
    if (words) expect(within(line).getByText(words.trim())).toBeInTheDocument();
    await userEvent.click(within(line).getByRole('button', { name: strings['all.showMore'] }));
    await waitFor(() => expect(rows()).toEqual([k('s-0'), k('s-50')]));
  });
});

describe("a row's own menu", () => {
  const change = (method: string) => sent.filter((r) => r.method === method && /\/sessions\/[^/]+$/.test(r.path));
  const lists = () => gets('/sessions').length;
  const held = { release: () => {} };
  type Kind = 'rename' | 'delete';
  const rule = (kind: Kind, how: 'ok' | 'gone' | 'held' = 'ok') => reply(agent.sessionRoutes[kind], (r) => {
    sent.push(r);
    const ok = answers.ok({ status: 'ok', ...(kind === 'rename' ? { name: (r.body as { name?: string } | undefined)?.name ?? '' } : { closed: true, hard: true }) });
    if (how === 'gone') return answers.refused(404, 'not_found');
    return how === 'held' ? new Promise<void>((done) => { held.release = done; }).then(() => ok) : ok;
  });
  async function press(kind: Kind) {
    await userEvent.click(within(rowEl('s-today')).getByRole('button', { name: 'Row actions' }));
    await userEvent.click(await screen.findByRole('menuitem', { name: kind === 'rename' ? /Rename/ : /Delete/ }));
    const d = await screen.findByRole('alertdialog');
    if (kind === 'rename') {
      await userEvent.clear(within(d).getByRole('textbox'));
      await userEvent.type(within(d).getByRole('textbox'), 'Sign-up work');
    } else expect(d.textContent).toContain(menuStrings['delete.bodyOn'].replace('{{computer}}', 'atlas'));
    await userEvent.click(within(d).getByRole('button', { name: kind === 'rename' ? 'Rename' : 'Delete chat' }));
    return d;
  }

  it('has Rename, Export, Close and Delete; opening one neither opens the chat nor sends', async () => {
    const router = await open({}, { first: [rule('rename')] });
    await shows('s-today');
    await userEvent.click(within(rowEl('s-today')).getByRole('button', { name: 'Row actions' }));
    expect((await screen.findAllByRole('menuitem')).map((x) => x.textContent ?? '')).toEqual([expect.stringContaining('Rename'), expect.stringContaining('Export'), expect.stringContaining('Close'), 'Copy', expect.stringContaining('Delete')]);
    await userEvent.click(screen.getByRole('menuitem', { name: /Rename/ }));
    expect(await screen.findByRole('alertdialog')).toBeInTheDocument();
    expect(router.state.location.pathname).toBe('/ai');
    expect(change('PATCH')).toEqual([]);
  });

  it.each([['rename', 'PATCH'], ['delete', 'DELETE']] as const)('%s: sent once to the list\'s computer, and the list is read again', async (kind, method) => {
    await open({}, { first: [rule(kind)] });
    await shows('s-today');
    const before = lists();
    await press(kind);
    await waitFor(() => expect(change(method)).toHaveLength(1));
    expect(change(method)[0]!.path).toContain('/sessions/s-today');
    expect(change(method)[0]!.target?.container.id).toBe(atlas.id);
    if (kind === 'rename') expect(change(method)[0]!.body).toEqual({ name: 'Sign-up work' });
    await waitFor(() => expect(lists()).toBeGreaterThan(before));
    await waitFor(() => expect(screen.queryByRole('alertdialog')).toBeNull());
    expect(change(method)).toHaveLength(1);
  });

  it('a delete answered "not found" says that nothing was deleted, and the list is read again', async () => {
    await open({}, { first: [rule('delete', 'gone')] });
    await shows('s-today');
    const before = lists();
    const d = await press('delete');
    await waitFor(() => expect(within(d).getByText('This chat could not be found for you. Nothing was deleted.')).toBeInTheDocument());
    await waitFor(() => expect(lists()).toBeGreaterThan(before));
  });

  it.each([['rename', 'PATCH'], ['delete', 'DELETE']] as const)('a %s that ends after the realm changed reads nothing of the new realm', async (kind, method) => {
    await open({}, { realm: PERSONAL, first: [rule(kind, 'held')] });
    await shows('s-today');
    await press(kind);
    await waitFor(() => expect(change(method)).toHaveLength(1));
    await act(async () => { setRealm(ACME); await new Promise((r) => setTimeout(r, 100)); });
    const before = lists();
    await act(async () => { held.release(); await new Promise((r) => setTimeout(r, 100)); });
    expect(lists()).toBe(before);
  });

  it('while its computer has no name yet a row has no menu (no chat could be named)', async () => {
    await open({}, { handle: '' });
    await shows('s-today');
    expect(within(rowEl('s-today')).queryByRole('button', { name: 'Row actions' })).toBeNull();
  });
});
