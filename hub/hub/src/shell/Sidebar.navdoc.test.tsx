// A theme's nav in the sidebar and the phone bar: its groups, labels and icons; the marks; the Bots chip (a status
// link named by the words it shows, not counted as a row); More tools (rows mounted only while open, open while the
// current page is in it); the tabs and a nav without More. FULL draws neither the chip nor More tools.
import { createMemoryHistory, createRootRoute, createRouter, RouterProvider } from '@tanstack/react-router';
import { act, cleanup, fireEvent, screen, within } from '@testing-library/react';
import { render } from './oneColumn.testkit';
import { afterEach, describe, expect, it } from 'vitest';
import type { PageManifest } from '@kit/page';
import { BottomNav } from './BottomNav';
import { ShellDataProvider } from './context';
import type { ShellNav } from './navDoc';
import { PagesProvider } from './pageLinks';
import { Sidebar } from './oneColumn.testkit';

const page = (id: string, title: string, group = 'main', order = 0) =>
  ({ id, path: `/${id}`, title, strings: { [title]: title }, status: 'ready', nav: { group, order, icon: 'apps', label: title } }) as unknown as PageManifest;
const PAGES = [
  page('home', 'Home'),
  page('computers', 'Computers'),
  page('bots', 'Bots'),
  page('mail', 'Email'),
  page('programs', 'Programs', 'build', 10),
  page('notifications', 'Notifications', 'account', 40),
  page('support', 'Support', 'help', 20),
];
const e = (id: string) => ({ id, label: 'default' as const, icon: 'default' });
const THEME: ShellNav = {
  groups: [
    { label: { text: { en: 'Everyday' } }, entries: [{ id: 'home', label: { text: { en: 'Start' } }, icon: 'hoody-overview' }, e('bots'), e('mail'), e('notifications')] },
    { label: { key: 'shell-navigation:help' }, entries: [e('support')] },
  ],
  more: 'drawer',
  drawerCols: 1,
  tabs: ['home', 'mail'],
  marks: { bots: 'chip', counts: 'number' },
};

async function show(ui: 'sidebar' | 'bottom', o: { nav?: ShellNav; at?: string; waiting?: number; unread?: number; rail?: boolean; drawer?: boolean } = {}) {
  const Component = () => (
    <PagesProvider pages={PAGES}>
      <ShellDataProvider value={{ realms: [], realmId: 'all', computers: [], botsWaiting: o.waiting ?? 0, unread: o.unread }}>
        {ui === 'sidebar' ? (
          <Sidebar pages={PAGES} nav={o.nav} collapsed={!!o.rail} drawer={o.drawer} onToggleCollapsed={() => {}} onNavigate={() => {}} />
        ) : (
          <BottomNav pages={PAGES} nav={o.nav} onMore={() => undefined} moreOpen={false} />
        )}
      </ShellDataProvider>
    </PagesProvider>
  );
  const router = createRouter({ routeTree: createRootRoute({ component: Component }), history: createMemoryHistory({ initialEntries: [o.at ?? '/home'] }) });
  await act(async () => {
    render(<RouterProvider router={router} />);
    await router.load();
  });
}
const nav = () => screen.getByRole('navigation');
const rows = () => Number(nav().style.getPropertyValue('--nav-rows'));

afterEach(cleanup);

describe('a theme nav in the sidebar', () => {
  it('draws its groups with their headings, its entry words and icons; the help kind is the foot', async () => {
    await show('sidebar', { nav: THEME });
    const everyday = screen.getByRole('group', { name: 'Everyday' });
    expect(within(everyday).getAllByRole('link').map((a) => a.textContent)).toEqual(['Start', 'Bots', 'Email', 'Notifications']);
    expect(everyday).toHaveTextContent(/^Everyday/);
    expect(within(screen.getByRole('group', { name: 'Help and services' })).getByRole('link', { name: 'Support' })).toBeInTheDocument();
  });
  it('the Bots chip: a link to Bots named by the words it shows, no aria-current, not a row; the Bots row has no count', async () => {
    await show('sidebar', { nav: THEME, waiting: 2, at: '/bots' });
    const chip = nav().querySelector<HTMLElement>('[data-hub-bots-chip]')!;
    expect(chip).toHaveAttribute('href', '/bots');
    expect(chip).not.toHaveAttribute('aria-current');
    expect(chip).not.toHaveAttribute('aria-label');
    expect(chip.textContent).toBe('2 Bots waiting for you');
    expect(screen.getByRole('link', { name: '2 Bots waiting for you' })).toBe(chip);
    expect(chip.closest('li')).toBeNull();
    // The entries drawn, in the groups and the foot, and More tools closed (its header is no row).
    expect(rows()).toBe(5);
    const row = within(screen.getByRole('group', { name: 'Everyday' })).getByRole('link', { name: 'Bots' });
    expect(row).toHaveAttribute('aria-current', 'page');
  });
  it('the rail chip shows the icon and the count, named in full', async () => {
    await show('sidebar', { nav: THEME, waiting: 3, rail: true });
    expect(screen.getByRole('link', { name: '3 Bots waiting for you' })).toHaveTextContent('3');
  });
  it('no chip with nothing waiting, nor with marks.bots "row" (the count is on the row then)', async () => {
    await show('sidebar', { nav: THEME });
    expect(nav().querySelector('[data-hub-bots-chip]')).toBeNull();
    cleanup();
    await show('sidebar', { nav: { ...THEME, marks: { bots: 'row', counts: 'number' } }, waiting: 2 });
    expect(nav().querySelector('[data-hub-bots-chip]')).toBeNull();
    expect(screen.getByRole('link', { name: 'Bots 2 waiting for you' })).toBeInTheDocument();
  });
  it('Email, Notifications and Bots marks together: counts "number", "dot" and "none"', async () => {
    await show('sidebar', { nav: THEME, waiting: 2, unread: 4 });
    // The number of the bell: four unread and the two Bots that wait.
    expect(screen.getByRole('link', { name: 'Notifications 6 unread' })).toHaveTextContent('6');
    expect(screen.getByRole('link', { name: '2 Bots waiting for you' })).toBeInTheDocument();
    cleanup();
    await show('sidebar', { nav: { ...THEME, marks: { bots: 'chip', counts: 'dot' } }, unread: 4 });
    const dotted = screen.getByRole('link', { name: 'Notifications 4 unread' });
    expect(dotted).not.toHaveTextContent('4');
    cleanup();
    await show('sidebar', { nav: { ...THEME, marks: { bots: 'none', counts: 'none' } }, waiting: 2, unread: 4 });
    expect(screen.getByRole('link', { name: 'Notifications' })).not.toHaveTextContent('4');
    expect(nav().querySelector('[data-hub-bots-chip]')).toBeNull();
    expect(screen.getByRole('link', { name: 'Bots' })).not.toHaveTextContent('2');
  });
  it('More tools: the pages it lists nowhere; rows mounted only while open; open while the current page is in it', async () => {
    await show('sidebar', { nav: THEME });
    const head = screen.getByRole('button', { name: 'More tools' });
    expect(head).toHaveAttribute('aria-expanded', 'false');
    expect(screen.queryByRole('link', { name: 'Computers' })).toBeNull();
    const before = rows();
    fireEvent.click(head);
    expect(head).toHaveAttribute('aria-expanded', 'true');
    expect(within(screen.getByRole('group', { name: 'More tools' })).getAllByRole('link').map((a) => a.textContent)).toEqual(['Computers', 'Programs']);
    expect(rows()).toBe(before + 2);
    cleanup();
    await show('sidebar', { nav: THEME, at: '/programs' });
    expect(screen.getByRole('button', { name: 'More tools' })).toHaveAttribute('aria-expanded', 'true');
    expect(screen.getByRole('link', { name: 'Programs' })).toHaveAttribute('aria-current', 'page');
  });
  it('the drawer carries its columns (drawerCols); the open sidebar does not', async () => {
    await show('sidebar', { nav: THEME, drawer: true });
    expect(nav()).toHaveAttribute('data-cols', '1');
    cleanup();
    await show('sidebar', { nav: THEME });
    expect(nav()).not.toHaveAttribute('data-cols');
  });
  it('the drawer: More tools is open under a plain label, and "AI panel" is in the first group of a nav without the computer\'s', async () => {
    await show('sidebar', { nav: THEME, drawer: true });
    expect(screen.queryByRole('button', { name: 'More tools' })).toBeNull();
    const more = screen.getByRole('group', { name: 'More tools' });
    expect(more).toHaveTextContent(/^More tools/);
    expect(within(more).getByRole('link', { name: 'Programs' })).toBeInTheDocument();
    expect(within(screen.getByRole('group', { name: 'Everyday' })).getByRole('button', { name: 'AI panel' })).toBeInTheDocument();
    expect(screen.getAllByRole('button', { name: 'AI panel' })).toHaveLength(1);
    cleanup();
    // FULL's drawer keeps it in the computer's group; the open sidebar has none (the top bar has the button).
    await show('sidebar', { drawer: true });
    expect(screen.getByRole('button', { name: 'AI panel' }).closest('[role="group"]')).toHaveTextContent('Programs');
    cleanup();
    await show('sidebar', { nav: THEME });
    expect(screen.queryByRole('button', { name: 'AI panel' })).toBeNull();
  });
  it('more "none" draws no More tools', async () => {
    await show('sidebar', { nav: { ...THEME, more: 'none' } });
    expect(screen.queryByRole('button', { name: 'More tools' })).toBeNull();
  });
  it('FULL (no nav given) draws neither the chip nor More tools, and the Bots row keeps its count', async () => {
    await show('sidebar', { waiting: 2 });
    expect(nav().querySelector('[data-hub-bots-chip]')).toBeNull();
    expect(screen.queryByRole('button', { name: 'More tools' })).toBeNull();
    expect(screen.getByRole('link', { name: 'Bots 2 waiting for you' })).toBeInTheDocument();
  });
});

describe('a theme nav in the phone bar', () => {
  it('draws its tabs with their words, then More', async () => {
    await show('bottom', { nav: THEME });
    const bar = screen.getByRole('navigation');
    expect([...bar.querySelectorAll('a, button')].map((x) => x.textContent)).toEqual(['Start', 'Email', 'More']);
  });
  it('more "none" draws no More button', async () => {
    await show('bottom', { nav: { ...THEME, more: 'none' } });
    expect(screen.queryByRole('button', { name: 'More' })).toBeNull();
  });
});
