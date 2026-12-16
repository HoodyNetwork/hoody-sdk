// Jump to finds a mailbox by its page's name too: a page's named things (Email's mailboxes, from its navCount
// reader) carry the page's title as the place they are in, so "orders email" finds orders@hoodymail.test, whose own
// words (orders, hoodymail, test) hold neither "email" nor "mail".
import { createMemoryHistory, createRootRoute, createRouter, RouterProvider } from '@tanstack/react-router';
import { act, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import type { PageManifest } from '@kit/page';
import { CommandPalette } from './CommandPalette';
import { ShellDataProvider, type ShellData } from './context';

vi.mock('./search/deep', () => ({ loadDeep: () => Promise.resolve([]) }));

const MAIL = {
  id: 'mail', path: '/mail', title: 'title', strings: { title: 'Email', nav: 'Email', count: '{{name}}, {{count}}', tip: '{{count}}' }, status: 'ready',
  nav: { icon: 'inbox', group: 'main', label: 'nav' },
  navCount: { load: () => Promise.resolve({ default: () => ({ total: 1, items: [{ id: 'm1', label: 'orders@hoodymail.test', to: '/mail?mb=m1' }] }) }), label: 'count', tip: 'tip' },
};
const shell: ShellData = { realms: [], realmId: 'all', computers: [] } as unknown as ShellData;

async function open() {
  const router = createRouter({
    routeTree: createRootRoute({ component: () => <ShellDataProvider value={shell}><CommandPalette pages={[MAIL] as unknown as PageManifest[]} isOpen onOpenChange={() => {}} /></ShellDataProvider> }),
    history: createMemoryHistory({ initialEntries: ['/mail'] }),
  });
  await act(async () => {
    render(<RouterProvider router={router} />);
    await router.load();
  });
  await userEvent.click(screen.getByRole('searchbox'));
  await act(async () => {});
}
const rows = () => screen.queryAllByRole('menuitem').map((e) => e.textContent);

describe('CommandPalette: a mailbox under its page', () => {
  it('"orders email" lists the mailbox, marked with its page', async () => {
    await open();
    await userEvent.keyboard('orders email');
    await waitFor(() => expect(rows()).toContain('orders@hoodymail.testEmail'));
  });
});
