// A chat that belongs to a Bot says so in its header, always, and leads to that Bot in one press: "Task of <Bot>" or "<Bot>'s
// chat". Only the very Bot the chat's own row names counts: the same computer, the same realm, the same instance. A Bot that was
// deleted or cannot be read is said in words, never a dead link; where too little is known nothing is said. Through the tab's
// routes on real core (fixture transport).
import { answers, bootFixtureCore, botGetRoute, botsListRoute, chooseComputer, fixtureWorld, queryClient, reply, type ChatOrigin, type FixtureRule } from '@core';
import { setRealm } from '@core/ctx';
import { can, provideActiveConversations, type ActiveConversationProvider, type ActiveSource, type CapFacts, type ConvSnapshot, type ShellData } from '@kit';
// eslint-disable-next-line no-restricted-imports -- the app's own reading of an address, a test harness, not page code
import { parseSearch, stringifySearch } from '@app/pageRouter';
// eslint-disable-next-line no-restricted-imports -- the shell's data and pages, a test harness, not page code
import { ShellDataProvider } from '@shell/context';
// eslint-disable-next-line no-restricted-imports -- the pages this load serves, a test harness, not page code
import { PagesProvider } from '@shell/pageLinks';
// eslint-disable-next-line no-restricted-imports -- a router harness for the tab's routes, not page code
import { createMemoryHistory, createRootRoute, createRoute, createRouter, Outlet, RouterProvider } from '@tanstack/react-router';
// eslint-disable-next-line no-restricted-imports -- the app's link bridge, a test harness, not page code
import { RouterProvider as AriaRouterProvider } from 'react-aria-components';
// eslint-disable-next-line no-restricted-imports -- a test harness for the view, not page code
import { QueryClientProvider } from '@tanstack/react-query';
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import '@app/fixtures';
import { links as bots } from '../../bots/links';
import { chatLink } from '../links';
import AiTab from '../tab';
import { ChatBot } from './ChatBot';
import { forgetOpenChat } from './chatComputer';
import { chatRules, chatWorld, type ChatWorld } from './fixtures.chats';
import strings from './ChatBot.strings.en.json';

const atlas = fixtureWorld.computers[0]!;
const HANDLE = `atlas.${atlas.id.slice(-4)}`;
const PERSONAL = fixtureWorld.realms[0]!.id;
const ACME = fixtureWorld.realms[1]!.id;
const BOT = fixtureWorld.bots[0]!.name;
const UID = `uid-${BOT}`;
const AT = { project: { id: atlas.project_id }, container: { id: atlas.id, server_name: atlas.server_name } };
const KEY = `${atlas.id}~${PERSONAL}~${BOT}`;
const shell: ShellData = { realms: [], realmId: PERSONAL, computers: [{ id: atlas.id, name: 'atlas', running: true }] as ShellData['computers'] };
const said = (key: keyof typeof strings, bot = BOT) => strings[key].replace('{{bot}}', bot);

const FACTS: CapFacts = {
  mode: 'read', backend: 'native', reach: 'ok', state: 'idle', daemonPaused: false, approval: 'unknown', firstTurnStarted: true,
  turn: false, gate: 'none', gateBlocked: false, decisionPending: false, queued: false, children: false, shells: false, unsettledSends: 0,
  prereq: { journal: false, recovery: false, attachment: false, approver: 'missing' },
};
const SNAP: ConvSnapshot = {
  facts: FACTS, turnConfirmed: true, title: 'Answer the support ticket', gates: [],
  blocks: [{ k: 'user', key: 'u1', sender: 'bot', text: 'Answer the ticket, please.', at: 1000 }],
  meta: { computer: HANDLE, realm: PERSONAL, status: 'idle' },
};
const done = async () => ({ k: 'done' as const });
const provider = (refuse = false): ActiveConversationProvider => ({
  open(_account, ref) {
    if (refuse) return null;
    const source: ActiveSource = {
      kind: 'session', ref, snapshot: () => SNAP, subscribe: () => () => {}, watch: () => {}, can: (a) => can(a, FACTS),
      send: done, stop: done, decide: done, answer: done, check: done, dismissDecision: () => {}, canDismiss: () => false, stopTrackingTrim: () => {},
    };
    return { source, release: () => {} };
  },
});

interface Opened { world?: ChatWorld; pre?: FixtureRule[]; pages?: 'none'; refuse?: boolean }
async function open(path: string, o: Opened = {}) {
  bootFixtureCore({ rules: [...(o.pre ?? []), ...chatRules(o.world ? { world: o.world } : {})] });
  provideActiveConversations(provider(o.refuse));
  act(() => chooseComputer(atlas));
  // The kit's links go through the router, as app/pageRouter.tsx AriaBridge has it.
  const root = createRootRoute({
    component: () => <AriaRouterProvider navigate={(to) => void router.navigate({ href: to } as never)}><Outlet /></AriaRouterProvider>,
  });
  const routeTree = root.addChildren([
    createRoute({ getParentRoute: () => root, path: 'ai/$', component: AiTab }),
    createRoute({ getParentRoute: () => root, path: 'bots', component: () => <h1>The Bots page</h1> }),
  ]);
  const history = createMemoryHistory({ initialEntries: [path] });
  const router = createRouter({ routeTree, history, parseSearch, stringifySearch });
  const app = <main id="hub-main"><QueryClientProvider client={queryClient}><RouterProvider router={router} /></QueryClientProvider></main>;
  await act(async () => {
    render(<ShellDataProvider value={shell}>{o.pages === 'none' ? <PagesProvider pages={[]}>{app}</PagesProvider> : app}</ShellDataProvider>);
    await router.load();
  });
  return { at: () => history.location.href };
}
const chat = (sid: string) => chatLink({ computer: HANDLE, realm: PERSONAL, sid });
const press = (name: string) => act(async () => { fireEvent.click(screen.getByRole('link', { name }), { button: 0 }); });
const params = (link: HTMLElement) => parseSearch((link.getAttribute('href') ?? '').split('?')[1] ?? '');
/** The open chat's header. */
const head = () => screen.getByRole('heading', { name: SNAP.title! }).closest('header')!;

/** The header's line drawn alone, with nothing but what the chat's row says. Counts what is asked of the agent. */
async function alone(origin: Partial<ChatOrigin>, o: { realm?: string; shown?: string; pages?: 'none'; botRealm?: string } = {}) {
  const asked: string[] = [];
  const world = chatWorld();
  const own = { ...world, bots: world.bots.map((b) => ({ ...b, realm: o.botRealm ?? PERSONAL })) };
  // Notes the read, and leaves its answer to the world's own rule.
  const noted = reply(botsListRoute, () => answers.ok({ items: [] }), { when: () => { asked.push('list'); return false; } });
  // The list of the realm shown leaves out a Bot of another one: that Bot is asked for by itself, in its own realm.
  const single = reply(botGetRoute, (r) => (r.realm === o.botRealm ? answers.ok({ id: BOT, uid: UID, name: BOT, realm: o.botRealm }) : answers.refused(404, 'not_found')));
  bootFixtureCore({ rules: [noted, ...(o.botRealm ? [single] : []), ...chatRules({ world: own })] });
  act(() => { chooseComputer(atlas); setRealm(o.shown ?? PERSONAL); });
  const Head = () => <><p>drawn</p><ChatBot at={AT} realm={o.realm ?? PERSONAL} origin={{ botId: BOT, uid: UID, realm: PERSONAL, ref: 'work-1', ...origin }} /></>;
  const router = createRouter({ routeTree: createRootRoute({ component: Head }), history: createMemoryHistory({ initialEntries: ['/'] }) });
  const app = <QueryClientProvider client={queryClient}><RouterProvider router={router} /></QueryClientProvider>;
  await act(async () => { render(o.pages === 'none' ? <PagesProvider pages={[]}>{app}</PagesProvider> : app); await router.load(); });
  await screen.findByText('drawn');
  return { asked };
}
/** The Bot left GET /bots, and asked for by itself it answers so. */
const oneBot = (status: number, body: unknown = {}): FixtureRule => reply(botGetRoute, () => ({ status, body }));

beforeEach(() => {
  forgetOpenChat();
  Object.defineProperty(HTMLElement.prototype, 'clientWidth', { configurable: true, get: () => 1300 });
});
afterEach(() => {
  cleanup();
  provideActiveConversations(null);
  queryClient.clear();
  delete (HTMLElement.prototype as { clientWidth?: number }).clientWidth;
});

describe('a chat of a Bot (a fresh link, the chat list, a reload)', () => {
  it('an agent a Bot started says for whom it works and leads to that Bot', async () => {
    const hub = await open(chat('s-delegate'));
    const link = await screen.findByRole('link', { name: said('task') });
    expect(params(link)).toEqual({ sel: KEY });
    expect(document.querySelector('[data-author="bot"]')).toHaveTextContent(BOT);
    await press(said('task'));
    await screen.findByText('The Bots page');
    // The router writes "~" as %7E.
    expect(decodeURIComponent(hub.at())).toBe(bots.item(KEY));
  });

  it('the Bot\'s own chat says so and leads to the Bot', async () => {
    await open(chat('s-botown'));
    expect(params(await screen.findByRole('link', { name: said('chat') }))).toEqual({ sel: KEY });
  });

  it('the chat cannot be shown, but its row can be read: whose it is stands there too', async () => {
    await open(chat('s-delegate'), { refuse: true });
    expect(await screen.findByRole('link', { name: said('task') })).toBeInTheDocument();
  });

  it('any other chat says nothing', async () => {
    await open(chat('s-today'));
    // Its own title comes with its row, which is also what would name a Bot. The page may draw its header anew after that, so the
    // header is looked up again once the reads have had time to land.
    const title = { name: /Fix the failing sign-up tests/ };
    await screen.findByRole('heading', title);
    await act(async () => { await new Promise((r) => setTimeout(r, 200)); });
    const own = screen.getByRole('heading', title).closest('header')!;
    expect(own).toBeInTheDocument();
    expect(own.textContent).not.toMatch(new RegExp(`${BOT}|Bot`));
  });

  // A computer can be in several realms: its chat opens while another one is shown, and the Bots page shows only that one's.
  it.each([
    ['another realm shown: the link takes the Bot\'s realm along', ACME, PERSONAL, PERSONAL],
    ['a Global Bot while a realm is shown: the link asks for All realms, which shows it', PERSONAL, 'global', 'all'],
    ['All realms shown: it shows every Bot already', 'all', PERSONAL, undefined],
  ])('%s', async (_name, shown, botRealm, open_realm) => {
    await alone({ realm: botRealm }, { realm: botRealm, shown, botRealm });
    expect(params(await screen.findByRole('link', { name: said('task') }))).toEqual({ sel: `${atlas.id}~${botRealm}~${BOT}`, ...(open_realm ? { open_realm } : {}) });
  });

  it('where this load has no Bots page nothing is offered, and nothing is asked for it', async () => {
    const { asked } = await alone({}, { pages: 'none' });
    expect(screen.queryByText(said('task'))).toBeNull();
    expect(asked).toEqual([]);
  });
});

describe('only the very Bot the chat names', () => {
  it('a row that does not say which instance: nothing, and nothing is asked', async () => {
    const { asked } = await alone({ uid: '' });
    expect(document.body.textContent).toBe('drawn');
    expect(asked).toEqual([]);
  });

  it('a row that names no realm: nothing', async () => {
    const { asked } = await alone({ realm: '' });
    expect(document.body.textContent).toBe('drawn');
    expect(asked).toEqual([]);
  });

  it('a Bot of another realm than the chat: words, no link', async () => {
    await alone({ realm: ACME });
    expect(await screen.findByText(said('elsewhere'))).toBeInTheDocument();
    expect(screen.queryByRole('link')).toBeNull();
  });
});

describe('a Bot that cannot be opened: words, never a dead link', () => {
  const gone = (): ChatWorld => { const w = chatWorld(); return { ...w, bots: w.bots.map((b) => ({ ...b, unlisted: true })) }; };
  const none = () => expect(screen.queryByRole('link', { name: new RegExp(BOT) })).toBeNull();

  it('deleted', async () => {
    await open(chat('s-delegate'), { world: gone(), pre: [oneBot(404, { error: { code: 'not_found' } })] });
    expect(await screen.findByText(said('gone'))).toBeInTheDocument();
    none();
  });

  it('deleted, and another one made under its name: not that one', async () => {
    const same = reply(botsListRoute, () => answers.ok({ items: [{ id: BOT, uid: 'uid-new', name: BOT, realm: PERSONAL }], meta: { total: 1 } }));
    await open(chat('s-delegate'), { pre: [same] });
    expect(await screen.findByText(said('gone'))).toBeInTheDocument();
    none();
  });

  it('it cannot be read', async () => {
    await open(chat('s-delegate'), { pre: [reply(botsListRoute, () => answers.refused(500, 'internal_error')), oneBot(500)] });
    expect(await screen.findByText(said('unread'))).toBeInTheDocument();
    none();
  });
});
