// Vitest: New Bot's Runs on. Hoody AI models stays the default and an untouched form sends the create body it always did (byte
// for byte); Claude Code adds backend "acp" and, when a model is picked, delegated_model; an agent that does not list bot_backend
// keeps the choice off and says why. The drawer hands the create its vars; createBotFlow turns them into the body.
// eslint-disable-next-line no-restricted-imports -- a router harness for the drawer's URL state, not page code
import { createMemoryHistory, createRootRoute, createRouter, RouterProvider } from '@tanstack/react-router';
import { act, render, screen, userEvent, waitFor, within } from '@app/testing';
import { answers, bootFixtureCore, CoreQueryProvider, reply, type agent } from '@core';
import mcStrings from '@kit/pickers/ModelChooser.strings.en.json';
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
  useClaudeSet: () => ({ data: h.claude, isError: false, isPending: false }),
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

// Opens the model chooser and picks the Claude account card.
async function chooseClaudeAccount(d: HTMLElement) {
  await userEvent.click(within(d).getByRole('button', { name: strings['newBot.model.changeName'] }));
  const chooser = await screen.findByRole('dialog', { name: strings['newBot.model.pick'] });
  await userEvent.click(within(chooser).getByRole('radio', { name: mcStrings['mc.account.claude'] }));
}

describe('New Bot: Runs on (merged into Model chooser)', () => {
  it('Hoody Free is the default; created untouched, the vars name no Claude Code', async () => {
    const { d, createButton } = await mount();
    expect(within(d).getByText('Hoody Free')).toBeInTheDocument();
    // No account is chosen: no "via Claude Code" line and no Claude model asked.
    expect(within(d).queryByText(strings['model.via.claude'].replace('{{computer}}', 'Atlas'))).toBeNull();
    expect(within(d).queryByText(strings['runs.model'])).toBeNull();
    await createBot(createButton);
    expect(h.ran[0]).not.toHaveProperty('claude');
  });

  it('Claude account with haiku: the vars carry it, and what Claude Code needs is said', async () => {
    const { d, createButton } = await mount();
    await userEvent.click(within(d).getByRole('button', { name: strings['newBot.model.changeName'] }));
    const chooser = await screen.findByRole('dialog', { name: strings['newBot.model.pick'] });
    const card = within(chooser).getByRole('radio', { name: mcStrings['mc.account.claude'] });
    // The card says that the account is ready on the Bot's computer, then what it runs through.
    expect(card).toHaveAccessibleDescription(`${mcStrings['mc.account.ready']}\n${mcStrings['mc.via.claude']}`);
    await userEvent.click(card);
    expect(within(d).getByText(strings['model.via.claude'].replace('{{computer}}', 'Atlas'))).toBeInTheDocument();
    const picker = within(d).getAllByRole('button', { name: new RegExp(strings['runs.model']) }).find((x) => x.getAttribute('aria-haspopup') === 'listbox')!;
    await userEvent.click(picker);
    await userEvent.click(await screen.findByRole('option', { name: 'haiku' }));
    await createBot(createButton);
    expect(h.ran[0]).toMatchObject({ claude: { model: 'haiku' } });
  });

  it('Claude Code not installed on the computer: the card says so and offers the way to set it up', async () => {
    const { d } = await mount();
    h.claude = { state: 'absent', models: [] };
    await userEvent.click(within(d).getByRole('button', { name: strings['newBot.model.changeName'] }));
    const chooser = await screen.findByRole('dialog', { name: strings['newBot.model.pick'] });
    const card = within(chooser).getByRole('radio', { name: mcStrings['mc.account.claude'] });
    expect(card).toHaveAccessibleDescription(`${mcStrings['mc.account.setup']}\n${mcStrings['mc.via.claude']}`);
    expect(card).not.toBeChecked();
    // The way forward is named: where the setup is finished, with its button.
    expect(within(chooser).getByText(mcStrings['mc.account.where'])).toBeInTheDocument();
    expect(within(chooser).getByRole('button', { name: mcStrings['mc.account.connect.claude'] })).toBeInTheDocument();
  });

  it('"use your own account" opens the chooser at the account cards: Claude, OpenAI, Google', async () => {
    const { d } = await mount();
    await userEvent.click(within(d).getByRole('button', { name: strings['newbot.ownAccount'] }));
    const chooser = await screen.findByRole('dialog', { name: strings['newBot.model.pick'] });
    const cards = within(within(chooser).getByRole('radiogroup', { name: mcStrings['mc.accounts'] })).getAllByRole('radio');
    expect(cards).toHaveLength(3);
    expect(cards[0]).toHaveAccessibleName(mcStrings['mc.account.claude']);
    expect(cards[1]).toHaveAccessibleName(mcStrings['mc.account.openai']);
    expect(cards[2]).toHaveAccessibleName(mcStrings['mc.account.antigravity']);
    await waitFor(() => expect(cards[0]).toHaveFocus());
    // Once the Bot runs on an account, the line has said its piece.
    await userEvent.click(cards[0]!);
    expect(within(d).queryByRole('button', { name: strings['newbot.ownAccount'] })).toBeNull();
  });

  it('an agent that does not list bot_backend: the Claude card says it needs a newer agent, and the drawer says to update it', async () => {
    const { d, createButton } = await mount(false);
    expect(within(d).getByText(strings['model.membersOld'].replace('{{computer}}', 'Atlas'))).toBeInTheDocument();
    expect(createButton()).not.toBeDisabled();
    await userEvent.click(within(d).getByRole('button', { name: strings['newBot.model.changeName'] }));
    const chooser = await screen.findByRole('dialog', { name: strings['newBot.model.pick'] });
    const card = within(chooser).getByRole('radio', { name: mcStrings['mc.account.claude'] });
    // Never offered as a way to run the Bot: a press opens the API key, the way this agent has.
    expect(card).toHaveAccessibleDescription(`${mcStrings['mc.account.unavailable']}\n${mcStrings['mc.account.keyInstead']}`);
    await userEvent.click(card);
    expect(within(d).queryByText(strings['model.via.claude'].replace('{{computer}}', 'Atlas'))).toBeNull();
  });
});

describe('New Bot: Runs on', () => {
  it('opened on a computer, then closed (it stays mounted, keeping the computer): no bot_backend read behind it', async () => {
    await mount(true);
    expect(h.asked).toContain('c1');
    await act(async () => h.setOpen!(false));
    expect(h.asked.at(-1)).toBeUndefined();
  });

  it('Claude account chosen, then a computer whose agent is too old: back to Hoody Free, Create not held', async () => {
    const { d, createButton } = await mount(true, { computers: [atlas, borealis], capFor: { c2: false } });
    await chooseClaudeAccount(d);
    await userEvent.click(within(d).getByRole('button', { name: new RegExp(strings['picker.computer.label']) }));
    const list = await screen.findByRole('dialog', { name: strings['picker.computer.label'] });
    await userEvent.click(within(list).getByText('Borealis'));
    expect(within(d).getByText('Hoody Free')).toBeInTheDocument();
    expect(within(d).queryByText(strings['runs.model'])).toBeNull();
    expect(within(d).getByText(strings['model.membersOld'].replace('{{computer}}', 'Borealis'))).toBeInTheDocument();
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
