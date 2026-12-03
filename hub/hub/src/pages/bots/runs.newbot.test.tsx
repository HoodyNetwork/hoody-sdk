// Vitest: New Bot's Runs on. Hoody AI models stays the default and an untouched form sends the create body it always did (byte
// for byte); Claude Code adds backend "acp" and, when a model is picked, delegated_model; an agent that does not list bot_backend
// keeps the choice off and says why. The drawer hands the create its vars; createBotFlow turns them into the body.
// eslint-disable-next-line no-restricted-imports -- a router harness for the drawer's URL state, not page code
import { createMemoryHistory, createRootRoute, createRouter, RouterProvider } from '@tanstack/react-router';
import { act, render, screen, userEvent, waitFor, within } from '@app/testing';
import { answers, bootFixtureCore, CoreQueryProvider, reply, type agent } from '@core';
import { useState } from 'react';
import { describe, expect, it, vi } from 'vitest';
import type * as Data from './data';
import { createBotFlow, registerTargets, ROUTES, type Change, type Computer, type NewBotResult, type NewBotVars } from './data';
import { NewBotDrawer } from './parts/NewBotDrawer';
import strings from './strings.en.json';

const h = vi.hoisted(() => ({ setOpen: undefined as undefined | ((o: boolean) => void), ran: [] as unknown[], cap: true as boolean | null | undefined, capFor: {} as Record<string, boolean | null>, asked: [] as Array<string | undefined>, retries: 0, claude: undefined as unknown, create: undefined as unknown }));
vi.mock('./data', async (real) => ({
  ...(await real<typeof Data>()),
  useCreateBot: () => h.create,
  // The computer each render asks about (undefined: no read); a computer of its own in capFor answers for that one.
  useLeadCap: (id: string | undefined) => {
    h.asked.push(id);
    return { cap: id === undefined ? undefined : id in h.capFor ? h.capFor[id] : h.cap, retry: () => { h.retries++; } };
  },
  useClaudeOn: () => ({ data: h.claude, isError: false, isPending: false }),
}));

const atlas: Computer = { id: 'c1', name: 'Atlas', server: 'srv-c1', flag: '🇸🇬', state: 'running', listState: 'ok', suspended: 0, hasMore: false } as Computer;
const borealis: Computer = { ...atlas, id: 'c2', name: 'Borealis', server: 'srv-c2' } as Computer;
const READY: agent.ClaudeSet = { state: 'ready', models: [{ id: 'haiku', label: 'haiku' }, { id: 'sonnet', label: 'sonnet' }] } as unknown as agent.ClaudeSet;
const create = () =>
  ({
    run: async (v: NewBotVars) => { h.ran.push(v); return { outcome: 'done' }; },
    outcome: 'idle', data: undefined, code: undefined, details: undefined, idem: undefined, running: false, readBack: async () => true, dismiss: () => undefined, reset: () => undefined,
  }) as unknown as Change<NewBotResult, NewBotVars>;

async function mount(cap: boolean | null | undefined = true, opts: { open?: boolean; computers?: Computer[]; capFor?: Record<string, boolean | null> } = {}) {
  h.ran = [];
  h.cap = cap;
  h.capFor = opts.capFor ?? {};
  h.asked = [];
  h.retries = 0;
  h.claude = READY;
  h.create = create();
  registerTargets([{ id: 'c1', project_id: 'p-1', server_name: 'srv-c1' }, { id: 'c2', project_id: 'p-1', server_name: 'srv-c2' }]);
  const isOpen = opts.open ?? true;
  function Host() {
    const [o, setO] = useState(isOpen);
    h.setOpen = setO;
    return <NewBotDrawer open={o} onClose={() => undefined} computers={opts.computers ?? [atlas]} realms={[]} bots={[]} models={[]} offer={undefined} initialComputer="c1" onOpenBot={() => undefined} />;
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
// Create judges the model first: this harness answers no model reads, so once the read settles as failed the starting Hoody Free
// needs the person's say-so, and the second Create sends (as newbot.computer.test.tsx).
async function createBot(button: () => HTMLElement) {
  await userEvent.click(button());
  await userEvent.click(await screen.findByRole('button', { name: strings['model.useAnyway'] }, { timeout: 8000 }));
  await userEvent.click(button());
  await waitFor(() => expect(h.ran).toHaveLength(1));
}

describe('New Bot: Runs on', () => {
  it('Hoody AI models is the default; created untouched, the vars name no Claude Code', async () => {
    const { d, createButton } = await mount();
    expect(within(d).getByRole('radio', { name: strings['runs.on.llm'] })).toBeChecked();
    await createBot(createButton);
    expect(h.ran[0]).not.toHaveProperty('claude');
  });

  it('Claude Code with haiku: the vars carry it, and what Claude Code needs is said', async () => {
    const { d, createButton } = await mount();
    await userEvent.click(within(d).getByRole('radio', { name: strings['runs.on.acp'] }));
    expect(within(d).getByText(strings['runs.needs'].replace('{{computer}}', 'Atlas'), { exact: false })).toBeInTheDocument();
    const picker = within(d).getAllByRole('button', { name: new RegExp(strings['runs.model']) }).find((x) => x.getAttribute('aria-haspopup') === 'listbox')!;
    await userEvent.click(picker);
    await userEvent.click(await screen.findByRole('option', { name: 'haiku' }));
    await createBot(createButton);
    expect(h.ran[0]).toMatchObject({ claude: { model: 'haiku' } });
  });

  it('an agent that does not list bot_backend: Claude Code is off and the drawer says to update the agent', async () => {
    const { d, createButton } = await mount(false);
    expect(within(d).getByRole('radio', { name: strings['runs.on.acp'] })).toBeDisabled();
    expect(within(d).getByText(strings['runs.needsUpdate'].replace('{{computer}}', 'Atlas'))).toBeInTheDocument();
    expect(createButton()).not.toBeDisabled();
  });
});

describe('New Bot: Runs on', () => {
  it('opened on a computer, then closed (it stays mounted, keeping the computer): no bot_backend read behind it', async () => {
    await mount(true);
    expect(h.asked).toContain('c1');
    await act(async () => h.setOpen!(false));
    expect(h.asked.at(-1)).toBeUndefined();
  });

  it('Claude Code chosen, then a computer whose agent is too old: back to Hoody AI models, Create not held', async () => {
    const { d, createButton } = await mount(true, { computers: [atlas, borealis], capFor: { c2: false } });
    await userEvent.click(within(d).getByRole('radio', { name: strings['runs.on.acp'] }));
    await userEvent.click(within(d).getByRole('button', { name: new RegExp(strings['picker.computer.label']) }));
    const list = await screen.findByRole('dialog', { name: strings['picker.computer.label'] });
    await userEvent.click(within(list).getByText('Borealis'));
    expect(within(d).getByRole('radio', { name: strings['runs.on.llm'] })).toBeChecked();
    expect(within(d).getByText(strings['runs.needsUpdate'].replace('{{computer}}', 'Borealis'))).toBeInTheDocument();
    expect(createButton()).not.toBeDisabled();
  });

  it('a failed capability read says so with Check again, never "Checking…"', async () => {
    const { d } = await mount(null);
    expect(within(d).getAllByText(strings['runs.capFailed'].replace('{{computer}}', 'Atlas')).length).toBeGreaterThan(0);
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
