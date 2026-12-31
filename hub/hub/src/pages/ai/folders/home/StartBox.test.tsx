// The message box of a folder on real core (fixture transport): what it shows and stores is New chat's own, on the folder's computer (borealis),
// not on the top bar's (atlas). Before anything was picked the realm's default decides the model, and a pick of the approvals keeps it.
// drawn: the box shows what is stored after a real press in its menus, on real core.
import { accountPref, bootFixtureCore, chooseComputer, fixtureWorld, queryClient, type FixtureRequest } from '@core';
// eslint-disable-next-line no-restricted-imports -- a test harness for the view, not page code
import { QueryClientProvider } from '@tanstack/react-query';
// eslint-disable-next-line no-restricted-imports -- a router harness, not page code
import { createMemoryHistory, createRootRoute, createRouter, RouterProvider } from '@tanstack/react-router';
import { act, cleanup, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it } from 'vitest';
import '@app/fixtures';
import { choseModel, forgetLastForTests, lastModel } from '@kit/pickers/lastModel';
import { newChatRules } from '../../new/fixtures';
import { takeSent } from '../../new/goOn';
import { parseRemembered, PREF_KEY } from '../../new/logic';
import newStrings from '../../new/NewChat.strings.en.json';
import type { AccountComputer } from '../folder';
import { StartBox } from './StartBox';

const atlas = fixtureWorld.computers.find((c) => c.name === 'atlas')!;
const borealis = fixtureWorld.computers.find((c) => c.name === 'borealis')!;
const ACME = borealis.realm_ids[0]!;
const target = { project: { id: borealis.project_id }, container: { id: borealis.id, server_name: borealis.server_name } };
const computer: AccountComputer = { id: borealis.id, name: 'borealis', target };

async function open(o: Parameters<typeof newChatRules>[0] = {}) {
  const sent: FixtureRequest[] = [];
  bootFixtureCore({ rules: newChatRules({ ...o, onSend: (r) => sent.push(r) }) });
  act(() => chooseComputer(atlas));
  const Box = () => <StartBox at={{ target, realm: ACME, cwd: '/srv/relay' }} computer={computer} />;
  const router = createRouter({ routeTree: createRootRoute({ component: Box }), history: createMemoryHistory({ initialEntries: ['/'] }) });
  await act(async () => {
    render(<QueryClientProvider client={queryClient}><RouterProvider router={router} /></QueryClientProvider>);
    await router.load();
  });
  return { sent, router };
}
const kept = () => accountPref(PREF_KEY, parseRemembered).get();
const approvals = () => screen.findByRole('button', { name: /^Approvals/ });
async function askEveryTime() {
  await userEvent.click(await approvals());
  await userEvent.click(await screen.findByRole('menuitemradio', { name: new RegExp(newStrings['approvals.strict']) }));
}
afterEach(() => {
  cleanup();
  forgetLastForTests();
  queryClient.clear();
});

describe("a folder's message box", () => {
  it("reads the default of the folder's computer, never the top bar's", async () => {
    const { sent } = await open({ claude: {}, acpDefault: 'claude' });
    await waitFor(() => expect(sent.some((r) => r.path.endsWith('/acp/default'))).toBe(true));
    for (const r of sent.filter((x) => x.path.includes('/acp/'))) expect(r.target?.container.id).toBe(borealis.id);
  });
  it('a first pick of the approvals keeps the plan that is the default of the realm', async () => {
    const { sent } = await open({ claude: {}, acpDefault: 'claude' });
    await waitFor(() => expect(sent.some((r) => r.path.endsWith('/acp/default'))).toBe(true));
    await askEveryTime();
    await waitFor(() => expect(kept()).toMatchObject({ approvals: 'strict', runsWith: 'claude' }));
  });
  it("without such a default it stays with Hoody's models", async () => {
    await open({ claude: {}, acpDefault: '' });
    await askEveryTime();
    await waitFor(() => expect(kept()).toMatchObject({ approvals: 'strict', runsWith: 'hoody' }));
  });
  it('starts on the model chosen last anywhere in the Hub', async () => {
    await open({ claude: {}, acpDefault: 'claude' });
    act(() => choseModel('openai/gpt-6', '', 'GPT-6'));
    expect(await screen.findByRole('button', { name: /GPT-6|gpt-6/ })).toBeTruthy();
    await askEveryTime();
    await waitFor(() => expect(kept()).toMatchObject({ approvals: 'strict' }));
    expect(lastModel()).toMatchObject({ spec: 'openai/gpt-6' });
  });
  it('Enter hands the message to New chat for this computer and this folder', async () => {
    const { router } = await open();
    const box = await screen.findByRole('textbox');
    await userEvent.type(box, 'List the open ports{Enter}');
    await waitFor(() => expect(router.state.location.pathname).toBe('/ai/new'));
    expect(router.state.location.search).toMatchObject({ folder: '/srv/relay' });
    expect(takeSent({ cid: borealis.id, realm: ACME, folder: '/srv/relay' }, 'List the open ports')).toBe(true);
  });
});
