// A computer's snapshots tab was called Backups until December 2026. Jump to finds it by its name and by the old word, in
// the languages the tab was shown in, and opens the current computer's tab (the Computers page's `?snapshots=1`).
import { createMemoryHistory, createRootRoute, createRouter, RouterProvider } from '@tanstack/react-router';
import { act, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import computersPage from '../pages/computers/page';
import computersStrings from '../pages/computers/strings.en.json';
import { CommandPalette } from './CommandPalette';
import { ShellDataProvider } from './context';

vi.mock('./search/deep', () => ({ loadDeep: () => Promise.resolve([]) }));

async function open() {
  const router = createRouter({
    routeTree: createRootRoute({
      component: () => (
        <ShellDataProvider value={{ realms: [], realmId: 'all', computers: [] }}>
          <CommandPalette pages={[computersPage]} isOpen onOpenChange={() => {}} />
        </ShellDataProvider>
      ),
    }),
    history: createMemoryHistory({ initialEntries: ['/home'] }),
  });
  await act(async () => {
    render(<RouterProvider router={router} />);
    await router.load();
  });
  const navigate = vi.spyOn(router, 'navigate');
  await userEvent.click(screen.getByRole('searchbox'));
  await act(async () => {}); // the index has loaded
  return navigate;
}
const rows = () => screen.queryAllByRole('menuitem').map((e) => e.textContent ?? '');

describe('CommandPalette: a computer\'s snapshots', () => {
  it.each(['Snapshots', 'Backups', 'backup', 'Sauvegardes', 'Sicherungen', 'バックアップ', '备份'])('"%s" finds them first; Enter opens them', async (word) => {
    const navigate = await open();
    await userEvent.type(screen.getByRole('searchbox'), word);
    expect(rows()[0]).toContain(computersStrings['cmd.snapshots']);
    await userEvent.keyboard('{Enter}');
    expect(JSON.stringify(navigate.mock.calls[0]?.[0])).toContain('/computers?snapshots=1');
  });
});
