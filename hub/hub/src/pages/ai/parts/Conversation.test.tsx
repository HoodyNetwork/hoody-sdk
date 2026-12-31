// The open chat on /ai/c/<sid>, through the tab's routes on real core
// (fixture transport). The ACTIVE source comes from the chat's own reference and the computer the top bar shows (a provider
// registered as Ask registers its own); the transcript and its gate show; Send, Stop and the gate's buttons act only when the
// source's capability allows and otherwise say why; an outcome without proof stays "may have gone through". Details holds
// Usage, read for this chat's id and realm; leaving the chat lets the source go; with no source the chat's header says why.
import { agent, answers, bootFixtureCore, chooseComputer, chooseNoComputer, containersRoute, fixtureWorld, providers, queryClient, reply, type FixtureRequest, type FixtureRule } from '@core';
import { setRealm, snapshot as coreNow } from '@core/ctx';
import { pin } from '@core/realm';
import { installTransport, transport, type CallMeta, type Transport } from '@core/transport';
import {
  can, provideActiveConversations, type ActiveConversationProvider, type ActiveSource, type CapFacts, type ConvRef, type ConvSnapshot, type ForkOutcome, type ForkRowView, type SendOutcome,
  type ShellData, type ShownComputer,
} from '@kit';
// eslint-disable-next-line no-restricted-imports -- the shell's data provider, a test harness for the computer name, not page code
import { ShellDataProvider } from '@shell/context';
// eslint-disable-next-line no-restricted-imports -- a router harness for the tab's routes, not page code
import { createMemoryHistory, createRootRoute, createRoute, createRouter, RouterProvider } from '@tanstack/react-router';
// eslint-disable-next-line no-restricted-imports -- a test harness for the view, not page code
import { onlineManager, QueryClientProvider } from '@tanstack/react-query';
import userEvent from '@testing-library/user-event';
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

// The toasts the page shows (Fork's outcomes), recorded; nothing else in this file reads a toast.
const toasts: { title: string; body?: string; tone?: string; action?: { label: string; onAction: () => unknown } }[] = [];
vi.mock('@kit/states/Toast', async (orig) => ({ ...(await orig<Record<string, unknown>>()), showToast: (c: (typeof toasts)[number]) => { toasts.push(c); return 'k'; } }));
import '@app/fixtures';
import AiTab from '../tab';
import { chatRules, chatWorld } from './fixtures.chats';
import paneStrings from './Pane.strings.en.json';
import strings from './Conversation.strings.en.json';
import { resetAttemptsForTests } from '@kit/agent/convComposer';
import { forkOrigins } from './forkOrigins';
import sv from '@kit/agent/SessionView.strings.en.json';
import talk from '@kit/chat/chat.strings.en.json';
import slim from '@kit/agent/slim/slim.strings.en.json';
import kc from '@kit/agent/Conversation.strings.en.json';
import menu from './ConvMenu.strings.en.json';
import fm from '@kit/agent/ForkMenu.strings.en.json';
import ti from './TrimItems.strings.en.json';
import td from './TrimDialog.strings.en.json';
import one from '../../bots/one/one.strings.en.json';
import sessionStrings from '@kit/agent/SessionTab.strings.en.json';
import pauseStrings from '@kit/agent/Pause.strings.en.json';
import { routes as aiRoutes } from '../routes';
import { chatLink, links } from '../links';
import { forgetOpenChat } from './chatComputer';
import { attemptKey, closeAttempts } from './closeAttempts';
import { deleteAttempts } from './deleteAttempts';
import { renameAttempts } from './renameAttempts';
import { trimAttempts } from './trimAttempts';
import { isOff } from '@app/testing';
import { agentRoutes } from '@core/agent/routes';

const atlas = fixtureWorld.computers[0]!;
const HANDLE = `atlas.${atlas.id.slice(-4)}`;
// Another computer of the Personal realm's list (stopped there): a chat on it opens on it, while the top bar keeps atlas.
const cedar = fixtureWorld.computer('cedar');
const CEDAR_HANDLE = `cedar.${cedar.id.slice(-4)}`;
const PERSONAL = fixtureWorld.realms[0]!.id;
const SID = 's-today';
const fill = (s: string, v: Record<string, string>) => s.replace(/\{\{(\w+)\}\}/g, (_, k: string) => v[k] ?? '');
let sent: FixtureRequest[] = [];
const shell: ShellData = { realms: [], realmId: PERSONAL, computers: [{ id: atlas.id, name: 'atlas', running: true }] as ShellData['computers'] };

const FACTS: CapFacts = {
  mode: 'read', backend: 'native', reach: 'ok', state: 'running', daemonPaused: false, approval: 'unknown', firstTurnStarted: true,
  turn: true, gate: 'confirm', gateBlocked: false, decisionPending: false, queued: false, children: false, shells: false, unsettledSends: 0,
  prereq: { journal: false, recovery: false, attachment: false, approver: 'missing' },
};
const SNAP: ConvSnapshot = {
  facts: FACTS,
  turnConfirmed: true,
  title: 'Fix the cart total',
  blocks: [
    { k: 'user', key: 'u1', text: 'Round the cart total half up, please.', at: 1000 },
    { k: 'reply', key: 'r1', text: 'Found it: the total rounds down in cart.ts.', streaming: false, final: true, cost: null, at: 2000 },
  ],
  gates: [{ key: 'g1', ref: { id: 'g1', generation: 1 }, gate: { kind: 'confirm', risk: 'exec', tool: 'bash', params: { command: 'npm test' } }, helper: false, addressing: false, held: null, decision: null }],
  meta: { computer: HANDLE, realm: PERSONAL, status: 'needs' },
};

const DONE: SendOutcome = { k: 'done' };
type Ops = Pick<ActiveSource, 'send' | 'stop' | 'decide' | 'answer' | 'check'>;
/** A scripted active source per open: every operation is a spy (done unless the test says otherwise), and `set` publishes a new
 *  snapshot to every open source. */
// `first`: a chat's own first snapshot (a new engine's), shown by that chat's source until the next set().
function provider(snap: ConvSnapshot = SNAP, o: { refuse?: boolean; ops?: Partial<Ops>; fork?: NonNullable<ActiveSource['fork']>; recover?: Pick<ActiveSource, 'checkFork' | 'hideFork' | 'forks'>; more?: Pick<ActiveSource, 'startComputer' | 'reopen'>; first?: (ref: ConvRef) => ConvSnapshot | undefined } = {}) {
  const opened: { account: string; ref: ConvRef; at: ShownComputer | null; release: ReturnType<typeof vi.fn> }[] = [];
  const firsts = new Set<() => void>();
  const ops = {
    send: vi.fn<Ops['send']>(async () => DONE), stop: vi.fn<Ops['stop']>(async () => DONE), decide: vi.fn<Ops['decide']>(async () => DONE),
    answer: vi.fn<Ops['answer']>(async () => DONE), check: vi.fn<Ops['check']>(async () => DONE),
  };
  Object.assign(ops, o.ops ?? {});
  let cur = snap;
  const subs = new Set<() => void>();
  const p: ActiveConversationProvider = {
    open(account, ref, at) {
      const release = vi.fn();
      opened.push({ account, ref, at, release });
      if (o.refuse) return null;
      let own = o.first?.(ref);
      firsts.add(() => { own = undefined; });
      const source: ActiveSource = {
        kind: 'session', ref, snapshot: () => own ?? cur, subscribe: (f) => { subs.add(f); return () => { subs.delete(f); }; }, watch: () => {}, can: (a) => can(a, cur.facts),
        send: (...a) => ops.send(...a), stop: (...a) => ops.stop(...a), decide: (...a) => ops.decide(...a), answer: (...a) => ops.answer(...a), check: (...a) => ops.check(...a),
        dismissDecision: () => {}, canDismiss: () => false,
        stopTrackingTrim: hold => set({ ...cur, blocks: cur.blocks.filter(b => b.trimHold !== hold) }),
        ...(o.fork ? { fork: (...a: Parameters<NonNullable<ActiveSource['fork']>>) => o.fork!(...a) } : {}),
        ...(o.recover ?? {}),
        ...(o.more ?? {}),
      };
      return { source, release };
    },
  };
  const set = (s: ConvSnapshot) => { cur = s; for (const c of firsts) c(); act(() => { for (const f of [...subs]) f(); }); };
  return { p, opened, ops, set };
}

// The next open() answers the agents list with a server error (Details → Session).
let agentsFail = false;
// While set, the agent answers every read of a chat with a server error, slowly (the header's model read included).
let liveFail = false;

async function open(path: string, sh: ShellData = shell, pre: FixtureRule[] = [], spy?: (m: CallMeta) => void) {
  sent = [];
  // The chat's usage read, recorded with the others.
  const usage = reply(agent.usageRoutes.session, (r) => { sent.push(r); return answers.ok({ items: [], totals: null, next_after_id: 0, has_more: false }); });
  // The agents list of Details → Session, recorded with the others.
  const failAgents = agentsFail; agentsFail = false;
  const agentsList = reply(aiRoutes.agents, (r) => { sent.push(r); return failAgents ? answers.refused(500, 'internal_error') : answers.ok({ items: [] }); });
  liveFail = false;
  const liveDown = reply(agentRoutes.session, (r) => { sent.push(r); return { ...answers.refused(500, 'internal_error'), delayMs: 4000 }; }, { when: () => liveFail });
  bootFixtureCore({ rules: [...pre, liveDown, ...chatRules({ onSend: (r) => sent.push(r) }), usage, agentsList] });
  // Every call the page makes, whichever rule answers it (or none): the call list test reads where each one went.
  if (spy) {
    const inner = transport();
    installTransport({
      fixture: true,
      hoody: (m, u, b, o, meta) => { spy(meta); return inner.hoody(m, u, b, o, meta); },
      fetch: (u, i, meta) => { spy(meta); return inner.fetch(u, i, meta); },
      ...(inner.socket ? { socket: (u: string, p: readonly string[], meta: CallMeta, on: Parameters<NonNullable<Transport['socket']>>[3]) => { spy(meta); return inner.socket!(u, p, meta, on); } } : {}),
    });
  }
  act(() => chooseComputer(atlas));
  // The tab drawn by the root over an empty `ai/$` route, as the app has it (app/pageRouter.tsx): with no route for the path, a
  // search change (navigate to '.') would go to '/', and the chat would be gone.
  const root = createRootRoute({ component: AiTab });
  const routeTree = root.addChildren([createRoute({ getParentRoute: () => root, path: 'ai/$', component: () => null })]);
  const router = createRouter({ routeTree, history: createMemoryHistory({ initialEntries: [path] }) });
  await act(async () => {
    render(
      <ShellDataProvider value={sh}>
        <main id="hub-main">
          <QueryClientProvider client={queryClient}><RouterProvider router={router} /></QueryClientProvider>
        </main>
      </ShellDataProvider>,
    );
    await router.load();
  });
  return router;
}
/** open() for a test that booted core itself (its own rules). */
async function openNoBoot(path: string) {
  act(() => chooseComputer(atlas));
  const router = createRouter({ routeTree: createRootRoute({ component: AiTab }), history: createMemoryHistory({ initialEntries: [path] }) });
  await act(async () => {
    render(
      <ShellDataProvider value={shell}>
        <main id="hub-main">
          <QueryClientProvider client={queryClient}><RouterProvider router={router} /></QueryClientProvider>
        </main>
      </ShellDataProvider>,
    );
    await router.load();
  });
  return router;
}
/** The chat's one head line: its title, how it stands, its folder and its computer. */
const headOf = () => document.querySelector<HTMLElement>('[data-chat-head]')!;
/** The message box's model button once it names the model the chat's agent reports (the fixture chats run on Hoody Free). */
const modelNamed = () => waitFor(() => {
  const b = document.querySelector<HTMLElement>('[data-model-box] button');
  expect(b).not.toBeNull();
  expect(b!).toHaveTextContent(providers.FREE_NAME);
  return b!;
}, { timeout: 5000 });
const chat = (computer = HANDLE, sid = SID) =>`/ai/c/${sid}?computer=${computer}&realm=${PERSONAL}`;

let width = 1300;
beforeEach(() => {
  width = 1300;
  forgetOpenChat();
  Object.defineProperty(HTMLElement.prototype, 'clientWidth', { configurable: true, get: () => width });
});
afterEach(() => {
  cleanup();
  resetAttemptsForTests();
  provideActiveConversations(null);
  queryClient.clear();
  delete (HTMLElement.prototype as { clientWidth?: number }).clientWidth;
});

describe('the open chat', () => {
  it('a chat that cannot be read shows its reason first and "Can\'t reach", never an empty Idle chat', async () => {
    const why = "Can't reach the agent on atlas.";
    const down: ConvSnapshot = { facts: { ...FACTS, reach: 'unreachable', state: 'loading', turn: false, gate: 'none' }, title: null, blocks: [{ k: 'line', key: 'reach', text: why, tone: 'bad' }], gates: [], meta: { computer: HANDLE, realm: PERSONAL, status: 'unreachable' } };
    provideActiveConversations(provider(down).p);
    await open(chat());
    expect(await screen.findByText(why)).toBeInTheDocument();
    expect(screen.getByText(talk['chat.state.unreachable'])).toBeInTheDocument();
    expect(screen.queryByText(talk['chat.state.working'])).toBeNull();
  });

  // A chat whose history is still being read says so; it is never drawn as an empty chat or as one that can't be read.
  it('a chat still being read shows "Reading this chat…" and a skeleton, never an empty chat or "can\'t be read"', async () => {
    const reading: ConvSnapshot = { facts: { ...FACTS, state: 'loading', turn: false, gate: 'none' }, title: null, blocks: [], gates: [], meta: { computer: HANDLE, realm: PERSONAL, status: 'loading' } };
    provideActiveConversations(provider(reading).p);
    await open(chat());
    // In the transcript (the Details panel's state line may say the same words).
    expect(await within(await screen.findByRole('log')).findByText('Reading this chat…')).toBeInTheDocument();
    expect(document.querySelector('[role="log"] [data-skeleton]')).not.toBeNull();
    expect(screen.queryByText(strings['conv.unavailable'])).toBeNull();
  });

  // A computer with no name yet says reading only while the computer list is still read; one that stays
  // nameless (gone from the list) is not "reading" forever.
  it('a nameless computer reads as "Reading this chat…" only while the computer list is loading', async () => {
    provideActiveConversations(null);
    await open(chat(), { ...shell, computers: [{ id: atlas.id, name: '', running: true }] as ShellData['computers'], computersRead: 'loading' });
    expect(await screen.findByText(strings['conv.reading'])).toBeInTheDocument();
    expect(screen.queryByText(strings['conv.unavailable'])).toBeNull();
  });
  it('a computer still nameless once the top bar\'s list answered is not "reading" forever: the computer list names it, and a chat that cannot be opened there says so with Try again', async () => {
    provideActiveConversations(null);
    await open(chat(), { ...shell, computers: [{ id: atlas.id, name: '', running: true }] as ShellData['computers'] });
    expect(await screen.findByText(fill(strings['conv.at.noSource'], { computer: 'atlas' }))).toBeInTheDocument();
    expect(screen.getByRole('button', { name: strings['conv.at.retry'] })).toBeInTheDocument();
    expect(screen.queryByText(strings['conv.reading'])).toBeNull();
  });

  it('opens the chat’s own reference on the shown computer and draws its transcript, gate and header', async () => {
    const { p, opened } = provider();
    provideActiveConversations(p);
    await open(chat());
    expect(await screen.findByText('Round the cart total half up, please.')).toBeInTheDocument();
    expect(screen.getByText('Found it: the total rounds down in cart.ts.')).toBeInTheDocument();
    // The chat list's title wins over the engine's once the list has read the chat.
    expect(await screen.findByRole('heading', { name: 'Fix the failing sign-up tests' })).toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: 'Fix the cart total' })).toBeNull();
    await waitFor(() => expect(opened.length).toBeGreaterThan(0));
    const last = opened.at(-1)!;
    expect(last.ref).toEqual({ computer: HANDLE, realm: PERSONAL, sid: SID });
    expect(last.at, 'the shown computer carries the server its agent runs on').toEqual({ project: atlas.project_id, id: atlas.id, name: 'atlas', server: atlas.server_name });
    // Every hold but the one in use was let go (one engine for the chat).
    expect(opened.filter((o) => !o.release.mock.calls.length)).toHaveLength(1);
    // The chats are in the Hub's menu: no second list beside the chat.
    expect(screen.queryByRole('navigation', { name: paneStrings['pane.label'] })).toBeNull();
  });

  it('the side panel names the chat\'s agent as a link to that agent\'s page', async () => {
    const { p } = provider();
    provideActiveConversations(p);
    const world = chatWorld();
    world.sessions = world.sessions.map((x) => (x.id === SID ? { ...x, agent: 'workflow-editor' } : x));
    bootFixtureCore({ rules: [...chatRules({ world }), reply(agent.usageRoutes.session, () => answers.ok({ items: [], totals: null, next_after_id: 0, has_more: false })), reply(aiRoutes.agents, () => answers.ok({ items: [] }))] });
    await openNoBoot(chat());
    fireEvent.click(await screen.findByRole('button', { name: talk['chat.panel'] }));
    expect(await screen.findByRole('link', { name: 'workflow-editor' })).toHaveAttribute('href', '/ai/agents/workflow-editor');
  });
  it('under All realms the link takes the chat\'s realm along: the agents page reads the top bar\'s', async () => {
    const { p } = provider();
    provideActiveConversations(p);
    const world = chatWorld();
    world.sessions = world.sessions.map((x) => (x.id === SID ? { ...x, agent: 'workflow-editor' } : x));
    bootFixtureCore({ rules: [...chatRules({ world }), reply(agent.usageRoutes.session, () => answers.ok({ items: [], totals: null, next_after_id: 0, has_more: false })), reply(aiRoutes.agents, () => answers.ok({ items: [] }))] });
    act(() => setRealm('all'));
    await openNoBoot(chat());
    fireEvent.click(await screen.findByRole('button', { name: talk['chat.panel'] }));
    expect(await screen.findByRole('link', { name: 'workflow-editor' })).toHaveAttribute('href', `/ai/agents/workflow-editor?open_realm=${PERSONAL}`);
  });
  it('a token session pinned to All realms: nothing can switch it, so the name shows without a link', async () => {
    const { p } = provider();
    provideActiveConversations(p);
    const world = chatWorld();
    world.sessions = world.sessions.map((x) => (x.id === SID ? { ...x, agent: 'workflow-editor' } : x));
    bootFixtureCore({ rules: [...chatRules({ world }), reply(agent.usageRoutes.session, () => answers.ok({ items: [], totals: null, next_after_id: 0, has_more: false })), reply(aiRoutes.agents, () => answers.ok({ items: [] }))] });
    act(() => { pin('all'); });
    await openNoBoot(chat());
    fireEvent.click(await screen.findByRole('button', { name: talk['chat.panel'] }));
    await screen.findAllByText('workflow-editor');
    expect(screen.queryByRole('link', { name: 'workflow-editor' })).toBeNull();
  });
  it('an agent name a link can\'t carry shows as words: the chat still opens', async () => {
    const { p } = provider();
    provideActiveConversations(p);
    const world = chatWorld();
    const odd = `bad${String.fromCharCode(0xd800)}name`;
    world.sessions = world.sessions.map((x) => (x.id === SID ? { ...x, agent: odd } : x));
    bootFixtureCore({ rules: [...chatRules({ world }), reply(agent.usageRoutes.session, () => answers.ok({ items: [], totals: null, next_after_id: 0, has_more: false })), reply(aiRoutes.agents, () => answers.ok({ items: [] }))] });
    await openNoBoot(chat());
    fireEvent.click(await screen.findByRole('button', { name: talk['chat.panel'] }));
    await screen.findAllByText(/^bad.*name$/);
    expect(screen.queryByRole('link', { name: /^bad.*name$/ })).toBeNull();
  });
  it('a chat whose list row names no agent shows none: no name is assumed and nothing links', async () => {
    const { p } = provider();
    provideActiveConversations(p);
    await open(chat());
    await screen.findByRole('heading', { name: 'Fix the failing sign-up tests' });
    expect(document.querySelector('main a[href^="/ai/agents/"]')).toBeNull();
    expect(screen.queryByText('general'), 'no default agent named in the header').toBeNull();
    fireEvent.click(screen.getByRole('button', { name: talk['chat.panel'] }));
    const where = (await screen.findByRole('heading', { name: 'Where it runs' })).closest('section');
    expect(where, 'Details shows where the chat runs').not.toBeNull();
    expect(within(where as HTMLElement).queryByText('Agent'), 'nor an agent in Details').toBeNull();
    expect(screen.queryByText('general'), 'nor a default agent anywhere').toBeNull();
  });
  it('read only: the gate card cannot decide and says why; Send says why and does nothing', async () => {
    provideActiveConversations(provider().p);
    await open(chat());
    await screen.findByText('Round the cart total half up, please.');
    expect(screen.getAllByText(sv['sv.why.read_only']).length).toBeGreaterThan(0);
    // The reason is Send's description, not its name.
    const sendBtn = screen.getByRole('button', { name: kc['agent.send'] });
    expect(sendBtn).toHaveAccessibleDescription(sv['sv.why.read_only']);
    expect(isOff(sendBtn)).toBe(true);
    const writes = () => sent.filter((r) => r.method !== 'GET');
    fireEvent.click(sendBtn);
    expect(writes()).toEqual([]);
  });

  it('Details holds Usage, read for this chat’s id on its computer', async () => {
    provideActiveConversations(provider().p);
    await open(chat());
    await screen.findByText('Round the cart total half up, please.');
    fireEvent.click(screen.getByRole('button', { name: talk['chat.panel'] }));
    const usageTab = await screen.findByRole('tab', { name: /usage/i });
    fireEvent.click(usageTab);
    await waitFor(() => expect(sent.some((r) => r.method === 'GET' && r.path.endsWith(`/sessions/${SID}/usage`))).toBe(true));
    const read = sent.find((r) => r.path.endsWith(`/sessions/${SID}/usage`))!;
    // The chat's own computer (the fixture transport does not record the realm; createUsageStore is given the link's).
    expect(read.target?.container.id).toBe(atlas.id);
  });

  it('Details holds Session: opening it reads this chat\'s settings on its computer and the agents list once, and not before (the page reads the model once and again as Details opens, the message box the thinking level once, the links where its work runs once)', async () => {
    provideActiveConversations(provider().p);
    await open(chat());
    await screen.findByText('Round the cart total half up, please.');
    fireEvent.click(screen.getByRole('button', { name: talk['chat.panel'] }));
    const sessionTab = await screen.findByRole('tab', { name: /session/i });
    const settingsRead = (r: { method: string; path: string }) => r.method === 'GET' && r.path.endsWith(`/sessions/${SID}`);
    expect(sent.some((r) => r.method === 'GET' && /\/agents(\?|$)/.test(r.path))).toBe(false);
    // Before Session opens the chat was read for the model (once while Details was closed, once as it opened), for the message box's thinking level (once) and for the links (where its work runs, once).
    await waitFor(() => expect(sent.filter(settingsRead)).toHaveLength(4));
    fireEvent.click(sessionTab);
    expect(await screen.findByRole('group', { name: sessionStrings['st.title'] })).toBeInTheDocument();
    await waitFor(() => expect(sent.some((r) => r.method === 'GET' && r.path.endsWith(`/sessions/${SID}`) && r.target?.container.id === atlas.id)).toBe(true));
    await waitFor(() => expect(sent.filter((r) => r.method === 'GET' && /\/agents(\?|$)/.test(r.path))).toHaveLength(1));
    await act(async () => { await new Promise((r) => setTimeout(r, 50)); }); // a later duplicate read would land here
    expect(sent.filter((r) => r.method === 'GET' && /\/agents(\?|$)/.test(r.path))).toHaveLength(1);
    expect(sent.filter(settingsRead)).toHaveLength(6); // the two model reads, the message box's level read and the links' read, then the same route once for the settings (readSettings) and once for the live state (readLive); none repeated
    expect(sent.filter((r) => r.method !== 'GET')).toEqual([]); // reading changes nothing
  });

  it('the message box names the chat\'s model as its agent reports it, and a press opens the list to change it there (nothing is sent)', async () => {
    provideActiveConversations(provider().p);
    await open(chat());
    await screen.findByText('Round the cart total half up, please.');
    const chip = await modelNamed();
    expect(chip.textContent).not.toContain('hoody-ai/');
    expect(chip).toHaveAttribute('aria-expanded', 'false');
    fireEvent.click(chip);
    await waitFor(() => expect(chip).toHaveAttribute('aria-expanded', 'true'));
    expect(await within(await screen.findByRole('dialog')).findByRole('listbox')).toBeInTheDocument();
    await act(async () => { await new Promise((r) => setTimeout(r, 50)); });
    expect(sent.filter((r) => r.method !== 'GET')).toEqual([]);
  });

  it('closing Details reads the model again: the name read before stays only until that read ends, and a read that fails takes it away', async () => {
    provideActiveConversations(provider().p);
    await open(chat());
    await screen.findByText('Round the cart total half up, please.');
    await modelNamed();
    const named = () => document.querySelector('[data-model-box] button')?.textContent?.includes(providers.FREE_NAME) ?? false;
    // The header's own toggle (the panel has a close button of its own).
    const toggle = () => document.querySelector<HTMLElement>('[data-details-toggle]')!;
    fireEvent.click(toggle());
    await waitFor(() => expect(toggle()).toHaveAttribute('aria-pressed', 'true'));
    // A switch made in Details may have replaced the model: the read before it no longer says which one runs.
    liveFail = true;
    const before = sent.filter((r) => r.method === 'GET' && r.path.endsWith(`/sessions/${SID}`)).length;
    fireEvent.click(toggle());
    await waitFor(() => expect(sent.filter((r) => r.method === 'GET' && r.path.endsWith(`/sessions/${SID}`)).length).toBeGreaterThan(before));
    expect(named(), 'the name stays while the fresh read is out').toBe(true);
    // The fresh read is out for four seconds, then fails: the old name goes and does not come back by itself.
    await waitFor(() => expect(named()).toBe(false), { timeout: 6000 });
    await act(async () => { await new Promise((r) => setTimeout(r, 500)); });
    expect(named()).toBe(false);
    // The next read that answers draws it again.
    liveFail = false;
    fireEvent.click(toggle());
    await waitFor(() => expect(toggle()).toHaveAttribute('aria-pressed', 'true'));
    fireEvent.click(toggle());
    await modelNamed();
  }, 40_000); // it waits out the read that fails after four seconds; on a busy machine the usual limit cuts it off, and every case after it

  it('Details → Session: an agents list that cannot be read is said, and the agent cannot be changed (never a shorter list)', async () => {
    agentsFail = true;
    provideActiveConversations(provider().p);
    // Use an idle session (s-old) so the Agent selector is shown (a running session hides editable selectors behind read-only Facts).
    await open(chat(HANDLE, 's-old'));
    await screen.findByText('Round the cart total half up, please.');
    fireEvent.click(screen.getByRole('button', { name: talk['chat.panel'] }));
    fireEvent.click(await screen.findByRole('tab', { name: /session/i }));
    expect(await screen.findByText(sessionStrings['st.agentsFailed'])).toBeInTheDocument();
    expect(isOff(screen.getByRole('button', { name: new RegExp(sessionStrings['st.agent']!) }))).toBe(true);
    expect(sent.filter((r) => r.method !== 'GET')).toEqual([]);
  });

  it('a chat whose computer the shown realm\'s whole list does not hold opens nothing on a guess: one band says so, with Try again and View computers; no Details, no tabs', async () => {
    const { p, opened } = provider();
    provideActiveConversations(p);
    await open(chat('orion.0b2c'));
    expect(await screen.findByText(fill(strings['conv.at.missingRealm'], { realm: 'Personal' }))).toBeInTheDocument();
    expect(screen.getByRole('button', { name: strings['conv.at.retry'] })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: strings['conv.at.list'] })).toBeInTheDocument();
    expect(opened, 'never opened on the top bar\'s computer as a stand-in').toHaveLength(0);
    expect(screen.queryByText('Round the cart total half up, please.')).toBeNull();
    expect(screen.queryByRole('button', { name: talk['chat.panel'] })).toBeNull();
    expect(screen.queryAllByRole('tab')).toHaveLength(0);
  });

  it('the computer list that cannot be read says so, and Try again reads it again; nothing opens meanwhile', async () => {
    let asked = 0;
    const down = reply(containersRoute, () => { asked++; return answers.refused(500, 'internal_error'); });
    const { p, opened } = provider();
    provideActiveConversations(p);
    await open(chat(CEDAR_HANDLE), shell, [down]);
    expect(await screen.findByText(strings['conv.at.listFailed'])).toBeInTheDocument();
    const before = asked;
    fireEvent.click(screen.getByRole('button', { name: strings['conv.at.retry'] }));
    await waitFor(() => expect(asked).toBeGreaterThan(before));
    expect(opened).toHaveLength(0);
  });

  it('a chat opened again while the computer list\'s cached answer is read again: nothing opens and nothing of the chat is read on the old answer; the refresh shows a twin: ambiguous', async () => {
    const cedar = fixtureWorld.computers.find((c) => c.name === 'cedar')!;
    const twin = { ...cedar, id: `${'a'.repeat(20)}${cedar.id.slice(-4)}` };
    const s = { twin: false };
    const list = reply(containersRoute, () => (s.twin
      ? answers.ok({ data: { computers: [...fixtureWorld.computers, twin] } }, 300)
      : answers.ok({ data: { computers: [...fixtureWorld.computers] } })));
    const { p, opened } = provider();
    provideActiveConversations(p);
    const router = await open(chat(CEDAR_HANDLE), shell, [list]);
    await waitFor(() => expect(opened).toHaveLength(1));
    await act(async () => { router.history.push('/ai'); });
    await waitFor(() => expect(opened[0]!.release).toHaveBeenCalled());
    // The list's answer goes stale; a second computer with cedar's handle is made meanwhile.
    await act(async () => { await queryClient.invalidateQueries({ refetchType: 'none' }); });
    s.twin = true;
    const mark = sent.length;
    await act(async () => { router.history.push(chat(CEDAR_HANDLE)); });
    expect(await screen.findByText(strings['conv.at.ambiguous'])).toBeInTheDocument();
    await act(async () => { await new Promise((r) => setTimeout(r, 50)); });
    // Bare /ai opened a chat of its own on the top bar's computer in between; the link itself was held once, before the twin was made.
    expect(opened.map((o) => o.at?.id), 'no hold on the old answer').toEqual([cedar.id, atlas.id]);
    expect(opened.filter((o) => o.ref.computer === CEDAR_HANDLE), 'the link opened nothing the second time').toHaveLength(1);
    expect(opened.some((o) => o.at?.id === twin.id), 'nothing of the twin is opened').toBe(false);
    expect(sent.slice(mark).filter((r) => r.target !== null && (r.path.includes(`/sessions/${SID}`) || r.path.includes('/usage')))).toEqual([]);
  });

  it('from one chat straight to another with the same computer name while the list is read again: the second opens nothing until the list answers; it shows a twin: ambiguous', async () => {
    const cedar = fixtureWorld.computers.find((c) => c.name === 'cedar')!;
    const twin = { ...cedar, id: `${'a'.repeat(20)}${cedar.id.slice(-4)}` };
    const s = { twin: false };
    const list = reply(containersRoute, () => (s.twin
      ? answers.ok({ data: { computers: [...fixtureWorld.computers, twin] } }, 300)
      : answers.ok({ data: { computers: [...fixtureWorld.computers] } })));
    const { p, opened } = provider();
    provideActiveConversations(p);
    const router = await open(chat(CEDAR_HANDLE), shell, [list]);
    await waitFor(() => expect(opened).toHaveLength(1));
    s.twin = true;
    act(() => { void queryClient.invalidateQueries(); });
    const mark = sent.length;
    await act(async () => { router.history.push(chat(CEDAR_HANDLE, 's-old')); });
    expect(await screen.findByText(strings['conv.at.ambiguous'])).toBeInTheDocument();
    expect(opened.map((o) => o.ref.sid), 'the second chat is never opened').toEqual([SID]);
    expect(sent.slice(mark).filter((r) => r.target !== null && r.path.includes('/sessions/s-old'))).toEqual([]);
  });

  it('while the computer list is still out: "Finding this computer…", never "can\'t be read", and nothing opens', async () => {
    const slow = reply(containersRoute, () => answers.ok({ data: { computers: [] } }, 600_000));
    const { p, opened } = provider();
    provideActiveConversations(p);
    await open(chat(CEDAR_HANDLE), shell, [slow]);
    expect(await screen.findByText(strings['conv.at.finding'])).toBeInTheDocument();
    expect(screen.queryByText(strings['conv.unavailable'])).toBeNull();
    expect(opened).toHaveLength(0);
  });

  it('leaving the chat lets its source go', async () => {
    const { p, opened } = provider();
    provideActiveConversations(p);
    const router = await open(chat());
    await screen.findByText('Round the cart total half up, please.');
    // Every hold made for this chat; bare /ai opens another chat afterwards, which it keeps.
    const held = [...opened];
    expect(held.length).toBeGreaterThan(0);
    expect(held.every((o) => o.ref.sid === SID)).toBe(true);
    await act(async () => { router.history.push('/ai'); });
    await waitFor(() => expect(held.map((o) => o.release.mock.calls.length)).toEqual(held.map(() => 1)));
    // Nor is a hold on it kept that was made while leaving.
    await act(async () => { await new Promise((r) => setTimeout(r, 50)); });
    const ofIt = opened.filter((o) => o.ref.sid === SID && o.at?.id === held[0]!.at?.id);
    expect(ofIt.map((o) => o.release.mock.calls.length)).toEqual(ofIt.map(() => 1));
  });

  it('no provider: the chat’s header names its computer and one band says the chat could not be opened there, with Try again; nothing else is drawn as the chat', async () => {
    provideActiveConversations(null);
    await open(chat());
    expect(await screen.findByText(fill(strings['conv.at.noSource'], { computer: 'atlas' }))).toBeInTheDocument();
    expect(screen.queryByRole('log')).toBeNull();
  });

  it('a chat the provider refuses on its own computer says so on that computer, and never draws another chat', async () => {
    const { p, opened } = provider(SNAP, { refuse: true });
    provideActiveConversations(p);
    await open(chat(CEDAR_HANDLE));
    expect(await screen.findByText(fill(strings['conv.at.noSource'], { computer: 'cedar' }))).toBeInTheDocument();
    expect(screen.queryByText('Round the cart total half up, please.')).toBeNull();
    expect(opened.every((o) => o.ref.computer === CEDAR_HANDLE && o.at?.id === cedar.id)).toBe(true);
  });
});

// All computers lists every computer's chats: opening one on another computer than the top bar's reads it IN PLACE, on its own
// computer (cedar here, while the top bar keeps atlas). Every per-computer call carries cedar's target; the top bar never moves.
describe('a chat on another computer than the top bar\'s', () => {
  it('opens on its own computer (project, id, name and routing server from the computer list) while the top bar keeps atlas', async () => {
    const { p, opened } = provider();
    provideActiveConversations(p);
    await open(chat(CEDAR_HANDLE));
    expect(await screen.findByText('Round the cart total half up, please.')).toBeInTheDocument();
    await waitFor(() => expect(opened.length).toBeGreaterThan(0));
    const last = opened.at(-1)!;
    expect(last.ref).toEqual({ computer: CEDAR_HANDLE, realm: PERSONAL, sid: SID });
    expect(last.at).toEqual({ project: cedar.project_id, id: cedar.id, name: 'cedar', server: cedar.server_name });
    expect(coreNow().target?.container.id, 'the top bar keeps its own computer').toBe(atlas.id);
    // The header names the chat's computer as a chip, with the realm beside it; never the top bar's.
    const where = headOf();
    expect(within(where).getByText('cedar')).toBeInTheDocument();
    expect(within(where).queryByText('atlas')).toBeNull();
    // The chat's own title, read on cedar (the top bar's list holds atlas's chats only).
    expect(await screen.findByRole('heading', { name: 'Fix the failing sign-up tests' })).toBeInTheDocument();
    await waitFor(() => expect(sent.some((r) => r.method === 'GET' && r.path.endsWith(`/sessions/${SID}`) && r.target?.container.id === cedar.id)).toBe(true));
  });

  it('the composer names where a message goes, and Send goes through that chat\'s own source', async () => {
    const { p, ops, opened } = provider(IDLE);
    provideActiveConversations(p);
    await open(chat(CEDAR_HANDLE));
    const field = await screen.findByPlaceholderText(fill(strings['conv.placeholderOn'], { computer: 'cedar' }));
    fireEvent.change(field, { target: { value: 'Check the disk' } });
    await act(async () => { fireEvent.click(sendButton()); });
    expect(ops.send).toHaveBeenCalledTimes(1);
    expect(ops.send.mock.calls[0]![0]).toEqual({ text: 'Check the disk', inBox: expect.any(Function) });
    // The source that sent is the one opened on cedar; nothing went to the top bar's computer.
    expect(opened.filter((o) => !o.release.mock.calls.length).map((o) => o.at?.id)).toEqual([cedar.id]);
    expect(sent.filter((r) => r.method !== 'GET' && r.target?.container.id === atlas.id)).toEqual([]);
  });

  it('the call list: every per-computer call the open chat makes goes to its own computer (cedar); the top bar\'s atlas is asked only for the rail\'s own reads', async () => {
    const calls: CallMeta[] = [];
    const { p, opened } = provider(IDLE);
    provideActiveConversations(p);
    await open(chat(CEDAR_HANDLE), shell, [], (m) => calls.push(m));
    await screen.findByText('Round the cart total half up, please.');
    // The reads the chat makes by itself (its row, the model the message box names, the pause band), then the ones a
    // person opens: Details → Usage and Session, the composer's "/" commands.
    await modelNamed();
    fireEvent.click(screen.getByRole('button', { name: talk['chat.panel'] }));
    fireEvent.click(await screen.findByRole('tab', { name: /usage/i }));
    await waitFor(() => expect(calls.some((m) => m.path.endsWith(`/sessions/${SID}/usage`))).toBe(true));
    fireEvent.click(await screen.findByRole('tab', { name: /session/i }));
    await screen.findByRole('group', { name: sessionStrings['st.title'] });
    fireEvent.change(screen.getByRole('textbox', { name: fill(strings['conv.composerOn'], { computer: 'cedar' }) }), { target: { value: '/' } });
    await waitFor(() => expect(calls.some((m) => m.path.endsWith(`/sessions/${SID}/slash-commands`))).toBe(true));
    await waitFor(() => expect(calls.some((m) => m.route.id === 'GET agent /skills')).toBe(true));
    const where = (m: CallMeta) => m.target?.container.id ?? '';
    const routesOn = (id: string) => [...new Set(calls.filter((m) => where(m) === id).map((m) => m.route.id))].sort();
    // The top bar's computer: only the rail's own list reads (its chat list and folders, the change token, its gates, its bots
    // and its pause foot). Never a call about this chat (no /sessions/:id route), never a write.
    const RAIL = ['GET agent /bots', 'GET agent /changes', 'GET agent /gates', 'GET agent /pause', 'GET agent /sessions', 'GET agent /sessions/cwds'];
    expect(routesOn(atlas.id).filter((r) => !RAIL.includes(r)), 'atlas is asked only for the rail').toEqual([]);
    expect(calls.filter((m) => where(m) === atlas.id && m.method !== 'GET')).toEqual([]);
    // The chat's own computer: every surface of the chat (its row, state, approval mode, usage, "/" commands, skills, the agents
    // and models behind the message box and Session, its own pause band).
    expect(routesOn(cedar.id)).toEqual(expect.arrayContaining([
      'GET agent /sessions/:id', 'GET agent /sessions/:id/state', 'GET agent /sessions/:id/approval', 'GET agent /sessions/:id/usage',
      'GET agent /sessions/:id/slash-commands', 'GET agent /skills', 'GET agent /agents', 'GET agent /models', 'GET agent /pause',
    ]));
    // No third computer is ever asked.
    expect(calls.filter((m) => m.target && where(m) !== atlas.id && where(m) !== cedar.id)).toEqual([]);
    // And the live source was opened on cedar, never on the top bar's computer.
    expect(opened.every((o) => o.at?.id === cedar.id)).toBe(true);
  });

  it('Details → Usage and Session, and the message box\'s model, read on that computer, never the top bar\'s', async () => {
    provideActiveConversations(provider().p);
    await open(chat(CEDAR_HANDLE));
    await screen.findByText('Round the cart total half up, please.');
    await modelNamed();
    fireEvent.click(screen.getByRole('button', { name: talk['chat.panel'] }));
    fireEvent.click(await screen.findByRole('tab', { name: /usage/i }));
    await waitFor(() => expect(sent.some((r) => r.method === 'GET' && r.path.endsWith(`/sessions/${SID}/usage`))).toBe(true));
    expect(sent.find((r) => r.path.endsWith(`/sessions/${SID}/usage`))!.target?.container.id).toBe(cedar.id);
    fireEvent.click(await screen.findByRole('tab', { name: /session/i }));
    expect(await screen.findByRole('group', { name: sessionStrings['st.title'] })).toBeInTheDocument();
    const chatReads = sent.filter((r) => r.path.includes(`/sessions/${SID}`));
    expect(chatReads.length).toBeGreaterThan(0);
    expect(chatReads.every((r) => r.target?.container.id === cedar.id), 'every read of the chat is on cedar').toBe(true);
    expect(sent.filter((r) => r.method !== 'GET')).toEqual([]);
  });

  it('a stopped computer: one band says so with Start <computer> (pressed once, it starts that computer once) and Open computer; the reach line is not said twice', async () => {
    const startComputer = vi.fn();
    const stopped: ConvSnapshot = {
      ...SNAP, facts: { ...FACTS, reach: 'unreachable', state: 'loading', turn: false, gate: 'none' }, gates: [], computer: { k: 'stopped' },
      blocks: [{ k: 'line', key: 'reach', text: 'cedar is stopped.', tone: 'muted' }, ...SNAP.blocks],
    };
    const { p, set } = provider(stopped, { more: { startComputer } });
    provideActiveConversations(p);
    await open(chat(CEDAR_HANDLE));
    const text = fill(strings['conv.at.stopped'], { computer: 'cedar' });
    expect(await screen.findByText(text)).toBeInTheDocument();
    expect(screen.getAllByText(text), 'said once, in the band').toHaveLength(1);
    expect(screen.getByRole('button', { name: strings['conv.at.open'] })).toBeInTheDocument();
    const start = screen.getByRole('button', { name: fill(strings['conv.at.start'], { computer: 'cedar' }) });
    fireEvent.click(start);
    expect(startComputer).toHaveBeenCalledTimes(1);
    // A start on its way: the button is busy, so a second press starts nothing more.
    set({ ...stopped, computer: { k: 'stopped', starting: true } });
    fireEvent.click(screen.getByRole('button', { name: fill(strings['conv.at.start'], { computer: 'cedar' }) }));
    expect(startComputer).toHaveBeenCalledTimes(1);
    // Starting, then running: the band changes, then goes; the chat stays the same chat.
    set({ ...stopped, computer: { k: 'starting' } });
    expect(await screen.findByText(fill(strings['conv.at.starting'], { computer: 'cedar' }))).toBeInTheDocument();
    set(SNAP);
    await waitFor(() => expect(screen.queryByText(fill(strings['conv.at.starting'], { computer: 'cedar' }))).toBeNull());
    expect(screen.getByText('Round the cart total half up, please.')).toBeInTheDocument();
  });

  it('a stopped computer whose server ended: the band says why and offers no Start, only Open computer', async () => {
    const startComputer = vi.fn();
    const ended: ConvSnapshot = { ...SNAP, facts: { ...FACTS, reach: 'unreachable', state: 'loading', turn: false, gate: 'none' }, gates: [], computer: { k: 'stopped', expired: true } };
    const { p } = provider(ended, { more: { startComputer } });
    provideActiveConversations(p);
    await open(chat(CEDAR_HANDLE));
    expect(await screen.findByText(fill(strings['conv.at.expired'], { computer: 'cedar' }))).toBeInTheDocument();
    expect(screen.queryByText(fill(strings['conv.at.stopped'], { computer: 'cedar' }))).toBeNull();
    expect(screen.getByRole('button', { name: strings['conv.at.open'] })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: fill(strings['conv.at.start'], { computer: 'cedar' }) })).toBeNull();
    expect(startComputer).not.toHaveBeenCalled();
  });

  it('its server ended and nothing of the chat was read: the band says why, once, and the chat that its messages can\'t be shown any more', async () => {
    const over = fill(strings['conv.at.expired'], { computer: 'cedar' });
    const ended: ConvSnapshot = { ...SNAP, facts: { ...FACTS, reach: 'unreachable', state: 'loading', turn: false, gate: 'none' }, gates: [], computer: { k: 'stopped', expired: true }, blocks: [{ k: 'line', key: 'reach', text: over, tone: 'muted' }] };
    provideActiveConversations(provider(ended).p);
    await open(chat(CEDAR_HANDLE));
    expect(await screen.findByText(strings['conv.at.never'])).toBeInTheDocument();
    expect(screen.getAllByText(over), 'said once, in the band').toHaveLength(1);
    expect(screen.queryByText(fill(strings['conv.at.later'], { computer: 'cedar' }))).toBeNull();
  });

  it('Open computer goes to that computer on Computers (never the top bar\'s); View computers to the list', async () => {
    const stopped: ConvSnapshot = { ...SNAP, facts: { ...FACTS, reach: 'unreachable', state: 'loading', turn: false, gate: 'none' }, gates: [], computer: { k: 'stopped' } };
    provideActiveConversations(provider(stopped).p);
    const router = await open(chat(CEDAR_HANDLE));
    fireEvent.click(await screen.findByRole('button', { name: strings['conv.at.open'] }));
    await waitFor(() => expect(router.state.location.pathname).toBe('/computers'));
    // The link names one computer for certain (core computerSel: the id's last 12), read by the Computers page alone: with the
    // short form a second "cedar" ending in the same four characters could be opened.
    expect(router.state.location.search).toMatchObject({ sel: `cedar.${cedar.id.slice(-12)}` });
    cleanup();
    provideActiveConversations(provider().p);
    const r2 = await open(chat('orion.0b2c'));
    fireEvent.click(await screen.findByRole('button', { name: strings['conv.at.list'] }));
    await waitFor(() => expect(r2.state.location.pathname).toBe('/computers'));
    expect(r2.state.location.search).not.toHaveProperty('sel');
  });

  it('under the computer band Send gives no reason of its own: the band says it, naming the chat\'s computer (never "this computer")', async () => {
    const stopped: ConvSnapshot = { ...SNAP, facts: { ...FACTS, reach: 'unreachable', state: 'loading', turn: false, gate: 'none' }, gates: [], computer: { k: 'stopped' } };
    provideActiveConversations(provider(stopped).p);
    await open(chat(CEDAR_HANDLE));
    await screen.findByText(fill(strings['conv.at.stopped'], { computer: 'cedar' }));
    const send = screen.getByRole('button', { name: kc['agent.send'] });
    expect(send).not.toHaveAccessibleDescription(sv['sv.why.unreachable']);
    expect(screen.queryByText(sv['sv.why.unreachable'])).toBeNull();
    // Without the band (the engine says nothing about the computer), Send says the kit's own reason as before.
    cleanup();
    const ro: ConvSnapshot = { ...SNAP, facts: { ...FACTS, reach: 'unreachable', state: 'loading', turn: false, gate: 'none' }, gates: [] };
    provideActiveConversations(provider(ro).p);
    await open(chat(CEDAR_HANDLE));
    await waitFor(() => expect(screen.getByRole('button', { name: kc['agent.send'] })).toHaveAccessibleDescription(sv['sv.why.unreachable']));
  });

  it('an agent that does not answer: the band says so on that computer, and Try again reads it again (never a send)', async () => {
    const reopen = vi.fn();
    const down: ConvSnapshot = { ...SNAP, facts: { ...FACTS, reach: 'unreachable', state: 'loading', turn: false, gate: 'none' }, gates: [], computer: { k: 'unreachable' }, blocks: [{ k: 'line', key: 'reach', text: "Can't reach the agent on cedar.", tone: 'bad' }] };
    const { p, ops } = provider(down, { more: { reopen } });
    provideActiveConversations(p);
    await open(chat(CEDAR_HANDLE));
    const text = fill(strings['conv.at.unreachable'], { computer: 'cedar' });
    expect(await screen.findByText(text)).toBeInTheDocument();
    expect(screen.getAllByText(text)).toHaveLength(1);
    fireEvent.click(screen.getByRole('button', { name: strings['conv.at.retry'] }));
    expect(reopen).toHaveBeenCalledTimes(1);
    expect(ops.send).not.toHaveBeenCalled();
  });

  it('an agent that answers, but not for this chat: the band speaks of the chat, never "can\'t reach the agent", with Try again', async () => {
    const reopen = vi.fn();
    const gone = "This chat is gone or not reachable.";
    const down: ConvSnapshot = { ...SNAP, facts: { ...FACTS, reach: 'missing', state: 'loading', turn: false, gate: 'none' }, gates: [], computer: { k: 'unreachable', chat: true }, blocks: [{ k: 'line', key: 'reach', text: gone, tone: 'bad' }] };
    const { p, ops } = provider(down, { more: { reopen } });
    provideActiveConversations(p);
    await open(chat(CEDAR_HANDLE));
    expect(await screen.findByText(fill(strings['conv.at.noSource'], { computer: 'cedar' }))).toBeInTheDocument();
    expect(screen.queryByText(fill(strings['conv.at.unreachable'], { computer: 'cedar' }))).toBeNull();
    // Nothing of it was read: the source's own line stands there, not "shows here once cedar answers".
    expect(screen.getByText(gone)).toBeInTheDocument();
    expect(screen.queryByText(fill(strings['conv.at.later'], { computer: 'cedar' }))).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: strings['conv.at.retry'] }));
    expect(reopen).toHaveBeenCalledTimes(1);
    expect(ops.send).not.toHaveBeenCalled();
  });

  // A chat that is not there is no new chat: its heading says it was not found, and there is no field to write in.
  describe('the heading and the field of a chat that cannot be read', () => {
    const away = (reach: CapFacts['reach'], more: Partial<ConvSnapshot> = {}): ConvSnapshot => ({ ...SNAP, facts: { ...FACTS, reach, state: 'loading', turn: false, gate: 'none' }, title: null, gates: [], blocks: [{ k: 'line', key: 'reach', text: 'why', tone: 'bad' }], ...more });
    const missing = away('missing', { computer: { k: 'unreachable', chat: true } });
    // The Bot's own chat is in no list, so no list row lends a title. A read of the chat's row answers "not found".
    const NOT_THERE = 's-not-there';
    // In the chat's head: the page has other headings of this level beside it (Changed files).
    const title = () => within(headOf()).getByRole('heading', { level: 2 }).textContent;

    it('it is not there: "Chat not found", and no field to write in', async () => {
      provideActiveConversations(provider(missing).p);
      await open(chat(CEDAR_HANDLE, NOT_THERE));
      expect(await screen.findByRole('heading', { level: 2, name: strings['conv.title.missing'] })).toBeInTheDocument();
      expect(screen.queryByRole('textbox')).toBeNull();
    });

    it('its agent does not answer: not called new, and the field stays (it may be back)', async () => {
      provideActiveConversations(provider(away('unreachable', { computer: { k: 'unreachable' } })).p);
      await open(chat(CEDAR_HANDLE, NOT_THERE));
      await screen.findByText(fill(strings['conv.at.unreachable'], { computer: 'cedar' }));
      expect(title()).toBe(strings['conv.title.unread']);
      expect(screen.getAllByRole('textbox').length).toBeGreaterThan(0);
    });

    it('a title that is known stands', async () => {
      provideActiveConversations(provider({ ...missing, title: 'Draft reply to a reader' }).p);
      await open(chat(CEDAR_HANDLE, NOT_THERE));
      expect(await screen.findByRole('heading', { level: 2, name: 'Draft reply to a reader' })).toBeInTheDocument();
    });

    it('it was there a moment ago: the field and what is written in it stay', async () => {
      const { p, set } = provider({ ...SNAP, facts: { ...FACTS, state: 'idle', turn: false, gate: 'none' }, gates: [] });
      provideActiveConversations(p);
      await open(chat(CEDAR_HANDLE, NOT_THERE));
      const box = (await screen.findAllByRole('textbox'))[0]!;
      await userEvent.type(box, 'half a word');
      set(missing);
      expect(await screen.findByText(fill(strings['conv.at.noSource'], { computer: 'cedar' }))).toBeInTheDocument();
      // The same box, not a new one, and what it holds (its child text says nothing: growBox.ts).
      expect(screen.getAllByRole('textbox')[0]).toBe(box);
      expect(box).toHaveValue('half a word');
    });

    it('a chat that answers and has no title yet is called so: untitled, never "Chat"', async () => {
      provideActiveConversations(provider({ ...SNAP, title: null }).p);
      await open(chat(CEDAR_HANDLE, NOT_THERE));
      await waitFor(() => expect(title()).toBe(one.untitled));
    });
  });

  it('the top bar\'s own computer chat draws the same chip (its state from the list) and no recovery band', async () => {
    provideActiveConversations(provider().p);
    await open(chat());
    await screen.findByText('Round the cart total half up, please.');
    const where = headOf();
    expect(within(where).getByText('atlas')).toBeInTheDocument();
    expect(document.querySelector('[data-computer-band]')).toBeNull();
  });

  it('a refused Start says so ("Couldn\'t start cedar."), keeps Start and Open computer, and the next press starts once more', async () => {
    const startComputer = vi.fn();
    const refused: ConvSnapshot = { ...SNAP, facts: { ...FACTS, reach: 'unreachable', state: 'loading', turn: false, gate: 'none' }, gates: [], computer: { k: 'stopped', refused: true } };
    const { p, set } = provider(refused, { more: { startComputer } });
    provideActiveConversations(p);
    await open(chat(CEDAR_HANDLE));
    expect(await screen.findByText(fill(strings['conv.at.startFailed'], { computer: 'cedar' }))).toBeInTheDocument();
    expect(screen.queryByText(fill(strings['conv.at.stopped'], { computer: 'cedar' }))).toBeNull();
    expect(screen.getByRole('button', { name: strings['conv.at.open'] })).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: fill(strings['conv.at.start'], { computer: 'cedar' }) }));
    expect(startComputer).toHaveBeenCalledTimes(1);
    // While that start runs, the refusal is not said any more.
    set({ ...refused, computer: { k: 'stopped', starting: true } });
    expect(await screen.findByText(fill(strings['conv.at.stopped'], { computer: 'cedar' }))).toBeInTheDocument();
    expect(screen.queryByText(fill(strings['conv.at.startFailed'], { computer: 'cedar' }))).toBeNull();
  });

  it('the chip follows the engine over the list: stopped while it says so; running once its agent answers (cedar\'s list row still says stopped); the list is read again once', async () => {
    const down: ConvSnapshot = { ...SNAP, facts: { ...FACTS, reach: 'unreachable', state: 'loading', turn: false, gate: 'none' }, gates: [], computer: { k: 'stopped' } };
    const { p, set } = provider(down);
    provideActiveConversations(p);
    const calls: CallMeta[] = [];
    await open(chat(CEDAR_HANDLE), shell, [], (m) => calls.push(m));
    await waitFor(() => expect(screen.getByText(talk['chat.state.off'])).toBeInTheDocument());
    const listReads = () => calls.filter((m) => m.route === containersRoute).length;
    await act(async () => { await new Promise((r) => setTimeout(r, 30)); });
    const before = listReads();
    set(IDLE);
    await waitFor(() => expect(screen.queryByText(talk['chat.state.off'])).toBeNull());
    expect(document.querySelector('[data-computer-band]')).toBeNull();
    // Once: one more read of the list (one page here), and no other after it.
    await waitFor(() => expect(listReads()).toBe(before + 1));
    set({ ...IDLE });
    await act(async () => { await new Promise((r) => setTimeout(r, 50)); });
    expect(listReads()).toBe(before + 1);
  });

  it('Try again on a chat whose agent cannot be reached: the check under way, and a check that fails again, read nothing more; the agent heard: the list once', async () => {
    const unreach: ConvSnapshot = { ...SNAP, facts: { ...FACTS, reach: 'unreachable', state: 'loading', turn: false, gate: 'none' }, gates: [], computer: { k: 'unreachable' } };
    // The engine opened again (Try again): no band, nothing heard yet.
    const checking: ConvSnapshot = { ...SNAP, facts: { ...FACTS, state: 'loading', turn: false, gate: 'none' }, gates: [] };
    const { p, set } = provider(unreach);
    provideActiveConversations(p);
    const calls: CallMeta[] = [];
    await open(chat(CEDAR_HANDLE), shell, [], (m) => calls.push(m));
    await waitFor(() => expect(document.querySelectorAll('[data-computer-band]')).toHaveLength(1));
    const listReads = () => calls.filter((m) => m.route === containersRoute).length;
    const settle = () => act(async () => { await new Promise((r) => setTimeout(r, 50)); });
    await settle();
    const before = listReads();
    set(checking);
    await settle();
    expect(listReads()).toBe(before);
    set(unreach);
    await settle();
    set(checking);
    await settle();
    expect(listReads()).toBe(before);
    set(IDLE);
    await waitFor(() => expect(listReads()).toBe(before + 1));
    await settle();
    expect(listReads()).toBe(before + 1);
  });

  it('from one chat of a stopped computer to another chat of it: the new chat\'s engine has no word yet, which is not "came up": the list is not read again', async () => {
    const down: ConvSnapshot = { ...SNAP, facts: { ...FACTS, reach: 'unreachable', state: 'loading', turn: false, gate: 'none' }, gates: [], computer: { k: 'stopped' } };
    const fresh: ConvSnapshot = { ...SNAP, facts: { ...FACTS, state: 'loading', turn: false, gate: 'none' }, gates: [] };
    const { p } = provider(down, { first: (ref) => (ref.sid === 's-other' ? fresh : undefined) });
    provideActiveConversations(p);
    const calls: CallMeta[] = [];
    const router = await open(chat(CEDAR_HANDLE), shell, [], (m) => calls.push(m));
    await screen.findByText(fill(strings['conv.at.stopped'], { computer: 'cedar' }));
    const listReads = () => calls.filter((m) => m.route === containersRoute).length;
    await act(async () => { await new Promise((r) => setTimeout(r, 30)); });
    const before = listReads();
    await act(async () => { router.history.push(chat(CEDAR_HANDLE, 's-other')); });
    await waitFor(() => expect(screen.queryByText(fill(strings['conv.at.stopped'], { computer: 'cedar' }))).toBeNull());
    await act(async () => { await new Promise((r) => setTimeout(r, 50)); });
    expect(listReads()).toBe(before);
  });

  it('the agent of a chat on another computer is named in words, never a link: the agents page reads the top bar\'s computer', async () => {
    provideActiveConversations(provider().p);
    const world = chatWorld();
    world.sessions = world.sessions.map((x) => (x.id === SID ? { ...x, agent: 'workflow-editor' } : x));
    bootFixtureCore({ rules: [...chatRules({ world }), reply(agent.usageRoutes.session, () => answers.ok({ items: [], totals: null, next_after_id: 0, has_more: false })), reply(aiRoutes.agents, () => answers.ok({ items: [] }))] });
    await openNoBoot(chat(CEDAR_HANDLE));
    await screen.findAllByText('workflow-editor');
    expect(screen.queryByRole('link', { name: 'workflow-editor' })).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: talk['chat.panel'] }));
    // Details names it where the chat runs.
    const runs = (await screen.findByRole('heading', { name: 'Where it runs' })).closest('section');
    expect(runs).not.toBeNull();
    expect(await within(runs as HTMLElement).findByText('workflow-editor')).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: 'workflow-editor' })).toBeNull();
    expect(document.querySelector('main a[href^="/ai/agents/"]')).toBeNull();
  });

  it('the header\'s agents list is read in the chat\'s own realm whenever the shown realm is another one (not only under All realms)', async () => {
    provideActiveConversations(provider().p);
    const ACME = fixtureWorld.realms[1]!.id;
    const bor = fixtureWorld.computer('borealis');
    const world = chatWorld();
    // A Global chat on borealis, read with Acme (borealis's realm) shown.
    world.elsewhere = { [bor.id]: [{ id: SID, realm: 'global', first_message: 'Round the cart total half up, please.', agent: 'workflow-editor', last_request_at: new Date().toISOString() }] };
    bootFixtureCore({ realm: ACME, rules: [...chatRules({ world }), reply(agent.usageRoutes.session, () => answers.ok({ items: [], totals: null, next_after_id: 0, has_more: false })), reply(aiRoutes.agents, () => answers.ok({ items: [] }))] });
    // The realm an agent call names rides on its URL (core kit.ts): each GET /agents is recorded with its URL and target.
    const asked: Array<[string | undefined, string | null]> = [];
    const inner = transport();
    const note = (u: string, meta: CallMeta) => { if (meta.route === aiRoutes.agents) asked.push([meta.target?.container.id, new URL(u, 'http://x').searchParams.get('realm')]); };
    installTransport({
      fixture: true,
      hoody: (m, u, b, o, meta) => { note(u, meta); return inner.hoody(m, u, b, o, meta); },
      fetch: (u, i, meta) => { note(u, meta); return inner.fetch(u, i, meta); },
      ...(inner.socket ? { socket: (u: string, p: readonly string[], meta: CallMeta, on: Parameters<NonNullable<Transport['socket']>>[3]) => inner.socket!(u, p, meta, on) } : {}),
    });
    await openNoBoot(`/ai/c/${SID}?computer=borealis.${bor.id.slice(-4)}&realm=global`);
    await screen.findAllByText('workflow-editor');
    await waitFor(() => expect(asked.length).toBeGreaterThan(0));
    expect(asked).toEqual(asked.map(() => [bor.id, 'global']));
  });

  it('a rename on another computer goes to that computer, and the header shows the new name (its own row is read again)', async () => {
    const ACTIVE: ConvSnapshot = { ...SNAP, facts: { ...FACTS, mode: 'active', state: 'idle', turn: false, gate: 'none' }, gates: [] };
    const world = chatWorld();
    const renames: FixtureRequest[] = [];
    const rename = reply(agent.sessionRoutes.rename, (r) => {
      renames.push(r);
      world.sessions = world.sessions.map((x) => (x.id === SID ? { ...x, name: 'Cart rounding' } : x));
      return answers.ok({ status: 'ok', name: 'Cart rounding' });
    });
    provideActiveConversations(provider(ACTIVE).p);
    sent = [];
    bootFixtureCore({ rules: [...chatRules({ world, onSend: (r) => sent.push(r) }), rename, reply(agent.usageRoutes.session, () => answers.ok({ items: [], totals: null, next_after_id: 0, has_more: false })), reply(aiRoutes.agents, () => answers.ok({ items: [] }))] });
    await openNoBoot(chat(CEDAR_HANDLE));
    expect(await screen.findByRole('heading', { name: 'Fix the failing sign-up tests' })).toBeInTheDocument();
    await act(async () => { fireEvent.click(await screen.findByRole('button', { name: menu['menu.label'] })); });
    await act(async () => { fireEvent.click(await screen.findByRole('menuitem', { name: new RegExp(menu['menu.rename']) })); });
    const d = await screen.findByRole('alertdialog');
    fireEvent.change(within(d).getByRole('textbox'), { target: { value: 'Cart rounding' } });
    await act(async () => { fireEvent.click(within(d).getByRole('button', { name: menu['rename.go'] })); });
    await waitFor(() => expect(renames).toHaveLength(1));
    expect(renames[0]!.target?.container.id).toBe(cedar.id);
    expect(await screen.findByRole('heading', { name: 'Cart rounding' })).toBeInTheDocument();
    expect(sent.filter((r) => r.method !== 'GET' && r.target?.container.id === atlas.id)).toEqual([]);
  });

  it('a stopped computer with nothing of the chat read yet: one quiet line says when it shows, never "Reading this chat…"; no pause band under the band', async () => {
    // The conversation itself says "unreachable" (its agent does not answer): the header would say "Can't reach" but for the
    // page naming the computer stopped on the chip.
    const empty: ConvSnapshot = { ...SNAP, facts: { ...FACTS, reach: 'unreachable', state: 'loading', turn: false, gate: 'none' }, gates: [], computer: { k: 'stopped' }, blocks: [{ k: 'line', key: 'reach', text: 'cedar is stopped.', tone: 'muted' }], meta: { computer: HANDLE, realm: PERSONAL, status: 'unreachable' } };
    const { p, set } = provider(empty);
    provideActiveConversations(p);
    // Cedar's pause state cannot be read, so the pause band has something to say (it is drawn below once the band goes).
    let pauseReads = 0;
    const pauseDown = reply(agent.pauseRoutes.get, () => { pauseReads++; return answers.refused(500, 'internal_error'); });
    await open(chat(CEDAR_HANDLE), shell, [pauseDown]);
    expect(await screen.findByText(fill(strings['conv.at.stopped'], { computer: 'cedar' }))).toBeInTheDocument();
    expect(screen.getByText(fill(strings['conv.at.later'], { computer: 'cedar' }))).toBeInTheDocument();
    expect(screen.queryByText(sv['sv.reading'])).toBeNull();
    expect(document.querySelectorAll('[data-computer-band]')).toHaveLength(1);
    // The header does not repeat it ("Can't reach"): the chip says stopped.
    expect(screen.queryByText(talk['chat.state.unreachable'])).toBeNull();
    // One band: under the computer's band the pause band is not drawn, so its state is not read either.
    const pauseFailed = fill(pauseStrings['pause.readFailed'], { computer: 'cedar' });
    await act(async () => { await new Promise((r) => setTimeout(r, 50)); });
    expect(pauseReads).toBe(0);
    expect(screen.queryByText(pauseFailed)).toBeNull();
    // Once the engine can serve the chat, the computer's band goes; the pause band reads the state and says that it could not.
    set(IDLE);
    expect(await screen.findByText(pauseFailed)).toBeInTheDocument();
    expect(pauseReads).toBeGreaterThan(0);
    expect(document.querySelector('[data-computer-band]')).toBeNull();
  });

  it('the composer\'s name says where a message goes (a placeholder is no name)', async () => {
    provideActiveConversations(provider(IDLE).p);
    await open(chat(CEDAR_HANDLE));
    expect(await screen.findByRole('textbox', { name: fill(strings['conv.composerOn'], { computer: 'cedar' }) })).toBeInTheDocument();
  });
});

describe('the transcript\'s way to the models page', () => {
  const failed: ConvSnapshot = { ...SNAP, facts: { ...FACTS, turn: false, gate: 'none' }, gates: [], blocks: [...SNAP.blocks, { k: 'line', key: 'f', text: 'No model can answer.', tone: 'bad', link: { label: 'Open AI models', href: links.list } }] };
  it('a chat of the top bar\'s computer: Open AI models (Models & keys is that computer\'s page)', async () => {
    provideActiveConversations(provider(failed).p);
    await open(chat());
    expect(await screen.findByRole('link', { name: 'Open AI models' })).toHaveAttribute('href', links.list);
  });
  it('a chat of another computer: Switch model on this chat instead, never the models page (it acts on the top bar\'s computer)', async () => {
    provideActiveConversations(provider(failed).p);
    await open(chat(CEDAR_HANDLE));
    const to = await screen.findByRole('link', { name: strings['conv.switchModel'] });
    const url = new URL(to.getAttribute('href') ?? '', 'http://x');
    expect(url.pathname).toBe(`/ai/c/${SID}`);
    expect(Object.fromEntries(url.searchParams)).toMatchObject({ computer: CEDAR_HANDLE, realm: PERSONAL, details: 'model' });
    expect(screen.queryByRole('link', { name: 'Open AI models' })).toBeNull();
    // Nothing in the transcript leads to the models page (the tab's own navigation still does).
    expect(within(to.closest('[role="log"]') ?? document.body).queryAllByRole('link').map((a) => a.getAttribute('href'))).not.toContain(links.list);
  });
  it('a stopped chat of another computer (its band drawn): the saved explanation and the failure still switch the model on this chat', async () => {
    // The computer's band takes the reach line out of the transcript; the links rewritten for this chat stay rewritten.
    const saved = { label: 'Open AI models', href: links.list };
    const stopped: ConvSnapshot = {
      ...failed, facts: { ...FACTS, reach: 'unreachable', state: 'loading', turn: false, gate: 'none' }, computer: { k: 'stopped' },
      blocks: [
        { k: 'reply', key: 'r0', text: 'Could not answer.', streaming: false, final: true, cost: null, at: 1500, explanation: { text: 'The model is out of credit.', link: saved } },
        ...failed.blocks,
        { k: 'line', key: 'reach', text: 'cedar is stopped.', tone: 'muted' },
      ],
    };
    provideActiveConversations(provider(stopped).p);
    await open(chat(CEDAR_HANDLE));
    expect(await screen.findByText(fill(strings['conv.at.stopped'], { computer: 'cedar' }))).toBeInTheDocument();
    const log = await screen.findByRole('log');
    await waitFor(() => expect(within(log).getAllByRole('link', { name: strings['conv.switchModel'] })).toHaveLength(2));
    for (const a of within(log).getAllByRole('link', { name: strings['conv.switchModel'] })) {
      const url = new URL(a.getAttribute('href') ?? '', 'http://x');
      expect(url.pathname).toBe(`/ai/c/${SID}`);
      expect(Object.fromEntries(url.searchParams)).toMatchObject({ computer: CEDAR_HANDLE, realm: PERSONAL, details: 'model' });
    }
    expect(within(log).queryAllByRole('link').map((a) => a.getAttribute('href'))).not.toContain(links.list);
    expect(screen.queryByRole('link', { name: 'Open AI models' })).toBeNull();
  });
  it('a Switch model link to a chat that cannot be opened yet keeps its ask: Try again opens the chat with Details on the session', async () => {
    const good = provider(failed).p;
    let up = false;
    provideActiveConversations({ open: (a, ref, at) => (up ? good.open(a, ref, at) : null) });
    const router = await open(`${chat(CEDAR_HANDLE)}&details=model`);
    const again = await screen.findByRole('button', { name: strings['conv.at.retry'] });
    expect(router.state.location.search).toHaveProperty('details', 'model');
    up = true;
    fireEvent.click(again);
    expect(await screen.findByRole('group', { name: sessionStrings['st.title'] })).toBeInTheDocument();
    await waitFor(() => expect(router.state.location.search).not.toHaveProperty('details'));
  });
  it('Switch model followed twice, Details closed in between: Details opens on the session both times, and the ask leaves the address', async () => {
    provideActiveConversations(provider(failed).p);
    const router = await open(chat(CEDAR_HANDLE));
    const toggle = () => document.querySelector<HTMLElement>('[data-details-toggle]')!;
    for (const round of [1, 2]) {
      // Followed as the app's router follows it (this harness has no link router: a click on the anchor goes nowhere).
      const href = (await screen.findByRole('link', { name: strings['conv.switchModel'] })).getAttribute('href') ?? '';
      expect(href).toContain('details=model');
      await act(async () => { router.history.push(href); });
      await waitFor(() => expect(toggle(), `round ${round}: Details open`).toHaveAttribute('aria-pressed', 'true'));
      expect(await screen.findByRole('group', { name: sessionStrings['st.title'] })).toBeInTheDocument();
      await waitFor(() => expect(router.state.location.search).not.toHaveProperty('details'));
      fireEvent.click(toggle());
      await waitFor(() => expect(toggle()).toHaveAttribute('aria-pressed', 'false'));
    }
  });
  it('Switch model followed: one step in the history, the ask leaving the address adds none, and Back is the chat as it was', async () => {
    provideActiveConversations(provider(failed).p);
    const router = await open(chat(CEDAR_HANDLE));
    const first = router.state.location.href;
    const href = (await screen.findByRole('link', { name: strings['conv.switchModel'] })).getAttribute('href') ?? '';
    expect(href).toContain('details=model');
    expect(router.history.length).toBe(1);
    await act(async () => { router.history.push(href); });
    // The ask was carried out (Details is open on Session) and has left the address.
    expect(await screen.findByRole('group', { name: sessionStrings['st.title'] })).toBeInTheDocument();
    await waitFor(() => expect(router.state.location.search).not.toHaveProperty('details'));
    expect(router.history.length).toBe(2);
    await act(async () => { router.history.back(); });
    await waitFor(() => expect(router.state.location.href).toBe(first));
    expect(router.history.canGoBack()).toBe(false);
  });
});

describe('a chat opened offline', () => {
  it('offline before the computers were read: one line says so, with nothing to press; back online the chat opens by itself', async () => {
    const { p, opened } = provider();
    provideActiveConversations(p);
    onlineManager.setOnline(false);
    try {
      await open(chat(CEDAR_HANDLE));
      const line = await screen.findByText(strings['conv.at.offline']);
      expect(line.closest('[data-computer-band]')).toHaveAttribute('data-computer-band', 'offline');
      expect(screen.queryByRole('button', { name: strings['conv.at.retry'] })).toBeNull();
      expect(screen.queryByText(strings['conv.at.notYet'])).toBeNull();
      expect(opened).toEqual([]);
      act(() => { onlineManager.setOnline(true); });
      await waitFor(() => expect(opened.map((o) => o.at?.id)).toEqual([cedar.id]));
      await waitFor(() => expect(screen.queryByText(strings['conv.at.offline'])).toBeNull());
    } finally { onlineManager.setOnline(true); }
  });
  it('offline while the top bar\'s names are still out as well: the same line, never "Reading this chat"', async () => {
    provideActiveConversations(provider().p);
    onlineManager.setOnline(false);
    try {
      await open(chat(CEDAR_HANDLE), { ...shell, computers: [], computersRead: 'loading' });
      expect(await screen.findByText(strings['conv.at.offline'])).toBeInTheDocument();
      expect(screen.queryByText(strings['conv.reading'])).toBeNull();
    } finally { onlineManager.setOnline(true); }
  });
});

describe('the top bar shows All computers under an open chat', () => {
  it('Details stays open, and nothing is asked of a computer without an id', async () => {
    provideActiveConversations(provider(IDLE).p);
    await open(chat());
    // The reads that were carried out for one computer, by the id in their key ([project, computer], core source.ts keyOf). A read
    // without an id is refused before it is sent, so the calls sent would not show it.
    const readsOf = (id: string) => queryClient.getQueryCache().getAll()
      .filter((q) => { const at = q.queryKey[8]; return Array.isArray(at) && at[1] === id && q.state.dataUpdateCount + q.state.errorUpdateCount > 0; })
      .map((q) => q.queryKey[6]);
    const toggle = () => document.querySelector<HTMLElement>('[data-details-toggle]')!;
    await waitFor(() => expect(toggle()).toBeTruthy());
    fireEvent.click(toggle());
    await waitFor(() => expect(toggle()).toHaveAttribute('aria-pressed', 'true'));
    const was = toggle();
    await act(async () => { chooseNoComputer(); await new Promise((r) => setTimeout(r, 100)); });
    expect(toggle()).toBe(was);
    expect(toggle()).toHaveAttribute('aria-pressed', 'true');
    expect(readsOf(atlas.id)).toContain('chats.sessions');
    expect(readsOf('')).toEqual([]);
  });
});

describe('a link\'s realm the sign-in cannot act in', () => {
  const ACME = fixtureWorld.realms[1]!.id;
  const boot = () => bootFixtureCore({ rules: [...chatRules({ onSend: (r) => sent.push(r) }), reply(agent.usageRoutes.session, (r) => { sent.push(r); return answers.ok({ items: [], totals: null, next_after_id: 0, has_more: false }); })] });
  it('a sign-in bound to one realm, a link to another realm\'s chat: nothing opens and nothing of the chat is read; it says so', async () => {
    const { p, opened } = provider();
    provideActiveConversations(p);
    sent = [];
    boot();
    act(() => { pin(PERSONAL); });
    await openNoBoot(`/ai/c/${SID}?computer=${HANDLE}&realm=${ACME}`);
    expect(await screen.findByText(strings['conv.at.otherRealm'])).toBeInTheDocument();
    await act(async () => { await new Promise((r) => setTimeout(r, 50)); });
    expect(opened).toEqual([]);
    expect(sent.filter((r) => r.path.includes(`/sessions/${SID}`) || r.path.includes('/usage'))).toEqual([]);
  });
  it('a link with no readable realm: the same refusal', async () => {
    const { p, opened } = provider();
    provideActiveConversations(p);
    await open(`/ai/c/${SID}?computer=${HANDLE}&realm=nope`);
    expect(await screen.findByText(strings['conv.at.otherRealm'])).toBeInTheDocument();
    expect(opened).toEqual([]);
  });
  it('the same sign-in, a link to its own realm\'s chat: it opens', async () => {
    const { p, opened } = provider();
    provideActiveConversations(p);
    boot();
    act(() => { pin(PERSONAL); });
    await openNoBoot(chat());
    expect(await screen.findByText('Round the cart total half up, please.')).toBeInTheDocument();
    expect(opened.length).toBeGreaterThan(0);
    expect(screen.queryByText(strings['conv.at.otherRealm'])).toBeNull();
  });
});

describe('a chat whose handle two computers share', () => {
  // A second atlas whose id ends in the same four characters: the link's handle names both.
  const twin = { ...atlas, id: `${'e'.repeat(20)}${atlas.id.slice(-4)}`, project_id: atlas.project_id };
  const both = reply(containersRoute, () => answers.ok({ data: { computers: [...fixtureWorld.computers, twin] } }));
  it('the top bar\'s handle: nothing opens and nothing is read on either; the header borrows nothing from the top bar\'s list', async () => {
    const { p, opened } = provider();
    provideActiveConversations(p);
    const calls: CallMeta[] = [];
    await open(chat(), shell, [both], (m) => calls.push(m));
    expect(await screen.findByText(strings['conv.at.ambiguous'])).toBeInTheDocument();
    await act(async () => { await new Promise((r) => setTimeout(r, 50)); });
    expect(opened).toEqual([]);
    // No read of the chat (its row, its usage) on any computer; the rail's own reads of the top bar's computer go on.
    expect(sent.filter((r) => r.path.includes(`/sessions/${SID}`) || r.path.includes('/usage'))).toEqual([]);
    expect(calls.filter((m) => m.target?.container.id === twin.id)).toEqual([]);
    // The header names the computer by the name the link carries (never the raw handle), and no title of atlas's list.
    expect(document.body.textContent).not.toContain(HANDLE);
    expect(screen.queryByRole('heading', { name: 'Fix the failing sign-up tests' })).toBeNull();
  });

  /** An open chat on cedar with a text in its box; then the list, read again, shows `rows`. */
  async function typedThen(rows: unknown[]) {
    const s = { rows: [...fixtureWorld.computers] as unknown[] };
    const h = provider(IDLE);
    provideActiveConversations(h.p);
    const calls: CallMeta[] = [];
    const router = await open(chat(CEDAR_HANDLE), shell, [reply(containersRoute, () => answers.ok({ data: { computers: s.rows } }))], (m) => calls.push(m));
    const boxOf = () => screen.queryByRole<HTMLTextAreaElement>('textbox', { name: fill(strings['conv.composerOn'], { computer: 'cedar' }) });
    await waitFor(() => expect(boxOf()).toBeTruthy());
    const was = boxOf()!;
    was.focus();
    fireEvent.change(was, { target: { value: 'Now add a test for it.' } });
    const list = async (next: unknown[]) => { s.rows = next; await act(async () => { await queryClient.invalidateQueries(); }); };
    await list(rows);
    return { h, calls, router, boxOf, was, list };
  }
  const cedarTwin = { ...cedar, id: `${'b'.repeat(20)}${cedar.id.slice(-4)}` };
  const without = fixtureWorld.computers.filter((c) => c.id !== cedar.id);
  it.each([
    ['only a second one is listed: its own isn\'t listed', 'conv.at.missingRealm', [...without, cedarTwin]],
    ['both are listed: rename one', 'conv.at.ambiguous', [...fixtureWorld.computers, cedarTwin]],
    ['its own is listed under another name, a second one with the old one: open it again from the chats', 'conv.at.renamed', [...without, { ...cedar, name: 'cedar-old' }, cedarTwin]],
  ] as const)('an open chat with a text in its box, %s; Enter sends nothing, and the text is there again once its own computer is found', async (_n, key, rows) => {
    const { h, calls, router, boxOf, was, list } = await typedThen([...rows]);
    expect(await screen.findByText(fill(strings[key], { realm: 'Personal' }))).toBeInTheDocument();
    // No box and no Send to send from, and Enter where the person was typing (or on the page) goes nowhere.
    expect(boxOf()).toBeNull();
    expect(screen.queryByRole('button', { name: kc['agent.send'] })).toBeNull();
    for (const at of [was, document.activeElement ?? document.body, document.getElementById('hub-main')!]) {
      fireEvent.keyDown(at, { key: 'Enter' });
      fireEvent.keyDown(at, { key: 'Enter', ctrlKey: true });
    }
    await act(async () => { await new Promise((r) => setTimeout(r, 50)); });
    expect(h.ops.send).not.toHaveBeenCalled();
    expect(h.opened.map((o) => o.at?.id)).not.toContain(cedarTwin.id);
    expect(calls.filter((m) => m.target?.container.id === cedarTwin.id)).toEqual([]);
    // Left, its own computer listed alone again, and opened by the same link: the text is in the box, unsent.
    await act(async () => { router.history.push('/ai'); });
    await list([...fixtureWorld.computers]);
    await act(async () => { router.history.push(chat(CEDAR_HANDLE)); });
    await waitFor(() => expect(boxOf()?.value).toBe('Now add a test for it.'));
    expect(h.ops.send).not.toHaveBeenCalled();
  });
  it('...and without leaving the chat: its own computer listed again, the text is in the box and nothing was sent', async () => {
    const { h, boxOf, list } = await typedThen([...without, cedarTwin]);
    expect(await screen.findByText(fill(strings['conv.at.missingRealm'], { realm: 'Personal' }))).toBeInTheDocument();
    await list([...fixtureWorld.computers]);
    await waitFor(() => expect(boxOf()?.value).toBe('Now add a test for it.'));
    expect(h.ops.send).not.toHaveBeenCalled();
  });
  const linkOf = (c: { id: string; name: string }) => chatLink({ computer: `${c.name}.${c.id.slice(-4)}`, realm: PERSONAL, sid: SID, id: c.id });
  const boxOn = (computer: string) => screen.queryByRole<HTMLTextAreaElement>('textbox', { name: fill(strings['conv.composerOn'], { computer }) });
  it('its computer renamed, the chat opened again from the chats (its new link): the typed text is in the box', async () => {
    const renamed = { ...cedar, name: 'cedar-old' };
    const { h, router } = await typedThen([...without, renamed, cedarTwin]);
    expect(await screen.findByText(strings['conv.at.renamed'])).toBeInTheDocument();
    await act(async () => { router.history.push(linkOf(renamed)); });
    await waitFor(() => expect(boxOn('cedar-old')?.value).toBe('Now add a test for it.'));
    expect(h.opened.at(-1)?.at?.id).toBe(cedar.id);
    expect(h.ops.send).not.toHaveBeenCalled();
  });
  it('the same chat id on the second computer, opened by its own link, never shows the text typed for the first; the first one still has it', async () => {
    const { h, router } = await typedThen([...fixtureWorld.computers, cedarTwin]);
    expect(await screen.findByText(strings['conv.at.ambiguous'])).toBeInTheDocument();
    await act(async () => { router.history.push(linkOf(cedarTwin)); });
    await waitFor(() => expect(boxOn('cedar')).toBeTruthy());
    expect(h.opened.at(-1)?.at?.id).toBe(cedarTwin.id);
    expect(boxOn('cedar')!.value).toBe('');
    fireEvent.change(boxOn('cedar')!, { target: { value: 'For the second one.' } });
    await act(async () => { router.history.push(linkOf(cedar)); });
    await waitFor(() => expect(boxOn('cedar')?.value).toBe('Now add a test for it.'));
    expect(h.opened.at(-1)?.at?.id).toBe(cedar.id);
    expect(h.ops.send).not.toHaveBeenCalled();
  });
  it('AI without a chat, All computers in the top bar (no pane there): the same link opened after it is looked up afresh', async () => {
    const { h, router, boxOf } = await typedThen([...without, cedarTwin]);
    expect(await screen.findByText(fill(strings['conv.at.missingRealm'], { realm: 'Personal' }))).toBeInTheDocument();
    await act(async () => { chooseNoComputer(); });
    expect(h.opened.map((o) => o.at?.id)).not.toContain(cedarTwin.id);
    await act(async () => { router.history.push('/ai/new'); });
    await act(async () => { router.history.push(chat(CEDAR_HANDLE)); });
    await waitFor(() => expect(boxOf()).toBeTruthy());
    expect(h.opened.at(-1)?.at?.id).toBe(cedarTwin.id);
  });
});

describe('the open chat (more)', () => {

  it('phone: the chat alone with Back to chats; the list is not drawn', async () => {
    width = 390;
    provideActiveConversations(provider().p);
    await open(chat());
    await screen.findByText('Round the cart total half up, please.');
    // Its name also says how many chats wait: the fixture's two with an open question or approval (s-wait, c-approve).
    expect(await screen.findByRole('button', { name: fill(slim['head.chatsWait'], { count: '2' }) })).toBeInTheDocument();
    expect(screen.queryByRole('navigation', { name: paneStrings['pane.label'] })).toBeNull();
  });

  it('m: the side panel opens with its tabs, and no list of chats stands beside the chat', async () => {
    width = 1000;
    provideActiveConversations(provider().p);
    await open(chat());
    await screen.findByText('Round the cart total half up, please.');
    fireEvent.click(screen.getByRole('button', { name: talk['chat.panel'] }));
    await waitFor(() => expect(document.querySelector('[data-details-panel]')).not.toBeNull());
    expect(screen.queryByRole('navigation', { name: paneStrings['pane.label'] })).toBeNull();
    expect(within(document.querySelector('[data-details-panel]') as HTMLElement).getAllByRole('tab').length).toBeGreaterThan(0);
  });
});

// The chat sends, stops and decides through its active source, and only once per press.
const LIVE: CapFacts = { ...FACTS, mode: 'active', approval: 'default', prereq: { journal: true, recovery: true, attachment: true, approver: 'notNeeded' } };
const IDLE: ConvSnapshot = { ...SNAP, facts: { ...LIVE, state: 'idle', turn: false, gate: 'none' }, gates: [], meta: { computer: HANDLE, realm: PERSONAL, status: 'idle' } };
const RUNNING: ConvSnapshot = { ...IDLE, turnId: 'T1', facts: { ...IDLE.facts, state: 'running', turn: true }, meta: { computer: HANDLE, realm: PERSONAL, status: 'running' } };
const GATED: ConvSnapshot = { ...SNAP, facts: { ...LIVE, gate: 'confirm' } };
/** A promise the test settles by hand. */
function later<T>() {
  let settle: (v: T) => void = () => {};
  let fail: (e: unknown) => void = () => {};
  const p = new Promise<T>((res, rej) => { settle = res; fail = rej; });
  return { p, settle, fail };
}
const box = () => screen.getByRole('textbox', { name: kc['agent.composer'] }) as HTMLTextAreaElement;
const type = (text: string) => fireEvent.change(box(), { target: { value: text } });
const sendButton = () => screen.getByRole('button', { name: kc['agent.send'] });

describe('sending, stopping and deciding on /ai/c', () => {
  it('Send sends the draft once and clears it when the agent took it', async () => {
    const h = provider(IDLE);
    provideActiveConversations(h.p);
    await open(chat());
    await screen.findByText('Round the cart total half up, please.');
    type('Now add a test for it.');
    await act(async () => { fireEvent.click(sendButton()); });
    expect(h.ops.send).toHaveBeenCalledTimes(1);
    expect(h.ops.send.mock.calls[0]![0]).toEqual({ text: 'Now add a test for it.', inBox: expect.any(Function) });
    await waitFor(() => expect(box().value).toBe(''));
    expect(screen.queryByText(strings['conv.send.unknown'])).toBeNull();
    expect(screen.queryByText(strings['conv.send.notSent'])).toBeNull();
  });

  it('a refused send keeps the text, says "Not sent; nothing ran.", and Send it now is one new send', async () => {
    const h = provider(IDLE, { ops: { send: vi.fn<Ops['send']>(async () => ({ k: 'refused', code: 'not_sent' })) } });
    provideActiveConversations(h.p);
    await open(chat());
    await screen.findByText('Round the cart total half up, please.');
    type('Now add a test for it.');
    await act(async () => { fireEvent.click(sendButton()); });
    expect(await screen.findByText(strings['conv.send.notSent'])).toBeInTheDocument();
    expect(box().value).toBe('Now add a test for it.');
    h.ops.send.mockImplementation(async () => DONE);
    await act(async () => { fireEvent.click(screen.getByRole('button', { name: strings['conv.send.again'] })); });
    expect(h.ops.send).toHaveBeenCalledTimes(2);
    expect(h.ops.send.mock.calls[1]![0]).toEqual({ text: 'Now add a test for it.', inBox: expect.any(Function) });
    await waitFor(() => expect(box().value).toBe(''));
    expect(screen.queryByText(strings['conv.send.notSent'])).toBeNull();
  });

  it('after a refusal, Send it now is there only while the box holds that text: another message goes by Send alone', async () => {
    const h = provider(IDLE, { ops: { send: vi.fn<Ops['send']>(async () => ({ k: 'refused', code: 'not_sent' })) } });
    provideActiveConversations(h.p);
    await open(chat());
    await screen.findByText('Round the cart total half up, please.');
    type('Now add a test for it.');
    await act(async () => { fireEvent.click(sendButton()); });
    expect(await screen.findByRole('button', { name: strings['conv.send.again'] })).toBeInTheDocument();
    type('Something else.');
    expect(screen.queryByRole('button', { name: strings['conv.send.again'] })).toBeNull();
    // The line stays: that message did not go.
    expect(screen.getByText(strings['conv.send.notSent'])).toBeInTheDocument();
    type('Now add a test for it.');
    expect(screen.getByRole('button', { name: strings['conv.send.again'] })).toBeInTheDocument();
    expect(h.ops.send).toHaveBeenCalledTimes(1);
  });

  it('an empty box says why Send is off, and the reason goes with the first words', async () => {
    const h = provider(IDLE);
    provideActiveConversations(h.p);
    await open(chat());
    await screen.findByText('Round the cart total half up, please.');
    const send = () => screen.getByRole('button', { name: kc['agent.send'] });
    expect(isOff(send())).toBe(true);
    expect(send()).toHaveAccessibleDescription(strings['conv.send.empty']);
    type('   ');
    expect(send()).toHaveAccessibleDescription(strings['conv.send.empty']);
    type('Now add a test for it.');
    expect(isOff(send())).toBe(false);
    expect(send()).not.toHaveAccessibleDescription(strings['conv.send.empty']);
  });

  it('an unknown outcome says "may have gone through", offers only Stop tracking, and nothing can send that text again', async () => {
    const h = provider(IDLE, { ops: { send: vi.fn<Ops['send']>(async () => ({ k: 'unknown' })) } });
    provideActiveConversations(h.p);
    await open(chat());
    await screen.findByText('Round the cart total half up, please.');
    type('Now add a test for it.');
    await act(async () => { fireEvent.click(sendButton()); });
    expect(await screen.findByText(strings['conv.send.unknown'])).toBeInTheDocument();
    // Never shown as done or failed, and the text is not left in the box to be sent again by a second press.
    expect(screen.queryByText(strings['conv.send.notSent'])).toBeNull();
    expect(screen.queryByRole('button', { name: strings['conv.send.again'] })).toBeNull();
    expect(box().value).toBe('');
    // Send is held for this chat until the person has checked and dismissed, even for a new text.
    type('Something else.');
    const heldBtn = screen.getByRole('button', { name: kc['agent.send'] });
    expect(heldBtn).toHaveAccessibleDescription(strings['conv.send.held']);
    expect(isOff(heldBtn)).toBe(true);
    fireEvent.click(heldBtn);
    fireEvent.keyDown(box(), { key: 'Enter' });
    expect(h.ops.send).toHaveBeenCalledTimes(1);
    fireEvent.click(screen.getByRole('button', { name: strings['conv.send.dismiss'] }));
    expect(await screen.findByText(strings['conv.send.dismissed'])).toBeInTheDocument();
    expect(screen.queryByText(strings['conv.send.unknown'])).toBeNull();
    // Dismissing records nothing as failed and sends nothing; Send is free again for a new message.
    expect(screen.queryByText(strings['conv.send.notSent'])).toBeNull();
    expect(h.ops.send).toHaveBeenCalledTimes(1);
    expect(isOff(sendButton())).toBe(false);
  });

  it('a second press while a send is on its way sends nothing more', async () => {
    const w = later<SendOutcome>();
    const h = provider(IDLE, { ops: { send: vi.fn<Ops['send']>(() => w.p) } });
    provideActiveConversations(h.p);
    await open(chat());
    await screen.findByText('Round the cart total half up, please.');
    type('Now add a test for it.');
    fireEvent.click(sendButton());
    fireEvent.click(sendButton());
    fireEvent.keyDown(box(), { key: 'Enter' });
    expect(h.ops.send).toHaveBeenCalledTimes(1);
    await act(async () => { w.settle(DONE); });
    await waitFor(() => expect(box().value).toBe(''));
  });

  it('a send that throws is unknown, never failed', async () => {
    const h = provider(IDLE, { ops: { send: vi.fn<Ops['send']>(async () => { throw new Error('boom'); }) } });
    provideActiveConversations(h.p);
    await open(chat());
    await screen.findByText('Round the cart total half up, please.');
    type('Now add a test for it.');
    await act(async () => { fireEvent.click(sendButton()); });
    expect(await screen.findByText(strings['conv.send.unknown'])).toBeInTheDocument();
    expect(screen.queryByText(strings['conv.send.notSent'])).toBeNull();
  });

  it('an answer that arrives after the chat changed is not shown on the new chat, and its draft is untouched', async () => {
    const w = later<SendOutcome>();
    const h = provider(IDLE, { ops: { send: vi.fn<Ops['send']>(() => w.p) } });
    provideActiveConversations(h.p);
    const router = await open(chat());
    await screen.findByText('Round the cart total half up, please.');
    type('Now add a test for it.');
    fireEvent.click(sendButton());
    await act(async () => { router.history.push(`/ai/c/s-other?computer=${HANDLE}&realm=${PERSONAL}`); });
    await waitFor(() => expect(h.opened.at(-1)!.ref.sid).toBe('s-other'));
    type('A draft for the other chat.');
    await act(async () => { w.settle({ k: 'unknown' }); });
    expect(screen.queryByText(strings['conv.send.unknown'])).toBeNull();
    expect(box().value).toBe('A draft for the other chat.');
    // The answer landed on the chat it was sent to: back there, it says so (attempts bind to their target).
    await act(async () => { router.history.push(chat()); });
    expect(await screen.findByText(strings['conv.send.unknown'])).toBeInTheDocument();
    expect(box().value).toBe('');
  });

  it('the link moves to another realm on the same page: the answer lands on the chat it was sent to, not the one shown', async () => {
    const OTHER = fixtureWorld.realms[1]!.id;
    const w = later<SendOutcome>();
    const h = provider(IDLE, { ops: { send: vi.fn<Ops['send']>(() => w.p) } });
    provideActiveConversations(h.p);
    const router = await open(chat());
    await screen.findByText('Round the cart total half up, please.');
    type('Now add a test for it.');
    fireEvent.click(sendButton());
    await act(async () => { router.history.push(`/ai/c/${SID}?computer=${HANDLE}&realm=${OTHER}`); });
    await waitFor(() => expect(h.opened.at(-1)!.ref.realm).toBe(OTHER));
    await act(async () => { w.settle({ k: 'unknown' }); });
    expect(screen.queryByText(strings['conv.send.unknown'])).toBeNull();
    await act(async () => { router.history.push(chat()); });
    expect(await screen.findByText(strings['conv.send.unknown'])).toBeInTheDocument();
  });

  it('leaving the chat while a send is on its way and coming back: Send is still held, nothing is sent again', async () => {
    const w = later<SendOutcome>();
    const h = provider(IDLE, { ops: { send: vi.fn<Ops['send']>(() => w.p) } });
    provideActiveConversations(h.p);
    const router = await open(chat());
    await screen.findByText('Round the cart total half up, please.');
    type('Now add a test for it.');
    fireEvent.click(sendButton());
    await act(async () => { router.history.push('/ai'); });
    await act(async () => { router.history.push(chat()); });
    await screen.findByText('Round the cart total half up, please.');
    expect(box().value).toBe('Now add a test for it.');
    fireEvent.click(sendButton());
    fireEvent.keyDown(box(), { key: 'Enter' });
    expect(h.ops.send).toHaveBeenCalledTimes(1);
    await act(async () => { w.settle(DONE); });
    await waitFor(() => expect(box().value).toBe(''));
  });

  it('an answer lands on the chat it was sent to even when the chat’s source was opened again (attempts bind to their target)', async () => {
    const w = later<SendOutcome>();
    const h = provider(IDLE, { ops: { send: vi.fn<Ops['send']>(() => w.p) } });
    provideActiveConversations(h.p);
    await open(chat());
    await screen.findByText('Round the cart total half up, please.');
    type('Now add a test for it.');
    fireEvent.click(sendButton());
    const h2 = provider(IDLE);
    act(() => provideActiveConversations(h2.p));
    await waitFor(() => expect(h2.opened.length).toBeGreaterThan(0));
    // Still on its way: the new source cannot send it a second time.
    fireEvent.click(sendButton());
    expect(h2.ops.send).not.toHaveBeenCalled();
    await act(async () => { w.settle({ k: 'unknown' }); });
    expect(await screen.findByText(strings['conv.send.unknown'])).toBeInTheDocument();
    expect(h.ops.send).toHaveBeenCalledTimes(1);
  });

  it('duplicate_held (an earlier message is unresolved, perhaps without its text after a reload) never says it was sent', async () => {
    const h = provider(IDLE, { ops: { send: vi.fn<Ops['send']>(async () => ({ k: 'refused', code: 'duplicate_held' })) } });
    provideActiveConversations(h.p);
    await open(chat());
    await screen.findByText('Round the cart total half up, please.');
    type('Something else.');
    await act(async () => { fireEvent.click(sendButton()); });
    expect(await screen.findByText(strings['conv.send.unresolved'])).toBeInTheDocument();
    expect(strings['conv.send.unresolved']).not.toMatch(/\bsent\b|same message/i);
    expect(screen.queryByRole('button', { name: strings['conv.send.again'] })).toBeNull();
    expect(box().value).toBe('Something else.');
    expect(h.ops.send).toHaveBeenCalledTimes(1);
  });

  it('without the prerequisites Send says why and sends nothing', async () => {
    const h = provider({ ...IDLE, facts: { ...IDLE.facts, prereq: { ...LIVE.prereq, attachment: false } } });
    provideActiveConversations(h.p);
    await open(chat());
    await screen.findByText('Round the cart total half up, please.');
    type('Now add a test for it.');
    expect(isOff(screen.getByRole('button', { name: kc['agent.send'] }))).toBe(true);
    fireEvent.keyDown(box(), { key: 'Enter' });
    expect(h.ops.send).not.toHaveBeenCalled();
    expect(box().value).toBe('Now add a test for it.');
  });

  it('while a turn runs Send is a follow-up through the same source', async () => {
    const h = provider(RUNNING);
    provideActiveConversations(h.p);
    await open(chat());
    await screen.findByText('Round the cart total half up, please.');
    type('Also check the tax line.');
    // While a turn runs, Send's name says that the message joins it.
    await act(async () => { fireEvent.click(screen.getByRole('button', { name: strings['conv.deck.steer'] })); });
    expect(h.ops.send).toHaveBeenCalledTimes(1);
  });

  it('Allow once on the gate card decides through the chat’s source, once', async () => {
    const h = provider(GATED);
    provideActiveConversations(h.p);
    await open(chat());
    await screen.findByText('Round the cart total half up, please.');
    await act(async () => { fireEvent.click(screen.getByRole('button', { name: new RegExp(kc['agent.allowOnce']) })); });
    expect(h.ops.decide).toHaveBeenCalledTimes(1);
    expect(h.ops.decide.mock.calls[0]![0]).toEqual({ id: 'g1', generation: 1 });
    expect(h.ops.decide.mock.calls[0]![1]).toMatchObject({ choice: 'once' });
  });

  const titled = (computer: string) => `${kc['agent.act.bash']} on ${computer}?`;
  it('the approval card names the computer its decision goes to: the top bar\'s, for a chat of it', async () => {
    const h = provider(GATED);
    provideActiveConversations(h.p);
    await open(chat());
    expect(await screen.findByRole('heading', { name: titled('atlas') })).toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: `${kc['agent.act.bash']}?` })).toBeNull();
  });
  it('...and the chat\'s own for a chat of another computer; Allow once goes through that chat\'s source', async () => {
    const o = provider(GATED);
    provideActiveConversations(o.p);
    await open(chat(CEDAR_HANDLE));
    expect(await screen.findByRole('heading', { name: titled('cedar') })).toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: titled('atlas') })).toBeNull();
    expect(screen.queryByRole('heading', { name: `${kc['agent.act.bash']}?` })).toBeNull();
    await act(async () => { fireEvent.click(screen.getByRole('button', { name: new RegExp(kc['agent.allowOnce']) })); });
    expect(o.ops.decide).toHaveBeenCalledTimes(1);
    expect(o.opened.filter((x) => !x.release.mock.calls.length).map((x) => x.at?.id)).toEqual([cedar.id]);
  });

  // The top bar moves while something of the open chat is under way: the chat keeps its computer, its one source and its words.
  it.each([['another computer', CEDAR_HANDLE, cedar.id, 'cedar'], ['the top bar\'s computer', HANDLE, atlas.id, 'atlas']])('a chat of %s: the top bar moves with a draft typed, then with a send held; the draft stays, the send and the next approval go to the chat\'s own computer', async (_n, handle, id, name) => {
    const w = later<SendOutcome>();
    const h = provider(IDLE, { ops: { send: vi.fn<Ops['send']>(() => w.p) } });
    provideActiveConversations(h.p);
    await open(chat(handle));
    await screen.findByText('Round the cart total half up, please.');
    const borealis = fixtureWorld.computers.find((c) => c.name === 'borealis')!;
    const composer = () => screen.getByRole('textbox', { name: new RegExp(`^(${kc['agent.composer']}|${fill(strings['conv.composerOn'], { computer: name })})$`) }) as HTMLTextAreaElement;
    const mine = () => expect(h.opened.map((o) => [o.at?.id, o.release.mock.calls.length]), 'one source, never let go, on the chat\'s computer').toEqual([[id, 0]]);
    fireEvent.change(composer(), { target: { value: 'Check the disk' } });
    await act(async () => { chooseComputer(borealis); });
    expect(coreNow().target?.container.id).toBe(borealis.id);
    expect(composer().value).toBe('Check the disk');
    mine();
    await act(async () => { fireEvent.click(sendButton()); });
    expect(h.ops.send).toHaveBeenCalledTimes(1);
    await act(async () => { chooseComputer(fixtureWorld.computers.find((c) => c.name === 'atlas')!); });
    await act(async () => { w.settle(DONE); });
    await waitFor(() => expect(composer().value).toBe(''));
    expect(h.ops.send).toHaveBeenCalledTimes(1);
    await act(async () => { chooseComputer(borealis); });
    h.set(GATED);
    expect(await screen.findByRole('heading', { name: titled(name) })).toBeInTheDocument();
    await act(async () => { fireEvent.click(screen.getByRole('button', { name: new RegExp(kc['agent.allowOnce']) })); });
    expect(h.ops.decide).toHaveBeenCalledTimes(1);
    mine();
  });

  it('Stop stops the running turn once and is busy until the answer', async () => {
    const w = later<SendOutcome>();
    const h = provider(RUNNING, { ops: { stop: vi.fn<Ops['stop']>(() => w.p) } });
    provideActiveConversations(h.p);
    await open(chat());
    await screen.findByText('Round the cart total half up, please.');
    const stopBtn = screen.getByRole('button', { name: sv['sv.work.stopName'] });
    fireEvent.click(stopBtn);
    fireEvent.click(stopBtn);
    expect(h.ops.stop).toHaveBeenCalledTimes(1);
    expect(h.ops.stop.mock.calls[0]![0]).toBe('turn');
    expect(isOff(screen.getByRole('button', { name: sv['sv.work.stopName'] }))).toBe(true);
    await act(async () => { w.settle(DONE); });
    h.set(IDLE);
    await waitFor(() => expect(screen.queryByRole('button', { name: sv['sv.work.stopName'] })).toBeNull());
  });

  it('a Stop without an answer says it may have gone through, and is never shown as failed', async () => {
    const h = provider(RUNNING, { ops: { stop: vi.fn<Ops['stop']>(async () => ({ k: 'unknown' })) } });
    provideActiveConversations(h.p);
    await open(chat());
    await screen.findByText('Round the cart total half up, please.');
    await act(async () => { fireEvent.click(screen.getByRole('button', { name: sv['sv.work.stopName'] })); });
    expect(await screen.findByText(strings['conv.stop.unknown'])).toBeInTheDocument();
    expect(screen.queryByText(strings['conv.stop.refused'])).toBeNull();
  });

  it('after a Stop without an answer, Stop stays held for that turn: a second press sends nothing, and it is not shown as failed', async () => {
    const h = provider(RUNNING, { ops: { stop: vi.fn<Ops['stop']>(async () => ({ k: 'unknown' })) } });
    provideActiveConversations(h.p);
    await open(chat());
    await screen.findByText('Round the cart total half up, please.');
    await act(async () => { fireEvent.click(screen.getByRole('button', { name: sv['sv.work.stopName'] })); });
    expect(await screen.findByText(strings['conv.stop.unknown'])).toBeInTheDocument();
    const again = screen.getByRole('button', { name: sv['sv.work.stopName'] });
    expect(isOff(again)).toBe(true);
    fireEvent.click(again);
    expect(h.ops.stop).toHaveBeenCalledTimes(1);
    expect(screen.queryByText(strings['conv.stop.refused'])).toBeNull();
  });

  it('an unresolved Stop survives leaving and reopening the chat (a new source): still held, nothing sent again', async () => {
    const h = provider(RUNNING, { ops: { stop: vi.fn<Ops['stop']>(async () => ({ k: 'unknown' })) } });
    provideActiveConversations(h.p);
    const router = await open(chat());
    await screen.findByText('Round the cart total half up, please.');
    await act(async () => { fireEvent.click(screen.getByRole('button', { name: sv['sv.work.stopName'] })); });
    await screen.findByText(strings['conv.stop.unknown']);
    await act(async () => { router.history.push('/ai'); });
    // The reopened source rebuilt its rows (new row keys) for the same turn: the turn id is what binds the Stop.
    const h2 = provider({ ...RUNNING, blocks: RUNNING.blocks.map((b) => (b.k === 'user' ? { ...b, key: 'h7' } : b)) });
    act(() => provideActiveConversations(h2.p));
    await act(async () => { router.history.push(chat()); });
    await screen.findByText('Round the cart total half up, please.');
    expect(screen.getByText(strings['conv.stop.unknown'])).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: sv['sv.work.stopName'] }));
    expect(h.ops.stop).toHaveBeenCalledTimes(1);
    expect(h2.ops.stop).not.toHaveBeenCalled();
  });

  it('a stop_pending answer never clears or fails the Stop: it stays unresolved until the turn ends', async () => {
    const h = provider(RUNNING, { ops: { stop: vi.fn<Ops['stop']>(async () => ({ k: 'refused', code: 'stop_pending' })) } });
    provideActiveConversations(h.p);
    await open(chat());
    await screen.findByText('Round the cart total half up, please.');
    await act(async () => { fireEvent.click(screen.getByRole('button', { name: sv['sv.work.stopName'] })); });
    expect(await screen.findByText(strings['conv.stop.unknown'])).toBeInTheDocument();
    expect(screen.queryByText(strings['conv.stop.refused'])).toBeNull();
    expect(isOff(screen.getByRole('button', { name: sv['sv.work.stopName'] }))).toBe(true);
  });

  it('the turn ending settles an unresolved Stop; a later turn can be stopped again', async () => {
    const h = provider(RUNNING, { ops: { stop: vi.fn<Ops['stop']>(async () => ({ k: 'unknown' })) } });
    provideActiveConversations(h.p);
    await open(chat());
    await screen.findByText('Round the cart total half up, please.');
    await act(async () => { fireEvent.click(screen.getByRole('button', { name: sv['sv.work.stopName'] })); });
    await screen.findByText(strings['conv.stop.unknown']);
    h.set(IDLE);
    await waitFor(() => expect(screen.queryByText(strings['conv.stop.unknown'])).toBeNull());
    const next: ConvSnapshot = { ...RUNNING, turnId: 'T2', blocks: [...RUNNING.blocks, { k: 'user', key: 'u2', text: 'Now the tax line.', at: 3000 }] };
    h.set(next);
    const stopBtn = await screen.findByRole('button', { name: sv['sv.work.stopName'] });
    expect(isOff(stopBtn)).toBe(false);
    await act(async () => { fireEvent.click(stopBtn); });
    expect(h.ops.stop).toHaveBeenCalledTimes(2);
  });

  it('facts that cannot be read never settle an unresolved Stop: when the same turn shows again, Stop is still held', async () => {
    const h = provider(RUNNING, { ops: { stop: vi.fn<Ops['stop']>(async () => ({ k: 'unknown' })) } });
    provideActiveConversations(h.p);
    await open(chat());
    await screen.findByText('Round the cart total half up, please.');
    await act(async () => { fireEvent.click(screen.getByRole('button', { name: sv['sv.work.stopName'] })); });
    await screen.findByText(strings['conv.stop.unknown']);
    h.set({ ...RUNNING, facts: { ...RUNNING.facts, reach: 'unreachable', state: 'loading', turn: false } });
    h.set(RUNNING);
    const again = await screen.findByRole('button', { name: sv['sv.work.stopName'] });
    expect(isOff(again)).toBe(true);
    expect(screen.getByText(strings['conv.stop.unknown'])).toBeInTheDocument();
    fireEvent.click(again);
    expect(h.ops.stop).toHaveBeenCalledTimes(1);
  });

  it('a Stop that throws or rejects is unresolved, never shown as not stopped', async () => {
    const h = provider(RUNNING, { ops: { stop: vi.fn<Ops['stop']>(() => { throw new Error('x'); }) } });
    provideActiveConversations(h.p);
    await open(chat());
    await screen.findByText('Round the cart total half up, please.');
    await act(async () => { fireEvent.click(screen.getByRole('button', { name: sv['sv.work.stopName'] })); });
    expect(await screen.findByText(strings['conv.stop.unknown'])).toBeInTheDocument();
    expect(screen.queryByText(strings['conv.stop.refused'])).toBeNull();
    cleanup(); resetAttemptsForTests();
    const h2 = provider(RUNNING, { ops: { stop: vi.fn<Ops['stop']>(() => Promise.reject(new Error('x'))) } });
    provideActiveConversations(h2.p);
    await open(chat());
    await screen.findByText('Round the cart total half up, please.');
    await act(async () => { fireEvent.click(screen.getByRole('button', { name: sv['sv.work.stopName'] })); });
    expect(await screen.findByText(strings['conv.stop.unknown'])).toBeInTheDocument();
    expect(screen.queryByText(strings['conv.stop.refused'])).toBeNull();
  });

  it('a late answer for an earlier turn\'s Stop never overwrites the Stop pressed for a later turn', async () => {
    const w1 = later<SendOutcome>(), w2 = later<SendOutcome>();
    const stop = vi.fn<Ops['stop']>().mockImplementationOnce(() => w1.p).mockImplementationOnce(() => w2.p);
    const h = provider(RUNNING, { ops: { stop } });
    provideActiveConversations(h.p);
    await open(chat());
    await screen.findByText('Round the cart total half up, please.');
    fireEvent.click(screen.getByRole('button', { name: sv['sv.work.stopName'] }));
    const next: ConvSnapshot = { ...RUNNING, turnId: 'T2', blocks: [...RUNNING.blocks, { k: 'user', key: 'u2', text: 'Now the tax line.', at: 3000 }] };
    h.set(next);
    await screen.findByText('Now the tax line.');
    fireEvent.click(screen.getByRole('button', { name: sv['sv.work.stopName'] }));
    expect(stop).toHaveBeenCalledTimes(2);
    await act(async () => { w1.settle({ k: 'unknown' }); });
    const again = screen.getByRole('button', { name: sv['sv.work.stopName'] });
    expect(isOff(again)).toBe(true);
    fireEvent.click(again);
    expect(stop).toHaveBeenCalledTimes(2);
  });

  it('a follow-up in the same turn (a new message row, the same turn id) keeps the unresolved Stop held', async () => {
    const h = provider(RUNNING, { ops: { stop: vi.fn<Ops['stop']>(async () => ({ k: 'unknown' })) } });
    provideActiveConversations(h.p);
    await open(chat());
    await screen.findByText('Round the cart total half up, please.');
    await act(async () => { fireEvent.click(screen.getByRole('button', { name: sv['sv.work.stopName'] })); });
    await screen.findByText(strings['conv.stop.unknown']);
    h.set({ ...RUNNING, blocks: [...RUNNING.blocks, { k: 'user', key: 'u2', text: 'Also the tax line.', at: 3000 }] });
    await screen.findByText('Also the tax line.');
    const again = screen.getByRole('button', { name: sv['sv.work.stopName'] });
    expect(isOff(again)).toBe(true);
    expect(screen.getByText(strings['conv.stop.unknown'])).toBeInTheDocument();
    fireEvent.click(again);
    expect(h.ops.stop).toHaveBeenCalledTimes(1);
  });

  it('a new turn whose last message row is unchanged (a queued follow-up became the turn) can be stopped', async () => {
    const h = provider(RUNNING, { ops: { stop: vi.fn<Ops['stop']>(async () => ({ k: 'unknown' })) } });
    provideActiveConversations(h.p);
    await open(chat());
    await screen.findByText('Round the cart total half up, please.');
    await act(async () => { fireEvent.click(screen.getByRole('button', { name: sv['sv.work.stopName'] })); });
    await screen.findByText(strings['conv.stop.unknown']);
    h.set({ ...RUNNING, turnId: 'T2' });
    await waitFor(() => expect(screen.queryByText(strings['conv.stop.unknown'])).toBeNull());
    const stopBtn = screen.getByRole('button', { name: sv['sv.work.stopName'] });
    expect(isOff(stopBtn)).toBe(false);
    await act(async () => { fireEvent.click(stopBtn); });
    expect(h.ops.stop).toHaveBeenCalledTimes(2);
  });

  it('a Stop never answered is retired by certain turn-end facts and never holds the next turn; its late answer is dropped', async () => {
    const w1 = later<SendOutcome>();
    const stop = vi.fn<Ops['stop']>().mockImplementationOnce(() => w1.p).mockImplementation(async () => DONE);
    const h = provider(RUNNING, { ops: { stop } });
    provideActiveConversations(h.p);
    await open(chat());
    await screen.findByText('Round the cart total half up, please.');
    fireEvent.click(screen.getByRole('button', { name: sv['sv.work.stopName'] }));
    h.set(IDLE);
    h.set({ ...RUNNING, turnId: 'T2' });
    const stopBtn = await screen.findByRole('button', { name: sv['sv.work.stopName'] });
    await waitFor(() => expect(isOff(stopBtn)).toBe(false));
    await act(async () => { w1.settle({ k: 'unknown' }); });
    expect(screen.queryByText(strings['conv.stop.unknown'])).toBeNull();
    expect(isOff(screen.getByRole('button', { name: sv['sv.work.stopName'] }))).toBe(false);
    await act(async () => { fireEvent.click(screen.getByRole('button', { name: sv['sv.work.stopName'] })); });
    expect(stop).toHaveBeenCalledTimes(2);
  });

  it('a no_turn answer keeps the Stop unresolved and held until certain facts settle it', async () => {
    const h = provider(RUNNING, { ops: { stop: vi.fn<Ops['stop']>(async () => ({ k: 'refused', code: 'no_turn' })) } });
    provideActiveConversations(h.p);
    await open(chat());
    await screen.findByText('Round the cart total half up, please.');
    await act(async () => { fireEvent.click(screen.getByRole('button', { name: sv['sv.work.stopName'] })); });
    expect(await screen.findByText(strings['conv.stop.unknown'])).toBeInTheDocument();
    expect(screen.queryByText(strings['conv.stop.refused'])).toBeNull();
    expect(isOff(screen.getByRole('button', { name: sv['sv.work.stopName'] }))).toBe(true);
    h.set(IDLE);
    await waitFor(() => expect(screen.queryByText(strings['conv.stop.unknown'])).toBeNull());
  });

  it('a Stop pressed before the agent named the turn stays held when the agent names it (the same turn), until nothing runs', async () => {
    const UNNAMED: ConvSnapshot = { ...RUNNING, turnId: undefined };
    const h = provider(UNNAMED, { ops: { stop: vi.fn<Ops['stop']>(async () => ({ k: 'unknown' })) } });
    provideActiveConversations(h.p);
    await open(chat());
    await screen.findByText('Round the cart total half up, please.');
    await act(async () => { fireEvent.click(screen.getByRole('button', { name: sv['sv.work.stopName'] })); });
    await screen.findByText(strings['conv.stop.unknown']);
    h.set(RUNNING);
    expect(screen.getByText(strings['conv.stop.unknown'])).toBeInTheDocument();
    const again = screen.getByRole('button', { name: sv['sv.work.stopName'] });
    expect(isOff(again)).toBe(true);
    fireEvent.click(again);
    expect(h.ops.stop).toHaveBeenCalledTimes(1);
    h.set(IDLE);
    await waitFor(() => expect(screen.queryByText(strings['conv.stop.unknown'])).toBeNull());
  });

  it('a never-answered Stop for an unnamed turn is retired when nothing runs, and never holds the next turn', async () => {
    const w1 = later<SendOutcome>();
    const stop = vi.fn<Ops['stop']>().mockImplementationOnce(() => w1.p).mockImplementation(async () => DONE);
    const h = provider({ ...RUNNING, turnId: undefined }, { ops: { stop } });
    provideActiveConversations(h.p);
    await open(chat());
    await screen.findByText('Round the cart total half up, please.');
    fireEvent.click(screen.getByRole('button', { name: sv['sv.work.stopName'] }));
    h.set(IDLE);
    h.set({ ...RUNNING, turnId: 'T2' });
    const stopBtn = await screen.findByRole('button', { name: sv['sv.work.stopName'] });
    await waitFor(() => expect(isOff(stopBtn)).toBe(false));
    await act(async () => { fireEvent.click(stopBtn); });
    expect(stop).toHaveBeenCalledTimes(2);
  });

  it('a reopened chat that shows only its stored record (idle, the agent\'s state not read yet) keeps the unresolved Stop; when the read finds the same turn, nothing is sent again', async () => {
    const h = provider(RUNNING, { ops: { stop: vi.fn<Ops['stop']>(async () => ({ k: 'unknown' })) } });
    provideActiveConversations(h.p);
    const router = await open(chat());
    await screen.findByText('Round the cart total half up, please.');
    await act(async () => { fireEvent.click(screen.getByRole('button', { name: sv['sv.work.stopName'] })); });
    await screen.findByText(strings['conv.stop.unknown']);
    await act(async () => { router.history.push('/ai'); });
    const h2 = provider({ ...IDLE, turnConfirmed: undefined });
    act(() => provideActiveConversations(h2.p));
    await act(async () => { router.history.push(chat()); });
    await screen.findByText('Round the cart total half up, please.');
    expect(screen.getByText(strings['conv.stop.unknown'])).toBeInTheDocument();
    h2.set(RUNNING);
    const again = await screen.findByRole('button', { name: sv['sv.work.stopName'] });
    expect(isOff(again)).toBe(true);
    fireEvent.click(again);
    expect(h.ops.stop).toHaveBeenCalledTimes(1);
    expect(h2.ops.stop).not.toHaveBeenCalled();
  });

  it('a running turn without an id (a provisional send) never settles a named Stop: held through it and when the named turn shows again', async () => {
    const h = provider(RUNNING, { ops: { stop: vi.fn<Ops['stop']>(async () => ({ k: 'unknown' })) } });
    provideActiveConversations(h.p);
    await open(chat());
    await screen.findByText('Round the cart total half up, please.');
    await act(async () => { fireEvent.click(screen.getByRole('button', { name: sv['sv.work.stopName'] })); });
    await screen.findByText(strings['conv.stop.unknown']);
    h.set({ ...RUNNING, turnId: undefined });
    expect(screen.getByText(strings['conv.stop.unknown'])).toBeInTheDocument();
    const mid = screen.getByRole('button', { name: sv['sv.work.stopName'] });
    expect(isOff(mid)).toBe(true);
    fireEvent.click(mid);
    h.set(RUNNING);
    expect(screen.getByText(strings['conv.stop.unknown'])).toBeInTheDocument();
    const again = screen.getByRole('button', { name: sv['sv.work.stopName'] });
    expect(isOff(again)).toBe(true);
    fireEvent.click(again);
    expect(h.ops.stop).toHaveBeenCalledTimes(1);
  });

  it('the captured turn shown ended by its own id settles the unresolved Stop even before the agent\'s state is read again', async () => {
    const h = provider(RUNNING, { ops: { stop: vi.fn<Ops['stop']>(async () => ({ k: 'unknown' })) } });
    provideActiveConversations(h.p);
    await open(chat());
    await screen.findByText('Round the cart total half up, please.');
    await act(async () => { fireEvent.click(screen.getByRole('button', { name: sv['sv.work.stopName'] })); });
    await screen.findByText(strings['conv.stop.unknown']);
    h.set({ ...IDLE, turnConfirmed: undefined, endedTurnId: 'T0' });
    expect(screen.getByText(strings['conv.stop.unknown'])).toBeInTheDocument();
    h.set({ ...IDLE, turnConfirmed: undefined, endedTurnId: 'T1' });
    await waitFor(() => expect(screen.queryByText(strings['conv.stop.unknown'])).toBeNull());
  });

  it('another named turn on facts not yet agreeing with the agent\'s state (a stored turn still shown) never replaces the unresolved Stop: held, no call; once confirmed, it settles and the new turn can be stopped', async () => {
    const h = provider(RUNNING, { ops: { stop: vi.fn<Ops['stop']>(async () => ({ k: 'unknown' })) } });
    provideActiveConversations(h.p);
    await open(chat());
    await screen.findByText('Round the cart total half up, please.');
    await act(async () => { fireEvent.click(screen.getByRole('button', { name: sv['sv.work.stopName'] })); });
    await screen.findByText(strings['conv.stop.unknown']);
    h.set({ ...RUNNING, turnId: 'T2', turnConfirmed: undefined });
    expect(screen.getByText(strings['conv.stop.unknown'])).toBeInTheDocument();
    const mid = screen.getByRole('button', { name: sv['sv.work.stopName'] });
    expect(isOff(mid)).toBe(true);
    await act(async () => { fireEvent.click(mid); });
    expect(h.ops.stop).toHaveBeenCalledTimes(1);
    h.set({ ...RUNNING, turnId: 'T2' });
    await waitFor(() => expect(screen.queryByText(strings['conv.stop.unknown'])).toBeNull());
    const now = screen.getByRole('button', { name: sv['sv.work.stopName'] });
    expect(isOff(now)).toBe(false);
    await act(async () => { fireEvent.click(now); });
    expect(h.ops.stop).toHaveBeenCalledTimes(2);
  });

  it('no Stop while nothing runs', async () => {
    provideActiveConversations(provider(IDLE).p);
    await open(chat());
    await screen.findByText('Round the cart total half up, please.');
    expect(screen.queryByRole('button', { name: sv['sv.work.stopName'] })).toBeNull();
  });
});

describe('the chat\'s own menu (ConvMenu) in the open chat\'s header', () => {
  const ACTIVE: ConvSnapshot = { ...SNAP, facts: { ...FACTS, mode: 'active', state: 'idle', turn: false, gate: 'none' }, gates: [] };
  const openMenu = async () => { await act(async () => { fireEvent.click(await screen.findByRole('button', { name: menu['menu.label'] })); }); };
  const item = (name: string) => screen.findByRole('menuitem', { name: new RegExp(name) });
  const listReads = () => sent.filter((r) => r.method === 'GET' && /\/sessions$/.test(r.path)).length;
  // Export saves through a hidden link click on a blob URL: record what it would have saved (file name, Blob), save nothing.
  const captureDownload = () => {
    const names: string[] = [], blobs: Blob[] = [];
    const mk = vi.spyOn(URL, 'createObjectURL').mockImplementation((b) => { blobs.push(b as Blob); return 'blob:probe'; });
    const rv = vi.spyOn(URL, 'revokeObjectURL').mockImplementation(() => {});
    const ck = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(function (this: HTMLAnchorElement) { names.push(this.download); });
    return { names, blobs, restore: () => { mk.mockRestore(); rv.mockRestore(); ck.mockRestore(); } };
  };

  it('the header carries the chat menu; its items follow the capability table (read-only: Rename says why, Export works)', async () => {
    provideActiveConversations(provider().p);
    await open(chat());
    await screen.findByText('Round the cart total half up, please.');
    // Export really runs: one file, a Markdown name, the stored chat's own words in it.
    const dl = captureDownload();
    try {
      fireEvent.click(await screen.findByRole('button', { name: 'Export' }));
      fireEvent.click(await screen.findByRole('button', { name: 'Save file' }));
      await waitFor(() => expect(dl.names).toHaveLength(1));
      expect(dl.names[0]).toMatch(/\.md$/);
      expect(await dl.blobs[0]!.text()).toContain('Fix the failing sign-up tests');
      fireEvent.click(screen.getByRole('button', { name: 'Cancel' }));
      await openMenu();
      expect(await item(menu['menu.rename'])).toHaveAttribute('aria-disabled', 'true');
      expect(screen.getByRole('menu').textContent).toContain(sv['sv.why.read_only']);
      expect(await item(menu['menu.export'])).not.toHaveAttribute('aria-disabled');
    } finally { dl.restore(); }
  });

  it('the menu goes to the computer the top bar shows: an active chat can be renamed, and the list reloads once', async () => {
    let renamed = 0;
    const renames: FixtureRequest[] = [];
    const rename = reply(agent.sessionRoutes.rename, (r) => { renamed++; renames.push(r); sent.push(r); return answers.ok({ status: 'ok', name: 'Cart' }); });
    provideActiveConversations(provider(ACTIVE).p);
    sent = [];
    bootFixtureCore({ rules: [...chatRules({ onSend: (r) => sent.push(r) }), rename, reply(agent.usageRoutes.session, () => answers.ok({ items: [], totals: null, next_after_id: 0, has_more: false }))] });
    await openNoBoot(chat());
    await screen.findByText('Round the cart total half up, please.');
    await waitFor(() => expect(listReads()).toBeGreaterThan(0));
    await openMenu();
    const r = await item(menu['menu.rename']);
    expect(r).not.toHaveAttribute('aria-disabled', 'true');
    await act(async () => { fireEvent.click(r); });
    const d = await screen.findByRole('alertdialog');
    fireEvent.change(within(d).getByRole('textbox'), { target: { value: 'Cart' } });
    const before = listReads();
    await act(async () => { fireEvent.click(within(d).getByRole('button', { name: menu['rename.go'] })); });
    await waitFor(() => expect(renamed).toBe(1));
    await waitFor(() => expect(listReads()).toBe(before + 1));
    // The request is the chat's own on the computer the top bar shows (the realm rides the URL, which a fixture request does not carry:
    // the transport tests in core/agent/session.test.ts pin it).
    expect(renames[0]!.method).toBe('PATCH');
    expect(renames[0]!.path).toContain(`/sessions/${SID}`);
    expect(renames[0]!.target?.container.id).toBe(atlas.id);
    expect(renames[0]!.body).toEqual({ name: 'Cart' });
  });

  it('a rename made for a chat of another realm than the list shows reloads nothing (listShows)', async () => {
    const other = fixtureWorld.realms[1]!.id;
    let renamed = 0;
    const rename = reply(agent.sessionRoutes.rename, () => { renamed++; return answers.ok({ status: 'ok', name: 'Cart' }); });
    provideActiveConversations(provider({ ...ACTIVE, meta: { computer: HANDLE, realm: other, status: 'needs' } }).p);
    sent = [];
    bootFixtureCore({ rules: [...chatRules({ onSend: (r) => sent.push(r) }), rename, reply(agent.usageRoutes.session, () => answers.ok({ items: [], totals: null, next_after_id: 0, has_more: false }))] });
    await openNoBoot(`/ai/c/${SID}?computer=${HANDLE}&realm=${other}`);
    await screen.findByText('Round the cart total half up, please.');
    await openMenu();
    await act(async () => { fireEvent.click(await item(menu['menu.rename'])); });
    const d = await screen.findByRole('alertdialog');
    fireEvent.change(within(d).getByRole('textbox'), { target: { value: 'Cart' } });
    const before = listReads();
    await act(async () => { fireEvent.click(within(d).getByRole('button', { name: menu['rename.go'] })); });
    await waitFor(() => expect(renamed).toBe(1));
    await act(async () => { await new Promise((res) => setTimeout(res, 50)); });
    expect(listReads()).toBe(before);
  });

  it('a chat whose computer the shown realm\'s list does not hold: no menu at all, and nothing is written anywhere (not there, not on the top bar\'s computer)', async () => {
    let writes = 0;
    const count = (route: Parameters<typeof reply>[0]) => reply(route, () => { writes++; return answers.ok({ status: 'ok' }); });
    provideActiveConversations(provider({ ...ACTIVE, meta: { computer: 'orion.0b2c', realm: PERSONAL, status: 'needs' } }).p);
    sent = [];
    bootFixtureCore({ rules: [...chatRules({ onSend: (r) => sent.push(r) }), count(agent.sessionRoutes.rename), count(agent.sessionRoutes.close), count(agent.sessionRoutes.delete), reply(agent.usageRoutes.session, () => answers.ok({ items: [], totals: null, next_after_id: 0, has_more: false }))] });
    await openNoBoot(chat('orion.0b2c'));
    expect(await screen.findByText(fill(strings['conv.at.missingRealm'], { realm: 'Personal' }))).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: menu['menu.label'] })).toBeNull();
    expect(screen.queryByText('Round the cart total half up, please.')).toBeNull();
    await act(async () => { await new Promise((res) => setTimeout(res, 30)); });
    expect(writes).toBe(0);
    expect(sent.filter((r) => r.method !== 'GET')).toEqual([]);
  });

  // A test's own rule for the delete stands before the chat rules: those answer a delete themselves, and the first rule that fits wins.
  const deleteRule = (st: 200 | 404 = 200) => reply(agent.sessionRoutes.delete, (r) => { sent.push(r); return st === 200 ? answers.ok({ status: 'ok', closed: true, hard: true }) : answers.refused(404, 'not_found'); });
  const pressDelete = async () => {
    await openMenu();
    await act(async () => { fireEvent.click(await item(menu['menu.delete'])); });
    const d = await screen.findByRole('alertdialog');
    await act(async () => { fireEvent.click(within(d).getByRole('button', { name: menu['delete.go'] })); });
    return d;
  };
  const deletes = () => sent.filter((r) => r.method === 'DELETE' && /\/sessions\/[^/]+$/.test(r.path));

  it('Delete from the open chat: one hard delete to the shown computer, the list reloads, and the page leaves the deleted chat', async () => {
    provideActiveConversations(provider(ACTIVE).p);
    sent = [];
    bootFixtureCore({ rules: [deleteRule(), ...chatRules({ onSend: (r) => sent.push(r) }), reply(agent.usageRoutes.session, () => answers.ok({ items: [], totals: null, next_after_id: 0, has_more: false }))] });
    const router = await openNoBoot(chat());
    await screen.findByText('Round the cart total half up, please.');
    await waitFor(() => expect(listReads()).toBeGreaterThan(0));
    const before = listReads();
    await pressDelete();
    await waitFor(() => expect(deletes()).toHaveLength(1));
    expect(deletes()[0]!.path).toContain(`/sessions/${SID}`);
    expect(deletes()[0]!.target?.container.id).toBe(atlas.id);
    await waitFor(() => expect(listReads()).toBeGreaterThan(before));
    await waitFor(() => expect(router.state.location.pathname.startsWith('/ai/c/')).toBe(false));
    expect(deletes()).toHaveLength(1);
  });

  it('Delete on a chat on another computer: the confirm names that computer, and the one delete goes there, never to the top bar\'s', async () => {
    provideActiveConversations(provider(ACTIVE).p);
    sent = [];
    bootFixtureCore({ rules: [deleteRule(), ...chatRules({ onSend: (r) => sent.push(r) }), reply(agent.usageRoutes.session, () => answers.ok({ items: [], totals: null, next_after_id: 0, has_more: false }))] });
    await openNoBoot(chat(CEDAR_HANDLE));
    await screen.findByText('Round the cart total half up, please.');
    await openMenu();
    await act(async () => { fireEvent.click(await item(menu['menu.delete'])); });
    const d = await screen.findByRole('alertdialog');
    expect(within(d).getByText(fill(menu['delete.bodyOn'], { computer: 'cedar' }))).toBeInTheDocument();
    await act(async () => { fireEvent.click(within(d).getByRole('button', { name: menu['delete.go'] })); });
    await waitFor(() => expect(deletes()).toHaveLength(1));
    expect(deletes()[0]!.target?.container.id).toBe(cedar.id);
    expect(coreNow().target?.container.id, 'the top bar keeps its own computer').toBe(atlas.id);
  });

  it('a delete the agent could not find leaves the chat open, reloads the list and says nothing was deleted', async () => {
    provideActiveConversations(provider(ACTIVE).p);
    sent = [];
    // First: the chat rules answer a delete themselves, and the first rule that fits wins.
    bootFixtureCore({ rules: [deleteRule(404), ...chatRules({ onSend: (r) => sent.push(r) }), reply(agent.usageRoutes.session, () => answers.ok({ items: [], totals: null, next_after_id: 0, has_more: false }))] });
    const router = await openNoBoot(chat());
    await screen.findByText('Round the cart total half up, please.');
    await waitFor(() => expect(listReads()).toBeGreaterThan(0));
    const before = listReads();
    const d = await pressDelete();
    await waitFor(() => expect(within(d).getByText(menu['delete.missing'])).toBeInTheDocument());
    await waitFor(() => expect(listReads()).toBeGreaterThan(before));
    expect(router.state.location.pathname.startsWith('/ai/c/')).toBe(true);
  });

  it('a delete that finishes after the page moved to another chat never moves the page', async () => {
    let release: () => void = () => {};
    const gate = new Promise<void>((r) => { release = r; });
    const held = reply(agent.sessionRoutes.delete, (r) => { sent.push(r); return gate.then(() => answers.ok({ status: 'ok', closed: true, hard: true })); });
    const h = provider(ACTIVE);
    provideActiveConversations(h.p);
    sent = [];
    bootFixtureCore({ rules: [held, ...chatRules({ onSend: (r) => sent.push(r) }), reply(agent.usageRoutes.session, () => answers.ok({ items: [], totals: null, next_after_id: 0, has_more: false }))] });
    const router = await openNoBoot(chat());
    await screen.findByText('Round the cart total half up, please.');
    await pressDelete();
    await waitFor(() => expect(deletes()).toHaveLength(1));
    const other = `/ai/c/s-other?computer=${HANDLE}&realm=${PERSONAL}`;
    await act(async () => { router.history.push(other); });
    await waitFor(() => expect(h.opened.at(-1)!.ref.sid).toBe('s-other'));
    await act(async () => { release(); await new Promise((r) => setTimeout(r, 100)); });
    expect(router.state.location.pathname).toBe('/ai/c/s-other');
    expect(deletes()).toHaveLength(1);
  });

  it('a delete that finishes after the page went back to the list does not navigate again', async () => {
    let release: () => void = () => {};
    const gate = new Promise<void>((r) => { release = r; });
    const held = reply(agent.sessionRoutes.delete, (r) => { sent.push(r); return gate.then(() => answers.ok({ status: 'ok', closed: true, hard: true })); });
    provideActiveConversations(provider(ACTIVE).p);
    sent = [];
    bootFixtureCore({ rules: [held, ...chatRules({ onSend: (r) => sent.push(r) }), reply(agent.usageRoutes.session, () => answers.ok({ items: [], totals: null, next_after_id: 0, has_more: false }))] });
    const router = await openNoBoot(chat());
    await screen.findByText('Round the cart total half up, please.');
    await pressDelete();
    await waitFor(() => expect(deletes()).toHaveLength(1));
    await act(async () => { router.history.push('/ai/ai-other-tab-probe'); });
    const away = router.state.location.pathname;
    await act(async () => { release(); await new Promise((r) => setTimeout(r, 100)); });
    expect(router.state.location.pathname).toBe(away);
  });

  it('a delete that finishes after the page moved to the same session id in another realm never moves the page', async () => {
    const OTHER = fixtureWorld.realms[1]!.id;
    let release: () => void = () => {};
    const gate = new Promise<void>((r) => { release = r; });
    const held = reply(agent.sessionRoutes.delete, (r) => { sent.push(r); return gate.then(() => answers.ok({ status: 'ok', closed: true, hard: true })); });
    const h = provider(ACTIVE);
    provideActiveConversations(h.p);
    sent = [];
    bootFixtureCore({ rules: [held, ...chatRules({ onSend: (r) => sent.push(r) }), reply(agent.usageRoutes.session, () => answers.ok({ items: [], totals: null, next_after_id: 0, has_more: false }))] });
    const router = await openNoBoot(chat());
    await screen.findByText('Round the cart total half up, please.');
    await pressDelete();
    await waitFor(() => expect(deletes()).toHaveLength(1));
    await act(async () => { router.history.push(`/ai/c/${SID}?computer=${HANDLE}&realm=${OTHER}`); });
    await waitFor(() => expect(h.opened.at(-1)!.ref.realm).toBe(OTHER));
    await act(async () => { release(); await new Promise((r) => setTimeout(r, 100)); });
    expect(router.state.location.pathname).toBe(`/ai/c/${SID}`);
  });

  const BOREAL = fixtureWorld.computers[1]!;
  const BOREAL_HANDLE = `${BOREAL.name}.${BOREAL.id.slice(-4)}`;
  const heldDelete = () => {
    let release: () => void = () => {};
    const gate = new Promise<void>((r) => { release = r; });
    const rule = reply(agent.sessionRoutes.delete, (r) => { sent.push(r); return gate.then(() => answers.ok({ status: 'ok', closed: true, hard: true })); });
    return { rule, release: () => release() };
  };

  it('a delete that finishes after the page moved to the same session id and realm on another computer never moves the page', async () => {
    const { rule, release } = heldDelete();
    provideActiveConversations(provider(ACTIVE).p);
    sent = [];
    bootFixtureCore({ rules: [rule, ...chatRules({ onSend: (r) => sent.push(r) }), reply(agent.usageRoutes.session, () => answers.ok({ items: [], totals: null, next_after_id: 0, has_more: false }))] });
    const router = await openNoBoot(chat());
    await screen.findByText('Round the cart total half up, please.');
    await pressDelete();
    await waitFor(() => expect(deletes()).toHaveLength(1));
    await act(async () => { router.history.push(chat(BOREAL_HANDLE)); });
    await waitFor(() => expect(router.state.location.search).toMatchObject({ computer: BOREAL_HANDLE }));
    await act(async () => { release(); await new Promise((r) => setTimeout(r, 100)); });
    expect(router.state.location.pathname).toBe(`/ai/c/${SID}`);
    expect(router.state.location.search).toMatchObject({ computer: BOREAL_HANDLE });
  });

  it('a delete that finishes after another computer was chosen in the top bar refreshes no list of the new computer', async () => {
    const { rule, release } = heldDelete();
    provideActiveConversations(provider(ACTIVE).p);
    sent = [];
    // The held rule first: the chat rules answer a delete at once, and the page would have left the chat before the computer changed.
    bootFixtureCore({ rules: [rule, ...chatRules({ onSend: (r) => sent.push(r) }), reply(agent.usageRoutes.session, () => answers.ok({ items: [], totals: null, next_after_id: 0, has_more: false }))] });
    await openNoBoot(chat());
    await screen.findByText('Round the cart total half up, please.');
    await pressDelete();
    await waitFor(() => expect(deletes()).toHaveLength(1));
    await act(async () => { chooseComputer(BOREAL); });
    const lists = (id: string) => sent.filter((r) => r.method === 'GET' && /\/sessions$/.test(r.path) && r.target?.container.id === id).length;
    await waitFor(() => expect(lists(BOREAL.id)).toBeGreaterThan(0));
    await act(async () => { await new Promise((r) => setTimeout(r, 150)); });
    const settled = lists(BOREAL.id), atlasBefore = lists(atlas.id);
    await act(async () => { release(); await new Promise((r) => setTimeout(r, 200)); });
    expect(lists(BOREAL.id)).toBe(settled);
    // The deleted chat's own computer is read once more: the list of every computer's chats showed it.
    expect(lists(atlas.id)).toBe(atlasBefore + 1);
  });

  const CLOSE_KEY = () => attemptKey({ computer: HANDLE, realm: PERSONAL, sid: SID, target: atlas.id });
  const loopsRule = () => reply(agent.sessionRoutes.loops, () => answers.ok({ items: [], meta: { total: 0 } }));
  const closes = () => sent.filter((r) => r.method === 'POST' && /\/sessions\/[^/]+\/close$/.test(r.path));
  const pressClose = async () => {
    await openMenu();
    await act(async () => { fireEvent.click(await item(menu['menu.close'])); });
    const d = await screen.findByRole('alertdialog');
    const go = within(d).getByRole('button', { name: menu['close.go'] });
    await waitFor(() => expect(isOff(go)).toBe(false));
    await act(async () => { fireEvent.click(go); });
    return d;
  };
  // The tab's close records outlive a page: one test's unknown close must not lock the next.
  const endCloseRecord = () => { const a = closeAttempts.get(CLOSE_KEY()); if (a) closeAttempts.end(a, 'failed', 'refused'); };

  it('a Close the read-back proves reloads the matching list once, and sends one close to the shown computer', async () => {
    const rules = [reply(agent.sessionRoutes.close, (r) => { sent.push(r); return answers.ok({ status: 'ok' }); }), loopsRule()];
    provideActiveConversations(provider(ACTIVE).p);
    sent = [];
    bootFixtureCore({ rules: [...chatRules({ onSend: (r) => sent.push(r) }), ...rules, reply(agent.usageRoutes.session, () => answers.ok({ items: [], totals: null, next_after_id: 0, has_more: false }))] });
    await openNoBoot(chat());
    await screen.findByText('Round the cart total half up, please.');
    await waitFor(() => expect(listReads()).toBeGreaterThan(0));
    try {
      const before = listReads();
      await pressClose();
      await waitFor(() => expect(closes()).toHaveLength(1));
      await waitFor(() => expect(listReads()).toBe(before + 1));
      await act(async () => { await new Promise((res) => setTimeout(res, 60)); });
      expect(listReads()).toBe(before + 1);
      expect(closes()).toHaveLength(1);
      expect(closes()[0]!.path).toContain(`/sessions/${SID}`);
      expect(closes()[0]!.target?.container.id).toBe(atlas.id);
      expect(closeAttempts.get(CLOSE_KEY())).toBeUndefined();
    } finally { endCloseRecord(); }
  });

  it('a Close whose answer is lost stays unknown and reloads nothing', async () => {
    const rules = [reply(agent.sessionRoutes.close, (r) => { sent.push(r); return answers.lost(50); }), loopsRule()];
    provideActiveConversations(provider(ACTIVE).p);
    sent = [];
    bootFixtureCore({ rules: [...chatRules({ onSend: (r) => sent.push(r) }), ...rules, reply(agent.usageRoutes.session, () => answers.ok({ items: [], totals: null, next_after_id: 0, has_more: false }))] });
    await openNoBoot(chat());
    await screen.findByText('Round the cart total half up, please.');
    await waitFor(() => expect(listReads()).toBeGreaterThan(0));
    try {
      const before = listReads();
      await pressClose();
      await waitFor(() => expect(closes()).toHaveLength(1));
      await waitFor(() => expect(closeAttempts.get(CLOSE_KEY())?.phase).toBe('unknown'));
      await act(async () => { await new Promise((res) => setTimeout(res, 60)); });
      expect(listReads()).toBe(before);
      expect(closes()).toHaveLength(1);
    } finally { endCloseRecord(); }
  });

  it('a Close the read-back says is still attached ends failed and reloads nothing', async () => {
    let closeSent = false;
    const stillOpen = reply(agent.agentRoutes.session, () => answers.ok({ session: { id: SID, attached: true, live: true }, attached: true }), { when: () => closeSent });
    const rules = [reply(agent.sessionRoutes.close, (r) => { closeSent = true; sent.push(r); return answers.ok({ status: 'ok' }); }), loopsRule()];
    provideActiveConversations(provider(ACTIVE).p);
    sent = [];
    bootFixtureCore({ rules: [stillOpen, ...chatRules({ onSend: (r) => sent.push(r) }), ...rules, reply(agent.usageRoutes.session, () => answers.ok({ items: [], totals: null, next_after_id: 0, has_more: false }))] });
    await openNoBoot(chat());
    await screen.findByText('Round the cart total half up, please.');
    await waitFor(() => expect(listReads()).toBeGreaterThan(0));
    try {
      const before = listReads();
      await pressClose();
      await waitFor(() => expect(closes()).toHaveLength(1));
      await waitFor(() => expect(closeAttempts.get(CLOSE_KEY())).toBeUndefined());
      expect(await screen.findByText(menu['close.open'])).toBeTruthy();
      await act(async () => { await new Promise((res) => setTimeout(res, 60)); });
      expect(listReads()).toBe(before);
    } finally { endCloseRecord(); }
  });

  it('a Close for a chat of another realm than the list shows reloads nothing (listShows)', async () => {
    const other = fixtureWorld.realms[1]!.id;
    const rules = [reply(agent.sessionRoutes.close, (r) => { sent.push(r); return answers.ok({ status: 'ok' }); }), loopsRule()];
    provideActiveConversations(provider({ ...ACTIVE, meta: { computer: HANDLE, realm: other, status: 'needs' } }).p);
    sent = [];
    bootFixtureCore({ rules: [...chatRules({ onSend: (r) => sent.push(r) }), ...rules, reply(agent.usageRoutes.session, () => answers.ok({ items: [], totals: null, next_after_id: 0, has_more: false }))] });
    await openNoBoot(`/ai/c/${SID}?computer=${HANDLE}&realm=${other}`);
    await screen.findByText('Round the cart total half up, please.');
    const k = attemptKey({ computer: HANDLE, realm: other, sid: SID, target: atlas.id });
    try {
      const before = listReads();
      await pressClose();
      await waitFor(() => expect(closes()).toHaveLength(1));
      await waitFor(() => expect(closeAttempts.get(k)).toBeUndefined());
      await act(async () => { await new Promise((res) => setTimeout(res, 60)); });
      expect(listReads()).toBe(before);
    } finally { const a = closeAttempts.get(k); if (a) closeAttempts.end(a, 'failed', 'refused'); }
  });

  it('with no source (the chat cannot be opened on its computer) the header has no menu', async () => {
    provideActiveConversations(provider(SNAP, { refuse: true }).p);
    await open(chat());
    await screen.findByText(fill(strings['conv.at.noSource'], { computer: 'atlas' }));
    expect(screen.queryByRole('button', { name: menu['menu.label'] })).toBeNull();
  });
});

// "Auto-approve this reply" in the composer's Send menu. One pick is one send carrying it; Send stays plain;
// Strict hides it; a running turn shows it disabled with the reason; a refused auto send's Send it now asks for it again,
// only while the draft is still the refused text.
describe('Auto-approve this reply in the Send menu', () => {
  const sendMenu = () => screen.queryByRole('button', { name: kc['agent.sendMenu'] });
  const pick = async () => {
    await act(async () => { fireEvent.click(sendMenu()!); });
    return screen.getByRole('menuitem', { name: new RegExp(strings['conv.aat.label']) });
  };
  it('one pick is one send of the draft with autoApproveTurn; the next Send is plain', async () => {
    const h = provider(IDLE);
    provideActiveConversations(h.p);
    await open(chat());
    await screen.findByText('Round the cart total half up, please.');
    type('Fix the tests.');
    const item = await pick();
    expect(screen.getByText(strings['conv.aat.desc'])).toBeInTheDocument();
    await act(async () => { fireEvent.click(item); });
    expect(h.ops.send).toHaveBeenCalledTimes(1);
    expect(h.ops.send.mock.calls[0]).toEqual([{ text: 'Fix the tests.', inBox: expect.any(Function) }, { autoApproveTurn: true }]);
    await waitFor(() => expect(box().value).toBe(''));
    type('And the docs.');
    await act(async () => { fireEvent.click(sendButton()); });
    expect(h.ops.send.mock.calls[1]![0]).toEqual({ text: 'And the docs.', inBox: expect.any(Function) });
    expect(h.ops.send.mock.calls[1]![1], 'a plain Send asks for nothing').toBeUndefined();
  });
  it('Strict hides it', async () => {
    provideActiveConversations(provider({ ...IDLE, facts: { ...IDLE.facts, approval: 'always' } }).p);
    await open(chat());
    await screen.findByText('Round the cart total half up, please.');
    type('Fix the tests.');
    expect(sendMenu()).toBeNull();
  });
  it('while a turn runs it is disabled with the reason, and choosing it sends nothing', async () => {
    const h = provider(RUNNING);
    provideActiveConversations(h.p);
    await open(chat());
    await screen.findByText('Round the cart total half up, please.');
    type('Fix the tests.');
    const item = await pick();
    expect(item.getAttribute('aria-disabled')).toBe('true');
    expect(screen.getByText(strings['conv.aat.why.later'])).toBeInTheDocument();
    await act(async () => { fireEvent.click(item); });
    expect(h.ops.send).not.toHaveBeenCalled();
  });
  it('a refused auto send keeps the text, and Send it now asks for it again (never without it)', async () => {
    const h = provider(IDLE, { ops: { send: vi.fn<Ops['send']>(async () => ({ k: 'refused', code: 'auto_turn_unavailable' })) } });
    provideActiveConversations(h.p);
    await open(chat());
    await screen.findByText('Round the cart total half up, please.');
    type('Fix the tests.');
    await act(async () => { fireEvent.click(await pick()); });
    expect(await screen.findByText(strings['conv.send.notSent'])).toBeInTheDocument();
    expect(box().value).toBe('Fix the tests.');
    h.ops.send.mockImplementation(async () => DONE);
    await act(async () => { fireEvent.click(screen.getByRole('button', { name: strings['conv.send.again'] })); });
    expect(h.ops.send).toHaveBeenCalledTimes(2);
    expect(h.ops.send.mock.calls[1]).toEqual([{ text: 'Fix the tests.', inBox: expect.any(Function) }, { autoApproveTurn: true }]);
  });
  it('text edited after an auto refusal: Send it now goes, and Send sends it plain; auto is never inherited by other text', async () => {
    const h = provider(IDLE, { ops: { send: vi.fn<Ops['send']>(async () => ({ k: 'refused', code: 'auto_turn_unavailable' })) } });
    provideActiveConversations(h.p);
    await open(chat());
    await screen.findByText('Round the cart total half up, please.');
    type('Fix the tests.');
    await act(async () => { fireEvent.click(await pick()); });
    expect(await screen.findByText(strings['conv.send.notSent'])).toBeInTheDocument();
    type('Delete the database.');
    expect(screen.queryByRole('button', { name: strings['conv.send.again'] })).toBeNull();
    h.ops.send.mockImplementation(async () => DONE);
    await act(async () => { fireEvent.click(sendButton()); });
    expect(h.ops.send).toHaveBeenCalledTimes(2);
    expect(h.ops.send.mock.calls[1]![0]).toEqual({ text: 'Delete the database.', inBox: expect.any(Function) });
    expect(h.ops.send.mock.calls[1]![1], 'edited text goes plain').toBeUndefined();
  });
  it('text edited while the auto send is pending, then refused: no Send it now, and Send sends the new text plain', async () => {
    let refuse!: () => void;
    const h = provider(IDLE, { ops: { send: vi.fn<Ops['send']>(() => new Promise((r) => { refuse = () => r({ k: 'refused', code: 'auto_turn_unavailable' }); })) } });
    provideActiveConversations(h.p);
    await open(chat());
    await screen.findByText('Round the cart total half up, please.');
    type('Fix the tests.');
    await act(async () => { fireEvent.click(await pick()); });
    expect(h.ops.send).toHaveBeenCalledTimes(1);
    type('Delete the database.');
    await act(async () => { refuse(); });
    expect(await screen.findByText(strings['conv.send.notSent'])).toBeInTheDocument();
    expect(box().value).toBe('Delete the database.');
    expect(screen.queryByRole('button', { name: strings['conv.send.again'] })).toBeNull();
    h.ops.send.mockImplementation(async () => DONE);
    await act(async () => { fireEvent.click(sendButton()); });
    expect(h.ops.send).toHaveBeenCalledTimes(2);
    expect(h.ops.send.mock.calls[1]![0]).toEqual({ text: 'Delete the database.', inBox: expect.any(Function) });
    expect(h.ops.send.mock.calls[1]![1], 'text written while pending goes plain').toBeUndefined();
  });
  it('an unknown auto send holds Send like any other: nothing offers it again', async () => {
    const h = provider(IDLE, { ops: { send: vi.fn<Ops['send']>(async () => ({ k: 'unknown' })) } });
    provideActiveConversations(h.p);
    await open(chat());
    await screen.findByText('Round the cart total half up, please.');
    type('Fix the tests.');
    await act(async () => { fireEvent.click(await pick()); });
    expect(await screen.findByText(strings['conv.send.unknown'])).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: strings['conv.send.again'] })).toBeNull();
    type('Again.');
    const item = await pick();
    expect(item.getAttribute('aria-disabled')).toBe('true');
    await act(async () => { fireEvent.click(item); });
    expect(h.ops.send).toHaveBeenCalledTimes(1);
  });
});

describe('Remove what follows on a finished reply (the turn menu in the open chat)', () => {
  const THREE: ConvSnapshot = {
    ...SNAP,
    facts: { ...FACTS, mode: 'active', state: 'idle', turn: false, gate: 'none', completedTurns: 3 },
    gates: [],
    blocks: [
      { k: 'user', key: 'u1', text: 'Round the cart total half up, please.', at: 1000 },
      { k: 'reply', key: 'r1', text: 'Found it: the total rounds down in cart.ts.', streaming: false, final: true, cost: null, at: 2000, turn: 0 },
      { k: 'user', key: 'u2', text: 'Now add a test.', at: 3000 },
      { k: 'reply', key: 'r2', text: 'Added cart.test.ts.', streaming: false, final: true, cost: null, at: 4000, turn: 1 },
      { k: 'user', key: 'u3', text: 'Run them.', at: 5000 },
      { k: 'reply', key: 'r3', text: 'All green.', streaming: false, final: true, cost: null, at: 6000, turn: 2 },
    ],
  };
  // Built when each test starts: the key names the account shown then (closeAttempts.ts attemptKey).
  let KEY = '';
  beforeEach(() => { KEY = attemptKey({ computer: HANDLE, realm: PERSONAL, sid: SID, target: atlas.id }); });
  // The tab's trim records outlive a page (by design): a record one test leaves must not lock the next.
  afterEach(() => { const a = trimAttempts.get(KEY); if (a) trimAttempts.end(a, 'failed'); });
  const trims = () => sent.filter((r) => r.method === 'POST' && /\/sessions\/[^/]+\/trim$/.test(r.path));
  const turnsOf2 = (n: number, realm: string = PERSONAL) => ({ session_id: SID, realm, after_turn: 0, turns_total: n, turns_returned: n, turn_boundaries: Array.from({ length: n }, (_, i) => i * 4 + 1), messages: Array.from({ length: n * 4 }, () => ({})) });
  const usage = () => reply(agent.usageRoutes.session, () => answers.ok({ items: [], totals: null, next_after_id: 0, has_more: false }));
  const trimRule = (a: () => ReturnType<typeof answers.ok> | ReturnType<typeof answers.lost> | ReturnType<typeof answers.refused>) => reply(agent.sessionRoutes.trim, (r) => { sent.push(r); return a(); });
  const transcriptRule = (n: number | 'bad', realm?: string) => reply(agent.sessionRoutes.transcript, (r) => { sent.push(r); return answers.ok(n === 'bad' ? { nope: true } : turnsOf2(n, realm)); });
  // In the transcript: the Requests list beside it repeats a short answer.
  const inLog = async (text: string) => within(await screen.findByRole('log')).findByText(text);
  const boot = async (snap: ConvSnapshot, rules: ReturnType<typeof reply>[]) => {
    const h = provider(snap);
    provideActiveConversations(h.p);
    sent = [];
    // The test's own rules first: the chat rules answer a transcript read themselves, and the first rule that fits wins.
    bootFixtureCore({ rules: [...rules, ...chatRules({ onSend: (r) => sent.push(r) }), usage()] });
    await openNoBoot(chat());
    await inLog('All green.');
    return h;
  };
  const menus = () => screen.findAllByRole('button', { name: fm['tm.more'] });
  const pressItem = async (reply: 0 | 1 | 2) => {
    await act(async () => { fireEvent.click((await menus())[reply]!); });
    return screen.findByRole('menuitem', { name: new RegExp(ti['trim.item']) });
  };
  const confirm = async () => {
    await act(async () => { fireEvent.click(await screen.findByRole('menuitem', { name: new RegExp(ti['trim.item']) })); });
    const d = await screen.findByRole('alertdialog');
    await act(async () => { fireEvent.click(within(d).getByRole('button', { name: td['trim.go'] })); });
    return d;
  };

  it('closes the menu when another reply takes the same place and confirms the new text only on a new press', async () => {
    const h = await boot({ ...THREE, historyVersion: {} }, []);
    await pressItem(0);
    await act(async () => h.set({ ...THREE, historyVersion: {},
      blocks: THREE.blocks.map(b => b.key === 'r1' ? { ...b, text: 'The cart is empty.' } : b) }));
    await inLog('The cart is empty.');
    expect(screen.queryByRole('menu')).toBeNull();
    expect(screen.queryByRole('alertdialog')).toBeNull();
    const again = await pressItem(0);
    await act(async () => { fireEvent.click(again); });
    const dialog = await screen.findByRole('alertdialog');
    expect(dialog).toHaveTextContent('The cart is empty.');
    expect(trims()).toHaveLength(0);
  });

  it('every indexed finished reply carries the menu; Remove what follows is offered where something follows and says why where nothing does', async () => {
    await boot(THREE, []);
    expect(await menus()).toHaveLength(3);
    for (const i of [0, 1] as const) {
      expect(await pressItem(i)).not.toHaveAttribute('aria-disabled', 'true');
      await act(async () => { fireEvent.keyDown(document.activeElement ?? document.body, { key: 'Escape' }); });
    }
    const last = await pressItem(2);
    expect(last).toHaveAttribute('aria-disabled', 'true');
    expect(screen.getByRole('menu').textContent).not.toBe('');
  });

  it('a reply finished live has no turn index and so no menu (nothing is offered that the daemon could cut at the wrong place)', async () => {
    const live: ConvSnapshot = { ...THREE, blocks: [...THREE.blocks, { k: 'user', key: 'u4', text: 'And again.', at: 7000 }, { k: 'reply', key: 'r4', text: 'Done again.', streaming: false, final: true, cost: null, at: 8000 }] };
    const h = provider(live);
    provideActiveConversations(h.p);
    sent = [];
    bootFixtureCore({ rules: [...chatRules({ onSend: (r) => sent.push(r) }), usage()] });
    await openNoBoot(chat());
    await inLog('Done again.');
    expect(await menus()).toHaveLength(3);
  });

  it('a 202 whose body looks done is not done: the record stays unknown, the chat is not reloaded, nothing is sent again', async () => {
    const h = await boot(THREE, [trimRule(() => ({ ...answers.ok({ status: 'ok', outcome: 'done' }), status: 202 })), transcriptRule(3)]);
    await pressItem(1);
    await confirm();
    await waitFor(() => expect(trimAttempts.get(KEY)?.phase).toBe('unknown'));
    expect(trims()).toHaveLength(1);
    expect(h.opened).toHaveLength(1);
  });

  it('a running turn disables it with the table\'s own reason, and nothing is sent', async () => {
    await boot({ ...THREE, turnId: 'T1', facts: { ...THREE.facts, state: 'running', turn: true } }, []);
    const it0 = await pressItem(0);
    expect(it0).toHaveAttribute('aria-disabled', 'true');
    await act(async () => { fireEvent.click(it0); });
    expect(screen.queryByRole('alertdialog')).toBeNull();
    expect(trims()).toHaveLength(0);
  });

  it('the trim is sent once to the shown computer with the kept turn, and a 200 done reopens the chat so the transcript is read again', async () => {
    const h = await boot(THREE, [trimRule(() => answers.ok({ status: 'ok', outcome: 'done' }))]);
    expect(h.opened).toHaveLength(1);
    await pressItem(1);
    await confirm();
    await waitFor(() => expect(trims()).toHaveLength(1));
    expect(trims()[0]!.path).toContain(`/sessions/${SID}/trim`);
    expect(trims()[0]!.target?.container.id).toBe(atlas.id);
    expect(trims()[0]!.body).toEqual({ turn_idx: 1 });
    await waitFor(() => expect(h.opened.length).toBeGreaterThan(1));
    expect(h.opened[0]!.release).toHaveBeenCalled();
    expect(trims()).toHaveLength(1);
    expect(trimAttempts.get(KEY)).toBeUndefined();
  });

  it('a lost answer is unknown: the chat is not reloaded, the item stays for Check again, and nothing is sent twice', async () => {
    const h = await boot(THREE, [trimRule(() => answers.lost(50)), transcriptRule(3)]);
    await pressItem(1);
    await confirm();
    await waitFor(() => expect(trimAttempts.get(KEY)?.phase).toBe('unknown'));
    expect(trims()).toHaveLength(1);
    expect(h.opened).toHaveLength(1);
    const d = await screen.findByRole('alertdialog');
    expect(isOff(within(d).getByRole('button', { name: td['trim.go'] }))).toBe(true);
    // Three finished turns still: the read proves nothing was cut (keeping through turn 1 leaves 2), so it stays unknown.
    await act(async () => { fireEvent.click(within(d).getByRole('button', { name: /check/i })); });
    await waitFor(() => expect(sent.filter((r) => /\/transcript$/.test(r.path))).toHaveLength(1));
    expect(trimAttempts.get(KEY)?.phase).toBe('unknown');
    expect(h.opened).toHaveLength(1);
    expect(trims()).toHaveLength(1);
  });

  it.each([true, false])('dismisses the page and stream warnings together, stream first %s', async first => {
    const h = await boot(THREE, [trimRule(() => answers.lost(100))]);
    await pressItem(1);
    const d = await confirm();
    const stream = () => h.set({ ...THREE, blocks: [...THREE.blocks,
      { k: 'line', key: 'ask.trimUnknown', tone: 'muted', text: strings['conv.trimUnknown'], recheck: true, trimHold: {} }] });
    if (first) stream();
    await waitFor(() => expect(trimAttempts.get(KEY)?.phase).toBe('unknown'));
    await userEvent.click(within(d).getByRole('button', { name: 'Cancel' }));
    if (!first) stream();
    await userEvent.click(await screen.findByRole('button', { name: 'Stop tracking' }));
    const stop = await screen.findByRole('alertdialog');
    await userEvent.click(within(stop).getByRole('button', { name: 'Stop tracking anyway' }));
    expect(trimAttempts.get(KEY)).toBeUndefined();
    expect(screen.queryByText(strings['conv.trimUnknown'])).toBeNull();
    expect(screen.queryByRole('button', { name: 'Stop tracking' })).toBeNull();
    expect(trims()).toHaveLength(1);
  });

  it('the same count cannot confirm a trim and Stop tracking needs confirmation', async () => {
    const h = await boot(THREE, [trimRule(() => answers.lost(50)), transcriptRule(2)]);
    await pressItem(1);
    await confirm();
    await waitFor(() => expect(trimAttempts.get(KEY)?.phase).toBe('unknown'));
    const d = await screen.findByRole('alertdialog');
    await act(async () => { fireEvent.click(within(d).getByRole('button', { name: /check/i })); });
    await waitFor(() => expect(sent.filter(r => /\/transcript$/.test(r.path))).toHaveLength(1));
    expect(trimAttempts.get(KEY)?.phase).toBe('unknown');
    expect(h.opened).toHaveLength(1);
    await userEvent.click(within(d).getByRole('button', { name: 'Cancel' }));
    await userEvent.click(await screen.findByRole('button', { name: 'Stop tracking' }));
    expect(trimAttempts.get(KEY)?.phase).toBe('unknown');
    const stop = await screen.findByRole('alertdialog');
    await userEvent.click(within(stop).getByRole('button', { name: 'Stop tracking anyway' }));
    expect(trimAttempts.get(KEY)).toBeUndefined();
    expect(trims()).toHaveLength(1);
  });

  it('a read of the same session id in another realm proves nothing: the record stays unknown, the chat is not reloaded', async () => {
    const h = await boot(THREE, [trimRule(() => answers.lost(50)), transcriptRule(2, 'cccccccccccccccccccccccc')]);
    await pressItem(1);
    await confirm();
    await waitFor(() => expect(trimAttempts.get(KEY)?.phase).toBe('unknown'));
    const d = await screen.findByRole('alertdialog');
    await act(async () => { fireEvent.click(within(d).getByRole('button', { name: /check/i })); });
    await waitFor(() => expect(sent.filter((r) => /\/transcript$/.test(r.path))).toHaveLength(1));
    expect(trimAttempts.get(KEY)?.phase).toBe('unknown');
    expect(h.opened).toHaveLength(1);
  });

  it('a trim that finishes after the top bar chose another computer: the chat stays on its own computer (the URL\'s), so the trim reopens it there once, never on the top bar\'s', async () => {
    const BOREAL = fixtureWorld.computers[1]!;
    let release: () => void = () => {};
    const gate = new Promise<void>((r) => { release = r; });
    const h = provider(THREE);
    provideActiveConversations(h.p);
    sent = [];
    bootFixtureCore({ rules: [...chatRules({ onSend: (r) => sent.push(r) }), usage(), reply(agent.sessionRoutes.trim, (r) => { sent.push(r); return gate.then(() => answers.ok({ status: 'ok', outcome: 'done' })); })] });
    await openNoBoot(chat());
    await inLog('All green.');
    await pressItem(1);
    await confirm();
    await waitFor(() => expect(trims()).toHaveLength(1));
    const before = h.opened.length;
    await act(async () => { chooseComputer(BOREAL); });
    await act(async () => { await new Promise((r) => setTimeout(r, 150)); });
    // The top bar's change alone does not reopen the chat: it is still the same chat on the same computer.
    expect(h.opened).toHaveLength(before);
    expect(within(screen.getByRole('log')).getByText('All green.')).toBeInTheDocument();
    await act(async () => { release(); await new Promise((r) => setTimeout(r, 200)); });
    await waitFor(() => expect(trimAttempts.get(KEY)).toBeUndefined());
    expect(h.opened).toHaveLength(before + 1);
    expect(h.opened.at(-1)!.at?.id, 'reopened on its own computer').toBe(atlas.id);
    expect(h.opened.every((o) => o.at?.id !== BOREAL.id)).toBe(true);
  });

  it('a trim that may have gone through keeps the item available on the last reply, where the table now says nothing follows', async () => {
    const h = await boot(THREE, [trimRule(() => answers.lost(50))]);
    await pressItem(1);
    await confirm();
    await waitFor(() => expect(trimAttempts.get(KEY)?.phase).toBe('unknown'));
    await act(async () => { fireEvent.keyDown(document.activeElement ?? document.body, { key: 'Escape' }); });
    h.set({ ...THREE, facts: { ...THREE.facts, completedTurns: 2 }, blocks: THREE.blocks.slice(0, 4) });
    const only = await pressItem(1);
    expect(only).not.toHaveAttribute('aria-disabled', 'true');
  });

  it.each([['Rename', renameAttempts], ['Close', closeAttempts], ['Delete', deleteAttempts]] as const)('an unsettled %s of the open chat holds the Remove what follows confirm back, and nothing is sent', async (_n, store) => {
    await boot(THREE, [trimRule(() => answers.ok({ status: 'ok', outcome: 'done' }))]);
    const rec = { key: KEY, chat: { computer: HANDLE, realm: PERSONAL, sid: SID, target: atlas.id }, sid: SID, realm: PERSONAL, calls: {}, name: 'x', phase: 'unknown' } as never;
    (store as { set(a: never): void }).set(rec);
    try {
      await pressItem(1);
      await act(async () => { fireEvent.click(await screen.findByRole('menuitem', { name: new RegExp(ti['trim.item']) })); });
      const d = await screen.findByRole('alertdialog');
      expect(isOff(within(d).getByRole('button', { name: td['trim.go'] }))).toBe(true);
      expect(within(d).getByText(new RegExp(td['trim.blocked']))).toBeInTheDocument();
      await act(async () => { fireEvent.click(within(d).getByRole('button', { name: td['trim.go'] })); });
      expect(trims()).toHaveLength(0);
      expect(trimAttempts.get(KEY)).toBeUndefined();
    } finally {
      (store as { end(a: never, p: 'failed'): void }).end(rec, 'failed');
    }
  });

  it('a definite refusal (a turn started meanwhile) says so, leaves no record, and the chat is not reloaded', async () => {
    const h = await boot(THREE, [trimRule(() => answers.refused(409, 'turn_in_flight'))]);
    await pressItem(1);
    await confirm();
    expect(await screen.findByText(td['trim.busy'])).toBeInTheDocument();
    expect(trimAttempts.get(KEY)).toBeUndefined();
    expect(h.opened).toHaveLength(1);
    expect(trims()).toHaveLength(1);
  });

  it('the daemon\'s 500 trim_failed (through the real route) says nothing was removed, leaves no record, and the chat is not reloaded', async () => {
    const h = await boot(THREE, [trimRule(() => answers.refused(500, 'trim_failed'))]);
    await pressItem(1);
    await confirm();
    expect(await screen.findByText(td['trim.failed'])).toBeInTheDocument();
    expect(trimAttempts.get(KEY)).toBeUndefined();
    expect(h.opened).toHaveLength(1);
    expect(trims()).toHaveLength(1);
  });

  it('a trim that finishes after the page moved to another chat never reopens the chat now shown', async () => {
    let release: () => void = () => {};
    const gate = new Promise<void>((r) => { release = r; });
    const h = provider(THREE);
    provideActiveConversations(h.p);
    sent = [];
    bootFixtureCore({ rules: [...chatRules({ onSend: (r) => sent.push(r) }), usage(), reply(agent.sessionRoutes.trim, (r) => { sent.push(r); return gate.then(() => answers.ok({ status: 'ok', outcome: 'done' })); })] });
    const router = await openNoBoot(chat());
    await inLog('All green.');
    await pressItem(1);
    await confirm();
    await waitFor(() => expect(trims()).toHaveLength(1));
    await act(async () => { router.history.push(`/ai/c/s-other?computer=${HANDLE}&realm=${PERSONAL}`); });
    await waitFor(() => expect(h.opened.at(-1)!.ref.sid).toBe('s-other'));
    const opened = h.opened.length;
    await act(async () => { release(); await new Promise((r) => setTimeout(r, 100)); });
    await waitFor(() => expect(trimAttempts.get(KEY)).toBeUndefined());
    expect(h.opened).toHaveLength(opened);
    expect(router.state.location.pathname).toBe('/ai/c/s-other');
  });
});

describe('Fork from here on a finished reply (the turn menu in the open chat)', () => {
  const FOUR: ConvSnapshot = {
    ...SNAP,
    facts: { ...FACTS, mode: 'active', state: 'idle', turn: false, gate: 'none', completedTurns: 2 },
    gates: [],
    blocks: [
      { k: 'user', key: 'u1', text: 'Round the cart total half up, please.', at: 1000 },
      { k: 'reply', key: 'r1', text: 'Found it: the total rounds down in cart.ts.', streaming: false, final: true, cost: null, at: 2000, turn: 0 },
      { k: 'user', key: 'u2', text: 'Now add a test.', at: 3000 },
      { k: 'reply', key: 'r2', text: 'Added cart.test.ts.', streaming: false, final: true, cost: null, at: 4000, turn: 1 },
    ],
  };
  const usage = () => reply(agent.usageRoutes.session, () => answers.ok({ items: [], totals: null, next_after_id: 0, has_more: false }));
  const boot = async (snap: ConvSnapshot, o: Parameters<typeof provider>[1] = {}) => {
    toasts.length = 0;
    forkOrigins.clear();
    const h = provider(snap, o);
    provideActiveConversations(h.p);
    sent = [];
    bootFixtureCore({ rules: [...chatRules({ onSend: (r) => sent.push(r) }), usage()] });
    const router = await openNoBoot(chat());
    await screen.findByText('Added cart.test.ts.');
    return { h, router };
  };
  const menus = () => screen.findAllByRole('button', { name: fm['tm.more'] });
  const openMenu = async (reply: 0 | 1) => { await act(async () => { fireEvent.click((await menus())[reply]!); }); };
  const forkItem = () => screen.findByRole('menuitem', { name: new RegExp(fm['tm.fork']) });
  const fill1 = (k: string, n: number) => fill(fm[k as keyof typeof fm], { n: String(n) });

  it('Fork from here is offered on every indexed reply, beside Remove what follows (the danger item stays last)', async () => {
    await boot(FOUR, { fork: vi.fn(async (): Promise<ForkOutcome> => ({ k: 'refused', words: 'x', reason: 'refused' })) });
    expect(await menus()).toHaveLength(2);
    await openMenu(0);
    const names = (await screen.findAllByRole('menuitem')).map((x) => x.textContent ?? '');
    expect(names.findIndex((x) => x.includes(fm['tm.fork']))).toBe(0);
    expect(names.findIndex((x) => x.includes(ti['trim.item']))).toBe(1);
    expect(await forkItem()).not.toHaveAttribute('aria-disabled', 'true');
  });

  it('a press forks from that reply\'s turn once, and opens the new chat only once the create is settled', async () => {
    const fork = vi.fn(async (): Promise<ForkOutcome> => ({ k: 'opened', sid: 's-forked' }));
    const { router } = await boot(FOUR, { fork });
    await openMenu(1);
    await act(async () => { fireEvent.click(await forkItem()); });
    await waitFor(() => expect(router.state.location.pathname).toBe('/ai/c/s-forked'));
    expect(fork).toHaveBeenCalledTimes(1);
    expect(fork).toHaveBeenCalledWith({ turn: 1 });
    expect(router.state.location.search).toMatchObject({ computer: HANDLE, realm: PERSONAL });
  });

  it('a refusal says why and stays on this chat; an unknown outcome says it may have been made and opens nothing', async () => {
    let next: ForkOutcome = { k: 'refused', words: 'The agent did not fork it.', reason: 'refused' };
    const fork = vi.fn(async () => next);
    const { router } = await boot(FOUR, { fork });
    await openMenu(0);
    await act(async () => { fireEvent.click(await forkItem()); });
    await waitFor(() => expect(toasts.map((x) => x.title)).toContain(fill1('tm.forkRefused', 1)));
    expect(toasts.find((x) => x.title === fill1('tm.forkRefused', 1))?.body).toBe('The agent did not fork it.');
    next = { k: 'unknown', words: 'No answer came.', reason: 'lost', k1: 'k-lost' };
    await openMenu(1);
    await act(async () => { fireEvent.click(await forkItem()); });
    await waitFor(() => expect(toasts.map((x) => x.title)).toContain(fill1('tm.forkUnknown', 2)));
    expect(router.state.location.pathname).toBe(`/ai/c/${SID}`);
    expect(fork).toHaveBeenCalledTimes(2);
  });

  it('a fork that opened but whose chat has no link here says it was made and where to find it, and navigates nowhere', async () => {
    const fork = vi.fn(async (): Promise<ForkOutcome> => ({ k: 'opened', sid: 'not a link' }));
    const { router } = await boot(FOUR, { fork });
    await openMenu(0);
    await act(async () => { fireEvent.click(await forkItem()); });
    await waitFor(() => expect(toasts.map((x) => x.title)).toContain(fill1('tm.forkMade', 1)));
    expect(router.state.location.pathname).toBe(`/ai/c/${SID}`);
  });

  it('a reply whose earlier fork is still unconfirmed offers Check the fork (the source\'s recovery reaches the menu); Check opens the chat once it proves it', async () => {
    const row: ForkRowView = { k1: 'k-pending', parent: SID, turn: 0, bad: false, hidden: false, mine: false };
    const fork = vi.fn(async (): Promise<ForkOutcome> => ({ k: 'opened', sid: 's-never' }));
    const checkFork = vi.fn(async (): Promise<ForkOutcome> => ({ k: 'opened', sid: 's-recovered' }));
    const { router } = await boot(FOUR, { fork, recover: { checkFork, forks: () => [row] } });
    await openMenu(1);
    expect(await forkItem()).not.toHaveAttribute('aria-disabled', 'true');
    await act(async () => { fireEvent.keyDown(document.activeElement ?? document.body, { key: 'Escape' }); });
    await openMenu(0);
    expect(screen.queryByRole('menuitem', { name: new RegExp(fm['tm.fork']) })).toBeNull();
    await act(async () => { fireEvent.click(await screen.findByRole('menuitem', { name: fm['tm.check'] })); });
    await waitFor(() => expect(router.state.location.pathname).toBe('/ai/c/s-recovered'));
    expect(checkFork).toHaveBeenCalledTimes(1);
    expect(checkFork).toHaveBeenCalledWith('k-pending');
    expect(fork).not.toHaveBeenCalled();
  });

  it('a Check decided for an account that is no longer shown opens nothing: it becomes unknown, and the row stays for another Check', async () => {
    const row: ForkRowView = { k1: 'k-pending', parent: SID, turn: 0, bad: false, hidden: false, mine: false };
    let shown = true;
    const checkFork = vi.fn(async (): Promise<ForkOutcome> => {
      shown = false;
      return { k: 'opened', sid: 's-recovered', guard: { still: () => shown, moved: { words: 'The signed-in account changed.', k1: 'k-pending' } } };
    });
    const { router } = await boot(FOUR, { fork: vi.fn(async (): Promise<ForkOutcome> => ({ k: 'opened', sid: 's-never' })), recover: { checkFork, forks: () => [row] } });
    await openMenu(0);
    await act(async () => { fireEvent.click(await screen.findByRole('menuitem', { name: fm['tm.check'] })); });
    await waitFor(() => expect(toasts.map((x) => x.title)).toContain(fill1('tm.forkUnknown', 1)));
    expect(toasts.find((x) => x.title === fill1('tm.forkUnknown', 1))?.body).toBe('The signed-in account changed.');
    expect(router.state.location.pathname).toBe(`/ai/c/${SID}`);
    expect(checkFork).toHaveBeenCalledTimes(1);
    expect(forkOrigins.size()).toBe(0); // the guard made it unknown: no record is kept for a chat that never opens
  });

  // A fork or a Check whose answer comes only when the test releases it, so the page can move first.
  const held = () => {
    let release: () => void = () => {};
    const gate = new Promise<void>((r) => { release = r; });
    return { gate, release: async () => { await act(async () => { release(); await new Promise((r) => setTimeout(r, 100)); }); } };
  };
  const OTHER_REALM = fixtureWorld.realms[1]!.id;
  const OTHER_COMPUTER = `${fixtureWorld.computers[1]!.name}.${fixtureWorld.computers[1]!.id.slice(-4)}`;
  const forkAndMove = async (how: 'fork' | 'check', move: (r: Awaited<ReturnType<typeof boot>>['router']) => Promise<void>) => {
    const h = held();
    const row: ForkRowView = { k1: 'k-pending', parent: SID, turn: 0, bad: false, hidden: false, mine: false };
    const late = async (): Promise<ForkOutcome> => { await h.gate; return { k: 'opened', sid: 's-late' }; };
    const { router } = await boot(FOUR, how === 'fork' ? { fork: vi.fn(late) } : { fork: vi.fn(late), recover: { checkFork: vi.fn(late), forks: () => [row] } });
    await openMenu(0);
    await act(async () => { fireEvent.click(how === 'fork' ? await forkItem() : await screen.findByRole('menuitem', { name: fm['tm.check'] })); });
    await move(router);
    const at = `${router.state.location.pathname}${router.state.location.searchStr}`;
    await h.release();
    return { router, at };
  };
  const moves: Record<string, (r: Awaited<ReturnType<typeof boot>>['router']) => Promise<void>> = {
    'to another chat': async (r) => { await act(async () => { r.history.push(`/ai/c/s-other?computer=${HANDLE}&realm=${PERSONAL}`); }); await waitFor(() => expect(r.state.location.pathname).toBe('/ai/c/s-other')); },
    'to the same chat in another realm': async (r) => { await act(async () => { r.history.push(`/ai/c/${SID}?computer=${HANDLE}&realm=${OTHER_REALM}`); }); await waitFor(() => expect(r.state.location.search).toMatchObject({ realm: OTHER_REALM })); },
    'to the same chat on another computer': async (r) => { await act(async () => { r.history.push(chat(OTHER_COMPUTER)); }); await waitFor(() => expect(r.state.location.search).toMatchObject({ computer: OTHER_COMPUTER })); },
    'to the same chat id on a second computer with the name (only the link\'s end differs)': async (r) => { await act(async () => { r.history.push(`${chat()}&idend=eeeeeeee${atlas.id.slice(-4)}`); }); await waitFor(() => expect(r.state.location.search).toMatchObject({ idend: `eeeeeeee${atlas.id.slice(-4)}` })); },
    'away from the tab (the page unmounts)': async (r) => { await act(async () => { r.history.push('/ai/ai-other-tab-probe'); }); await waitFor(() => expect(r.state.location.pathname.startsWith('/ai/c/')).toBe(false)); },
  };
  for (const how of ['fork', 'check'] as const) {
    for (const [name, move] of Object.entries(moves)) {
      it(`a ${how} that is answered after the page moved ${name} never moves the page again, and says the fork was made`, async () => {
        const { router, at } = await forkAndMove(how, move);
        expect(`${router.state.location.pathname}${router.state.location.searchStr}`).toBe(at);
        expect(toasts.map((x) => x.title)).toContain(fill1('tm.forkMade', 1));
      });
    }
  }

  // The kit keeps the source of the render that made the menu: a toast's Try again / Check again runs on THAT source after the page moved.
  for (const how of ['retry', 'check'] as const) {
    for (const [name, move] of Object.entries(moves)) {
      if (name.startsWith('away')) continue;
      it(`the ${how === 'retry' ? 'Try again' : 'Check again'} of a toast, pressed after the page moved ${name}, is answered for the chat it was made on: nothing opens under the page now shown`, async () => {
        const row: ForkRowView = { k1: 'k-pending', parent: SID, turn: 0, bad: false, hidden: false, mine: false };
        let n = 0;
        const first = async (): Promise<ForkOutcome> => (how === 'retry' ? { k: 'refused', words: 'Not this time.', reason: 'refused' } : { k: 'unknown', words: 'No answer.', reason: 'lost', k1: 'k-pending' });
        const later = async (): Promise<ForkOutcome> => ({ k: 'opened', sid: 's-late' });
        const fork = vi.fn(async (): Promise<ForkOutcome> => (n++ === 0 ? first() : later()));
        const checkFork = vi.fn(later);
        const { router } = await boot(FOUR, { fork, recover: { checkFork, forks: () => [row].filter(() => how === 'check' && n > 0) } });
        await openMenu(0);
        await act(async () => { fireEvent.click(await forkItem()); });
        await waitFor(() => expect(toasts.some((x) => x.action)).toBe(true));
        const action = toasts.find((x) => x.action)!.action!;
        await move(router);
        const at = `${router.state.location.pathname}${router.state.location.searchStr}`;
        await act(async () => { action.onAction(); await new Promise((r) => setTimeout(r, 100)); });
        expect(how === 'retry' ? fork : checkFork).toHaveBeenCalled();
        expect(`${router.state.location.pathname}${router.state.location.searchStr}`).toBe(at);
        expect(toasts.map((x) => x.title)).toContain(fill1('tm.forkMade', 1));
        expect(forkOrigins.size()).toBe(0);
      });
    }
  }

  // Both computers are listed and share the name, the last four characters and the chat id: the second one's chat is open by then.
  it.each(['fork', 'check'] as const)('a %s answered after the same chat id was opened on a listed second computer with the name never moves that chat, and says the fork was made', async (how) => {
    toasts.length = 0;
    forkOrigins.clear();
    const gate = held();
    const row: ForkRowView = { k1: 'k-pending', parent: SID, turn: 0, bad: false, hidden: false, mine: false };
    const late = async (): Promise<ForkOutcome> => { await gate.gate; return { k: 'opened', sid: 's-late' }; };
    const h = provider(FOUR, how === 'fork' ? { fork: vi.fn(late) } : { fork: vi.fn(late), recover: { checkFork: vi.fn(late), forks: () => [row] } });
    provideActiveConversations(h.p);
    sent = [];
    const twin = { ...atlas, id: `${'e'.repeat(20)}${atlas.id.slice(-4)}` };
    const on = (id: string) => `${chat()}&idend=${id.slice(-12)}`;
    bootFixtureCore({ rules: [reply(containersRoute, () => answers.ok({ data: { computers: [...fixtureWorld.computers, twin] } })), ...chatRules({ onSend: (r) => sent.push(r) }), usage()] });
    const router = await openNoBoot(on(atlas.id));
    await screen.findByText('Added cart.test.ts.');
    expect(h.opened.at(-1)!.at?.id).toBe(atlas.id);
    await openMenu(0);
    await act(async () => { fireEvent.click(how === 'fork' ? await forkItem() : await screen.findByRole('menuitem', { name: fm['tm.check'] })); });
    await act(async () => { router.history.push(on(twin.id)); });
    await waitFor(() => expect(h.opened.at(-1)!.at?.id).toBe(twin.id));
    await screen.findByText('Added cart.test.ts.');
    const at = `${router.state.location.pathname}${router.state.location.searchStr}`;
    await gate.release();
    expect(`${router.state.location.pathname}${router.state.location.searchStr}`).toBe(at);
    expect(toasts.map((x) => x.title)).toContain(fill1('tm.forkMade', 1));
  });

  it('a fork answered while its chat is still the one shown opens the new chat on that chat\'s computer and realm', async () => {
    const { router } = await forkAndMove('fork', async () => undefined);
    await waitFor(() => expect(router.state.location.pathname).toBe('/ai/c/s-late'));
    expect(router.state.location.search).toMatchObject({ computer: HANDLE, realm: PERSONAL });
    expect(forkOrigins.size()).toBe(0);
  });

  // Two operations on one chat that return the same new session id (a session id has one parent, so they were made on the same computer, realm and chat).
  for (const [name, firstMoved] of [['both answered', false], ['the first one\'s account guard says moved', true]] as const) {
    it(`two overlapping forks of one chat that return the same new chat (${name}) settle each on their own and navigate under no wrong origin`, async () => {
      const h = held();
      let shown = true;
      const guard = { still: () => shown, moved: { words: 'The signed-in account changed.', k1: 'k-1' } };
      let calls = 0;
      const fork = vi.fn(async (): Promise<ForkOutcome> => {
        const mine = calls++;
        await h.gate;
        if (mine === 0 && firstMoved) shown = false;
        return { k: 'opened', sid: 's-same', ...(mine === 0 && firstMoved ? { guard } : {}) };
      });
      const { router } = await boot(FOUR, { fork });
      await openMenu(0);
      await act(async () => { fireEvent.click(await forkItem()); });
      await act(async () => { fireEvent.keyDown(document.activeElement ?? document.body, { key: 'Escape' }); });
      await openMenu(1);
      await act(async () => { fireEvent.click(await forkItem()); });
      await waitFor(() => expect(fork).toHaveBeenCalledTimes(2));
      await h.release();
      const titles = () => toasts.map((x) => x.title);
      if (firstMoved) {
        await waitFor(() => expect(titles()).toContain(fill1('tm.forkUnknown', 1)));
        expect(titles()).toContain(fill1('tm.forkMade', 2)); // the second finds no record: made, open it from the list
        expect(router.state.location.pathname).toBe(`/ai/c/${SID}`);
      } else {
        await waitFor(() => expect(router.state.location.pathname).toBe('/ai/c/s-same'));
        expect(router.state.location.search).toMatchObject({ computer: HANDLE, realm: PERSONAL });
        expect(titles()).toContain(fill1('tm.forkMade', 2));
      }
      expect(forkOrigins.size()).toBe(0);
    });
  }

  // Fork this chat: the header menu's item, the kit's whole-chat item on the SAME host as the reply item.
  const openHeader = async () => { await act(async () => { fireEvent.click(await screen.findByRole('button', { name: menu['menu.label'] })); }); };
  const wholeItem = () => screen.findByRole('menuitem', { name: new RegExp(fm['tm.wholeFork']) });
  const wholeRow = (over: Partial<ForkRowView> = {}): ForkRowView => ({ k1: 'k-whole', parent: SID, turn: null, bad: false, hidden: false, mine: false, ...over });

  it('the header menu offers Fork this chat first, and a press forks the whole chat (no turn) and opens the new chat only once it is settled', async () => {
    const h = held();
    const fork = vi.fn(async (): Promise<ForkOutcome> => { await h.gate; return { k: 'opened', sid: 's-whole' }; });
    const { router } = await boot(FOUR, { fork });
    await openHeader();
    const names = (await screen.findAllByRole('menuitem')).map((x) => x.textContent ?? '');
    expect(names[0]).toContain(fm['tm.wholeFork']);
    expect(names[1]).toContain(menu['menu.pin']);
    expect(names[2]).toContain(menu['menu.rename']);
    expect(await wholeItem()).not.toHaveAttribute('aria-disabled', 'true');
    await act(async () => { fireEvent.click(await wholeItem()); });
    await waitFor(() => expect(fork).toHaveBeenCalledTimes(1));
    expect((fork.mock.calls[0] as unknown[] | undefined)?.[0]).toBeUndefined(); // the whole chat: no turn, no pin
    expect(router.state.location.pathname).toBe(`/ai/c/${SID}`); // nothing opens while the create is unsettled
    await h.release();
    await waitFor(() => expect(router.state.location.pathname).toBe('/ai/c/s-whole'));
    expect(router.state.location.search).toMatchObject({ computer: HANDLE, realm: PERSONAL });
    expect(forkOrigins.size()).toBe(0);
  });

  for (const [name, outcome, title] of [
    ['refused', { k: 'refused', words: 'Not this time.', reason: 'refused' }, 'tm.wholeRefused'],
    ['unconfirmed', { k: 'unknown', words: 'No answer.', reason: 'lost', k1: 'k-whole' }, 'tm.wholeUnknown'],
  ] as const) {
    it(`a ${name} whole-chat fork says so in whole-chat words and opens nothing`, async () => {
      const { router } = await boot(FOUR, { fork: vi.fn(async (): Promise<ForkOutcome> => outcome) });
      await openHeader();
      await act(async () => { fireEvent.click(await wholeItem()); });
      await waitFor(() => expect(toasts.map((x) => x.title)).toContain(fm[title]));
      expect(router.state.location.pathname).toBe(`/ai/c/${SID}`);
    });
  }

  it('the capability table decides: a closed chat shows Fork this chat disabled and a press sends nothing', async () => {
    const fork = vi.fn(async (): Promise<ForkOutcome> => ({ k: 'opened', sid: 's-whole' }));
    await boot({ ...FOUR, facts: { ...FOUR.facts, state: 'closed' } }, { fork });
    await openHeader();
    const it0 = await wholeItem();
    expect(it0).toHaveAttribute('aria-disabled', 'true');
    await act(async () => { fireEvent.click(it0); });
    expect(fork).not.toHaveBeenCalled();
  });

  it('a source that cannot fork gives the header menu no Fork item', async () => {
    await boot(FOUR, {});
    await openHeader();
    await screen.findByRole('menuitem', { name: new RegExp(menu['menu.rename']) });
    expect(screen.queryByRole('menuitem', { name: new RegExp(fm['tm.wholeFork']) })).toBeNull();
  });

  it('an unconfirmed whole-chat fork offers Check the fork, and Check opens the recovered chat', async () => {
    const checkFork = vi.fn(async (): Promise<ForkOutcome> => ({ k: 'opened', sid: 's-recovered' }));
    const fork = vi.fn(async (): Promise<ForkOutcome> => ({ k: 'opened', sid: 's-never' }));
    const { router } = await boot(FOUR, { fork, recover: { checkFork, forks: () => [wholeRow()] } });
    await openHeader();
    expect(screen.queryByRole('menuitem', { name: new RegExp(fm['tm.wholeFork']) })).toBeNull();
    await act(async () => { fireEvent.click(await screen.findByRole('menuitem', { name: fm['tm.check'] })); });
    await waitFor(() => expect(router.state.location.pathname).toBe('/ai/c/s-recovered'));
    expect(checkFork).toHaveBeenCalledWith('k-whole');
    expect(fork).not.toHaveBeenCalled();
  });

  it('an unconfirmed fork of a REPLY does not turn the header item into a Check', async () => {
    const checkFork = vi.fn(async (): Promise<ForkOutcome> => ({ k: 'opened', sid: 's-recovered' }));
    await boot(FOUR, { fork: vi.fn(async (): Promise<ForkOutcome> => ({ k: 'opened', sid: 's-never' })), recover: { checkFork, forks: () => [wholeRow({ k1: 'k-reply', turn: 0 })] } });
    await openHeader();
    expect(await wholeItem()).not.toHaveAttribute('aria-disabled', 'true');
    expect(screen.queryByRole('menuitem', { name: fm['tm.check'] })).toBeNull();
  });

  // A whole-chat fork or Check answered only when the test releases it, so the page can move first (the same moves as the reply item's fork cases).
  for (const how of ['fork', 'check'] as const) {
    for (const [name, move] of Object.entries(moves)) {
      it(`a whole-chat ${how} answered after the page moved ${name} never moves the page again, and says the fork was made`, async () => {
        const h = held();
        const late = async (): Promise<ForkOutcome> => { await h.gate; return { k: 'opened', sid: 's-late' }; };
        const { router } = await boot(FOUR, how === 'fork' ? { fork: vi.fn(late) } : { fork: vi.fn(late), recover: { checkFork: vi.fn(late), forks: () => [wholeRow()] } });
        await openHeader();
        await act(async () => { fireEvent.click(how === 'fork' ? await wholeItem() : await screen.findByRole('menuitem', { name: fm['tm.check'] })); });
        await move(router);
        const at = `${router.state.location.pathname}${router.state.location.searchStr}`;
        await h.release();
        expect(`${router.state.location.pathname}${router.state.location.searchStr}`).toBe(at);
        expect(toasts.map((x) => x.title)).toContain(fm['tm.wholeMade']);
        expect(forkOrigins.size()).toBe(0);
      });
    }
  }

  it('the capability table decides: a closed chat shows Fork disabled with its reason and a press sends nothing', async () => {
    const fork = vi.fn(async (): Promise<ForkOutcome> => ({ k: 'opened', sid: 's-forked' }));
    await boot({ ...FOUR, facts: { ...FOUR.facts, state: 'closed' } }, { fork });
    await openMenu(0);
    const it0 = await forkItem();
    expect(it0).toHaveAttribute('aria-disabled', 'true');
    await act(async () => { fireEvent.click(it0); });
    expect(fork).not.toHaveBeenCalled();
  });

  it('a source that cannot fork offers Remove what follows only', async () => {
    await boot(FOUR);
    await openMenu(0);
    await screen.findByRole('menuitem', { name: new RegExp(ti['trim.item']) });
    expect(screen.queryByRole('menuitem', { name: new RegExp(fm['tm.fork']) })).toBeNull();
  });
});

describe('a Stop without an answer on /ai/c is said once', () => {
  it('while the transcript says it (a stop line with Check again) the composer adds no note; once the line is gone the note is back', async () => {
    const h = provider(RUNNING, { ops: { stop: vi.fn<Ops['stop']>(async () => ({ k: 'unknown' })) } });
    provideActiveConversations(h.p);
    await open(chat());
    await screen.findByText('Round the cart total half up, please.');
    await act(async () => { fireEvent.click(screen.getByRole('button', { name: sv['sv.work.stopName'] })); });
    // Before the transcript says anything the note is the one message.
    expect(await screen.findByText(strings['conv.stop.unknown'])).toBeInTheDocument();
    const line = 'Stop may have gone through. The task still showed as running when it was last read.';
    h.set({ ...RUNNING, blocks: [...RUNNING.blocks, { k: 'line', key: 's0', text: line, tone: 'info', recheck: true, stop: true }] });
    expect(await screen.findByText(line)).toBeInTheDocument();
    expect(screen.queryByText(strings['conv.stop.unknown'])).toBeNull();
    expect(screen.getAllByText(/^Stop may have gone through/)).toHaveLength(1);
    // Stop stays held for the turn all the while.
    expect(isOff(screen.getByRole('button', { name: sv['sv.work.stopName'] }))).toBe(true);
    // The line gone (a fresh engine knows nothing of the lost answer) while the Stop is still unresolved: the note is back.
    h.set(RUNNING);
    expect(await screen.findByText(strings['conv.stop.unknown'])).toBeInTheDocument();
    expect(screen.queryByText(line)).toBeNull();
  });
});
