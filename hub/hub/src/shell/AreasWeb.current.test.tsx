// The menu's list of web addresses marks where the person is: the whole list, the group whose page is open, or the one address that is open.
import { createMemoryHistory, createRootRoute, createRouter, RouterProvider } from '@tanstack/react-router';
import { act, cleanup, waitFor } from '@testing-library/react';
import { render } from './menu.testkit';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import type { PageManifest } from '@kit/page';
import { ShellDataProvider } from './context';
import { PagesProvider } from './pageLinks';
import { Sidebar } from './Sidebar';

const rows = vi.hoisted(() => ({ open: null as string | null, read: true, groups: ['own', 'free'] }));
vi.mock('../pages/domains/menuRows', () => ({
  useAddressRows: () => null,
  useMenuRows: () => !rows.read ? null : ['one.link.example', 'two.link.example'].map((name, i) => ({ key: name, name, whole: name, group: rows.groups[i], domain: '', says: '', word: '', reason: '', kind: '', paid: [], asleep: false, computer: null, computerName: '', href: `/domains/addresses?address=${name}`, current: rows.open === name })),
}));
const PAGES = [{ id: 'domains', path: '/domains', title: 'Web addresses', strings: {}, load: async () => ({ default: () => null }), status: 'ready',
  nav: { group: 'main', order: 0, icon: 'apps', label: 'Web addresses' } }] as unknown as PageManifest[];

beforeEach(() => { localStorage.clear(); rows.open = null; rows.read = true; rows.groups = ['own', 'free']; });
afterEach(cleanup);

const marked = async (path: string) => {
  const Component = () => (
    <PagesProvider pages={PAGES}>
      <ShellDataProvider value={{ realms: [], realmId: 'all', computers: [] }}>
        <Sidebar pages={PAGES} collapsed={false} onToggleCollapsed={() => {}} onNavigate={() => {}} />
      </ShellDataProvider>
    </PagesProvider>
  );
  const router = createRouter({ routeTree: createRootRoute({ component: Component }), history: createMemoryHistory({ initialEntries: [path] }) });
  await act(async () => { render(<RouterProvider router={router} />); await router.load(); });
  const all = () => [...document.querySelectorAll<HTMLElement>('[data-column="panel"] a[data-row]')];
  await waitFor(() => expect(all().some((x) => x.textContent?.includes(rows.read ? 'one.link.example' : 'All addresses'))).toBe(true), { timeout: 8000 });
  return all().filter((x) => x.getAttribute('aria-current')).map((x) => x.textContent?.match(/All addresses|Needs a look|Your domains|Free addresses|\w+\.link\.example/)?.[0]);
};

it('the whole list is marked on its own page', async () => {
  expect(await marked('/domains')).toEqual(['All addresses']);
});

it.each([['/domains/addresses', 'Free addresses'], ['/domains?kind=own', 'Your domains'], ['/domains?answer=look', 'Needs a look']])('%s: the title "%s" is marked, and nothing else', async (path, title) => {
  rows.groups = ['look', title === 'Your domains' ? 'own' : 'free'];
  expect(await marked(path)).toEqual([title]);
});

it('every group title opens its page', async () => {
  rows.groups = ['look', 'free'];
  await marked('/domains');
  const to = [...document.querySelectorAll('[data-menu-title] h3 a')].map((x) => [x.textContent, x.getAttribute('href')]);
  expect(to).toEqual(expect.arrayContaining([['Needs a look', '/domains?answer=look'], ['Free addresses', '/domains/addresses']]));
});

it('a page whose group has no rows: the whole list is marked, as there is no title', async () => {
  rows.groups = ['own', 'own'];
  expect(await marked('/domains/addresses')).toEqual(['All addresses']);
});

it('one address open: only that one is marked', async () => {
  rows.open = 'two.link.example';
  expect(await marked('/domains/addresses?address=two.link.example')).toEqual(['two.link.example']);
});

it('one address open, the list still being read: the whole list is not marked meanwhile', async () => {
  rows.read = false;
  expect(await marked('/domains/addresses?address=two.link.example')).toEqual([]);
});
