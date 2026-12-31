// Vitest: what New Bot hands the create. Hoody Free stays the default and an untouched form sends the create body it always did
// (byte for byte); Claude, picked in the list, adds backend "acp" and, when a model is named, delegated_model; an agent that does
// not list bot_backend runs no Bot on a plan and says why. createBotFlow turns the drawer's vars into the body. This harness
// answers no Claude read, and its models only where a case asks for them (`models`): a computer nothing is read of has no
// Claude to choose, one whose models are read has. The way with every answer is plan.walk.live.test.tsx.
// eslint-disable-next-line no-restricted-imports -- a router harness for the drawer's URL state, not page code
import { createMemoryHistory, createRootRoute, createRouter, RouterProvider } from '@tanstack/react-router';
import { act, fireEvent, render, screen, userEvent, waitFor, within } from '@app/testing';
import type * as Core from '@core';
import { answers, bootFixtureCore, CoreQueryProvider, plan, reply, type providers } from '@core';
import pickWords from '@kit/pick/strings.en.json';
import signStrings from '@kit/pickers/PlanSignIn.strings.en.json';
import { useState } from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type * as Data from './data';
import { createBotFlow, registerTargets, ROUTES, type Change, type Computer, type NewBotResult, type NewBotVars } from './data';
import { choosePlan, createAnyway, jobField, modelField, openMoreModels, pickModel } from './newbot.testkit';
import { NewBotWindow } from './parts/newbot2/NewBotWindow';
import words from './parts/newbot2/strings.en.json';
import strings from './strings.en.json';

const h = vi.hoisted(() => ({ setOpen: undefined as undefined | ((o: boolean) => void), ran: [] as unknown[], cap: true as boolean | null | undefined, capFor: {} as Record<string, boolean | null | undefined>, asked: [] as Array<string | undefined>, retries: 0, models: false, signed: null as { of: unknown; view: unknown } | null, create: undefined as unknown }));
// The computer's models, where a case has them read: Hoody Free ready, Anthropic needing a key (as newbot.claudeplan.test.tsx).
vi.mock('@core', async (orig) => {
  const real = await orig<typeof Core>();
  type Settled = providers.Settled<unknown>;
  const ok = (body: unknown) => () => Promise.resolve<Settled>({ ok: true, body });
  const st = (state: string, via: string, methods: string[]) => ({ state, via, methods, alternatives: {}, output_cap: true, shares_with: [] });
  const free = { spec: 'hoody-ai/hoody-free', display_name: 'Hoody Free' };
  const providersApi: typeof real.providers.providersApi = (...a) => {
    const unread = real.providers.providersApi(...a);
    if (!h.models) return unread;
    return {
      ...unread,
      // Each read is played here: the shared pair would go to the real computer.
      shared: undefined,
      version: ok({ capabilities: [] }),
      providers: ok({ providers: [
        { id: 'hoody-ai', prefix: 'hoody-ai/', display_name: 'Hoody AI', status: st('ready', 'included', []) },
        { id: 'anthropic', prefix: 'anthropic/', display_name: 'Anthropic', status: st('needs_key', 'stored_key', ['api_key']) },
      ] }),
      models: (q: { ready?: boolean } = {}) => ok({ models: q.ready ? [free] : [free, { spec: 'anthropic/claude-sonnet', display_name: 'Claude Sonnet' }] })(),
      auth: ok({ auth: { ready: false, api_key_stored: false } }),
    };
  };
  // `signed`: Claude was signed in to on Atlas a moment ago, so a press on it opens no window there.
  const planJob: typeof real.plan.planJob = (...a) => {
    const job = real.plan.planJob(...a);
    if (a[0].target.container.id !== 'c1') return job;
    const idle = job.view();
    if (h.signed && h.signed.of !== idle) h.signed = { of: idle, view: { ...idle, at: 'done', doneAt: Date.now() } };
    return h.signed ? { ...job, view: () => h.signed!.view as typeof idle } : job;
  };
  return { ...real, plan: { ...real.plan, planJob }, providers: { ...real.providers, providersApi } };
});
vi.mock('./data', async (real) => ({
  ...(await real<typeof Data>()),
  useCreateBot: () => h.create,
  // The computer each render asks about (undefined: no read); a computer of its own in capFor answers for that one.
  useLeadCap: (id: string | undefined) => {
    h.asked.push(id);
    return { cap: id === undefined ? undefined : id in h.capFor ? h.capFor[id] : h.cap, retry: () => { h.retries++; } };
  },
}));

const atlas: Computer = { id: 'c1', name: 'Atlas', server: 'srv-c1', flag: '🇸🇬', state: 'running', listState: 'ok', suspended: 0, hasMore: false } as Computer;
const borealis: Computer = { ...atlas, id: 'c2', name: 'Borealis', server: 'srv-c2' } as Computer;
const SLOW = { timeout: 8000 };
const create = () =>
  ({
    run: async (v: NewBotVars) => { h.ran.push(v); return { outcome: 'done' }; },
    outcome: 'idle', data: undefined, code: undefined, details: undefined, idem: undefined, running: false, readBack: async () => true, dismiss: () => undefined, reset: () => undefined,
  }) as unknown as Change<NewBotResult, NewBotVars>;

beforeEach(() => plan.endPlanJobs());

async function mount(cap: boolean | null | undefined = true, opts: { open?: boolean; computers?: Computer[]; capFor?: Record<string, boolean | null | undefined>; models?: boolean; signed?: boolean } = {}) {
  h.ran = [];
  h.models = opts.models ?? false;
  h.signed = opts.signed ? { of: null, view: null } : null;
  h.cap = cap;
  h.capFor = opts.capFor ?? {};
  h.asked = [];
  h.retries = 0;
  h.create = create();
  registerTargets([{ id: 'c1', project_id: 'p-1', server_name: 'srv-c1' }, { id: 'c2', project_id: 'p-1', server_name: 'srv-c2' }]);
  const isOpen = opts.open ?? true;
  function Host() {
    const [o, setO] = useState(isOpen);
    h.setOpen = setO;
    return <NewBotWindow open={o} onClose={() => undefined} computers={opts.computers ?? [atlas]} realms={[]} bots={[]} models={[]} offer={undefined} initialComputer="c1" onOpenBot={() => undefined} />;
  }
  const ui = <Host />;
  const router = createRouter({ routeTree: createRootRoute({ component: () => ui }), history: createMemoryHistory({ initialEntries: ['/bots'] }) });
  await act(async () => {
    render(<CoreQueryProvider><RouterProvider router={router} /></CoreQueryProvider>);
    await router.load();
  });
  if (!isOpen) return { d: document.body, createButton: () => document.body };
  const d = await screen.findByRole('dialog', { name: strings['newBot.title'] });
  return { d, createButton: () => within(d).getByRole('button', { name: strings['newBot.create'] }) };
}
const pickOne = strings['newbot.pickModel'].replace('{{name}}', 'Claude');
/** A computer that did not say what it has of Claude: "Claude" on top of the list says so, no model of it is offered, and a look at the
 *  list chooses nothing. */
async function unreadClaude(d: HTMLElement) {
  await waitFor(() => expect(modelField(d)).toHaveTextContent('Hoody Free'), SLOW);
  const all = await openMoreModels();
  const makers = within(all).getByRole('group', { name: pickWords['model.makers'] });
  expect(within(makers).getByRole('button', { name: /^Claude/ })).toHaveTextContent(pickWords['model.notKnown']);
  expect(within(all).queryByRole('option', { name: /Claude|Opus|Sonnet/ })).toBeNull();
  expect(within(all).getByRole('option', { name: /Hoody Free/ })).toHaveAttribute('aria-selected', 'true');
  await userEvent.keyboard('{Escape}');
  await waitFor(() => expect(screen.queryByRole('listbox')).toBeNull(), SLOW);
  expect(modelField(d)).toHaveTextContent('Hoody Free');
}

/** Nothing is written, and nothing can be read of the computer's models: "Create it anyway" says yes to both, or to one after the other
 *  where the read of the models ends only after the first press. */
async function createUntouched() {
  await createAnyway();
  await waitFor(async () => {
    const anyway = screen.queryByRole('button', { name: words['job.anyway'] });
    if (anyway && h.ran.length === 0) await userEvent.click(anyway);
    expect(h.ran).toHaveLength(1);
  }, SLOW);
}

describe('New Bot: which model answers', () => {
  it('Hoody Free is the default; created untouched, the vars name no plan', async () => {
    const { d } = await mount();
    await waitFor(() => expect(modelField(d)).toHaveTextContent('Hoody Free'), SLOW);
    await createUntouched();
    expect(h.ran[0]).toMatchObject({ model: 'hoody-ai/hoody-free' });
    expect(h.ran[0]).not.toHaveProperty('claude');
  });

  it('a computer that could not be read: "Claude" says so in the list and Create stays Hoody Free\'s; pressed, the window says it, and nothing is made', async () => {
    const { d, createButton } = await mount();
    await unreadClaude(d);
    expect(createButton()).not.toBeDisabled();
    expect(within(d).queryByRole('button', { name: pickOne })).toBeNull();
    await choosePlan('Claude');
    expect(await within(d).findByText(words['model.unread'], undefined, SLOW)).toBeInTheDocument();
    // No Bot on Claude while no model of it is known: the button asks for one.
    await userEvent.click(await within(d).findByRole('button', { name: pickOne }, SLOW));
    expect(h.ran).toHaveLength(0);
  });

  it('only "Claude" pressed on a computer whose Claude could not be read: Create makes nothing, the button asks for a model of it', async () => {
    const { d, createButton } = await mount(true, { models: true });
    await choosePlan('Claude');
    await userEvent.click(await within(d).findByRole('button', { name: pickOne }, SLOW));
    expect(h.ran).toHaveLength(0);
    // Hoody Free stays in the list.
    await pickModel(/Hoody Free/);
    await waitFor(() => expect(createButton()).not.toBeDisabled(), SLOW);
    expect(within(d).queryByRole('button', { name: pickOne })).toBeNull();
  });

  it('the arrow keys only move between the rows; Enter chooses', async () => {
    const { d } = await mount(true, { models: true });
    const list = await openMoreModels();
    const claude = await within(list).findByRole('option', { name: /^Sonnet/ }, SLOW);
    await userEvent.keyboard('{ArrowDown}');
    // The keys are on Claude's model now; Hoody Free is still the one that is chosen, and nothing of Claude's setup is there.
    expect(document.activeElement).toHaveAttribute('aria-activedescendant', claude.id);
    expect(within(list).getByRole('option', { name: /Hoody Free/ })).toHaveAttribute('aria-selected', 'true');
    expect(claude).toHaveAttribute('aria-selected', 'false');
    expect(modelField(d)).toHaveTextContent('Hoody Free');
    expect(screen.queryByText(/Anthropic API key/)).toBeNull();
    await userEvent.keyboard('{Enter}');
    // Its provider is not connected on this computer: the key it needs is asked for in the one connect window, over the form.
    const connect = await screen.findByRole('dialog', { name: 'Connect Claude' }, SLOW);
    expect(await within(connect).findByLabelText(/Anthropic API key/, undefined, SLOW)).toBeInTheDocument();
    expect(modelField(d)).not.toHaveTextContent('Hoody Free');
  });

  it('a refused model is said in place of the form, and the one way on leads back to the model', async () => {
    const { d } = await mount();
    h.create = { ...(create() as object), outcome: 'failed', code: 'model_unavailable' };
    // A key draws the window again, now with the failed create.
    fireEvent.change(jobField(d), { target: { value: 'L' } });
    expect(await within(d).findByText(strings['newBot.model.refused'], { exact: false })).toBeInTheDocument();
    await userEvent.click(within(d).getByRole('button', { name: words['failed.change'] }));
    expect(jobField(d)).toHaveValue('L');
    expect(modelField(d)).toBeInTheDocument();
  });
});

describe('New Bot: an agent that runs no Bot on a plan', () => {
  it('opened on a computer, then closed (it stays mounted, keeping the computer): no bot_backend read behind it', async () => {
    await mount(true);
    expect(h.asked).toContain('c1');
    await act(async () => h.setOpen!(false));
    expect(h.asked.at(-1)).toBeUndefined();
  });

  it('it does not list bot_backend: "Claude" stays in the list and offers no model, and Hoody Free is created as before', async () => {
    const { d } = await mount(false);
    // No model was read here either, so that is what it says (the case below has the agent that is too old).
    await unreadClaude(d);
    await createUntouched();
    expect(h.ran[0]).toMatchObject({ model: 'hoody-ai/hoody-free' });
    expect(h.ran[0]).not.toHaveProperty('claude');
  });

  it('Claude chosen, then a computer whose agent is too old: the choice stays, its row says what is wrong, and Hoody Free is one press', async () => {
    const { d, createButton } = await mount(true, { models: true, signed: true, computers: [atlas, borealis], capFor: { c2: false } });
    await choosePlan('Claude');
    await userEvent.click(within(d).getByRole('button', { name: new RegExp(strings['picker.computer.label']) }));
    const list = await screen.findByRole('dialog', { name: strings['picker.computer.label'] });
    await userEvent.click(within(list).getByText('Borealis'));
    expect(await within(d).findByText(signStrings['why.agentOld'].replace('{{computer}}', 'Borealis').replace('{{name}}', 'Claude'), { exact: false })).toBeInTheDocument();
    expect(within(d).getByRole('button', { name: pickOne })).toBeDisabled();
    await pickModel(/Hoody Free/);
    await waitFor(() => expect(createButton()).not.toBeDisabled(), SLOW);
  });

  it('a failed capability read is said only where Claude is chosen, with Check again, never "Checking…"', async () => {
    const { d } = await mount(null, { models: true, signed: true });
    const failed = strings['runs.capFailed'].replace('{{computer}}', 'Atlas');
    await waitFor(() => expect(modelField(d)).toHaveTextContent('Hoody Free'), SLOW);
    expect(within(d).queryByText(failed)).toBeNull();
    await choosePlan('Claude');
    expect(await within(d).findByText(failed)).toBeInTheDocument();
    expect(within(d).queryByText(strings['runs.capUnknown'].replace('{{computer}}', 'Atlas'))).toBeNull();
    await userEvent.click(within(d).getByRole('button', { name: strings['runs.capRetry'] }));
    expect(h.retries).toBe(1);
  });
});

describe('createBotFlow: the create body', () => {
  const vars: NewBotVars = { name: 'Support', computerId: 'c1', model: 'hoody-ai/hoody-free', instructions: '', withLink: false, label: '', yolo: false };
  async function bodyOf(v: NewBotVars): Promise<string> {
    let body: unknown;
    registerTargets([{ id: 'c1', project_id: 'p-1', server_name: 'srv-c1' }]);
    bootFixtureCore({ rules: [reply(ROUTES.create, (req) => { body = req.body; return answers.ok({ id: 'support', realm: 'global', uid: 'u-1' }); })] });
    await createBotFlow(v);
    return JSON.stringify(body);
  }

  it('untouched (no Claude Code): byte-identical to the body before Runs on', async () => {
    expect(await bodyOf(vars)).toBe('{"id":"support","name":"Support","instructions":"","model":"hoody-ai/hoody-free","yolo":false}');
  });

  it('Claude Code adds backend acp, and delegated_model only when a model is picked', async () => {
    expect(JSON.parse(await bodyOf({ ...vars, claude: { model: 'haiku' } }))).toMatchObject({ backend: 'acp', delegated_model: 'haiku' });
    const plain = JSON.parse(await bodyOf({ ...vars, claude: { model: '  ' } })) as Record<string, unknown>;
    expect(plain.backend).toBe('acp');
    expect(plain).not.toHaveProperty('delegated_model');
  });
});
