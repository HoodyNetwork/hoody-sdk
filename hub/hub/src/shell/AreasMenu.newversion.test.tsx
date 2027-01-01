// A computer that waits for its restart carries the yellow "!" in the menu, as long as no other sign says more.
import { createMemoryHistory, createRootRoute, createRouter, RouterProvider } from '@tanstack/react-router';
import { act, cleanup, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import type * as Core from '@core';
import type { PageManifest } from '@kit/page';
import { ShellDataProvider, type ShellComputer } from './context';
import { render } from './menu.testkit';
import { PagesProvider } from './pageLinks';
import { Sidebar } from './Sidebar';

const WAIT = ['a1', 'c1'];
vi.mock('@core', async (original) => ({
  ...(await original<typeof Core>()), useCan: () => true,
  useKnownVersion: (id: string, shows: (f: Core.VersionFact) => unknown = (f) => f) => shows({ id, at: 1, started: null, later: false, programs: { running: '20261224-101112', newest: '20261228-124500', ready: WAIT.includes(id) } }),
}));

const PAGES = [{ id: 'computers', path: '/computers', title: 'Computers', strings: { Computers: 'Computers' }, load: async () => ({ default: () => null }), status: 'ready',
  nav: { group: 'main', order: 0, icon: 'apps', label: 'Computers' } }] as unknown as PageManifest[];
const on = (id: string, name: string, state: string) => ({ id, name, state, server: { name: 'fra-7', host: 'fra-7' } }) as ShellComputer;

beforeEach(() => localStorage.clear());
afterEach(cleanup);

it('the running one that waits has the "!" and says why; a current one and a failed one keep their own sign', async () => {
  const Component = () => (
    <PagesProvider pages={PAGES}>
      <ShellDataProvider value={{ realms: [], realmId: 'all', computers: [on('a1', 'atlas', 'running'), on('b1', 'borealis', 'running'), on('c1', 'cedar', 'failed')] }}>
        <Sidebar pages={PAGES} collapsed={false} onToggleCollapsed={() => {}} onNavigate={() => {}} />
      </ShellDataProvider>
    </PagesProvider>
  );
  const router = createRouter({ routeTree: createRootRoute({ component: Component }), history: createMemoryHistory({ initialEntries: ['/computers'] }) });
  await act(async () => { render(<RouterProvider router={router} />); await router.load(); });
  const row = (name: string) => [...document.querySelectorAll<HTMLElement>('[data-column="panel"] a[data-row]')].find((x) => x.textContent?.includes(name));
  await waitFor(() => expect(row('atlas')).toBeTruthy());
  expect(row('atlas')?.querySelector('[data-state="needs"]')).not.toBeNull();
  expect(row('atlas')).toHaveTextContent('New version ready.');
  expect(row('borealis')?.querySelector('[data-state="needs"]')).toBeNull();
  expect(row('borealis')).not.toHaveTextContent('New version');
  expect(row('cedar')?.querySelector('[data-state="failed"]')).not.toBeNull();
  expect(row('cedar')).not.toHaveTextContent('New version');
});
