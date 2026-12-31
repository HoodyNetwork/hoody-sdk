// Vitest: every server stands in front of its computers, one of unknown kind too; the Cards / List switch is one choice
// shared by the orders, kept on reload; a full server's card keeps its Upgrade button in the footer.
// eslint-disable-next-line no-restricted-imports -- a test harness for the Servers view, not page code
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
// eslint-disable-next-line no-restricted-imports -- a test harness for the Servers view, not page code
import { createMemoryHistory, createRootRoute, createRouter, RouterProvider } from '@tanstack/react-router';
import { afterEach, describe, expect, it } from 'vitest';
import { localSetting } from '@core';
import { act, render, renderPage, screen, userEvent, waitFor, within } from '@app/testing';
import type { Computer, Server, Usage } from './types';
import { computers } from './fixtures';
import { ComputersList } from './parts/ComputersList';
import { ServersView } from './parts/ServersView';
import page from './page';
import strings from './strings.en.json';

// The shared choice, read and written through core like the page does (core is ready only once a test runs).
const present = () => localSetting('hub.v3.table.present.computers-wall');
afterEach(() => {
  present().set(null);
});


const LONG = { timeout: 8000 };
/** A server's plate stands in front of its computers; its name leads to its own window. */
const plate = (name: string) => screen.findByRole('link', { name }, LONG);

describe('computers: the servers in front of their computers', () => {
  it('each server of the account has a plate with its place and what it costs', async () => {
    await renderPage(page, { path: '/computers/servers' });
    for (const name of ['Swift Otter', 'Bright Lynx', 'Vivid Hawk']) expect(await plate(name)).toBeInTheDocument();
    expect(document.body.textContent).toContain('Singapore');
  });

  it('a server whose answer does not say what it is stands there too, and is never called free', async () => {
    await renderPage(page, { path: '/computers/servers', state: 'serversKinds' });
    const group = (await plate('Oslo Lab')).closest('section, li, div') as HTMLElement;
    expect(within(group).queryByText('Free')).toBeNull();
  });
});

describe('computers: one Cards / List switch for the orders by server and by project', () => {
  // Kept on reload: the kit test reads a stored choice (Presentation.test.tsx); renderPage starts with clean storage.
  it('opens in Cards with nothing stored; List by server is List by project, and back', async () => {
    const { router } = await renderPage(page, { path: '/computers/servers' });
    await plate('Swift Otter');
    expect(present().get()).toBeNull();
    expect(screen.getByRole('radio', { name: 'Cards', checked: true })).toBeTruthy();
    expect(screen.queryByRole('columnheader')).toBeNull();
    await userEvent.click(screen.getByRole('radio', { name: 'List' }));
    expect((await screen.findAllByRole('columnheader', {}, LONG)).length).toBeGreaterThan(3);
    expect(present().get()).toBe('list');

    await act(async () => {
      router.history.push('/computers/projects');
    });
    await screen.findByRole('radio', { name: 'List', checked: true }, LONG);
    await userEvent.click(screen.getByRole('radio', { name: 'Cards' }));
    await waitFor(() => expect(screen.queryByRole('columnheader')).toBeNull(), LONG);
    expect(present().get()).not.toBe('list');
  }, 40000);

  // The list's usage read has no route yet (data.ts: usageAll is not wired), so the list is given readings directly.
  it('Show usage in Cards puts the CPU, RAM and disk readings in each card (three bars)', async () => {
    const first = computers[0] as Computer;
    const usage: Record<string, Usage | null> = { [first.id]: { cpu: 12, mem: { used: 1, total: 4 }, disk: { used: 10, total: 40 }, at: '2026-10-25T00:00:00Z' } };
    const router = createRouter({
      routeTree: createRootRoute({
        component: () => (
          <ComputersList computers={[first]} projects={[]} realms={[]} caps="all" currentId={undefined} loading={false} error={null} onRetry={() => {}} ops={{}} usage={usage} servers={[]} onAction={() => {}} onBulk={() => {}} empty={null} />
        ),
      }),
      history: createMemoryHistory({ initialEntries: ['/computers'] }),
    });
    await act(async () => {
      render(
        <QueryClientProvider client={new QueryClient()}>
          <RouterProvider router={router} />
        </QueryClientProvider>,
      );
      await router.load();
    });
    const meters = await within(screen.getByRole('table')).findAllByRole('meter');
    expect(meters).toHaveLength(3);
    for (const m of meters) expect(m.closest('article [data-card-usage]')).not.toBeNull();
  });

  it('a server card that is full keeps its upgrade in its footer', async () => {
    // A shared slice (a whole machine has nothing bigger to buy, so it gets none).
    const full: Server = { id: 'bbbbbbbbbbbbbbbbbbbbbbbb', name: 'node-7', place: 'Singapore', cc: 'SG', cpu: null, ram: null, disk: null, free: false, kind: 'subserver', days: 38, status: 'active', cap: { used: 3, max: 3 } };
    const router = createRouter({
      routeTree: createRootRoute({
        component: () => <ServersView servers={[full]} subs={undefined} computers={[]} known={{ computers: true, subs: true }} loading={false} error={null} onRetry={() => {}} />,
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
    const btn = await screen.findByRole('link', { name: new RegExp(strings['srv.upgrade']) });
    expect(btn).toHaveAttribute('data-upgrade', 'full');
    expect(btn.closest('[class*="allowance"]')).not.toBeNull();
    expect(within(btn.closest('[data-row-id]') as HTMLElement).getByText('Paid · Singapore', { selector: 'strong' })).toBeTruthy();
  });
});
