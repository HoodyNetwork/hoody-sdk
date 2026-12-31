// New chat while the computer's agent lost its platform login (GET /sessions answers 503 restriction_unknown): the same
// sign-in line as the chat list's stands above the message box, and the box keeps what is typed. Real core on the fixture
// transport, through the tab's routes; replaced in '@core': the sign-in and the agent's status read.
import { bootFixtureCore, chooseComputer, computerHandle, fixtureWorld, queryClient } from '@core';
import type * as Core from '@core';
import type { ShellData } from '@kit';
// eslint-disable-next-line no-restricted-imports -- the shell's data provider, a test harness for the computer name, not page code
import { ShellDataProvider } from '@shell/context';
import signIn from '@app/agentSignIn.strings.en.json';
import '@app/fixtures';
// eslint-disable-next-line no-restricted-imports -- a router harness for the tab's routes, not page code
import { createMemoryHistory, createRootRoute, createRoute, createRouter, Outlet, RouterProvider, useRouterState } from '@tanstack/react-router';
// eslint-disable-next-line no-restricted-imports -- a test harness for the view, not page code
import { QueryClientProvider } from '@tanstack/react-query';
import { act, cleanup, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, expect, it, vi } from 'vitest';
import { ChatsMenu } from '../menu';
import AiTab from '../tab';
import { chatRules, type ChatRuleOpts } from '../parts/fixtures.chats';
import { folderRules, repoRules } from '../folders/fixtures';
import { folderKey } from '../folders/key';
import folder from '../folders/strings.en.json';
import pane from '../parts/Pane.strings.en.json';
import strings from './NewChat.strings.en.json';

const w = vi.hoisted(() => ({ status: 'login' as 'login' | 'ready' }));
vi.mock('@core', async (orig) => {
  const real = await orig<typeof Core>();
  return { ...real, signInAgent: async () => ({ kind: 'signedIn' }), checkAgentLogin: async () => w.status };
});

const atlas = fixtureWorld.computers[0]!;
const shell: ShellData = { realms: [], realmId: fixtureWorld.realms[0]!.id, computers: [{ id: atlas.id, name: 'atlas', running: true }] as ShellData['computers'] };
const NEED = signIn['signin.need.own'].replace('{{computer}}', 'atlas');
const box = () => within(document.getElementById('hub-main')!).getByPlaceholderText(strings.placeholder);

const FLAGS = { has: () => false, toggle: () => {} };
/** The page with the left menu beside it, as on a wide window. */
function Wide() {
  const path = useRouterState({ select: (r) => r.location.pathname });
  return <><nav><ChatsMenu query="" path={path} search={{}} go={() => {}} follow={() => {}} flags={FLAGS} touch={false} bots={[]} show="agents" /></nav><Outlet /></>;
}

/** `folder`: a folder's page on one of its tabs instead of New chat. */
async function open(width: number, o: ChatRuleOpts, folder?: string) {
  Object.defineProperty(HTMLElement.prototype, 'clientWidth', { configurable: true, get: () => width });
  bootFixtureCore({ rules: folder ? [...folderRules(), ...chatRules(o), ...repoRules()] : chatRules(o) });
  act(() => chooseComputer(atlas));
  const root = createRootRoute({ component: width >= 1000 ? Wide : Outlet });
  const tab = createRoute({ getParentRoute: () => root, path: '/ai/$', component: AiTab });
  const router = createRouter({ routeTree: root.addChildren([tab]), history: createMemoryHistory({ initialEntries: [folder ?? '/ai/new'] }) });
  await act(async () => {
    render(
      <ShellDataProvider value={shell}>
        <main id="hub-main"><QueryClientProvider client={queryClient}><RouterProvider router={router} /></QueryClientProvider></main>
      </ShellDataProvider>,
    );
    await router.load();
  });
  if (!folder) await screen.findByRole('heading', { name: strings.title });
}

afterEach(() => {
  cleanup();
  queryClient.clear();
  w.status = 'login';
  delete (HTMLElement.prototype as { clientWidth?: number }).clientWidth;
});

// Wide: the list beside it says it in one line, without a button. Narrow: there is no list beside it.
it.each([[1300, 1], [390, 0]])('a signed-out agent: one sign-in line, above the message box (%d px)', async (width, quiet) => {
  await open(width, { signedOut: { on: true } });
  const line = await screen.findByText(NEED);
  await waitFor(() => expect(screen.queryAllByText(pane['list.agentOut'])).toHaveLength(quiet));
  expect(screen.getAllByRole('button', { name: signIn['signin.press'] })).toHaveLength(1);
  expect(line.compareDocumentPosition(box()) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  // The message can be written meanwhile, and stays.
  await userEvent.type(box(), 'hello');
  expect(box()).toHaveValue('hello');
});

it("a folder's page on its tab Repository, which offers no sign-in: the list beside it does", async () => {
  await open(1300, { signedOut: { on: true } }, `/ai/f/${folderKey('/home/ada/projects/shop')}?computer=${computerHandle(atlas)}&realm=${atlas.realm_ids[0]!}&tab=repository`);
  await screen.findByRole('tab', { name: folder['folder.tab.repository'] });
  expect(await screen.findByRole('button', { name: signIn['signin.press'] })).toBeInTheDocument();
});

it('an older agent that does not say why: the line and the list beside it both say that nobody knows, and Check again stands by the sign-in', async () => {
  await open(1300, { signedOut: { on: true, cause: null } });
  await screen.findByText(signIn['signin.need.unsure'].replace('{{computer}}', 'atlas'));
  await waitFor(() => expect(screen.getAllByText(pane['list.agentUnsure'])).toHaveLength(1));
  expect(screen.queryByText(NEED)).toBeNull();
  expect(screen.queryByText(pane['list.agentOut'])).toBeNull();
  expect(screen.getAllByRole('button', { name: signIn['signin.press'] })).toHaveLength(1);
  expect(screen.getAllByRole('button', { name: signIn['signin.check'] })).toHaveLength(1);
});

it('a signed-in agent: no sign-in line', async () => {
  await open(390, {});
  await waitFor(() => expect(box()).toBeInTheDocument());
  await waitFor(() => expect(queryClient.isFetching()).toBe(0));
  expect(screen.queryByText(NEED)).toBeNull();
});

it('once the agent is signed in the line goes and the typed message is still there', async () => {
  const signedOut = { on: true };
  await open(390, { signedOut });
  await screen.findByText(NEED);
  await userEvent.type(box(), 'hello');
  signedOut.on = false;
  w.status = 'ready';
  await userEvent.click(screen.getByRole('button', { name: signIn['signin.press'] }));
  await waitFor(() => expect(screen.queryByText(NEED)).toBeNull());
  expect(box()).toHaveValue('hello');
});
