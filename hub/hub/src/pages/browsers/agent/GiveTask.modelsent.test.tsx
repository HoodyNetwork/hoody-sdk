// "Ask an agent" about a browser: the model picked in the message box and the level picked beside it are the ones in the create body
// (POST /sessions). The window and the list are the real ones; the starter only records what it is handed.
import { answers, bootFixtureCore, chooseComputer, fixtureWorld, plan, providers, queryClient, reply } from '@core';
import { provideActiveConversations, type StartOpts, type StartState, type Starter } from '@kit';
// eslint-disable-next-line no-restricted-imports -- the shell's data provider, a test harness for the computer name, not page code
import { ShellDataProvider } from '@shell/context';
// eslint-disable-next-line no-restricted-imports -- a router harness for the window's links, not page code
import { createMemoryHistory, createRootRoute, createRouter, RouterProvider } from '@tanstack/react-router';
// eslint-disable-next-line no-restricted-imports -- a test harness for the view, not page code
import { QueryClientProvider } from '@tanstack/react-query';
import { act, cleanup, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, expect, it } from 'vitest';
// The provider's own create body (through @ask/io, the pages' one way into src/ask), to prove what this start sends.
import { createBody } from '@ask/io';
import { newChatRules } from '../../ai/new/fixtures';
import { selection, type Item, type Machine } from '../logic';
import { GiveTask } from './GiveTask';
import strings from './strings.en.json';

const atlas = fixtureWorld.computers[0]!;
const REALM = fixtureWorld.realms[0]!.id;
const GPT = 'openai/gpt-5';
const SOON = { timeout: 8000 };
const machine: Machine = { id: atlas.id, name: 'atlas', project_id: atlas.project_id, server_name: atlas.server_name ?? '', status: 'running' };
const browser: Item = {
  computer: machine, index: 1, id: selection({ computer: machine, index: 1 }), host: { ...atlas } as unknown as Item['host'], country: null, entry: undefined,
  available: true, tone: 'on', rank: 0, state: '', site: '', time: '', board: undefined,
};
const ready = { state: 'ready', via: 'stored_key', methods: ['api_key'], alternatives: {}, output_cap: true, shares_with: [] };
const rules = () => [
  reply(providers.providerRoutes.providers, answers.ok({ providers: [
    { id: 'hoody-ai', prefix: 'hoody-ai/', display_name: 'Hoody AI', model_count: 1, status: ready },
    { id: 'openai', prefix: 'openai/', display_name: 'OpenAI', model_count: 2, status: ready },
  ] })),
  reply(providers.providerRoutes.models, answers.ok({ models: [
    { spec: providers.FREE, display_name: 'Hoody Free' },
    { spec: 'openai/gpt-4o', display_name: 'GPT-4o', efforts: ['low', 'high'] },
    { spec: GPT, display_name: 'GPT-5', efforts: ['low', 'medium', 'high'] },
  ] })),
  ...newChatRules({}),
];

function recordStarts(): StartOpts[] {
  const starts: StartOpts[] = [];
  const state: StartState = { door: { ok: true }, phase: { k: 'none' } };
  const starter: Starter = {
    state: () => state, subscribe: () => () => undefined, start: (_text, opts) => { starts.push(opts); return true; },
    check: () => undefined, settle: () => false, release: () => undefined,
  };
  provideActiveConversations({ open: () => null, starter: () => starter });
  return starts;
}

afterEach(() => { cleanup(); plan.endPlanJobs(); provideActiveConversations(null); queryClient.clear(); localStorage.clear(); });

it('the agent starts on the picked model at the picked level', async () => {
  bootFixtureCore({ rules: rules() });
  act(() => chooseComputer(atlas));
  const starts = recordStarts();
  const router = createRouter({
    routeTree: createRootRoute({ component: () => <GiveTask rows={[browser]} close={() => undefined} /> }),
    history: createMemoryHistory({ initialEntries: ['/'] }),
  });
  await act(async () => {
    render(
      <ShellDataProvider value={{ realms: [], realmId: REALM, computers: [{ id: atlas.id, name: 'atlas', running: true }] } as never}>
        <QueryClientProvider client={queryClient}><RouterProvider router={router} /></QueryClientProvider>
      </ShellDataProvider>,
    );
    await router.load();
  });
  const chip = () => document.querySelector<HTMLElement>('[data-model-box] [data-pick-field]')!;
  await waitFor(() => expect(chip()).not.toBeNull(), SOON);
  await userEvent.click(chip());
  await userEvent.click(await screen.findByRole('option', { name: /^GPT-5/ }, SOON));
  await waitFor(() => expect(chip()).toHaveTextContent('GPT-5'), SOON);
  await userEvent.click(await screen.findByRole('button', { name: 'How hard it thinks: Default' }, SOON));
  await userEvent.click(await screen.findByRole('menuitemradio', { name: /^High/ }, SOON));
  await screen.findByRole('button', { name: 'How hard it thinks: High' }, SOON);
  await userEvent.type(screen.getByRole('textbox', { name: strings.box }), 'Look for dead links{Enter}');
  await waitFor(() => expect(starts).toHaveLength(1), SOON);
  expect(createBody(REALM, atlas.id, { ...starts[0]!, helperGates: true })).toMatchObject({ computer: atlas.id, model: GPT, effort: 'high' });
}, 30_000);
