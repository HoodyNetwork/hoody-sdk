// The side panel, a new conversation: the model picked in the message box and the level picked beside it are the ones in the create body
// the engine hands to the agent. The panel, its list, its kept pick and its engine are the real ones; the agent is the scripted one.
import { createMemoryHistory, createRootRoute, createRouter, RouterProvider } from '@tanstack/react-router';
import { act, cleanup, configure, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { answers, bootFixtureCore, chooseComputer, CoreQueryProvider, fixtureWorld, plan, providers, queryClient, reply } from '@core';
import { resetApproversForTests } from '@kit/agent/approver-live';
import { resetAskForTests } from '@kit/ask';
import type { PageManifest } from '@kit/page';
import { ShellDataProvider, type ShellData } from '../shell/context';
import { PagesProvider } from '../shell/pageLinks';
import { AskPanel } from './AskPanel';
import { purgeDrafts } from './drafts';
import { FakeAgent } from './fake';
import { resetPageForTests } from './journal/pageReset';
import { forgetLastForTests } from '@kit/pickers/lastModel';
import { setPanelView } from './panelView';
import { allEngines, resetRegistryForTests } from './registry';

configure({ asyncUtilTimeout: 8000 });

const atlas = fixtureWorld.computers[0]!;
const GPT = 'openai/gpt-5';
const shell: ShellData = { realms: [], realmId: fixtureWorld.realms[0]!.id, computers: [{ id: atlas.id, name: 'atlas', running: true }] as ShellData['computers'] };
const ai = { id: 'ai', path: '/ai', title: 'ai', nav: { section: 'main', order: 1 } } as unknown as PageManifest;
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
  reply(plan.planRoutes.acp, answers.ok({ status: 'ok', report: { agents: [] } })),
];

beforeEach(() => { localStorage.clear(); resetApproversForTests(); resetAskForTests(); act(() => { setPanelView({ k: 'new' }); }); });
afterEach(() => {
  cleanup();
  forgetLastForTests();
  purgeDrafts(null);
  resetRegistryForTests();
  resetApproversForTests();
  resetPageForTests();
  queryClient.clear();
  vi.restoreAllMocks();
});

it('a new conversation is made on the picked model at the picked level', async () => {
  const create = vi.spyOn(FakeAgent.prototype, 'create');
  bootFixtureCore({ rules: rules() });
  act(() => { chooseComputer(atlas); });
  const Page = () => <PagesProvider pages={[ai]}><ShellDataProvider value={shell}><CoreQueryProvider><AskPanel /></CoreQueryProvider></ShellDataProvider></PagesProvider>;
  const router = createRouter({ routeTree: createRootRoute({ component: Page }), history: createMemoryHistory({ initialEntries: ['/ai'] }) });
  await act(async () => { render(<RouterProvider router={router} />); await router.load(); });

  const chip = () => document.querySelector<HTMLElement>('[data-model-box] [data-pick-field]')!;
  await waitFor(() => expect(chip()).not.toBeNull());
  await userEvent.click(chip());
  await userEvent.click(await screen.findByRole('option', { name: /^GPT-5/ }));
  await waitFor(() => expect(chip()).toHaveTextContent('GPT-5'));
  await userEvent.click(await screen.findByRole('button', { name: 'How hard it thinks: Default' }));
  await userEvent.click(await screen.findByRole('menuitemradio', { name: /^High/ }));
  await screen.findByRole('button', { name: 'How hard it thinks: High' });
  await waitFor(() => expect(allEngines().find((e) => e.slot.computer === atlas.id)?.getSnapshot().phase).toBe('ready'));
  await userEvent.type(await screen.findByRole('textbox'), 'What is new?{Enter}');
  await waitFor(() => expect(create).toHaveBeenCalledTimes(1));
  expect(create.mock.calls[0]![0]).toMatchObject({ model: GPT, effort: 'high' });
}, 30_000);
