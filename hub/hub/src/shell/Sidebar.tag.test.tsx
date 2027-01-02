// The short word of a page in the menu (nav.tag, "BETA"): right after the page's name in the open sidebar and in the phone's
// More drawer, a part of the row's name everywhere, in the rail's tooltip too. A count keeps its place at the row's end.
import { createMemoryHistory, createRootRoute, createRouter, RouterProvider } from '@tanstack/react-router';
import { act, cleanup, screen, waitFor } from '@testing-library/react';
import { render } from './oneColumn.testkit';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it } from 'vitest';
import type { PageManifest } from '@kit/page';
import { ShellDataProvider } from './context';
import { PagesProvider } from './pageLinks';
import { Sidebar } from './oneColumn.testkit';

const page = (id: string, title: string, tag?: string) =>
  ({ id, path: `/${id}`, title, strings: { [title]: title, 'nav.tag': tag ?? '' }, load: async () => ({ default: () => null }), status: 'ready', nav: { group: 'main', order: 1, icon: 'apps', label: title, ...(tag ? { tag: 'nav.tag' } : {}) } }) as unknown as PageManifest;

async function show(pages: readonly PageManifest[], o: { rail?: boolean; drawer?: boolean; unread?: number } = {}) {
  const Component = () => (
    <PagesProvider pages={pages}>
      <ShellDataProvider value={{ realms: [], realmId: 'all', computers: [], unread: o.unread }}>
        <Sidebar pages={pages} tabbed={[]} collapsed={!!o.rail} drawer={o.drawer} onToggleCollapsed={() => {}} onNavigate={() => {}} />
      </ShellDataProvider>
    </PagesProvider>
  );
  const router = createRouter({ routeTree: createRootRoute({ component: Component }), history: createMemoryHistory({ initialEntries: ['/home'] }) });
  await act(async () => {
    render(<RouterProvider router={router} />);
    await router.load();
  });
}
const PAGES = [page('home', 'Home'), page('feed', 'Feed', 'BETA'), page('notifications', 'Notifications')];

afterEach(cleanup);

describe("a page's short word in the menu", () => {
  it.each([['the open sidebar', {}], ["the phone's drawer", { drawer: true }]] as const)('%s: after the name, and only on its page', async (_, how) => {
    await show(PAGES, how);
    const row = screen.getByRole('link', { name: 'Feed BETA' });
    expect(row.textContent).toBe('Feed BETA');
    expect(row).not.toHaveAttribute('aria-label');
    expect(row.querySelectorAll('[data-hx-tag]')).toHaveLength(1);
    expect(screen.getByRole('link', { name: 'Home' }).querySelector('[data-hx-tag]')).toBeNull();
  });

  it('the rail says it in the name and in the tooltip', async () => {
    await show(PAGES, { rail: true });
    expect(screen.getByRole('link', { name: 'Feed BETA' })).toHaveAttribute('aria-label', 'Feed BETA');
    await userEvent.tab();
    for (let i = 0; i < 8 && document.activeElement?.getAttribute('aria-label') !== 'Feed BETA'; i++) await userEvent.tab();
    await waitFor(() => expect(screen.getByRole('tooltip')).toHaveTextContent('Feed BETA'));
  });

  it.each([['the open sidebar', {}, 'Feed is new.'], ['the rail', { rail: true }, 'Feed BETA Feed is new.']] as const)('%s: the tooltip says what the word means', async (_, how, words) => {
    const feed = page('feed', 'Feed', 'BETA');
    const told = { ...feed, strings: { ...feed.strings, 'nav.tagTip': 'Feed is new.' }, nav: { ...feed.nav!, tagTip: 'nav.tagTip' } } as PageManifest;
    await show([page('home', 'Home'), told], how);
    const row = screen.getByRole('link', { name: 'Feed BETA' });
    for (let i = 0; i < 9 && document.activeElement !== row; i++) await userEvent.tab();
    expect(row).toHaveFocus();
    await waitFor(() => expect(screen.getByRole('tooltip').textContent).toBe(words));
  });

  it('a count stays last, and the name says both', async () => {
    await show([page('notifications', 'Notifications', 'BETA')], { unread: 4 });
    const row = screen.getByRole('link', { name: 'Notifications BETA 4 unread' });
    expect(row.textContent).toBe('Notifications BETA 4');
  });
});
