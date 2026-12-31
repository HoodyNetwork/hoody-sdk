// The menu of Web addresses: which domain a short row belongs to is always said, and a state is heard once.
// drawn: what a row is called for somebody who hears the page is put together from its parts only when the menu is drawn.
import { createMemoryHistory, createRootRoute, createRouter, RouterProvider } from '@tanstack/react-router';
import { act, cleanup, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import type { PageManifest } from '@kit/page';
import { ThingHover } from '@kit/thing/Thing';
import { render } from './menu.testkit';
import { ShellDataProvider } from './context';
import { PagesProvider } from './pageLinks';
import { Sidebar } from './Sidebar';

const row = (key: string, group: 'look' | 'own' | 'free', whole: string, domain: string, o: object = {}) => ({
  key, group, whole, domain, name: domain ? whole.slice(0, -domain.length - 1) : whole, href: `/domains/addresses?address=${key}`, current: false,
  says: 'atlas', word: 'Online', reason: '', kind: 'Free address', paid: [], asleep: false, computer: null, computerName: 'atlas', opens: '', url: null, visit: 'Visit', state: 'running', ...o,
});
const buying = vi.hoisted(() => ({ is: null as { price: string; firstOnly: boolean } | null }));
vi.mock('../pages/domains/buying', () => ({ useBuying: () => buying.is }));
vi.mock('../pages/domains/menuRows', () => ({ useMenuRows: () => [
  row('a', 'look', 'blog.example.link', 'example.link', { word: 'Stopped', state: 'waiting', says: 'Stopped' }),
  row('b', 'free', 'notes.example', ''), row('c', 'free', 'docs.example.link', 'example.link'),
] }));

const PAGES = [{ id: 'domains', path: '/domains', title: 'Domains', strings: { Domains: 'Domains' }, load: async () => ({ default: () => null }), status: 'ready', nav: { group: 'main', order: 0, icon: 'apps', label: 'Domains' } }] as unknown as PageManifest[];
async function show() {
  const Component = () => <PagesProvider pages={PAGES}><ShellDataProvider value={{ realms: [], realmId: 'all', computers: [] }}><Sidebar pages={PAGES} collapsed={false} onToggleCollapsed={() => {}} onNavigate={() => {}} /></ShellDataProvider></PagesProvider>;
  const router = createRouter({ routeTree: createRootRoute({ component: Component }), history: createMemoryHistory({ initialEntries: ['/domains'] }) });
  await act(async () => { render(<RouterProvider router={router} />); await router.load(); });
}
beforeEach(() => { localStorage.clear(); Element.prototype.scrollIntoView = () => {}; });
afterEach(cleanup);

it.each([
  [null, 'Domains', 'Find or connect'], [{ price: '', firstOnly: false }, 'Buy a domain', 'Buy or connect'],
  [{ price: '$8.99', firstOnly: false }, 'Buy a domainFrom $8.99 a year', 'Buy or connect'], [{ price: '$1.99', firstOnly: true }, 'Buy a domainFrom $1.99 the first year', 'Buy or connect'],
])('the way to a domain says "Buy" and a price only where domains can be bought: %o', async (is, says, title) => {
  buying.is = is;
  await show();
  await screen.findByText('blog.example.link');
  await waitFor(() => expect(document.querySelector('[data-column="panel"] a[href="/domains/new"]')?.textContent).toBe(says));
  expect(screen.getByText(title)).toBeInTheDocument();
});

it('an address that needs a look stands with its whole name', async () => {
  await show();
  expect(await screen.findByText('blog.example.link')).toBeInTheDocument();
});

it('the free addresses say their domain also where a short name stands first', async () => {
  await show();
  expect(await screen.findByText('.example.link')).toBeInTheDocument();
  expect(screen.getByText('docs')).toBeInTheDocument();
});

it('the state of an address is heard once, with its card\'s words', async () => {
  await show();
  const link = (await screen.findByText('docs')).closest('a')!;
  const said = [link.textContent, ...(link.getAttribute('aria-describedby') ?? '').split(' ').map((id) => document.getElementById(id)?.textContent)].join(' ');
  expect(said.match(/Online/g)).toHaveLength(1);
});

it('what a card shows as a list is read with the link too', () => {
  render(<ThingHover thing={{ kind: 'page', name: 'Email', line: 'Your mailboxes', extra: <ul><li>2 new</li></ul>, says: '2 new' }}><a href="#mail">Email</a></ThingHover>);
  expect(screen.getByText('Your mailboxes. 2 new')).toBeInTheDocument();
});
