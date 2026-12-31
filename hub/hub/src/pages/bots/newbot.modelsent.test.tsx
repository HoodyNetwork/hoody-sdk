// New Bot: the model picked in the real list and the thinking level pressed beside it are what the Bot is made with (POST /bots). A Bot's
// Settings: the same for its own model and its helpers' (PATCH /bots/<id>), through the page's own saves. Only the network is made up.
// eslint-disable-next-line no-restricted-imports -- a router harness for the drawer's URL state, not page code
import { createMemoryHistory, createRootRoute, createRouter, RouterProvider } from '@tanstack/react-router';
import { act, cleanup, render, screen, userEvent, waitFor, within } from '@app/testing';
import { CoreQueryProvider, plan, queryClient } from '@core';
import { boot, calls, onFetch, settle, type Reply } from '@core/test/env';
import { cryptReady } from '@core/cryptStore';
import instead from '@kit/agent/ModelInstead.strings.en.json';
import levels from '@kit/agent/ThinkLevel.strings.en.json';
import { choseModel, lastModel } from '@kit/pickers/lastModel';
import { afterEach, expect, it, vi } from 'vitest';
import { registerTargets, useSaveGuardrails, useSaveSettings, type BotView, type Computer } from './data';
import type { SettingsSection } from './logic';
import * as fields from './modelField.testing';
import { jobField, modelField, openModels, pickModel } from './newbot.testkit';
import { NewBotWindow } from './parts/newbot2/NewBotWindow';
import { SettingsDrawer } from './parts/SettingsDrawer';
import words from './parts/newbot2/strings.en.json';
import strings from './strings.en.json';

const R1 = 'aaaaaaaaaaaaaaaaaaaaaaa1';
const GPT = 'openai/gpt-5';
const SLOW = { timeout: 15_000 };
const atlas = { id: 'c1', name: 'Atlas', server: 'srv-c1', flag: '', state: 'running', listState: 'ok', suspended: 0, hasMore: false, realmIds: [R1] } as unknown as Computer;
const ready = { state: 'ready', via: 'stored_key', methods: ['api_key'], alternatives: {}, output_cap: true, shares_with: [] };

/** The computer's agent is too old for a level of a Bot's own. */
let old = false;
afterEach(() => { old = false; });
function answerAll(openai: (c: { url: string }) => string = () => 'ready', listed = true) {
  onFetch((c): Reply => {
    const p = new URL(c.url, 'https://base.test').pathname;
    const a = p.includes('/api/v1/agent/') ? p.slice(p.indexOf('/api/v1/agent/') + '/api/v1/agent'.length) : '';
    const ok = (body: unknown): Reply => ({ status: 200, body });
    if (a === '/version') return ok({ version: '9.9.9', capabilities: ['bot_backend', ...(old ? [] : ['bot_effort'])].map((name) => ({ name, supported: true, available: true })) });
    if (a === '/acp/agents') return ok({ status: 'ok', report: { agents: [] } });
    if (a === '/providers') return ok({ providers: [
      { id: 'hoody-ai', prefix: 'hoody-ai/', status: { state: 'ready', via: 'included', methods: [] } },
      { id: 'openai', prefix: 'openai/', display_name: 'OpenAI', model_count: 2, status: { ...ready, state: openai(c) } },
    ] });
    if (a === '/models') return ok({ models: [
      { spec: 'hoody-ai/hoody-free', display_name: 'Hoody Free' },
      { spec: 'openai/gpt-4o', display_name: 'GPT-4o', efforts: ['low', 'high'] },
      ...(listed ? [{ spec: GPT, display_name: 'GPT-5', efforts: ['low', 'medium', 'high'] }] : []),
    ] });
    if (a === '/bots' && c.method === 'POST') return ok({ id: c.body.id, uid: 'u-1', name: c.body.name, realm: R1, model: c.body.model, effort: c.body.effort, workers_follow_bot: true, revision: 1 });
    if (a === '/bots/chief' && c.method === 'PATCH') return ok({ id: 'chief', uid: 'u-chief', revision: 7 });
    if (a === '/agents') return ok({ items: [{ name: 'general', model: 'hoody-ai/hoody-free', is_configured_default: true }, { name: 'bot', model: '' }], meta: { total: 2 } });
    return { status: 404, body: { code: 'not_found', message: 'x' } };
  });
}

it('the Bot is made with the picked model at the picked level', async () => {
  boot({ realm: R1 });
  plan.endPlanJobs();
  queryClient.clear();
  answerAll();
  registerTargets([{ id: 'c1', project_id: 'p-1', server_name: 'srv-c1' }]);
  const ui = <NewBotWindow open onClose={() => undefined} computers={[atlas]} realms={[]} bots={[]} models={[]} offer={undefined} initialComputer="c1" onOpenBot={() => undefined} />;
  const router = createRouter({ routeTree: createRootRoute({ component: () => ui }), history: createMemoryHistory({ initialEntries: ['/bots'] }) });
  await act(async () => {
    render(<CoreQueryProvider><RouterProvider router={router} /></CoreQueryProvider>);
    await router.load();
  });
  await pickModel(/^GPT-5/);
  await waitFor(() => expect(screen.queryByRole('dialog', { name: words.model })).toBeNull(), SLOW);
  await waitFor(() => expect(modelField()).toHaveTextContent('GPT-5'), SLOW);
  await openModels();
  const thinking = await screen.findByRole('group', { name: levels['tl.title'] }, SLOW);
  await userEvent.click(within(thinking).getByRole('button', { name: levels['tl.high'] }));
  await userEvent.keyboard('{Escape}');
  await waitFor(() => expect(screen.queryByRole('dialog', { name: words.model })).toBeNull(), SLOW);
  await userEvent.type(jobField(), 'Watch the deploys');
  await userEvent.click(screen.getByRole('button', { name: strings['newBot.create'] }));
  const made = () => calls.filter((c) => c.method === 'POST' && new URL(c.url, 'https://base.test').pathname.endsWith('/bots'));
  await waitFor(() => expect(made()).toHaveLength(1), SLOW);
  expect(made()[0]!.body).toMatchObject({ model: GPT, effort: 'high' });
}, 60_000);

// ── The model chosen last (kit lastModel): the next New Bot starts with it ──
const borea = { ...atlas, id: 'c2', name: 'Borea', server: 'srv-c2' } as Computer;
/** `openai`: what a computer says of that provider; `listed`: whether it still has GPT-5. */
async function start(openai: (computer: string) => string = () => 'ready', listed = true) {
  boot({ realm: R1 });
  plan.endPlanJobs();
  queryClient.clear();
  await cryptReady();
  answerAll((c) => openai(c.url.includes('c2') ? 'c2' : 'c1'), listed);
  registerTargets([{ id: 'c1', project_id: 'p-1', server_name: 'srv-c1' }, { id: 'c2', project_id: 'p-1', server_name: 'srv-c2' }]);
}
async function openOn(computer = 'c1') {
  const ui = <NewBotWindow open onClose={() => undefined} computers={[atlas, borea]} realms={[]} bots={[]} models={[]} offer={undefined} initialComputer={computer} onOpenBot={() => undefined} />;
  const router = createRouter({ routeTree: createRootRoute({ component: () => ui }), history: createMemoryHistory({ initialEntries: ['/bots'] }) });
  await act(async () => {
    render(<CoreQueryProvider><RouterProvider router={router} /></CoreQueryProvider>);
    await router.load();
  });
}
async function sentWith(model: string) {
  await userEvent.type(jobField(), 'Watch the deploys');
  await userEvent.click(screen.getByRole('button', { name: strings['newBot.create'] }));
  const made = () => calls.filter((c) => c.method === 'POST' && new URL(c.url, 'https://base.test').pathname.endsWith('/bots'));
  await waitFor(() => expect(made()).toHaveLength(1), SLOW);
  expect(made()[0]!.body).toMatchObject({ model });
}
const says = (text: string, computer: string) => text.replace('{{model}}', 'GPT-5').replace('{{computer}}', computer).replace('{{free}}', 'Hoody Free');

it('the thinking stands beside the model from the start, off on Hoody Free; with a model that has levels the Bot is made with the one picked there', async () => {
  await start();
  await openOn();
  const at = (level: string) => screen.findByRole('button', { name: levels['tl.chip'].replace('{{level}}', level) }, SLOW);
  const off = () => waitFor(async () => expect(await at('Default')).toHaveAccessibleDescription(levels['tl.refusedNone']), SLOW);
  await off();
  await pickModel(/^GPT-5/);
  await waitFor(async () => expect(await at('Default')).not.toHaveAttribute('aria-disabled', 'true'), SLOW);
  await userEvent.click(await at('Default'));
  await userEvent.click(await screen.findByRole('menuitemradio', { name: /^High/ }));
  await at('High');
  await sentWith(GPT);
  expect(calls.find((c) => c.method === 'POST' && new URL(c.url, 'https://base.test').pathname.endsWith('/bots'))!.body).toMatchObject({ effort: 'high' });
}, 60_000);

it('an agent too old for a Bot\'s level: the control says so, and nothing of a level is sent', async () => {
  await start();
  old = true;
  await openOn();
  await pickModel(/^GPT-5/);
  await waitFor(() => expect(screen.getByRole('button', { name: levels['tl.chip'].replace('{{level}}', levels['tl.default']) })).toHaveAccessibleDescription(levels['tl.why.old']), SLOW);
  await sentWith(GPT);
  expect(calls.find((c) => c.method === 'POST' && new URL(c.url, 'https://base.test').pathname.endsWith('/bots'))!.body).not.toHaveProperty('effort');
}, 60_000);

it('a model picked in New Bot stands there the next time, also when nothing was sent, and the Bot is made with it', async () => {
  await start();
  await openOn();
  expect(modelField()).toHaveTextContent('Hoody Free');
  await pickModel(/^GPT-5/);
  await waitFor(() => expect(modelField()).toHaveTextContent('GPT-5'), SLOW);
  cleanup();
  await openOn();
  await waitFor(() => expect(modelField()).toHaveTextContent('GPT-5'), SLOW);
  await sentWith(GPT);
}, 60_000);

it('where its provider is not connected Hoody Free stands in, the window says so, and the choice is kept', async () => {
  await start((computer) => (computer === 'c2' ? 'needs_key' : 'ready'));
  act(() => choseModel(GPT, '', 'GPT-5'));
  await openOn('c2');
  expect(await screen.findByText(says(instead.out, 'Borea'), { exact: false }, SLOW)).toBeVisible();
  expect(modelField()).toHaveTextContent('Hoody Free');
  expect(screen.getByRole('button', { name: instead.connect })).toBeVisible();
  expect(lastModel()?.spec).toBe(GPT);
  cleanup();
  await openOn('c1');
  await waitFor(() => expect(modelField()).toHaveTextContent('GPT-5'), SLOW);
}, 60_000);

it('a model that was withdrawn is never started with: Hoody Free, and the window says so', async () => {
  await start(() => 'ready', false);
  act(() => choseModel(GPT, '', 'GPT-5'));
  await openOn();
  expect(await screen.findByText(says(instead.gone, 'Atlas'), { exact: false }, SLOW)).toBeVisible();
  expect(modelField()).toHaveTextContent('Hoody Free');
  await sentWith('hoody-ai/hoody-free');
}, 60_000);

const CTX = { botKey: `c1~${R1}~chief`, uid: 'u-chief' };
const HELPERS: BotView['workers'] = { known: true, backend: 'llm', allowed: ['llm'], agent: '', model: '', options: { model: '', thinking: '', effort: '' } };
const botOn = (model: string): BotView =>
  ({
    key: CTX.botKey, id: 'chief', uid: CTX.uid, name: 'Chief', role: '', instructions: '', model, modelLabel: model, effort: 'low',
    provider: { id: 'openai', label: 'OpenAI', ready: 'ready' }, yolo: false, gate: null, turnRunning: false, turnId: null, sessionModel: null,
    pausedAtLimit: false, queued: 0, tasksOpen: 0, allowedComputers: null, allowedAgents: null, guardrails: [], guardrailCheck: 'off',
    guardrailRevision: 6, checkerOk: true, routing: 'off', routingSet: { mode: 'off', light: null, heavy: null }, async: false, waitSeconds: 0, realtimeMaxItems: 0,
    speech: { enabled: false, ready: null, why: null, config: null }, workers: HELPERS, lead: { backend: 'llm', delegatedModel: '', sessionBackend: null },
    caps: { botExpect: true, botGateHttp: true, botTurnCancel: true }, attention: [], createdAt: '',
  }) as unknown as BotView;

/** A Bot's Settings with the page's own saves: what they send is a request. */
function Settings({ bot, section }: { bot: BotView; section: SettingsSection }) {
  return <SettingsDrawer section={section} onSection={() => undefined} onClose={() => undefined} bot={bot} models={[]} computers={[]} save={useSaveSettings(CTX)} saveRules={useSaveGuardrails(CTX)} />;
}
const flush = async () => { for (let i = 0; i < 10; i++) await act(async () => { await settle(); }); };
async function openSettings(bot: BotView, section: SettingsSection) {
  // The whole list draws only the rows its box has room for: jsdom lays out nothing, so every box gets a size.
  for (const [side, size] of [['clientHeight', 600], ['clientWidth', 800], ['offsetHeight', 600], ['offsetWidth', 800]] as const) vi.spyOn(HTMLElement.prototype, side, 'get').mockReturnValue(size);
  boot({ realm: R1 });
  queryClient.clear();
  answerAll();
  registerTargets([{ id: 'c1', project_id: 'p-1', server_name: 'srv-c1' }]);
  const router = createRouter({ routeTree: createRootRoute({ component: () => <Settings bot={bot} section={section} /> }), history: createMemoryHistory({ initialEntries: ['/bots'] }) });
  await act(async () => {
    render(<CoreQueryProvider><RouterProvider router={router} /></CoreQueryProvider>);
    await router.load();
  });
  await flush();
}
const patches = () => calls.filter((c) => c.method === 'PATCH' && new URL(c.url, 'https://base.test').pathname.endsWith('/bots/chief')).map((c): unknown => c.body);
/** Presses High beside the model in use, in the list with this label. */
async function pickHigh(label: string) {
  const thinking = await within(await fields.openModels(label)).findByRole('group', { name: levels['tl.title'] }, SLOW);
  await userEvent.click(within(thinking).getByRole('button', { name: levels['tl.high'] }));
  await fields.closeModels(label);
}
afterEach(() => { vi.restoreAllMocks(); });

it('Settings, Model: the picked model is what the Bot is sent', async () => {
  await openSettings(botOn('openai/gpt-4o'), 'model');
  await fields.pickModel(strings['model.title'], /GPT-5/, 'GPT-5');
  await waitFor(() => expect(patches()).toHaveLength(1), SLOW);
  expect(patches()[0]).toMatchObject({ model: GPT });
}, 60_000);

it('Settings, Model: the picked level is what the Bot is sent, and its model is not touched', async () => {
  await openSettings(botOn(GPT), 'model');
  await pickHigh(strings['model.title']);
  await waitFor(() => expect(patches()).toEqual([{ effort: 'high' }]), SLOW);
}, 60_000);

it('Settings, Helpers: the picked model and level go out in the one save', async () => {
  await openSettings(botOn(GPT), 'workers');
  await fields.pickModel(strings['helpers.which'], /GPT-5/, 'GPT-5');
  await pickHigh(strings['helpers.which']);
  await userEvent.click(screen.getByRole('button', { name: /^Save/ }));
  await waitFor(() => expect(patches()).toHaveLength(1), SLOW);
  expect(patches()[0]).toMatchObject({ worker_model: GPT, worker_thinking: 'high' });
}, 60_000);
