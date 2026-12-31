// Vitest: the foot of the Computers menu: the entry is always there, the heading only with a kept server, and Forget can be undone.
// drawn: rows, their "..." and the notices with Undo are only there on screen.
import { createMemoryHistory, createRootRoute, createRouter, RouterProvider } from '@tanstack/react-router';
import { act, cleanup, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, expect, it } from 'vitest';
import { answers, bootFixtureCore, buyerFixtures, keepSshServer, reply, useSshServers, vaultKeyPutRoute, type KeptSsh } from '@core';
import { Toaster } from '@kit';
import type { PageManifest } from '@kit/page';
import { resetSshServersForTests } from '@core/sshServers';
import { sshWindow } from '@kit/quick/ssh';
import { ShellDataProvider, type ShellComputer } from './context';
import { render } from './menu.testkit';
import { PagesProvider } from './pageLinks';
import { Sidebar } from './Sidebar';
import strings from './SshServers.strings.en.json';

const entry = (id: string, title: string) => ({ id, path: `/${id}`, title, strings: { [title]: title }, load: async () => ({ default: () => null }), status: 'ready', nav: { group: 'main', order: 0, icon: 'apps', label: title } });
const COMPUTERS = [{ id: 'a1', name: 'atlas', state: 'running' }] as ShellComputer[];
const KEPT: KeptSsh = { id: 'k1', name: 'Backup server', host: 'db.example.com', user: 'ops', port: 22, computer: 'a1' };
let store: ReturnType<typeof useSshServers>;
function Store() { store = useSshServers(); return null; }

async function menu(ids: readonly string[], computers = COMPUTERS) {
  const pages = ids.map((id) => entry(id, id === 'computers' ? 'Computers' : 'Board')) as unknown as PageManifest[];
  const Component = () => (
    <PagesProvider pages={pages}>
      <ShellDataProvider value={{ realms: [], realmId: 'all', computers }}>
        <Store />
        <Sidebar pages={pages} collapsed={false} onToggleCollapsed={() => {}} onNavigate={() => {}} />
        <Toaster />
      </ShellDataProvider>
    </PagesProvider>
  );
  const router = createRouter({ routeTree: createRootRoute({ component: Component }), history: createMemoryHistory({ initialEntries: ['/computers'] }) });
  await act(async () => { render(<RouterProvider router={router} />); await router.load(); });
}

beforeEach(() => { localStorage.clear(); sessionStorage.clear(); resetSshServersForTests(); bootFixtureCore({ rules: [] }); });
afterEach(() => { act(() => { sshWindow.close(); }); cleanup(); });

it('the entry stands there with none kept, without a heading, and asks for the window', async () => {
  await menu(['computers', 'board']);
  const row = await screen.findByRole('button', { name: strings.new });
  expect(screen.queryByText(strings.title)).toBeNull();
  await userEvent.click(row);
  expect(sshWindow.asked()).toMatchObject({ how: 'new' });
});

it('a Hub without the Board, where the terminal would open, does not offer it', async () => {
  await menu(['computers']);
  expect(screen.queryByRole('button', { name: strings.new })).toBeNull();
});

it('an account with no server is offered no new one, and keeps those it has', async () => {
  bootFixtureCore({ rules: buyerFixtures('buyer') });
  await menu(['computers', 'board'], []);
  await waitFor(() => expect(screen.queryByRole('button', { name: strings.new })).toBeNull());
  expect(screen.queryByText(strings.title)).toBeNull();
  await act(async () => { await keepSshServer(KEPT); });
  expect(await screen.findByRole('button', { name: /^Backup server/ })).toBeInTheDocument();
  expect(screen.queryByRole('button', { name: strings.new })).toBeNull();
});

it('a kept one says its computer, opens at a press, and Forget can be undone', async () => {
  await menu(['computers', 'board']);
  await screen.findByRole('button', { name: strings.new });
  await act(async () => { await keepSshServer(KEPT); });
  const row = await screen.findByRole('button', { name: /^Backup server.*through atlas/ });
  expect(screen.getByText(strings.title)).toBeInTheDocument();
  await userEvent.click(row);
  expect(sshWindow.asked()).toMatchObject({ how: 'open', kept: KEPT });
  const dots = screen.getAllByRole('button', { name: /Backup server/ }).find((x) => x !== row)!;
  await userEvent.click(dots);
  await userEvent.click(await screen.findByRole('menuitem', { name: strings.forget }));
  await waitFor(() => expect(store.list).toEqual([]));
  await userEvent.click(await screen.findByRole('button', { name: strings.undo }));
  await waitFor(() => expect(store.list).toEqual([KEPT]));
});

it('an Undo that does not come through says it is still out of the menu, and can be pressed again', async () => {
  let lost = false;
  bootFixtureCore({ rules: [reply(vaultKeyPutRoute, answers.refused(400, 'BAD_REQUEST'), { when: () => lost })] });
  await menu(['computers', 'board']);
  await screen.findByRole('button', { name: strings.new });
  await act(async () => { await keepSshServer(KEPT); });
  const dots = (await screen.findAllByRole('button', { name: /Backup server/ })).at(-1)!;
  await userEvent.click(dots);
  await userEvent.click(await screen.findByRole('menuitem', { name: strings.forget }));
  await waitFor(() => expect(store.list).toEqual([]));
  lost = true;
  await userEvent.click(await screen.findByRole('button', { name: strings.undo }));
  expect(await screen.findByText(strings['failed.body'])).toBeInTheDocument();
  expect(store.list).toEqual([]);
  lost = false;
  await userEvent.click(await screen.findByRole('button', { name: strings.undo }));
  await waitFor(() => expect(store.list).toEqual([KEPT]));
});
