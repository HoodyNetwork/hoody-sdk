// Free, Plus and Pro servers share machines: two servers of one account can stand on one host and then have the same exact name.
// The menu shows them as two, each with its own computers, and what a head opens is about that very server.
import { createMemoryHistory, createRootRoute, createRouter, RouterProvider } from '@tanstack/react-router';
import { act, cleanup, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import type * as Core from '@core';
import type { PageManifest } from '@kit/page';
import { ShellDataProvider, type ShellComputer } from './context';
import { render } from './menu.testkit';
import { PagesProvider } from './pageLinks';
import { Sidebar } from './Sidebar';

vi.mock('@core', async (original) => ({ ...(await original<typeof Core>()), useCan: () => true }));

const LYNX = '5e0000000000000000000007', FALCON = '5e00000000000000000000fa';
const PAGES = [{ id: 'computers', path: '/computers', title: 'Computers', strings: { Computers: 'Computers' }, load: async () => ({ default: () => null }), status: 'ready',
  nav: { group: 'main', order: 0, icon: 'apps', label: 'Computers' } }] as unknown as PageManifest[];
const on = (id: string, name: string, server: string, sid: string | undefined, host = 'fra-7') =>
  ({ id, name, state: 'running', server: { ...(sid ? { id: sid } : {}), name: server, host }, ...(sid ? { serverFacts: { id: sid, kind: 'free' } } : {}) }) as ShellComputer;

async function open(computers: ShellComputer[]) {
  const Component = () => (
    <PagesProvider pages={PAGES}>
      <ShellDataProvider value={{ realms: [], realmId: 'all', computers }}>
        <Sidebar pages={PAGES} collapsed={false} onToggleCollapsed={() => {}} onNavigate={() => {}} />
      </ShellDataProvider>
    </PagesProvider>
  );
  const router = createRouter({ routeTree: createRootRoute({ component: Component }), history: createMemoryHistory({ initialEntries: ['/computers'] }) });
  await act(async () => { render(<RouterProvider router={router} />); await router.load(); });
  await waitFor(() => expect(document.querySelector('[data-column="panel"] a[data-row]')).toBeTruthy());
  return router;
}
const panel = () => document.querySelector('[data-column="panel"]') as HTMLElement;
const groups = () => [...panel().querySelectorAll<HTMLElement>('section[data-headed]')].map((g) => ({
  name: g.getAttribute('aria-label'),
  head: g.querySelector('[data-head] a')?.getAttribute('href')?.replace(/^.*#/, ''),
  computers: [...g.querySelectorAll('ul a[data-row]')].map((x) => ['atlas', 'borealis', 'cedar'].find((n) => x.textContent?.includes(n))).filter(Boolean),
}));

beforeEach(() => localStorage.clear());
afterEach(cleanup);

it('two servers on one host are two groups, with their own names, computers and pages', async () => {
  await open([on('a1', 'atlas', 'Bright Lynx', LYNX), on('b1', 'borealis', 'Calm Falcon', FALCON), on('c1', 'cedar', 'Bright Lynx', LYNX)]);
  expect(groups()).toEqual([
    { name: 'Bright Lynx', head: `/computers/servers?server=${LYNX}`, computers: ['atlas', 'cedar'] },
    { name: 'Calm Falcon', head: `/computers/servers?server=${FALCON}`, computers: ['borealis'] },
  ]);
});

it('the "+" of each starts a new computer on that server', async () => {
  const router = await open([on('a1', 'atlas', 'Bright Lynx', LYNX), on('b1', 'borealis', 'Calm Falcon', FALCON)]);
  const falcon = within(panel()).getByRole('region', { name: 'Calm Falcon' });
  await userEvent.setup().click(within(falcon).getByRole('button', { name: 'New computer' }));
  await waitFor(() => expect(router.state.location.href).toContain(`server=${FALCON}`));
  expect(router.state.location.href).toContain('get=1');
});

it('where a server has no id, its host says which one it is', async () => {
  await open([on('a1', 'atlas', 'fra-7', undefined), on('c1', 'cedar', 'fra-7', undefined), on('b1', 'borealis', 'n12', undefined, 'n12')]);
  expect(groups()).toEqual([
    { name: 'fra-7', head: '/computers/servers?server=fra-7', computers: ['atlas', 'cedar'] },
    { name: 'n12', head: '/computers/servers?server=n12', computers: ['borealis'] },
  ]);
});
