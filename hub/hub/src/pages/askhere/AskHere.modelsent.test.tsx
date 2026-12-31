// "Ask an agent about this": the model picked in the box and the level picked beside it are what the question hands to the panel's next
// conversation (the dock's kept start), also when the box is drawn anew before it is sent. From there to the create body:
// src/ask/start.pick.test.tsx.
import { answers, bootFixtureCore, chooseComputer, fixtureWorld, plan, providers, queryClient, reply } from '@core';
import { interpolate, setAskForFixtures, useAskDock } from '@kit';
// eslint-disable-next-line no-restricted-imports -- the shell's data provider, a test harness for the computer name, not page code
import { ShellDataProvider } from '@shell/context';
// eslint-disable-next-line no-restricted-imports -- a router harness for the window's links, not page code
import { createMemoryHistory, createRootRoute, createRouter, RouterProvider } from '@tanstack/react-router';
// eslint-disable-next-line no-restricted-imports -- a test harness for the view, not page code
import { QueryClientProvider } from '@tanstack/react-query';
import { act, cleanup, render, renderHook, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import '@app/fixtures';
import { newChatRules } from '../ai/new/fixtures';
import { resetKept } from './kept';
import { AskHere } from './links';
import strings from './strings.en.json';

// Billing's own reads have no answer in this world, and no part in the model.
vi.mock('../billing/bar', () => ({ useBarMoney: () => ({}) }));

const atlas = fixtureWorld.computers[0]!;
const REALM = fixtureWorld.realms[0]!.id;
const LABEL = interpolate(strings.box, { name: 'web' });
const GPT = 'openai/gpt-5';
const SOON = { timeout: 8000 };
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
// Read outside act(): a hook rendered inside act() has not rendered yet.
const dock = () => renderHook(() => useAskDock()).result.current;

async function draw() {
  const router = createRouter({
    routeTree: createRootRoute({ component: () => <AskHere about={{ kind: 'program', kindShown: 'Program', name: 'web', id: 'p-1' }} computer={{ ...atlas, name: 'atlas' }} source="atlas" examples={[]} /> }),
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
}
const chip = () => document.querySelector<HTMLElement>('[data-model-box] [data-pick-field]')!;
async function pickGpt5High() {
  await waitFor(() => expect(chip()).not.toBeNull(), SOON);
  await userEvent.click(chip());
  await userEvent.click(await screen.findByRole('option', { name: /^GPT-5/ }, SOON));
  await waitFor(() => expect(chip()).toHaveTextContent('GPT-5'), SOON);
  await userEvent.click(await screen.findByRole('button', { name: 'How hard it thinks: Default' }, SOON));
  await userEvent.click(await screen.findByRole('menuitemradio', { name: /^High/ }, SOON));
  await screen.findByRole('button', { name: 'How hard it thinks: High' }, SOON);
}
async function ask() {
  await userEvent.type(await screen.findByRole('textbox', { name: LABEL }, SOON), 'Why is it slow?{Enter}');
  await waitFor(() => expect(dock().draft).toMatchObject({ start: true, computer: atlas.id, model: GPT, level: 'high' }), SOON);
}

beforeEach(async () => {
  setAskForFixtures(true);
  bootFixtureCore({ rules: rules() });
  act(() => chooseComputer(atlas));
  await draw();
});
afterEach(() => {
  const d = dock();
  act(() => { d.close(); d.takeDraft(); });
  cleanup();
  resetKept();
  plan.endPlanJobs();
  queryClient.clear();
  setAskForFixtures(false);
});

it('the question goes to the picked model at the picked level', async () => {
  await pickGpt5High();
  await ask();
}, 30_000);

it('drawn anew, with the list read again, between the pick and Send: still the picked model and level', async () => {
  await pickGpt5High();
  cleanup();
  queryClient.clear();
  await draw();
  await waitFor(() => expect(chip()).toHaveTextContent('GPT-5'), SOON);
  await ask();
}, 30_000);
