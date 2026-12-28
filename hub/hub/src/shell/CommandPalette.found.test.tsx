// Jump to finds an app by its name: typing "firefox" offers "Open an app: Firefox". What there is to find is said by a
// page's own searchFind reader (the app launcher's: the computer's own lists, never a list of words here); the shell
// loads it on its own, never the page, asks it only while text is typed, and draws nothing of it while it loads, fails
// or finds nothing. A row leads to the launcher with that name typed: an address alone never starts a program.
// drawn: when the page's reader is loaded and asked depends on what is typed into the open search, which only a drawn one shows
import { createMemoryHistory, createRootRoute, createRouter, RouterProvider } from '@tanstack/react-router';
import { act, cleanup, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import type { PageManifest } from '@kit/page';
import { CommandPalette } from './CommandPalette';
import { ShellDataProvider } from './context';

vi.mock('./search/deep', () => ({ loadDeep: () => Promise.resolve([]) }));

const HOME = { id: 'home', path: '/home', title: 'title', strings: { title: 'Home', nav: 'Home' }, status: 'ready', nav: { icon: 'home', group: 'main', label: 'nav' } };
const PROGRAMS = { id: 'programs', path: '/programs', title: 'title', strings: { title: 'Programs & apps', nav: 'Programs & apps' }, status: 'ready', nav: { icon: 'programs', group: 'build', label: 'nav' } };
const TO = '/programs?tab=apps&launch=1&launchq=Firefox';
const FOUND = [
  { id: 'firefox', label: 'Open an app: Firefox', to: TO, icon: 'apps', where: 'atlas' },
  { id: 'away', label: 'Open an app: Fire elsewhere', to: 'https://example.invalid/' }, // no page of this Hub: never a row
];
const finder = (hook: (q: string) => unknown) => ({ id: 'apps', path: '/apps', title: 'title', strings: { title: 'Apps' }, status: 'ready', searchFind: { load: () => Promise.resolve({ default: hook }) } });

async function open(pages: readonly unknown[]) {
  const router = createRouter({
    routeTree: createRootRoute({
      component: () => (
        <ShellDataProvider value={{ realms: [], realmId: 'r1', computers: [] }}>
          <CommandPalette pages={pages as PageManifest[]} isOpen onOpenChange={() => {}} />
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
  await act(async () => {});
  return navigate;
}
const rows = () => screen.queryAllByRole('menuitem').map((e) => e.textContent).filter((x) => !x?.startsWith('Nothing found'));

describe('CommandPalette: a thing a page finds for the typed words', () => {
  it('typing an app name lists it with its computer, and Enter goes to the launcher with the name', async () => {
    const asked: string[] = [];
    const navigate = await open([HOME, PROGRAMS, finder((q) => (asked.push(q), q === 'firefox' ? FOUND : null))]);
    expect(asked, 'nothing is asked on an empty field').toEqual([]);
    await userEvent.keyboard('firefox');
    await waitFor(() => expect(rows()).toEqual(['Open an app: Firefoxatlas']));
    await userEvent.keyboard('{Enter}');
    expect(navigate.mock.calls[0]?.[0]).toMatchObject({ href: TO });
  });

  it('nothing found, a reader that throws and one that answers no list add no row and break nothing', async () => {
    for (const hook of [() => null, () => { throw new Error('x'); }, () => ({ id: 'firefox' })]) {
      await open([HOME, PROGRAMS, finder(hook)]);
      await userEvent.keyboard('firefox');
      await act(async () => {});
      expect(rows()).toEqual([]);
      await userEvent.clear(screen.getByRole('searchbox'));
      await userEvent.keyboard('home');
      expect(rows()).toHaveLength(1);
      expect(rows()[0]).toMatch(/^Home/);
      cleanup();
    }
  });
});
