// New chat: the model and the thinking level picked in the message box are the ones in the create body (POST /sessions), on the computer
// they were picked for, also when the page is drawn anew and when Send comes before the computer's answers. On real core (fixture
// transport) with the real list and the real kept pick; the starter only records what it is handed.
import { accountPref, answers, bootFixtureCore, chooseComputer, fixtureWorld, plan, providers, queryClient, reply } from '@core';
import levels from '@kit/agent/ThinkLevel.strings.en.json';
import { forgetLastForTests, lastModel } from '@kit/pickers/lastModel';
import { provideActiveConversations, type ShellData, type StartAt, type StartOpts, type StartState, type Starter } from '@kit';
// eslint-disable-next-line no-restricted-imports -- the shell's data provider, a test harness for the computer name, not page code
import { ShellDataProvider } from '@shell/context';
// eslint-disable-next-line no-restricted-imports -- a router harness for the tab's routes, not page code
import { createMemoryHistory, createRootRoute, createRoute, createRouter, RouterProvider } from '@tanstack/react-router';
// eslint-disable-next-line no-restricted-imports -- a test harness for the view, not page code
import { QueryClientProvider } from '@tanstack/react-query';
import { act, cleanup, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, expect, it } from 'vitest';
import '@app/fixtures';
// The provider's own create body (through @ask/io, the pages' one way into src/ask), to prove what this start sends.
import { createBody } from '@ask/io';
import AiTab from '../tab';
import { newChatRules } from './fixtures';
import { parseRemembered } from './logic';
import { PREF_KEY } from './NewChat';
import strings from './NewChat.strings.en.json';

const atlas = fixtureWorld.computers[0]!, second = fixtureWorld.computers[1]!;
const GPT = 'openai/gpt-5';
const GEMINI = 'antigravity/gemini-3-pro';
const shell: ShellData = { realms: [], realmId: fixtureWorld.realms[0]!.id, computers: [{ id: atlas.id, name: 'atlas', running: true }, { id: second.id, name: 'second', running: true }] as ShellData['computers'] };
const ready = { state: 'ready', via: 'stored_key', methods: ['api_key'], alternatives: {}, output_cap: true, shares_with: [] };

/** What the list of models, and the plans, wait for before they answer. */
let listGate: Promise<void> = Promise.resolve();
let planGate: Promise<void> = Promise.resolve();
const NAMED = { models: [{ id: 'gemini-3-flash', display_name: 'Gemini 3 Flash' }, { id: 'gemini-3-pro', display_name: 'Gemini 3 Pro' }], efforts: ['low', 'medium', 'high'] };
/** What the plan names of its models and levels. */
let google: { models: typeof NAMED.models | null; efforts: string[] } = NAMED;
const rules = () => [
  reply(providers.providerRoutes.providers, answers.ok({ providers: [
    { id: 'hoody-ai', prefix: 'hoody-ai/', display_name: 'Hoody AI', model_count: 1, status: ready },
    { id: 'openai', prefix: 'openai/', display_name: 'OpenAI', model_count: 2, status: ready },
  ] })),
  reply(providers.providerRoutes.models, async () => (await listGate, answers.ok({ models: [
    { spec: providers.FREE, display_name: 'Hoody Free' },
    { spec: 'openai/gpt-4o', display_name: 'GPT-4o', efforts: ['low', 'high'] },
    { spec: GPT, display_name: 'GPT-5', efforts: ['low', 'medium', 'high'] },
  ] }))),
  reply(plan.planRoutes.acp, async () => (await planGate, answers.ok({
    status: 'ok',
    report: { agents: [{ name: 'antigravity', installed: true, install_state: 'ok', logged_in: 'logged_in', enabled: true, startable: true }] },
    antigravity: { ...google, tier: null, quota: null, importable: false },
  }))),
  ...newChatRules({}),
];

let starts: { at: StartAt; opts: StartOpts }[] = [];
function recordStarts() {
  provideActiveConversations({
    open: () => null,
    starter: (_account, at) => {
      const state: StartState = { door: { ok: true }, phase: { k: 'none' } };
      const known = made.get(at.computer.id);
      if (known) return known;
      const starter: Starter = {
        state: () => state,
        subscribe: () => () => {},
        start: (_text, opts) => { starts.push({ at, opts }); return true; },
        check: () => {},
        settle: () => false,
        release: () => {},
      };
      made.set(at.computer.id, starter);
      return starter;
    },
  });
}
const made = new Map<string, Starter>();
/** The body of the one start. */
const body = () => createBody(starts[0]!.at.realm, starts[0]!.at.computer.id, { ...starts[0]!.opts, helperGates: true });

/** `again`: the page drawn anew on the same core. */
async function open(again = false) {
  if (!again) {
    bootFixtureCore({ rules: rules() });
    act(() => chooseComputer(atlas));
  }
  const root = createRootRoute();
  const tab = createRoute({ getParentRoute: () => root, path: '/ai/$', component: AiTab });
  const router = createRouter({ routeTree: root.addChildren([tab]), history: createMemoryHistory({ initialEntries: ['/ai/new'] }) });
  await act(async () => {
    render(
      <ShellDataProvider value={shell}>
        <main id="hub-main"><QueryClientProvider client={queryClient}><RouterProvider router={router} /></QueryClientProvider></main>
      </ShellDataProvider>,
    );
    await router.load();
  });
  await screen.findByRole('heading', { name: strings.title });
}
const chip = () => document.querySelector<HTMLElement>('[data-model-box] [data-pick-field]')!;
const chipIs = (name: string) => waitFor(() => expect(chip().textContent?.startsWith(name)).toBe(true), { timeout: 5000 });
const kept = () => accountPref(PREF_KEY, parseRemembered);
async function pickGpt5High() {
  await waitFor(() => expect(chip()).not.toBeNull());
  await userEvent.click(chip());
  await userEvent.click(await screen.findByRole('option', { name: /^GPT-5/ }, { timeout: 5000 }));
  await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
  await userEvent.click(await screen.findByRole('button', { name: 'How hard it thinks: Default' }));
  await userEvent.click(await screen.findByRole('menuitemradio', { name: /^High/ }));
  await screen.findByRole('button', { name: 'How hard it thinks: High' });
  await waitFor(() => expect(lastModel()).toMatchObject({ spec: GPT, level: 'high' }));
}
const sendButton = () => screen.getByRole('button', { name: /^Send/ });
async function send() {
  await userEvent.type(screen.getByPlaceholderText(strings.placeholder), 'hello');
  await waitFor(() => expect(sendButton()).not.toHaveAttribute('aria-disabled', 'true'));
  await userEvent.click(sendButton());
}

beforeEach(() => {
  starts = [];
  made.clear();
  listGate = Promise.resolve();
  planGate = Promise.resolve();
  google = NAMED;
  Object.defineProperty(HTMLElement.prototype, 'clientWidth', { configurable: true, get: () => 1300 });
  recordStarts();
});
afterEach(() => {
  cleanup();
  forgetLastForTests();
  plan.endPlanJobs();
  provideActiveConversations(null);
  queryClient.clear();
  delete (HTMLElement.prototype as { clientWidth?: number }).clientWidth;
});

it('the chat starts on the picked model at the picked level', async () => {
  await open();
  await pickGpt5High();
  await send();
  await waitFor(() => expect(starts).toHaveLength(1));
  expect(body()).toMatchObject({ computer: atlas.id, model: GPT, effort: 'high' });
}, 30_000);

it('Hoody Free has the control too, off and saying why; with a model that has levels it is there and what is picked is sent', async () => {
  await open();
  await chipIs('Hoody Free');
  expect(await screen.findByRole('button', { name: levels['tl.title'] })).toHaveAccessibleDescription(levels['tl.refusedNone']);
  await pickGpt5High();
  await send();
  await waitFor(() => expect(starts).toHaveLength(1));
  expect(body()).toMatchObject({ model: GPT, effort: 'high' });
}, 30_000);

it('drawn anew between the pick and Send: still the picked model and level', async () => {
  await open();
  await pickGpt5High();
  cleanup();
  await open(true);
  await chipIs('GPT-5');
  await screen.findByRole('button', { name: 'How hard it thinks: High' }, { timeout: 5000 });
  await send();
  await waitFor(() => expect(starts).toHaveLength(1));
  expect(body()).toMatchObject({ computer: atlas.id, model: GPT, effort: 'high' });
}, 30_000);

it('another computer in the top bar between the pick and Send: that chat starts there, on the model chosen last', async () => {
  await open();
  await pickGpt5High();
  act(() => chooseComputer(second));
  await chipIs('GPT-5');
  await send();
  await waitFor(() => expect(starts).toHaveLength(1));
  expect(body()).toMatchObject({ computer: second.id, model: GPT, effort: 'high' });
}, 30_000);

/** The page opened anew on a computer with a kept pick, Send pressed before the computer answered what `hold` holds back. */
async function sendBefore(hold: (gate: Promise<void>) => void, pick: { runsWith: 'hoody' | 'antigravity'; model: string; level: string }) {
  let arrive = () => {};
  hold(new Promise<void>((done) => { arrive = done; }));
  await open();
  const { runsWith, model } = pick;
  await waitFor(() => expect(kept().set(parseRemembered({ v: 2, agent: null, approvals: 'default', runsWith, model, on: [{ cid: atlas.id, ...pick }] }))).toBe(true));
  cleanup();
  await open(true);
  await userEvent.type(screen.getByPlaceholderText(strings.placeholder), 'hello');
  await waitFor(() => expect(sendButton()).not.toHaveAccessibleDescription(strings['send.agentLoading']));
  await userEvent.click(sendButton());
  await act(async () => { arrive(); });
  // Either way is right: the press waits for the answer, or Send could not be pressed yet and is pressed now.
  if (starts.length === 0) {
    await waitFor(() => expect(sendButton()).not.toHaveAttribute('aria-disabled', 'true'));
    if (starts.length === 0) await userEvent.click(sendButton());
  }
  await waitFor(() => expect(starts).toHaveLength(1));
}

it('Send before the computer named its models: the kept level goes along', async () => {
  await sendBefore((gate) => { listGate = gate; }, { runsWith: 'hoody', model: GPT, level: 'high' });
  expect(body()).toMatchObject({ model: GPT, effort: 'high' });
}, 30_000);

it('a kept level the read list does not name for the model is not sent', async () => {
  await open();
  await waitFor(() => expect(kept().set(parseRemembered({ v: 2, agent: null, approvals: 'default', runsWith: 'hoody', model: 'openai/gpt-4o', on: [{ cid: atlas.id, runsWith: 'hoody', model: 'openai/gpt-4o', level: 'medium' }] }))).toBe(true));
  cleanup();
  await open(true);
  await chipIs('GPT-4o');
  await screen.findByRole('button', { name: 'How hard it thinks: Default' }, { timeout: 5000 });
  await send();
  await waitFor(() => expect(starts).toHaveLength(1));
  expect(body()).toMatchObject({ model: 'openai/gpt-4o' });
  expect(body()).not.toHaveProperty('effort');
}, 30_000);

it('Google signed in and naming no models yet: the kept model and level go along', async () => {
  google = { models: null, efforts: [] };
  await sendBefore(() => {}, { runsWith: 'antigravity', model: GEMINI, level: 'high' });
  expect(body()).toMatchObject({ model: GEMINI, model_settings: { thinking: { type: 'enabled', effort: 'high' } } });
}, 30_000);

it('Send before the computer named its plans: the kept Google model and level go along', async () => {
  await sendBefore((gate) => { planGate = gate; }, { runsWith: 'antigravity', model: GEMINI, level: 'high' });
  expect(body()).toMatchObject({ delegated_agent: 'antigravity', model: GEMINI, model_settings: { thinking: { type: 'enabled', effort: 'high' } } });
}, 30_000);
