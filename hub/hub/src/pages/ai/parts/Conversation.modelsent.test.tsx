// A chat that runs: the model and the thinking level picked in its message box, or in its Details, are what its computer is sent
// (PATCH /sessions/<id>/model, then /effort). A model of another program goes on in a new chat, which starts on exactly that model and
// level. On real core (fixture transport) with the real list; the conversation's source is a stand-in and no model change passes it.
import { agent, answers, bootFixtureCore, chooseComputer, fixtureWorld, plan, providers, queryClient, reply, type FixtureRequest } from '@core';
import {
  can, provideActiveConversations, type ActiveConversationProvider, type ActiveSource, type CapFacts, type ConvSnapshot, type ShellData, type StartOpts, type StartState, type Starter,
} from '@kit';
import { resetAttemptsForTests } from '@kit/agent/convComposer';
import { forgetLastForTests, lastModel } from '@kit/pickers/lastModel';
import { SessionTab } from '@kit/agent/SessionTab';
import levels from '@kit/agent/ThinkLevel.strings.en.json';
// eslint-disable-next-line no-restricted-imports -- the shell's data provider, a test harness for the computer name, not page code
import { ShellDataProvider } from '@shell/context';
// eslint-disable-next-line no-restricted-imports -- a router harness for the tab's routes, not page code
import { createMemoryHistory, createRootRoute, createRoute, createRouter, RouterProvider } from '@tanstack/react-router';
// eslint-disable-next-line no-restricted-imports -- a test harness for the view, not page code
import { QueryClientProvider } from '@tanstack/react-query';
import { act, cleanup, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { type ReactElement } from 'react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import '@app/fixtures';
// The provider's own create body (through @ask/io, the pages' one way into src/ask), to prove what the new chat's start sends.
import { createBody } from '@ask/io';
import { newChatRules } from '../new/fixtures';
import newChat from '../new/NewChat.strings.en.json';
import AiTab from '../tab';
import type { ChatFixture } from './fixtures.chats';

const atlas = fixtureWorld.computers[0]!;
const HANDLE = `atlas.${atlas.id.slice(-4)}`;
const PERSONAL = fixtureWorld.realms[0]!.id;
const GPT = 'openai/gpt-5';
const OPUS = 'claude-code/claude-opus-5-6';
const WROTE = 'Round the cart total half up, please.';
const soon = { timeout: 5000 };
const shell: ShellData = { realms: [], realmId: PERSONAL, computers: [{ id: atlas.id, name: 'atlas', running: true }] as ShellData['computers'] };
const LIVE: CapFacts = {
  mode: 'active', backend: 'native', reach: 'ok', state: 'idle', daemonPaused: false, approval: 'default', firstTurnStarted: true,
  turn: false, gate: 'none', gateBlocked: false, decisionPending: false, queued: false, children: false, shells: false, unsettledSends: 0,
  prereq: { journal: true, recovery: true, attachment: true, approver: 'notNeeded' }, completedTurns: 2,
};
const ready = { state: 'ready', via: 'stored_key', methods: ['api_key'], alternatives: {}, output_cap: true, shares_with: [] };

let starts: StartOpts[] = [];
function provide() {
  const snap: ConvSnapshot = { facts: LIVE, turnConfirmed: true, title: 'Fix the cart total', blocks: [{ k: 'user', key: 'u1', text: WROTE, at: 1000 }], gates: [], meta: { computer: HANDLE, realm: PERSONAL, status: 'idle' } };
  const state: StartState = { door: { ok: true }, phase: { k: 'none' } };
  const starter: Starter = {
    state: () => state, subscribe: () => () => {}, start: (_text, opts) => { starts.push(opts); return true; },
    check: () => {}, settle: () => false, release: () => {},
  };
  const provider: ActiveConversationProvider = {
    open(_account, ref) {
      const source: ActiveSource = {
        kind: 'session', ref, snapshot: () => snap, subscribe: () => () => {}, watch: () => {}, can: (a) => can(a, LIVE),
        send: async () => ({ k: 'done' }), stop: async () => ({ k: 'done' }), decide: async () => ({ k: 'done' }), answer: async () => ({ k: 'done' }),
        check: async () => ({ k: 'done' }), dismissDecision: () => {}, canDismiss: () => false, retry: async () => ({ k: 'done' }),
        rateLimit: () => null, continueOnHoody: async () => ({ k: 'opened', sid: 's-x' }), fork: async () => ({ k: 'opened', sid: 's-x' }), checkFork: async () => ({ k: 'opened', sid: 's-x' }), forks: () => [],
      };
      return { source, release: vi.fn() };
    },
    starter: () => starter,
  };
  provideActiveConversations(provider);
}

/** Every change the computer was sent for a chat's model or level, in order. */
let sent: { path: string; body: unknown }[] = [];
const record = (r: FixtureRequest) => {
  if (r.method === 'PATCH' && /\/sessions\/[^/]+\/(model|effort)$/.test(r.path)) sent.push({ path: r.path.slice(r.path.indexOf('/sessions/')), body: r.body });
};
/** Draws `page` at `path`, over a computer that has the chat `sid` on Hoody Free. */
async function open(sid: string, path: string, page: ReactElement = <AiTab />) {
  const chat: ChatFixture = { id: sid, first_message: WROTE, last_request_at: '2026-11-07T10:00:00Z', model: providers.FREE };
  bootFixtureCore({ rules: [
    reply(providers.providerRoutes.providers, answers.ok({ providers: [
      { id: 'hoody-ai', prefix: 'hoody-ai/', display_name: 'Hoody AI', model_count: 1, status: ready },
      { id: 'openai', prefix: 'openai/', display_name: 'OpenAI', model_count: 1, status: ready },
    ] })),
    reply(providers.providerRoutes.models, answers.ok({ models: [
      { spec: providers.FREE, display_name: 'Hoody Free' },
      { spec: GPT, display_name: 'GPT-5', efforts: ['low', 'medium', 'high'] },
    ] })),
    reply(plan.planRoutes.acp, answers.ok({
      status: 'ok',
      report: { agents: [{ name: 'claude', installed: true, install_state: 'ok', logged_in: 'logged_in', enabled: true, startable: true }] },
      claude_code: { models: [{ id: 'claude-opus-5-6', label: 'Claude Opus 5.6' }], aliases: [], efforts: ['low', 'high'] },
    })),
    reply(agent.usageRoutes.session, answers.ok({ items: [], totals: null, next_after_id: 0, has_more: false })),
    ...newChatRules({ world: { sessions: [chat], gates: [], bots: [], cwds: [], tokens: {}, scope: 'a' }, claude: {}, onSend: record }),
  ] });
  act(() => chooseComputer(atlas));
  // The open list stands in the address (?win=), so the page needs its own route.
  const root = createRootRoute();
  const tab = createRoute({ getParentRoute: () => root, path: '/ai/$', component: () => page });
  const router = createRouter({ routeTree: root.addChildren([tab]), history: createMemoryHistory({ initialEntries: [path] }) });
  await act(async () => {
    render(
      <ShellDataProvider value={shell}>
        <main id="hub-main"><QueryClientProvider client={queryClient}><RouterProvider router={router} /></QueryClientProvider></main>
      </ShellDataProvider>,
    );
    await router.load();
  });
}
const chatAt = (sid: string) => `/ai/c/${sid}?computer=${HANDLE}&realm=${PERSONAL}`;
const boxField = () => document.querySelector<HTMLElement>('[data-model-box] [data-pick-field]')!;
const anyField = () => document.querySelector<HTMLElement>('[data-pick-field]')!;
async function openList(field: () => HTMLElement) {
  await waitFor(() => expect(field()).not.toBeNull(), soon);
  await userEvent.click(field());
  return screen.findByRole('dialog', { name: 'Model' }, soon);
}
/** Picks GPT-5, waits until the chat runs on it, then presses High beside it. */
async function pickGpt5High(field: () => HTMLElement, sid: string) {
  await userEvent.click(await within(await openList(field)).findByRole('option', { name: /^GPT-5/ }, soon));
  await waitFor(() => expect(sent).toEqual([{ path: `/sessions/${sid}/model`, body: expect.objectContaining({ model: GPT }) }]), soon);
  await waitFor(() => expect(screen.queryByRole('dialog', { name: 'Model' })).toBeNull(), soon);
  await waitFor(() => expect(field()).toHaveTextContent('GPT-5'), soon);
  const thinking = await within(await openList(field)).findByRole('group', { name: levels['tl.title'] }, soon);
  await userEvent.click(within(thinking).getByRole('button', { name: levels['tl.high'] }));
  await waitFor(() => expect(sent).toHaveLength(2), soon);
  expect(sent[1]).toEqual({ path: `/sessions/${sid}/effort`, body: expect.objectContaining({ effort: 'high' }) });
}

beforeEach(() => {
  forgetLastForTests();
  starts = [];
  sent = [];
  Object.defineProperty(HTMLElement.prototype, 'clientWidth', { configurable: true, get: () => 1300 });
  provide();
});
afterEach(() => {
  cleanup();
  plan.endPlanJobs();
  resetAttemptsForTests();
  provideActiveConversations(null);
  queryClient.clear();
  delete (HTMLElement.prototype as { clientWidth?: number }).clientWidth;
});

it('in the message box: the chat is sent the picked model, then the picked level', async () => {
  await open('s-box', chatAt('s-box'));
  await screen.findAllByText(WROTE, undefined, soon);
  await pickGpt5High(boxField, 's-box');
}, 30_000);

it('in Details, Session: the chat is sent the picked model, then the picked level', async () => {
  const at = { project: { id: atlas.project_id }, container: { id: atlas.id, ...(atlas.server_name ? { server_name: atlas.server_name } : {}) } };
  await open('s-tab', '/ai/tab', <SessionTab target={at} session="s-tab" computer="atlas" realmId={PERSONAL} claudeCode />);
  await pickGpt5High(anyField, 's-tab');
}, 30_000);

it('"Continue in a new chat" on another program\'s model: this chat is sent nothing, and the new one starts on that model and level', async () => {
  await open('s-on', chatAt('s-on'));
  await screen.findAllByText(WROTE, undefined, soon);
  const list = await openList(boxField);
  // Reached by keys, as a pointer's place is not known here: the row that is looked at says its levels.
  const row = await within(list).findByRole('option', { name: /^Opus 5\.6/ }, soon);
  for (let i = 0; i < 12 && !row.hasAttribute('data-hot'); i++) await userEvent.keyboard('{ArrowDown}');
  await userEvent.keyboard('{Enter}');
  const thinking = await within(list).findByRole('group', { name: levels['tl.title'] });
  await userEvent.click(within(thinking).getByRole('button', { name: levels['tl.high'] }));
  await userEvent.click(within(list).getByRole('button', { name: 'Continue in a new chat on Opus 5.6' }));
  await screen.findByRole('heading', { name: newChat.title }, soon);
  await waitFor(() => expect(lastModel()).toMatchObject({ spec: OPUS, level: 'high' }), soon);
  await waitFor(() => expect(boxField()).toHaveTextContent('Opus 5.6'), soon);
  await screen.findByRole('button', { name: 'How hard it thinks: High' }, soon);
  await userEvent.type(screen.getByPlaceholderText(newChat.placeholder), 'go on');
  await waitFor(() => expect(screen.getByRole('button', { name: /^Send/ })).not.toHaveAttribute('aria-disabled', 'true'));
  await userEvent.click(screen.getByRole('button', { name: /^Send/ }));
  await waitFor(() => expect(starts).toHaveLength(1));
  expect(createBody(PERSONAL, atlas.id, { ...starts[0]!, helperGates: true })).toMatchObject({ delegated_agent: 'claude', model: OPUS, effort: 'high' });
  expect(sent).toEqual([]);
}, 30_000);
