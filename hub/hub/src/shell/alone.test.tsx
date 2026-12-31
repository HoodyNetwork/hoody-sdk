// The Board and Notifications have only the strip beside them: no list, nothing to fold, and the person's own setting is back on the next
// page. So has the first page, the overview of AI & Bots, in a window too small for its own lists and the menu's (AppShell.tsx
// OVERVIEW_BESIDE); in a wider one the list of AI & Bots stands beside it. On a phone the menu opened there shows AI & Bots, and the sign
// in the lower bar opens the page.
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { createMemoryHistory, createRootRoute, createRouter, RouterProvider } from '@tanstack/react-router';
import { act, cleanup, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { definePage, type PageManifest } from '@kit/page';
import '@app/fixtures'; // the menu reads the computers' Bots and chats
import { buildRouter } from '../app/router';
import { AREAS, standsAlone } from './areas';
import { AreasBar } from './AreasStrip';
import { ShellDataProvider } from './context';
import { render as renderMenu } from './menu.testkit';
import { PagesProvider } from './pageLinks';
import { Sidebar } from './Sidebar';
import strings from './strings.en.json';

function setViewport(w: number) {
  Object.defineProperty(window, 'innerWidth', { configurable: true, value: w });
  vi.stubGlobal('matchMedia', (q: string) => {
    const at = /\(width\s*(<|>=)\s*(\d+)px\)/.exec(q), min = /\(min-width:\s*(\d+)px\)/.exec(q), max = /\(max-width:\s*(\d+)px\)/.exec(q);
    const matches = at ? (at[1] === '<' ? w < Number(at[2]) : w >= Number(at[2])) : min ? w >= Number(min[1]) : max ? w <= Number(max[1]) : false;
    return { matches, media: q, addEventListener: () => {}, removeEventListener: () => {}, addListener: () => {}, removeListener: () => {}, onchange: null, dispatchEvent: () => false };
  });
}
const page = (id: string, name: string, group = 'main', path = `/${id}`): PageManifest =>
  definePage({ id, path, title: 'title', layout: 'settings', load: async () => ({ default: () => <h1 data-hub-title tabIndex={-1}>{name}</h1> }), status: 'ready', sensitive: false, strings: { title: name }, nav: { group, order: 0, icon: 'apps', label: 'title' } } as never);
const PAGES = [page('home', 'AI & Bots', 'main', '/overview'), page('board', 'Board'), page('notifications', 'Notifications'), page('ai', 'AI'), page('support', 'Support', 'help')];

async function hub(at: string) {
  const router = buildRouter(PAGES, { queryClient: new QueryClient(), history: createMemoryHistory({ initialEntries: [at] }) });
  await act(async () => {
    render(<QueryClientProvider client={new QueryClient()}><RouterProvider router={router} /></QueryClientProvider>);
    await router.load();
  });
  await waitFor(() => expect(document.querySelector('[data-column="strip"]'), (document.body.textContent ?? '').slice(0, 240)).toBeTruthy(), { timeout: 5000 });
  return async (to: string, name: string) => {
    await act(async () => { await router.navigate({ to }); });
    await waitFor(() => expect(document.querySelector('#hub-main h1')?.textContent, (document.body.textContent ?? '').slice(0, 240)).toBe(name), { timeout: 5000 });
  };
}
const panel = () => document.querySelector('[data-column="panel"]');
const fold = () => screen.queryByRole('button', { name: strings['nav.collapse'] }) ?? screen.queryByRole('button', { name: strings['nav.expand'] });
const edge = () => screen.queryByRole('separator', { name: strings['nav.resize'] });

beforeEach(() => { localStorage.clear(); Element.prototype.scrollIntoView = () => undefined; });
afterEach(() => { cleanup(); vi.unstubAllGlobals(); });

it.each([
  [1811, [['/board', 'Board'], ['/notifications', 'Notifications']]],
  [1280, [['/overview', 'AI & Bots'], ['/board', 'Board'], ['/notifications', 'Notifications']]],
] as const)('%i px: the strip alone, without the fold sign and the edge; the next page has its list again', async (width, pages) => {
  setViewport(width);
  const go = await hub(pages[0][0]);
  expect(document.querySelector('[data-column="strip"]')).toBeTruthy();
  for (const [to, name] of pages) {
    await go(to, name);
    await waitFor(() => expect(panel(), to).toBeNull());
    expect(fold(), to).toBeNull();
    expect(edge(), to).toBeNull();
    await go('/support', 'Support');
    await waitFor(() => expect(panel(), to).toBeTruthy());
    expect(fold(), to).toBeTruthy();
    expect(edge(), to).toBeTruthy();
  }
});

it('a window with room for it: the first page has the list of AI & Bots beside it, to fold and to drag', async () => {
  setViewport(1811);
  await hub('/overview');
  await waitFor(() => expect(panel()?.querySelector('[role="heading"]')).toHaveTextContent('AI & Bots'));
  expect(fold()).toBeTruthy();
  expect(edge()).toBeTruthy();
});

it('every area but the one without a sign in the strip has its list', () => {
  expect(AREAS.filter((x) => standsAlone(x.id)).map((x) => x.id)).toEqual(['board']);
});

it("a phone's menu opened on the first page shows AI & Bots; the sign in the lower bar opens the page", async () => {
  const left = vi.fn();
  const Component = () => <PagesProvider pages={PAGES}><ShellDataProvider value={{ realms: [], realmId: 'all', computers: [] }}>
    <Sidebar pages={PAGES} collapsed onToggleCollapsed={() => {}} onNavigate={left} drawer />
    <AreasBar pages={PAGES} open={false} onOpen={() => {}} /></ShellDataProvider></PagesProvider>;
  const router = createRouter({ routeTree: createRootRoute({ component: Component }), history: createMemoryHistory({ initialEntries: ['/overview'] }) });
  await act(async () => { renderMenu(<RouterProvider router={router} />); await router.load(); });
  expect(panel()?.querySelector('[role="heading"]')).toHaveTextContent('AI & Bots');
  expect(document.querySelector('[data-column="strip"] [data-area="work"]')).toHaveAttribute('aria-pressed', 'true');
  expect(document.querySelector('[data-hub-tabbar] [data-area="work"]')?.getAttribute('href')).toMatch(/\/overview$/);
});
