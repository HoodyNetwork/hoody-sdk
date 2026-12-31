// The left menu folds nothing away while the window has room: Account & help shows every page under its heading. Only a window too
// low for them puts the rarest ones under "More in ...", and at the edge the rows do not jump to and fro.
import { createMemoryHistory, createRootRoute, createRouter, RouterProvider } from '@tanstack/react-router';
import { act, cleanup, fireEvent, within } from '@testing-library/react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import type { PageManifest } from '@kit/page';
import { render } from './menu.testkit';
import { AREAS } from './areas';
import { ShellDataProvider } from './context';
import { menuNeeds } from './menuRoom';
import { PagesProvider } from './pageLinks';
import { Sidebar } from './Sidebar';

const page = (id: string, title: string, nav = true) =>
  ({ id, path: `/${id}`, title, strings: { [title]: title }, load: async () => ({ default: () => null }), status: 'ready',
    ...(nav ? { nav: { group: 'account', order: 0, icon: 'apps', label: title } } : {}) }) as unknown as PageManifest;
const PAGES = [page('home', 'Home'), page('billing', 'Billing'), page('account', 'Account'), page('keys', 'Keys'), page('api', 'API'),
  page('referrals', 'Referrals'), page('guide', 'Guide'), page('support', 'Support'), page('tools', 'Tools', false)];

let height = 900;
const heard = new Set<() => void>();
/** A window of this height: only the height queries of the menu are answered. */
function lowerTo(px: number) {
  height = px;
  act(() => { for (const fn of [...heard]) fn(); });
}
beforeEach(() => {
  localStorage.clear();
  height = 900;
  heard.clear();
  Element.prototype.scrollIntoView = () => {};
  vi.stubGlobal('matchMedia', (query: string) => ({
    media: query,
    get matches() { const at = /^\(height < (\d+)px\)$/.exec(query); return !!at && height < Number(at[1]); },
    addEventListener: (_: string, fn: () => void) => { heard.add(fn); },
    removeEventListener: (_: string, fn: () => void) => { heard.delete(fn); },
  }));
});
afterEach(() => { cleanup(); vi.unstubAllGlobals(); });

async function show(at: string, pages = PAGES) {
  const Component = () => (
    <PagesProvider pages={pages}>
      <ShellDataProvider value={{ realms: [], realmId: 'all', computers: [] }}>
        <Sidebar pages={pages} collapsed={false} onToggleCollapsed={() => {}} onNavigate={() => {}} />
      </ShellDataProvider>
    </PagesProvider>
  );
  const router = createRouter({ routeTree: createRootRoute({ component: Component }), history: createMemoryHistory({ initialEntries: [at] }) });
  await act(async () => { render(<RouterProvider router={router} />); await router.load(); });
}
const list = () => within(document.querySelector<HTMLElement>('[data-menu-list]') as HTMLElement);
const more = () => list().queryByRole('button', { name: 'More in Account & help' });
const under = (title: string) => within(list().getByRole('region', { name: title })).getAllByRole('link').map((x) => x.textContent);

it('with room every page stands open under its heading, and there is no "More in"', async () => {
  await show('/account');
  expect(under('Your account')).toEqual(['Billing', 'Account', 'Keys', 'API', 'Referrals']);
  expect(under('Help')).toEqual(['Guide', 'Support', 'All tools']);
  expect(more()).toBeNull();
});

it('a window too low folds the rarest rows, and they come back only when it is clearly higher', async () => {
  await show('/account');
  // Eight pages, the person and the realms, two headings.
  const needs = menuNeeds(10, 2, false);
  lowerTo(needs);
  expect(more()).toBeNull();
  lowerTo(needs - 1);
  expect(more()).toHaveAttribute('aria-expanded', 'false');
  expect(list().queryByRole('link', { name: 'Referrals' })).toBeNull();
  expect(list().getByRole('link', { name: 'Support' })).toBeInTheDocument();
  lowerTo(needs + 20);
  expect(more()).not.toBeNull();
  lowerTo(needs + 40);
  expect(more()).toBeNull();
  lowerTo(needs + 20);
  expect(more()).toBeNull();
});

it('folded, one press shows them, and an open page among them is never out of sight', async () => {
  height = 400;
  await show('/account');
  fireEvent.click(more() as HTMLElement);
  expect(list().getByRole('link', { name: 'Referrals' })).toBeInTheDocument();
  // Closed again by hand: the menu's memory outlives a new drawing.
  fireEvent.click(more() as HTMLElement);
  expect(list().queryByRole('link', { name: 'Referrals' })).toBeNull();
  cleanup();
  await show('/api');
  expect(more()).toHaveAttribute('aria-expanded', 'false');
  expect(list().getByRole('link', { name: 'API' })).toHaveAttribute('aria-current', 'page');
  expect(list().queryByRole('link', { name: 'Referrals' })).toBeNull();
  // The head still opens and closes the rest.
  fireEvent.click(more() as HTMLElement);
  expect(list().getByRole('link', { name: 'Referrals' })).toBeInTheDocument();
  fireEvent.click(more() as HTMLElement);
  expect(more()).toHaveAttribute('aria-expanded', 'false');
  expect(list().getByRole('link', { name: 'API' })).toBeInTheDocument();
});

it('without its page All tools opens as a window over the open page', async () => {
  await show('/account', PAGES.filter((p) => p.id !== 'tools'));
  expect(list().getByRole('link', { name: 'All tools' })).toHaveAttribute('href', '/account?win=all-tools');
});

it('only rows that stand in a group of the area are folded', () => {
  for (const area of AREAS) expect(area.groups.flatMap((g) => g.ids)).toEqual(expect.arrayContaining([...(area.fold ?? [])]));
});
