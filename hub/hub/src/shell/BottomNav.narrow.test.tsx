// A very narrow or zoomed phone bar: the default Hub keeps its four tabs and More at every width, the shown page's tab
// stays marked and the drawer opens on the area of the shown page; a theme's bar is cut to what fits.
import { createMemoryHistory, createRootRoute, createRouter, RouterProvider } from '@tanstack/react-router';
import { act, cleanup, screen } from '@testing-library/react';
import { render } from './menu.testkit';
import { afterEach, describe, expect, it } from 'vitest';
import type { PageManifest } from '@kit/page';
import { BottomNav } from './BottomNav';
import { ShellDataProvider } from './context';
import { fullShellNav, type ShellNav } from './navDoc';
import { PagesProvider } from './pageLinks';
import { simpleShellTheme } from './readyTheme';
import { Sidebar } from './Sidebar';

const page = (id: string, title: string) => ({ id, path: `/${id}`, title, strings: { [title]: title }, status: 'ready', nav: { group: 'main', order: 0 } }) as unknown as PageManifest;
const ALL = [page('home', 'Home'), page('ai', 'AI'), page('computers', 'Computers'), page('bots', 'Bots'), page('files', 'Files')];
const width = (w: number) => {
  Object.defineProperty(window, 'innerWidth', { configurable: true, value: w });
  window.dispatchEvent(new Event('resize'));
};

/** The pages the real drawer links to, in its order. */
const inDrawer = () => Array.from(screen.getByTestId('drawer').querySelectorAll('a')).map((a) => a.getAttribute('href')?.slice(1)).filter((id) => ALL.some((p) => p.id === id));
async function bar(nav: ShellNav) {
  const Component = () => (
    <PagesProvider pages={ALL}>
      <ShellDataProvider value={{ realms: [], realmId: 'all', computers: [] }}>
        <div data-testid="drawer">
          <Sidebar pages={ALL} nav={nav} collapsed={false} onToggleCollapsed={() => undefined} onNavigate={() => undefined} drawer />
        </div>
        <BottomNav pages={ALL} nav={nav} onMore={() => undefined} moreOpen={false} />
      </ShellDataProvider>
    </PagesProvider>
  );
  const router = createRouter({ routeTree: createRootRoute({ component: Component }), history: createMemoryHistory({ initialEntries: ['/computers'] }) });
  await act(async () => {
    render(<RouterProvider router={router} />);
    await router.load();
  });
  return Array.from(screen.getByRole('navigation', { name: 'Quick navigation' }).querySelectorAll('a, button')).map((el) => el.textContent);
}

afterEach(() => {
  cleanup();
  width(1024);
});

describe('the bar on a narrow screen', () => {
  it.each([195, 219, 220, 390])('the default Hub at %i px: every tab and More, Computers marked, the drawer shows the open area whole', async (w) => {
    width(w);
    expect(await bar(fullShellNav())).toEqual(['Home', 'Bots', 'AI', 'Computers', 'More']);
    expect(screen.getByRole('link', { name: 'Computers' })).toHaveAttribute('aria-current', 'page');
    // The logo leads to the first page; the areas are signs that show their places, not links.
    expect(inDrawer()).toEqual(['home', 'computers']);
  });
  it('a theme at 195 px is cut to what fits; the drawer gets the cut tab back', async () => {
    width(195);
    expect(await bar(simpleShellTheme().nav)).toEqual(['Home', 'AI', 'Bots', 'More']);
    expect(inDrawer()).toEqual(['computers', 'files']);
  });
});
