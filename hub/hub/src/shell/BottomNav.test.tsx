// The phone bar shows Home, Bots, AI, Computers for the pages this build serves, then More. With the menu of areas, AI and Bots
// are one place, and its sign says how much waits there.
import { createMemoryHistory, createRootRoute, createRouter, RouterProvider } from '@tanstack/react-router';
import { act, cleanup, render, screen, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { afterEach } from 'vitest';
import { ASK_ENABLED, setAskForFixtures } from '@kit/ask';
import { AreasBar } from './AreasStrip';
import { BottomNav } from './BottomNav';
import type { PageManifest } from '@kit/page';
import { ShellDataProvider } from './context';
import { render as renderInHub } from './menu.testkit';
import { PagesProvider } from './pageLinks';

const page = (id: string, title: string) => ({ id, path: `/${id}`, title, strings: { [title]: title }, status: 'ready' }) as unknown as PageManifest;
const ALL = [page('home', 'Home'), page('ai', 'AI'), page('computers', 'Computers'), page('bots', 'Bots')];

async function show(path: string, waiting = 0, pages: readonly PageManifest[] = ALL) {
  const Component = () => (
    <ShellDataProvider value={{ realms: [], realmId: 'all', computers: [], botsWaiting: waiting }}>
      <BottomNav pages={pages} onMore={() => undefined} moreOpen={false} />
    </ShellDataProvider>
  );
  const router = createRouter({ routeTree: createRootRoute({ component: Component }), history: createMemoryHistory({ initialEntries: [path] }) });
  await act(async () => {
    render(<RouterProvider router={router} />);
    await router.load();
  });
}

/** The bar of the menu with areas, where AI and Bots share one sign. */
async function showAreas(waiting: number, atLeast = false, working = 0) {
  const menuBots = Array.from({ length: working }, (_, i) => ({ key: `b${i}`, name: `Bot ${i}`, realm: 'r', computer: 'one', running: true, waiting: false, why: '' as const, ask: '', role: '', tasks: 0, at: null }));
  const Component = () => (
    <PagesProvider pages={ALL}>
      <ShellDataProvider value={{ realms: [], realmId: 'all', computers: [], botsWaiting: waiting, botsWaitingAtLeast: atLeast, menuBots }}>
        <AreasBar pages={ALL} open={false} onOpen={() => undefined} />
      </ShellDataProvider>
    </PagesProvider>
  );
  const router = createRouter({ routeTree: createRootRoute({ component: Component }), history: createMemoryHistory({ initialEntries: ['/home'] }) });
  await act(async () => {
    renderInHub(<RouterProvider router={router} />);
    await router.load();
  });
}

afterEach(() => setAskForFixtures(false));

describe('BottomNav', () => {
  it('a page this build does not serve gets no tab, AI included; there is no Ask button any more', async () => {
    expect(ASK_ENABLED).toBe(true);
    await show('/home', 0, [ALL[0]!]);
    const bar = screen.getByRole('navigation', { name: 'Quick navigation' });
    expect(Array.from(bar.querySelectorAll('a, button')).map((el) => el.textContent)).toEqual(['Home', 'More']);
  });
  it('has the five items in order, AI third', async () => {
    await show('/computers');
    const bar = screen.getByRole('navigation', { name: 'Quick navigation' });
    const names = Array.from(bar.querySelectorAll('a, button')).map((el) => el.textContent);
    expect(names).toEqual(['Home', 'Bots', 'AI', 'Computers', 'More']);
    expect(within(bar).getByRole('link', { name: 'AI' })).toHaveAttribute('href', '/ai');
    expect(within(bar).queryAllByRole('button').map((el) => el.textContent)).toEqual(['More']);
    expect(within(bar).getByRole('link', { name: 'Computers' })).toHaveAttribute('aria-current', 'page');
  });
  it('the AI tab is current anywhere under /ai', async () => {
    await show('/ai/knowledge/instructions');
    const bar = screen.getByRole('navigation', { name: 'Quick navigation' });
    expect(within(bar).getByRole('link', { name: 'AI' })).toHaveAttribute('aria-current', 'page');
  });
  it('marks AI & Bots when Bots wait for the user', async () => {
    await showAreas(2);
    // A count on the area's sign, not a bare dot; the name carries the same count.
    expect(screen.getByRole('link', { name: 'AI & Bots, 2 things wait for you' })).toHaveTextContent(/^2\s*AI & Bots$/);
  });
  it('caps the Bots count like every other badge', async () => {
    await showAreas(250);
    expect(screen.getByRole('link', { name: 'AI & Bots, 250 things wait for you' })).toHaveTextContent(/^99\+\s*AI & Bots$/);
  });
  // The badge is hidden from assistive tech, so the name says in words what its "+" says to the eye.
  it('a lower-bound count shows a plus, and the name says it is a lower bound', async () => {
    await showAreas(2, true);
    expect(screen.getByRole('link', { name: 'AI & Bots, at least 2 waiting for you' })).toHaveTextContent(/^2\+\s*AI & Bots$/);
  });
  it('says how much works while nothing waits; what waits keeps the sign, and the name says both', async () => {
    await showAreas(0, false, 3);
    expect(screen.getByRole('link', { name: 'AI & Bots, 3 working' })).toHaveTextContent(/^3\s*AI & Bots$/);
    cleanup();
    await showAreas(0, true, 120);
    expect(screen.getByRole('link', { name: 'AI & Bots, at least 120 working' })).toHaveTextContent(/^99\+\s*AI & Bots$/);
    cleanup();
    await showAreas(2, false, 3);
    expect(screen.getByRole('link', { name: 'AI & Bots, 2 things wait for you, 3 working' })).toHaveTextContent(/^2\s*AI & Bots$/);
  });
  it('with nothing waiting the tab is its label alone', async () => {
    await show('/home', 0);
    expect(screen.getByRole('link', { name: 'Bots' })).toHaveTextContent(/^Bots$/);
  });
});
