// "Rent servers" at the bottom of the side menu: a real link to the Market page's rent
// view, inside the Hub when the Bare metal view is served, and absent while it is hidden.
// It shows in the open sidebar, as an icon with a tooltip on the collapsed rail, and at the same
// spot in the phone menu sheet; the keyboard reaches and opens it.
import { createMemoryHistory, createRootRoute, createRouter, RouterProvider } from '@tanstack/react-router';
import { act, fireEvent, screen, waitFor, within } from '@testing-library/react';
import { render } from './oneColumn.testkit';
import userEvent from '@testing-library/user-event';
import { RouterProvider as AriaRouterProvider } from 'react-aria-components';
import { describe, expect, it, vi } from 'vitest';
import type { PageManifest } from '@kit/page';
import { ShellDataProvider } from './context';
import { PagesProvider } from './pageLinks';
import { Sidebar } from './oneColumn.testkit';

const pg = (id: string, group?: string) =>
  ({ id, path: `/${id}`, title: id, strings: { [id]: id }, load: async () => ({ default: () => null }), status: 'ready', ...(group ? { nav: { group, order: 1, label: id } } : {}) }) as unknown as PageManifest;
const HELP = pg('guide', 'help');

async function mount(pages: PageManifest[], o: { collapsed?: boolean; drawer?: boolean; offerUpgrade?: boolean; start?: string } = {}) {
  const onNavigate = vi.fn();
  const Component = () => (
    <PagesProvider pages={pages}>
      <ShellDataProvider value={{ realms: [], realmId: 'all', computers: [], account: { name: 'Ada' } }}>
        <Sidebar pages={pages} collapsed={o.collapsed ?? false} onToggleCollapsed={() => {}} onNavigate={onNavigate} drawer={o.drawer} offerUpgrade={o.offerUpgrade} />
      </ShellDataProvider>
    </PagesProvider>
  );
  const router = createRouter({ routeTree: createRootRoute({ component: Component }), history: createMemoryHistory({ initialEntries: [o.start ?? '/home'] }) });
  // React Aria links route through the app's router (app/router.tsx wires the same provider).
  await act(async () => {
    render(
      <AriaRouterProvider navigate={(to) => void router.navigate({ href: to } as never)}>
        <RouterProvider router={router} />
      </AriaRouterProvider>,
    );
    await router.load();
  });
  return { router, onNavigate, link: () => screen.getByRole('link', { name: 'Rent servers' }) };
}

/** The website's Host icon: a machine, a screen bay over a split base, on the 16 grid. */
const HOST_PATH = 'M1 1h14v9H1zm2 2v5h10V3zM1 12h9v3H1zm11 0h3v3h-3z';
function expectHostIcon(link: HTMLElement) {
  const svg = link.querySelector('svg')!;
  expect(svg).toHaveAttribute('viewBox', '0 0 16 16');
  expect(svg).toHaveAttribute('aria-hidden', 'true');
  expect(svg).toHaveAttribute('focusable', 'false');
  const paths = svg.querySelectorAll('path');
  expect(paths).toHaveLength(1);
  expect(paths[0]).toHaveAttribute('d', HOST_PATH);
  expect(paths[0]).toHaveAttribute('fill-rule', 'evenodd');
}

describe('Sidebar press feedback', () => {
  const pages = [pg('home', 'main'), pg('files', 'main'), pg('logs', 'build'), pg('billing', 'account'), pg('market'), HELP];
  const at = (href: string) => screen.getAllByRole('link').find((a) => a.getAttribute('href') === href)!;
  const current = () => screen.getAllByRole('link', { current: 'page' }).map((a) => a.getAttribute('href'));

  it.each([
    { target: '/files' },
    { target: '/logs', collapsed: true },
    { target: '/billing', drawer: true },
    { target: '/guide' },
    { target: '/billing?view=plans' },
    { target: '/billing?view=plans#plans', offerUpgrade: true },
  ])('selects $target during the press and restores the original row when blocked', async ({ target, ...layout }) => {
    const start = target === '/files' ? '/home' : '/files';
    const { router, onNavigate } = await mount(pages, { ...layout, start });
    const block = vi.fn(() => true);
    const unblock = router.history.block({ blockerFn: block });
    const seen: ReturnType<typeof current>[] = [];
    onNavigate.mockImplementation(() => { seen.push(current()); });
    try {
      fireEvent.click(at(target));
      expect(seen).toEqual([[target]]);
      expect(block).toHaveBeenCalledOnce();
      await waitFor(() => expect(current()).toEqual([start]));
      expect(router.history.location.pathname).toBe(start);
    } finally {
      unblock();
    }
  });

  it('hands selection back to the router, including a same-page press followed by Back', async () => {
    const { router } = await mount(pages);
    fireEvent.click(at('/logs'));
    await waitFor(() => expect(router.state.location.pathname).toBe('/logs'));
    expect(current()).toEqual(['/logs']);
    fireEvent.click(at('/logs'));
    await act(async () => { router.history.back(); });
    await waitFor(() => expect(current()).toEqual(['/home']));
  });
});

describe('Sidebar "Rent servers"', () => {
  it.each([{}, { collapsed: true }, { drawer: true }])('replaces the rental link with a direct Plans link when eligible %o', async (layout) => {
    const { router } = await mount([pg('home', 'main'), pg('market'), pg('billing', 'account'), HELP], { ...layout, offerUpgrade: true });
    const upgrade = screen.getByRole('link', { name: 'Upgrade' });
    expect(screen.queryByRole('link', { name: 'Rent servers' })).toBeNull();
    expect(upgrade).toHaveAttribute('href', '/billing?view=plans#plans');
    expect(upgrade.querySelector('svg path')).not.toHaveAttribute('d', HOST_PATH);
    await userEvent.click(upgrade);
    await waitFor(() => expect(router.state.location.pathname).toBe('/billing'));
    expect(router.state.location.search).toMatchObject({ view: 'plans' });
    expect(screen.getByRole('link', { current: 'page' })).toBe(upgrade);
    await act(async () => { await router.navigate({ href: '/billing' } as never); });
    expect(screen.getByRole('link', { current: 'page' })).toHaveAttribute('href', '/billing');
  });

  it('hides both offers if Billing is unavailable', async () => {
    await mount([pg('market'), HELP], { offerUpgrade: true });
    expect(screen.queryByRole('link', { name: /Rent servers|Upgrade/ })).toBeNull();
  });

  it('links to the Plans view inside the Hub when Billing is served', async () => {
    const { link } = await mount([pg('home', 'main'), pg('billing', 'account'), HELP]);
    expect(link()).toHaveAttribute('href', '/billing?view=plans');
    expectHostIcon(link());
  });

  it('is absent while Billing is hidden:no Not Found link, no link to another Hub', async () => {
    await mount([pg('home', 'main'), HELP]);
    expect(screen.queryByRole('link', { name: 'Rent servers' })).toBeNull();
    expect(screen.getAllByRole('link').map((a) => a.getAttribute('href')).some((h) => h?.startsWith('/auth/'))).toBe(false);
  });

  it('sits at the bottom of the menu, below the page groups, before the Guide', async () => {
    await mount([pg('home', 'main'), pg('billing', 'account'), HELP]);
    const nav = screen.getByRole('navigation', { name: 'Main navigation' });
    const links = within(nav).getAllByRole('link');
    const rent = links.findIndex((l) => l.getAttribute('href') === '/billing?view=plans' && l.textContent?.includes('Rent servers'));
    const home = links.findIndex((l) => l.getAttribute('href') === '/home');
    const guide = links.findIndex((l) => l.getAttribute('href') === '/guide');
    expect(rent).toBeGreaterThan(home);
    expect(rent).toBeLessThan(guide);
  });

  it('on the collapsed rail it is an icon named "Rent servers" with a tooltip', async () => {
    const user = userEvent.setup();
    const { link } = await mount([pg('home', 'main'), pg('billing', 'account'), HELP], { collapsed: true });
    expect(link()).toHaveAccessibleName('Rent servers');
    // The rail hides the visible label (display: none in Sidebar.module.css, which jsdom does not apply), so the name
    // must be the link's own aria-label.
    expect(link()).toHaveAttribute('aria-label', 'Rent servers');
    expectHostIcon(link());
    // Keyboard focus opens a rail tooltip at once (hover waits for the pointer's delay).
    for (let i = 0; i < 10 && document.activeElement !== link(); i += 1) await user.tab();
    await waitFor(() => expect(screen.getByRole('tooltip')).toHaveTextContent('Rent servers'));
  });

  it('is in the phone menu sheet at the same spot', async () => {
    const { link } = await mount([pg('home', 'main'), pg('billing', 'account'), HELP], { drawer: true });
    expect(link()).toHaveAttribute('href', '/billing?view=plans');
    expectHostIcon(link());
  });

  it('the keyboard reaches it and Enter opens the Plans view', async () => {
    const user = userEvent.setup();
    const { link, router, onNavigate } = await mount([pg('home', 'main'), pg('billing', 'account'), HELP]);
    for (let i = 0; i < 10 && document.activeElement !== link(); i += 1) await user.tab();
    expect(link()).toHaveFocus();
    expect(link()).toHaveAttribute('data-focus-visible');
    await user.keyboard('{Enter}');
    await waitFor(() => expect(router.state.location.pathname).toBe('/billing'));
    expect(router.state.location.search).toMatchObject({ view: 'plans' });
    expect(onNavigate).toHaveBeenCalled();
  });
});
