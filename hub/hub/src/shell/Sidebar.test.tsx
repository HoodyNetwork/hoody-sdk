// The phone drawer's account item opens Account settings inside the Hub when that page is served,
// and is absent when it is hidden (never a link that lands on Not Found or on another Hub).
import { createMemoryHistory, createRootRoute, createRouter, RouterProvider } from '@tanstack/react-router';
import { act, cleanup, screen, within } from '@testing-library/react';
import { render } from './oneColumn.testkit';
import { afterEach, describe, expect, it } from 'vitest';
import type { PageManifest } from '@kit/page';
import { ShellDataProvider } from './context';
import { PagesProvider } from './pageLinks';
import { Sidebar } from './oneColumn.testkit';

const pg = (id: string, order = 0) => ({
  id, path: `/${id}`, title: id, strings: { [id]: id === 'account' ? 'Account' : id }, status: 'ready', nav: { group: 'main', order },
}) as unknown as PageManifest;

afterEach(cleanup);

async function sidebar(pages: PageManifest[], drawer = true, collapsed = false) {
  const Component = () => (
    <PagesProvider pages={pages}>
      <ShellDataProvider value={{ realms: [], realmId: 'all', computers: [], account: { name: 'Ada' } }}>
        <Sidebar pages={pages} collapsed={collapsed} onToggleCollapsed={() => {}} onNavigate={() => {}} drawer={drawer} />
      </ShellDataProvider>
    </PagesProvider>
  );
  const router = createRouter({ routeTree: createRootRoute({ component: Component }), history: createMemoryHistory({ initialEntries: ['/home'] }) });
  await act(async () => {
    render(<RouterProvider router={router} />);
    await router.load();
  });
  return screen.queryByRole('link', { name: 'Account' });
}

describe('Sidebar drawer account item', () => {
  it('links inside the Hub when the account page is served', async () => {
    expect(await sidebar([pg('home'), pg('account')])).toHaveAttribute('href', '/account');
  });
  it('is absent when the account page is hidden', async () => {
    expect(await sidebar([pg('home')])).toBeNull();
  });
});

const groups = [
  ['home', 'computers', 'files', 'bots', 'mail', 'domains', 'board', 'vault'],
  ['programs', 'schedules', 'scripts', 'logs', 'tunnels', 'notes', 'ai', 'vms'],
  ['billing', 'referrals', 'keys', 'api', 'notifications', 'account'],
  ['market', 'guide', 'support'],
];
const pages = groups.flat().map((id) => pg(id, id === 'domains' ? 37 : 90)).reverse();

describe('Sidebar destinations', () => {
  for (const layout of ['expanded', 'rail', 'drawer']) {
    it(`${layout} keeps every group in order and leaves only phone tabs out of More`, async () => {
      const drawer = layout === 'drawer';
      await sidebar(pages, drawer, layout === 'rail');
      const links = screen.getAllByRole('group').map((group) =>
        within(group).getAllByRole('link').map((a) => a.getAttribute('href')?.slice(1)),
      );
      expect(links).toEqual(groups.map((ids) => ids.filter((id) => !drawer || !['home', 'ai', 'computers', 'bots'].includes(id)).map((id) => id === 'market' ? 'billing?view=plans' : id)));
    });
  }
});
