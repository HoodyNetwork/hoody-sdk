// Jump to lists New computer and Sign out.
// New computer opens the Computers page's own drawer (?get=1); Sign out runs the shell's one sign-out path
// (ShellData.signOut, the account menu's); one Escape closes the palette, with text in the field too.
import { createMemoryHistory, createRootRoute, createRouter, RouterProvider } from '@tanstack/react-router';
import { act, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import type { PageManifest } from '@kit/page';
import { foundRows, said } from './bar/find/rows.testkit';
import barStrings from './bar/strings.en.json';
import { CommandPalette } from './CommandPalette';
import { ShellDataProvider, type ShellData } from './context';
import strings from './strings.en.json';

let canAccount = true;
vi.mock('@core', async (load) => ({ ...(await load<typeof import('@core')>()), useCan: (cap: string) => cap !== 'account' || canAccount }));
vi.mock('./search/deep', () => ({ loadDeep: () => Promise.resolve([]) }));

const COMPUTERS = { id: 'computers', path: '/computers', title: 'title', strings: { title: 'Computers', nav: 'Computers' }, status: 'ready', nav: { icon: 'home', group: 'main', label: 'nav' } };
const ACCOUNT = { id: 'account', path: '/account', title: 'title', strings: { title: 'Account', nav: 'Account' }, status: 'ready', nav: { icon: 'home', group: 'main', label: 'nav' } };
const HOME = { id: 'home', path: '/home', title: 'title', strings: { title: 'Home', nav: 'Home' }, status: 'ready', nav: { icon: 'home', group: 'main', label: 'nav' } };

async function open(pages: readonly unknown[], shell: Partial<ShellData> = {}) {
  const onOpenChange = vi.fn();
  const router = createRouter({
    routeTree: createRootRoute({
      component: () => (
        <ShellDataProvider value={{ realms: [], realmId: 'all', computers: [], ...shell }}>
          <CommandPalette pages={pages as PageManifest[]} isOpen onOpenChange={onOpenChange} />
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
  return { navigate, onOpenChange };
}

const rows = foundRows;
const NEW_COMPUTER = strings['top.getComputer'];

describe('CommandPalette: New computer, Sign out, Escape', () => {
  it('"new computer" finds New computer; Enter opens the Computers page drawer', async () => {
    const { navigate, onOpenChange } = await open([HOME, COMPUTERS]);
    await userEvent.keyboard('new computer');
    expect(rows()).toEqual([NEW_COMPUTER]);
    await userEvent.keyboard('{Enter}');
    expect(onOpenChange).toHaveBeenCalledWith(false);
    expect(JSON.stringify(navigate.mock.calls[0]?.[0])).toContain('/computers?get=1');
  });

  it('a sign-in with an access key is told to sign in; Enter leads to Account', async () => {
    canAccount = false;
    try {
      const { navigate } = await open([HOME, COMPUTERS, ACCOUNT]);
      await userEvent.keyboard('new computer');
      expect(rows()[0]).toContain(NEW_COMPUTER);
      // In the row, and in the preview beside it.
      expect(screen.getAllByText(strings['top.getComputerKey']).length).toBeGreaterThan(0);
      await userEvent.keyboard('{Enter}');
      expect(JSON.stringify(navigate.mock.calls[0]?.[0])).toContain('/account');
    } finally {
      canAccount = true;
    }
  });

  it('"download hub" saves the Hub as one file where this Hoody has it, going nowhere; without it there is no such row', async () => {
    const saved: string[] = [];
    const click = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(function (this: HTMLAnchorElement) { saved.push(`${this.getAttribute('href')} ${this.download}`); });
    document.documentElement.setAttribute('data-hub-file', '1');
    try {
      const { navigate, onOpenChange } = await open([HOME]);
      await userEvent.keyboard('download hub');
      expect(rows()[0]).toBe('Download Hub (.html)');
      await userEvent.keyboard('{Enter}');
      expect(onOpenChange).toHaveBeenCalledWith(false);
      expect(saved).toEqual(['/auth/hoody-hub.html hoody-hub.html']);
      expect(navigate).not.toHaveBeenCalled();
    } finally { click.mockRestore(); document.documentElement.removeAttribute('data-hub-file'); }
  });

  it('no "download hub" where there is no file to save', async () => {
    await open([HOME]);
    await userEvent.keyboard('download hub');
    expect(rows()).toEqual([]);
  });

  it('"sdk" opens the public repository in a new tab', async () => {
    const opened = vi.spyOn(window, 'open').mockImplementation(() => null);
    try {
      await open([HOME]);
      await userEvent.keyboard('sdk');
      expect(rows()).toEqual([strings['social.github']]);
      await userEvent.keyboard('{Enter}');
      expect(opened.mock.calls[0]?.[0]).toBe('https://github.com/HoodyNetwork/hoody-sdk');
    } finally { opened.mockRestore(); }
  });

  it('a load that hides the Computers page offers no New computer', async () => {
    await open([HOME]);
    expect(rows().some((r) => r.includes(NEW_COMPUTER))).toBe(false);
    await userEvent.keyboard('new computer');
    expect(rows()).toEqual([]);
  });

  it('"sign out" and "logout" find Sign out; Enter closes the palette and asks the shell to sign out, once, going nowhere', async () => {
    const signOut = vi.fn();
    const { navigate, onOpenChange } = await open([HOME], { signOut });
    await userEvent.keyboard('logout');
    expect(rows()).toEqual(['Sign out']);
    await userEvent.clear(screen.getByRole('searchbox'));
    await userEvent.keyboard('sign out');
    expect(rows()).toEqual(['Sign out']);
    expect(signOut).not.toHaveBeenCalled();
    await userEvent.keyboard('{Enter}');
    expect(onOpenChange).toHaveBeenCalledWith(false);
    await waitFor(() => expect(signOut).toHaveBeenCalledTimes(1));
    expect(navigate).not.toHaveBeenCalled();
  });

  it('with nothing typed, the kind Pages and settings lists both under Commands', async () => {
    const first = await open([HOME, COMPUTERS], { signOut: () => {} });
    await userEvent.click(screen.getByRole('button', { name: barStrings['find.scope.pages'] }));
    const commands = within(screen.getByRole('group', { name: strings['palette.commands'] }));
    expect(commands.getAllByRole('menuitem').map(said)).toEqual(expect.arrayContaining([NEW_COMPUTER, 'Sign out']));
    expect(first.onOpenChange).not.toHaveBeenCalled();
  });

  it('a shell with no sign-out offers no Sign out', async () => {
    await open([HOME]);
    expect(rows().some((r) => r.includes('Sign out'))).toBe(false);
    await userEvent.keyboard('sign out');
    expect(rows()).toEqual([]);
  });

  it('one Escape closes the palette with text that matches nothing', async () => {
    const { onOpenChange } = await open([HOME]);
    await userEvent.keyboard('zzzzqq');
    expect(rows()).toEqual([]);
    expect(screen.getByText(barStrings['find.noMatch'])).toBeInTheDocument();
    expect(onOpenChange).not.toHaveBeenCalled();
    await userEvent.keyboard('{Escape}');
    expect(onOpenChange).toHaveBeenCalledWith(false);
  });

  it('one Escape closes the palette with a result listed', async () => {
    const { onOpenChange } = await open([HOME]);
    await userEvent.keyboard('home');
    expect(rows().length).toBeGreaterThan(0);
    await userEvent.keyboard('{Escape}');
    expect(onOpenChange).toHaveBeenCalledWith(false);
  });
});
