// The person's dashboards in the menu (shell/myMenu.ts): a row for each one with a page of its own, right after Home in the
// first group, else at its end; the one that is open is the current row; without the switch the menu is as it was.
import { createMemoryHistory, createRootRoute, createRouter, RouterProvider } from '@tanstack/react-router';
import { act, cleanup, screen, within } from '@testing-library/react';
import { render } from './oneColumn.testkit';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import type { KeptEntry } from '@kit/theme/v3/kept';
import type { PageManifest } from '@kit/page';
import { ShellDataProvider } from './context';
import { withDashboards } from './myMenu';
import { drawnGroups, fullShellNav, type ShellNav } from './navDoc';
import { PagesProvider } from './pageLinks';
import { Sidebar } from './oneColumn.testkit';

const kept = vi.hoisted(() => ({ state: { s: 'ready', busy: false, list: null as unknown } }));
vi.mock('@core/hubThemes', async (real) => ({ ...(await real<object>()), hubThemes: () => kept.state, onHubThemes: () => () => undefined }));

const page = (id: string, title: string, group: string | null = 'main', order = 0) =>
  ({ id, path: `/${id}`, title, strings: { [title]: title }, status: 'ready', ...(group ? { nav: { group, order, icon: 'apps', label: title } } : {}) }) as unknown as PageManifest;
const PAGES = [page('home', 'Home'), page('mail', 'Email', 'main', 10), page('support', 'Support', 'help', 20), page('dashboards', 'Dashboards', null)];
const entry = (id: string, name: string, o: Partial<KeptEntry> = {}) => ({ id, name, place: 'beside', draft: false, gone: null, at: 1, ...o }) as KeptEntry;
const ENTRIES = [
  entry('shop0001', 'My shop'),
  entry('wall0001', 'Wall', { place: 'screen' }),
  entry('home0001', 'Calm', { place: 'home' }),
  entry('idea0001', 'Idea', { draft: true }),
  entry('gone0001', 'Old', { gone: 5 }),
];

async function show(at: string, o: { nav?: ShellNav; drawer?: boolean; tabbed?: string[]; rail?: boolean } = {}) {
  const Component = () => (
    <PagesProvider pages={PAGES}>
      <ShellDataProvider value={{ realms: [], realmId: 'all', computers: [] }}>
        <Sidebar pages={PAGES} nav={o.nav} tabbed={o.tabbed} collapsed={!!o.rail} drawer={o.drawer} onToggleCollapsed={() => {}} onNavigate={() => {}} />
      </ShellDataProvider>
    </PagesProvider>
  );
  const router = createRouter({ routeTree: createRootRoute({ component: Component }), history: createMemoryHistory({ initialEntries: [at] }) });
  await act(async () => {
    render(<RouterProvider router={router} />);
    await router.load();
  });
}
const links = () => within(screen.getByRole('navigation')).getAllByRole('link').map((a) => a.getAttribute('aria-label') ?? a.textContent);

beforeEach(() => {
  vi.stubGlobal('__HUB_DESIGNER__', true);
  kept.state.list = { entries: ENTRIES, active: null, raw: {} };
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

it('a row for each with a page of its own, right after Home; the open one alone is current', async () => {
  await show('/dashboards/shop0001');
  expect(links()).toEqual(['Home', 'My shop', 'Wall', 'Email', 'Support']);
  expect(screen.getByRole('link', { name: 'My shop' })).toHaveAttribute('href', '/dashboards/shop0001');
  expect(screen.getAllByRole('link').filter((a) => a.getAttribute('aria-current') === 'page').map((a) => a.textContent)).toEqual(['My shop']);
});
it('the folded menu names them; the phone’s drawer has them when its bar took the whole first group', async () => {
  await show('/home', { rail: true });
  expect(links()).toEqual(['Home', 'My shop', 'Wall', 'Email', 'Support']);
  cleanup();
  await show('/home', { drawer: true, tabbed: ['home', 'mail'] });
  expect(links()).toEqual(['My shop', 'Wall', 'Support']);
});
it('without the switch, without any and without the page: the same groups', async () => {
  const groups = drawnGroups(fullShellNav(), PAGES);
  expect(withDashboards(groups, PAGES, [])).toBe(groups);
  expect(withDashboards(groups, PAGES.slice(0, 3), ENTRIES)).toBe(groups);
  vi.stubGlobal('__HUB_DESIGNER__', false);
  await show('/home');
  expect(links()).toEqual(['Home', 'Email', 'Support']);
});
