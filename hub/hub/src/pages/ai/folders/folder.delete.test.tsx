// A folder page's chat list deletes on the folder's computer, and its confirm names that computer: borealis here, whatever the
// top bar shows. In the app the folder page sits inside the AI layout, whose chat reads (ChatsContext) are the top bar's
// computer's (atlas); the list's Delete never takes its name from there. Real core (fixture transport), the folder page alone.
import { agent, answers, bootFixtureCore, chooseComputer, chooseNoComputer, computerHandle, fixtureWorld, queryClient, reply, type FixtureRequest } from '@core';
import { snapshot as coreNow } from '@core/ctx';
// eslint-disable-next-line no-restricted-imports -- a test harness for the page, not page code
import { QueryClientProvider } from '@tanstack/react-query';
// eslint-disable-next-line no-restricted-imports -- a test harness for the page, not page code
import { createMemoryHistory, createRootRoute, createRoute, createRouter, Outlet, RouterProvider } from '@tanstack/react-router';
import { act, cleanup, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it } from 'vitest';
import { chatRules } from '../parts/fixtures.chats';
import { ChatsContext, type AiChats } from '../parts/Pane.pure';
import menu from '../parts/ConvMenu.strings.en.json';
import FolderPage from './FolderPage';
import { folderRules, repoRules } from './fixtures';
import home from './home/home.strings.en.json';
import { folderKey } from './key';
import strings from './strings.en.json';

const atlas = fixtureWorld.computers.find((c) => c.name === 'atlas')!;
const borealis = fixtureWorld.computers.find((c) => c.name === 'borealis')!;
const PERSONAL = atlas.realm_ids[0]!;
const ACME = borealis.realm_ids[0]!;
const SHOP = '/home/ada/projects/my-app';
const TITLE = 'Fix the failing sign-up tests';
const fill = (s: string, v: Record<string, string>) => s.replace(/\{\{(\w+)\}\}/g, (_, k: string) => v[k] ?? '');
const path = `/ai/f/${folderKey(SHOP)}?${new URLSearchParams({ computer: computerHandle(borealis), realm: ACME }).toString()}`;

/** The AI layout's chat reads as the app gives them to a page under it: the top bar's computer, atlas. */
const atlasChats: AiChats = {
  at: { target: { project: { id: atlas.project_id }, container: { id: atlas.id, server_name: atlas.server_name } }, realm: PERSONAL },
  chats: { rows: [], folders: [], shown: 0, error: null, refetch: () => {} } as unknown as AiChats['chats'],
  computerName: 'atlas',
  handle: computerHandle(atlas),
};

let sent: FixtureRequest[] = [];
async function open(o: { top: 'atlas' | 'none'; layout: boolean }) {
  sent = [];
  const see = (r: FixtureRequest) => sent.push(r);
  const del = reply(agent.sessionRoutes.delete, (r) => { see(r); return answers.ok({ status: 'ok', closed: true, hard: true }); });
  bootFixtureCore({ rules: [del, ...folderRules({ onSend: see }), ...chatRules({ onSend: see }), ...repoRules({ onSend: see })] });
  // The fixture boot starts on atlas: "none" takes the choice away, or the page would still have atlas behind it.
  act(() => { if (o.top === 'atlas') chooseComputer(atlas); else chooseNoComputer(); });
  expect(coreNow().target?.container.id).toBe(o.top === 'atlas' ? atlas.id : undefined);
  const Page = () => (o.layout ? <ChatsContext.Provider value={atlasChats}><FolderPage /></ChatsContext.Provider> : <FolderPage />);
  const root = createRootRoute({ component: Outlet });
  const tab = createRoute({ getParentRoute: () => root, path: '/ai/$', component: Page });
  const router = createRouter({ routeTree: root.addChildren([tab]), history: createMemoryHistory({ initialEntries: [path] }) });
  await act(async () => {
    render(<QueryClientProvider client={queryClient}><RouterProvider router={router} /></QueryClientProvider>);
    await router.load();
  });
}
afterEach(() => {
  cleanup();
  queryClient.clear();
});

const deletes = () => sent.filter((r) => r.method === 'DELETE' && /\/sessions\/[^/]+$/.test(r.path));

describe("a folder page's chat Delete", () => {
  for (const [what, o] of [
    ['atlas on the top bar, the page inside the AI layout (its chat reads are atlas\'s)', { top: 'atlas', layout: true }],
    ['no computer chosen on the top bar', { top: 'none', layout: false }],
  ] as const) {
    it(`${what}: the confirm names borealis, and the DELETE goes to borealis`, async () => {
      await open(o);
      await screen.findByRole('tablist', { name: strings['folder.tabs'] });
      const row = (await screen.findByText(TITLE)).closest('li') as HTMLElement;
      await userEvent.click(within(row).getByRole('button', { name: fill(home['row.actions'], { name: TITLE }) }));
      await userEvent.click(await screen.findByRole('menuitem', { name: /Delete/ }));
      const d = await screen.findByRole('alertdialog');
      expect(d.textContent).toContain(fill(menu['delete.bodyOn'], { computer: 'borealis' }));
      expect(d.textContent).not.toContain(fill(menu['delete.bodyOn'], { computer: 'atlas' }));
      await userEvent.click(within(d).getByRole('button', { name: menu['delete.go'] }));
      await waitFor(() => expect(deletes()).toHaveLength(1));
      expect(deletes()[0]!.target?.container.id).toBe(borealis.id);
      expect(deletes()[0]!.path).toContain('/sessions/s-today');
      expect(sent.filter((r) => r.target?.container.id === atlas.id)).toEqual([]);
    });
  }
});
