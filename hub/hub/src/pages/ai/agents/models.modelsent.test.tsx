// The model and the thinking level a person picks for an agent are what the computer is sent: a new agent's in its one POST /agents,
// the reviewer's in the auto_review line of the agent's file (PUT /agents/<name>/source), and the defaults of Models & keys (PATCH
// /agents/<name>/model, PUT /acp/agents/<agent>/model). The list and the forms are real, on real core (fixture transport): only the
// network is answered here.
import { answers, bootFixtureCore, chooseComputer, fixtureWorld, providers, queryClient, reply, useCurrentComputer, type FixtureRequest } from '@core';
import { readCatalogue, type CatalogueReader } from '@core/providers/read';
import { act, cleanup, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { coreApi } from '../coreApi';
import { defaults, list, rows } from '../logic';
import { AiProvider, type AiCtx } from '../parts/ctx';
import { DefaultSection } from '../parts/Default';
import { planDefaultOf } from '../planDefault';
import { routes } from '../routes';
import pageStrings from '../strings.en.json';
import { agentCreateRoute } from './create';
import { AgentFileSettings } from './FileSettings';
import { NewAgent } from './NewAgent';
import { mount } from './routed';
import { sourceRoutes } from './sourceApi';
import levels from '@kit/agent/ThinkLevel.strings.en.json';
import fileStrings from './FileSettings.strings.en.json';
import strings from './strings.en.json';
import { toolsRoutes } from './toolsApi';

const GPT = 'openai/gpt-5';
const REALM = '0123456789abcdef01234567';
const ready = { state: 'ready', via: 'stored_key', methods: ['api_key'], alternatives: {}, output_cap: true, shares_with: [] };
const catalogueRules = () => [
  reply(providers.providerRoutes.version, answers.ok({ api_version: '1', supported: ['1'], available: ['1'], pinned_realm: null, capabilities: [{ name: 'review_effort', supported: true, available: true }] })),
  reply(providers.providerRoutes.providers, answers.ok({ providers: [
    { id: 'hoody-ai', prefix: 'hoody-ai/', display_name: 'Hoody AI', status: ready },
    { id: 'openai', prefix: 'openai/', display_name: 'OpenAI', status: ready },
  ] })),
  reply(providers.providerRoutes.models, answers.ok({ models: [
    { spec: 'hoody-ai/hoody-free', display_name: 'Hoody Free' },
    { spec: GPT, display_name: 'GPT-5', efforts: ['low', 'high'] },
  ] })),
  reply(routes.modelOfTwo, answers.ok({ model: { id: 'gpt-5', efforts: ['low', 'high'] } })),
];

/** Opens the one model list named `label` and waits for it. */
async function openList(label: string) {
  await userEvent.click(screen.getAllByRole('button').find((b) => b.hasAttribute('data-pick-field') && (b.textContent ?? '').trim().endsWith(label))!);
  return screen.findByRole('dialog', { name: label });
}
async function pickGpt(label: string) {
  await userEvent.click(await within(await openList(label)).findByRole('option', { name: /GPT-5/ }));
  await waitFor(() => expect(screen.queryByRole('dialog', { name: label })).toBeNull());
}

beforeEach(() => {
  // The list is virtualized: jsdom lays out nothing, so its rows need a size.
  for (const [k, v] of [['clientHeight', 600], ['clientWidth', 800], ['offsetHeight', 600], ['offsetWidth', 800]] as const) vi.spyOn(HTMLElement.prototype, k, 'get').mockReturnValue(v);
});
afterEach(() => { cleanup(); queryClient.clear(); vi.restoreAllMocks(); });

it('a new agent is made with the picked model and level', async () => {
  const sent: FixtureRequest[] = [];
  bootFixtureCore({ rules: [
    ...catalogueRules(),
    reply(routes.agents, answers.ok({ items: [] })),
    // A role that starts from an example brings its tools: those the computer has.
    reply(toolsRoutes.catalogue, answers.ok({ items: ['read', 'grep', 'bash'].map((name) => ({ name, description: '', read_only: name !== 'bash' })), meta: { total: 3 } })),
    reply(agentCreateRoute, (r) => {
      sent.push(r);
      return answers.ok({ status: 'ok', path: `/home/ada/.hoody/agents/${(r.body as { name: string }).name}.md` });
    }),
  ] });
  const Page = () => {
    const target = useCurrentComputer();
    return target ? <NewAgent target={target} realm={REALM} taken={[]} onClose={vi.fn()} onCreated={vi.fn()} onRefresh={vi.fn()} /> : null;
  };
  await mount(<Page />);
  const form = await screen.findByRole('dialog', { name: strings['create.open'] });
  await userEvent.click(within(form).getByRole('radio', { name: strings['create.start.review'] }));
  const label = strings['create.model'];
  await pickGpt(label);
  const thinking = await within(await openList(label)).findByRole('group', { name: levels['tl.title'] });
  await userEvent.click(within(thinking).getByRole('button', { name: levels['tl.high'] }));
  await userEvent.keyboard('{Escape}');
  await waitFor(() => expect(screen.queryByRole('dialog', { name: label })).toBeNull());
  await userEvent.click(screen.getByRole('button', { name: strings['create.submit'] }));
  await waitFor(() => expect(sent).toHaveLength(1));
  expect(sent[0]!.body).toMatchObject({ frontmatter: { model: GPT, effort: 'high' } });
});

it('the reviewer picked for an agent is written to its file with its level', async () => {
  const head = '---\nname: helper\ntools: none\n';
  let file = { content: `${head}auto_review: {enabled: true}\n---\nYou help.\n`, revision: 'r1' };
  const sent: FixtureRequest[] = [];
  bootFixtureCore({ rules: [
    ...catalogueRules(),
    reply(sourceRoutes.get, () => answers.ok({ path: '/home/agents/helper.md', ...file })),
    reply(sourceRoutes.put, (r) => {
      sent.push(r);
      file = { content: (r.body as { content: string }).content, revision: `r${sent.length + 1}` };
      return answers.ok({ path: '/home/agents/helper.md', revision: file.revision });
    }),
  ] });
  await mount(<AgentFileSettings name="helper" productOwned={false} />);
  await screen.findByText(fileStrings['review.reviewer_model.label']);
  await pickGpt(fileStrings['review.reviewer_model.pick'].replace('{{name}}', 'helper'));
  await waitFor(() => expect(sent).toHaveLength(1));
  expect(sent[0]!.body).toEqual({ content: `${head}auto_review: {enabled: true, reviewer_model: "${GPT}"}\n---\nYou help.\n`, expected_revision: 'r1' });
  const level = await screen.findByRole('button', { name: new RegExp(`${levels['tl.title']} · ${fileStrings['review.reviewer_model.label']}`) });
  await waitFor(() => expect(level).toBeEnabled());
  await userEvent.click(level);
  await userEvent.click((await screen.findAllByRole('option')).find((o) => o.textContent?.startsWith(levels['tl.high']))!);
  await waitFor(() => expect(sent).toHaveLength(2));
  expect(sent[1]!.body).toEqual({ content: `${head}auto_review: {enabled: true, reviewer_model: "${GPT}", reviewer_effort: high}\n---\nYou help.\n`, expected_revision: 'r2' });
});

const OPUS = 'claude-opus-5-6';
const agentRow = (name: string, isIn: boolean) => ({ name, installed: true, install_state: 'ok', logged_in: isIn ? 'logged_in' : 'logged_out', enabled: isIn, startable: isIn, login_verified: isIn });

/** "Models & keys", its default models, through the page's real api: every read and change is a request. `plan`: whose plan new chats start on. */
async function openDefaults(plan: { delegated_agent: '' | 'claude' | 'antigravity'; model: string; effort: string }) {
  const sent: { path: string; body: unknown }[] = [];
  const agents = [{ name: 'general', model: providers.FREE, is_configured_default: true }, { name: 'bot', model: '' }];
  const stored = { ...plan };
  const note = (r: FixtureRequest) => { sent.push({ path: r.path, body: r.body }); };
  bootFixtureCore({ rules: [
    ...catalogueRules(),
    reply(providers.providerRoutes.auth, answers.ok({ auth: { ready: true, api_key_stored: true } })),
    reply(routes.agents, () => answers.ok({ agents: structuredClone(agents) })),
    reply(routes.agentModel, (r) => {
      note(r);
      const row = agents.find((a) => r.path.endsWith(`/agents/${a.name}/model`));
      if (row) row.model = (r.body as { model: string }).model;
      return answers.ok({});
    }),
    reply(routes.acp, answers.ok({
      status: 'ok', report: { agents: [agentRow('claude', true), agentRow('antigravity', true)] },
      claude_code: { models: [{ id: 'claude-sonnet-5-6', label: 'Claude Sonnet 5.6' }, { id: OPUS, label: 'Claude Opus 5.6' }], aliases: [], efforts: ['low', 'high'] },
      antigravity: { models: [{ id: 'gemini-3-flash', display_name: 'Gemini 3 Flash' }, { id: 'gemini-3-pro', display_name: 'Gemini 3 Pro' }], efforts: ['low', 'high'], tier: null, quota: null, importable: false },
    })),
    reply(routes.acpDefault, () => answers.ok({ ...stored })),
    reply(routes.acpModelPut, (r) => {
      note(r);
      Object.assign(stored, r.body);
      return answers.ok({});
    }),
  ] });
  act(() => chooseComputer(fixtureWorld.computers[0]!));
  const api = coreApi();
  const reader = api as unknown as CatalogueReader;
  const [snap, acpBody, def] = [await readCatalogue(reader, [], 'full'), await api.acp(REALM), await api.acpDefault(REALM)];
  if (snap.state !== 'ok') throw new Error('the models could not be read');
  const { cat } = snap.value;
  const uses = (member: string) => ({ state: 'signed_in', selected: plan.delegated_agent === member, inUse: plan.delegated_agent === member });
  const env = { sleep: () => Promise.resolve(), now: () => 0, hidden: () => false, visible: () => Promise.resolve(), newKey: () => 'idem-1', digest: () => Promise.resolve('fp-1'), alive: () => true };
  const Page = () => {
    const target = useCurrentComputer();
    if (!target) return null;
    const m = {
      computer: { id: target.container.id, name: 'atlas' }, target, realm: REALM, realmIds: [REALM], caps: {},
      cat, models: list(cat, 'worker', null), named: list(cat, 'bot', null), defaults: defaults(rows({ agents }, 'agents')), bots: [], accounts: [],
      claude: uses('claude'), antigravity: uses('antigravity'), planDefault: planDefaultOf(def, acpBody),
      bundle: { snap: snap.value, at: 0, err: null, refreshFailed: false }, readerFor: () => reader,
      loads: { catalogue: 'ok', defaults: 'ok', accounts: 'ok', claude: 'ok', checker: 'ok', bots: 'ok' },
    };
    return <AiProvider value={{ m, api, env, reload: () => undefined, connect: vi.fn(), goto: vi.fn() } as unknown as AiCtx}><DefaultSection /></AiProvider>;
  };
  await mount(<Page />, '/ai/models');
  return sent;
}
/** Opens the list of one row, presses a model and gives back the question that follows. */
async function pickDefault(part: 'helper' | 'bots', name: RegExp) {
  await waitFor(() => expect(document.querySelector(`[data-def-change="${part}"] button`)).not.toBeNull());
  await userEvent.click(document.querySelector<HTMLElement>(`[data-def-change="${part}"] button`)!);
  await userEvent.click(await within(await screen.findByRole('dialog')).findByRole('option', { name }));
  return screen.findByRole('alertdialog');
}
const save = (ask: HTMLElement) => userEvent.click(within(ask).getByRole('button', { name: pageStrings['impact.save'] }));

it.each([['helper', 'general'], ['bots', 'bot']] as const)('the default of the row %s: the picked model is what its agent %s is sent', async (part, agent) => {
  const sent = await openDefaults({ delegated_agent: '', model: '', effort: '' });
  await save(await pickDefault(part, /GPT-5/));
  await waitFor(() => expect(sent).toHaveLength(1));
  expect(sent[0]!.path.endsWith(`/agents/${agent}/model`)).toBe(true);
  expect(sent[0]!.body).toEqual({ model: GPT });
});

it.each([
  ['claude', 'claude-sonnet-5-6', /Opus 5\.6/, OPUS],
  ['antigravity', 'gemini-3-flash', /Gemini 3 Pro/, 'gemini-3-pro'],
] as const)('the default of the plan %s: the picked model and the level picked in the question go out together', async (member, from, name, to) => {
  const sent = await openDefaults({ delegated_agent: member, model: from, effort: 'low' });
  const ask = await pickDefault('helper', name);
  await userEvent.click(within(ask).getByRole('button', { name: new RegExp(strings['ov.effort']) }));
  await userEvent.click(await screen.findByRole('option', { name: /^High/ }));
  await save(ask);
  await waitFor(() => expect(sent).toHaveLength(1));
  expect(sent[0]!.path.endsWith(`/acp/agents/${member}/model`)).toBe(true);
  expect(sent[0]!.body).toEqual({ model: to, effort: 'high' });
});
