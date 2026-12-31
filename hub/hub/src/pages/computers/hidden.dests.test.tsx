// A place Computers sends people to that this load does not serve gets no control at all:
// with no classic Hub to fall back to, a shown control with no link would do nothing. Billing hidden: no
// Upgrade, no Pay now; Plans hidden (the machines for rent stand there): no Rent a server (header, empty list); Keys hidden: no
// Manage key; Guide hidden: no Learn; Logs hidden: no See logs in a failed computer's menu. Served, each one shows.
// eslint-disable-next-line no-restricted-imports -- a test harness for the Servers view, not page code
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
// eslint-disable-next-line no-restricted-imports -- a test harness for the Servers view, not page code
import { createMemoryHistory, createRootRoute, createRouter, RouterProvider } from '@tanstack/react-router';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type * as kitModule from '@kit';
import { act, render, renderPage, screen, userEvent, waitFor, within } from '@app/testing';
import { menuOf, pressIn } from './cards.testing';
import type { Computer, Server, Subscription } from './types';
import { computerMenu } from './parts/menu';
import { ServersView } from './parts/ServersView';
import page from './page';
import access from './parts/inside/access/strings.en.json';
import overview from './parts/inside/overview/strings.en.json';
import strings from './strings.en.json';

// The pages this load hides; a page test has no served list, so every other page counts as served.
const hidden = new Set<string>();
vi.mock('@kit', async (importOriginal) => {
  const orig = await importOriginal<typeof kitModule>();
  return {
    ...orig,
    usePageVisible: (id: string) => !hidden.has(id),
    usePageLink: (id: string) => (hidden.has(id) ? null : orig.usePageLink(id)),
  };
});
// The kit upgrade piece asks the shell itself whether billing is served.
vi.mock('../../shell/pageLinks', async (importOriginal) => {
  const orig = await importOriginal<{ usePageLink: (id: string) => unknown }>();
  return { ...orig, usePageLink: (id: string) => (hidden.has(id) ? null : orig.usePageLink(id)) };
});
afterEach(() => hidden.clear());

const button = (name: string) => screen.queryByRole('button', { name });
const upgrade = () => screen.queryByRole('link', { name: new RegExp(strings['srv.upgrade']) });

const SID = 'bbbbbbbbbbbbbbbbbbbbbbbb';
const full: Server = { id: SID, name: 'node-7', displayName: 'Swift Otter', place: 'Singapore', cc: 'SG', cpu: null, ram: null, disk: null, free: false, days: 38, status: 'active', cap: { used: 3, max: 3 } };
const owed: Subscription = { id: 's1', state: 'past_due', server_name: 'node-7', paid_through: '2026-10-20T00:00:00.000Z', auto_renew: true };

async function servers(rows: Server[], subs: Subscription[]) {
  const router = createRouter({
    routeTree: createRootRoute({
      component: () => (
        <ServersView servers={rows} subs={{ items: subs, more: false }} computers={[]} known={{ computers: true, subs: true }} loading={false} error={null} onRetry={() => {}} />
      ),
    }),
    history: createMemoryHistory({ initialEntries: ['/computers/servers'] }),
  });
  await act(async () => {
    render(
      <QueryClientProvider client={new QueryClient()}>
        <RouterProvider router={router} />
      </QueryClientProvider>,
    );
    await router.load();
  });
}

describe('Computers: places this load hides get no control', () => {
  it('Billing hidden: a full server offers no Upgrade and an overdue subscription no Pay now', async () => {
    hidden.add('billing');
    await servers([full], [owed]);
    await screen.findAllByText('Swift Otter');
    expect(upgrade()).toBeNull();
    expect(button(strings['sub.payNow'])).toBeNull();
  });

  it('Billing served: both show', async () => {
    await servers([full], [owed]);
    expect(await screen.findByRole('link', { name: new RegExp(strings['srv.upgrade']) })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: strings['sub.payNow'] })).toBeInTheDocument();
  });

  it('Billing served: an empty server list leaves Rent a server to the header, never a second one', async () => {
    await servers([], []);
    await screen.findByText(strings['srv.empty']);
    expect(button(strings['srv.market'])).toBeNull();
  });

  // Rent a server stands in the page's own menu, beside New computer.
  const headMenu = async () => {
    await userEvent.click(await screen.findByRole('button', { name: strings['head.more'] }, { timeout: 8000 }));
    return within(await screen.findByRole('menu')).getAllByRole('menuitem').map((m) => m.textContent ?? '');
  };

  it('Plans hidden: the page menu has no Rent a server', async () => {
    hidden.add('plans');
    await renderPage(page, { path: '/computers/servers' });
    expect(await headMenu()).not.toContain(strings['srv.market']);
    expect(button(strings['srv.market'])).toBeNull();
  });

  it.each(['/computers', '/computers/servers'])('Plans served: %s has Rent servers left of New computer, not a second time in the menu, and it goes to Plans', async (path) => {
    const r = await renderPage(page, { path });
    const rent = await screen.findByRole('button', { name: strings['srv.market'] }, { timeout: 8000 });
    expect(rent.compareDocumentPosition(screen.getAllByRole('button', { name: strings['action.get'] })[0]!) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(await headMenu()).not.toContain(strings['srv.market']);
    await userEvent.keyboard('{Escape}');
    await userEvent.click(await screen.findByRole('button', { name: strings['srv.market'] }));
    await waitFor(() => expect(r.router.state.location.pathname).toBe('/plans'));
  });

  // Manage key stands behind the key's own "More" on Access.
  const openSsh = async () => userEvent.click(await screen.findByRole('button', { name: /^SSH/, expanded: false }, { timeout: 8000 }));

  it('Keys served: the key\'s menu offers Manage key', async () => {
    await renderPage(page, { path: '/computers?sel=atlas.00a1&tab=connect' });
    await openSsh();
    await userEvent.click(await screen.findByRole('button', { name: access['ssh.more'] }, { timeout: 8000 }));
    expect(await screen.findByRole('menuitem', { name: strings['ssh.key.manage'] })).toBeInTheDocument();
  });

  it('Keys hidden: the key has no such menu', async () => {
    hidden.add('keys');
    await renderPage(page, { path: '/computers?sel=atlas.00a1&tab=connect' });
    await openSsh();
    await screen.findByRole('button', { name: strings['ssh.key.replace'] }, { timeout: 8000 });
    expect(button(access['ssh.more'])).toBeNull();
    expect(button(strings['ssh.key.manage'])).toBeNull();
  });

  // Access is explained and changed on the Permissions tab; the Overview keeps one line and a link there,
  // so How access works is gone from the Overview whether Guide is served or not.
  it('Guide served: Overview has no How access works (it moved to the Permissions tab)', async () => {
    await renderPage(page, { path: '/computers?sel=atlas.00a1' });
    await screen.findByRole('region', { name: overview['where.title'] }, { timeout: 8000 });
    expect(button(strings['fact.learn'])).toBeNull();
  });

  it('Guide hidden: Overview has no How access works', async () => {
    hidden.add('guide');
    await renderPage(page, { path: '/computers?sel=atlas.00a1' });
    await screen.findByRole('region', { name: overview['where.title'] }, { timeout: 8000 });
    expect(button(strings['fact.learn'])).toBeNull();
  });

  // The mounted menus (the table row's and the detail header's), on the fixtures' failed computer (ember).
  const menuItems = async () => within(await screen.findByRole('menu')).getAllByRole('menuitem').map((m) => m.textContent ?? '');

  it('Logs hidden: the table row menu of a failed computer has no See logs', async () => {
    hidden.add('logs');
    await renderPage(page, { path: '/computers' });
    await menuOf('ember');
    expect(await menuItems()).not.toContain(strings['menu.logs']);
  });

  it('Logs served: the table row menu offers See logs and it opens Logs on that computer', async () => {
    const { router } = await renderPage(page, { path: '/computers' });
    await pressIn('ember', strings['menu.logs']);
    await waitFor(() => expect(router.state.location.pathname).toBe('/logs'));
    expect(String((router.state.location.search as Record<string, unknown>).computer)).toMatch(/^ember/);
  });

  it('Logs hidden: the detail header menu of a failed computer has no See logs', async () => {
    const path = '/computers?sel=ember.00e5';
    hidden.add('logs');
    await renderPage(page, { path });
    await userEvent.click(await screen.findByRole('button', { name: strings['menu.actions'].replace('{{name}}', 'ember') }, { timeout: 8000 }));
    const items = await menuItems();
    for (const k of ['menu.logs', 'goto.logs'] as const) expect(items).not.toContain(strings[k]);
  });

  // There it stands among the other places of the computer, as "Logs".
  it('Logs served: the detail header menu offers Logs', async () => {
    await renderPage(page, { path: '/computers?sel=ember.00e5' });
    await userEvent.click(await screen.findByRole('button', { name: strings['menu.actions'].replace('{{name}}', 'ember') }, { timeout: 8000 }));
    expect(await menuItems()).toContain(strings['goto.logs']);
  });

  it('Logs hidden: a failed computer\'s menu has no See logs; served, it has (the builder)', () => {
    const failed = { id: 'c1', name: 'atlas', status: 'failed' } as Computer;
    const ids = (logs: boolean) => computerMenu(failed, 'all', false, (k: string) => k, () => {}, { terminal: true, logs }).map((e) => (e === '-' ? '-' : e.id));
    expect(ids(true)).toContain('logs');
    expect(ids(false)).not.toContain('logs');
  });
});
