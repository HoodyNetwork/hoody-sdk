// Jump to finds a computer by its name. The shell's own list
// of computers (the top bar's) is searched by name; a row opens that computer on the Computers page.
import { createMemoryHistory, createRootRoute, createRouter, RouterProvider } from '@tanstack/react-router';
import { act, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { CoreQueryProvider } from '@core';
import type { PageManifest } from '@kit/page';
import { foundRows } from './bar/find/rows.testkit';
import { CommandPalette } from './CommandPalette';
import { ShellDataProvider, type ShellData } from './context';

vi.mock('./search/deep', () => ({ loadDeep: () => Promise.resolve([]) }));
// What a computer says of itself at the right is read live; no test here is about it.
vi.mock('./bar/ComputerPart', async (load) => ({ ...(await load<object>()), Now: () => null }));

const COMPUTERS = { id: 'computers', path: '/computers', title: 'title', strings: { title: 'Computers', nav: 'Computers' }, status: 'ready', nav: { icon: 'home', group: 'main', label: 'nav' } };
const HOME = { id: 'home', path: '/home', title: 'title', strings: { title: 'Home', nav: 'Home' }, status: 'ready', nav: { icon: 'home', group: 'main', label: 'nav' } };
const data: ShellData = {
  realms: [],
  realmId: 'all',
  computers: [
    { id: 'aaaaaaaaaaaaaaaaaaaa1111', name: 'devbox-rp-d' },
    { id: 'bbbbbbbbbbbbbbbbbbbb2222', name: 'devbox-w2-c1' },
    { id: 'cccccccccccccccccccc3333', name: 'build box' },
  ],
};

async function open(pages: readonly unknown[], shell: ShellData = data) {
  const router = createRouter({
    routeTree: createRootRoute({
      component: () => (
        <CoreQueryProvider>
          <ShellDataProvider value={shell}>
            <CommandPalette pages={pages as PageManifest[]} isOpen onOpenChange={() => {}} />
          </ShellDataProvider>
        </CoreQueryProvider>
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

const rows = foundRows;
/** The computers among them, by name: a row says its state beside it. */
const names = () => rows().flatMap((r) => /^(devbox-rp-d|devbox-w2-c1|build box)/.exec(r)?.[1] ?? []);

describe('CommandPalette: computers by name', () => {
  it('a computer stands on one line with its state; a place on it keeps its own name and says whose it is', async () => {
    await open([HOME, COMPUTERS], { ...data, computers: [{ id: 'dddddddddddddddddddd4444', name: 'devbox-up', running: true, lifecycle: 'running' }, ...data.computers.map((c) => ({ ...c, running: true, lifecycle: 'running' }))] as ShellData['computers'] });
    await userEvent.keyboard('devbox-up storage');
    const all = () => screen.getAllByRole('menuitem');
    await waitFor(() => expect(rows().join(' | ')).toContain('Storage'));
    const place = all().find((r) => r.textContent?.includes('Storage'))!;
    expect(place).toHaveTextContent('devbox-up');
    expect(place).not.toHaveTextContent('Running');
    expect(place.querySelector('[data-one-line]')).toBeNull();
    await userEvent.clear(screen.getByRole('searchbox'));
    await userEvent.keyboard('devbox');
    // The best match stands large; the ones below it on one line.
    await waitFor(() => expect(all().filter((r) => r.querySelector('[data-one-line]')).map((r) => r.textContent).join(' | ')).toMatch(/devbox-.*Running/));
  });
  it('a typed name lists that computer, marked as a computer, and Enter opens it on the Computers page', async () => {
    const navigate = await open([HOME, COMPUTERS]);
    await userEvent.keyboard('devbox-rp-d');
    // Others stand below it, as close matches.
    await waitFor(() => expect(names()[0]).toBe('devbox-rp-d'));
    expect(rows()[0]).toMatch(/^devbox-rp-d/);
    await userEvent.keyboard('{Enter}');
    expect(navigate).toHaveBeenCalled();
    expect(JSON.stringify(navigate.mock.calls[0]?.[0])).toContain('devbox-rp-d.aaaaaaaa1111');
  });

  it('the start of a name finds every computer it starts; the Computers page itself stays first for its own name', async () => {
    await open([HOME, COMPUTERS]);
    await userEvent.keyboard('devbox');
    await waitFor(() => expect(names()).toEqual(['devbox-rp-d', 'devbox-w2-c1']));
    await userEvent.clear(screen.getByRole('searchbox'));
    await userEvent.keyboard('devbox-w2');
    await waitFor(() => expect(names()).toEqual(['devbox-w2-c1']));
    await userEvent.clear(screen.getByRole('searchbox'));
    await userEvent.keyboard('computers');
    // The page row (it may end with its g-jump keys); no computer is named "computers".
    expect(rows()[0]).toMatch(/^Computers/);
    expect(rows().some((r) => r?.includes('devbox'))).toBe(false);
  });

  it('an empty field lists no computer', async () => {
    await open([HOME, COMPUTERS]);
    expect(rows().some((r) => r?.includes('devbox'))).toBe(false);
  });

  it('a load that hides the Computers page offers no computer row', async () => {
    await open([HOME]);
    await userEvent.keyboard('devbox-rp-d');
    expect(rows()).toEqual([]);
  });

  it('a computer that is not in the list: it says so, the list of computers is first, and no other computer stands for it', async () => {
    const navigate = await open([HOME, COMPUTERS]);
    await userEvent.keyboard('storage on borealis');
    await screen.findByRole('group', { name: 'No computer named “borealis” is listed' });
    expect(names()).toEqual([]);
    expect(rows()[0]).toMatch(/^Computers/);
    expect(screen.queryByRole('menuitem', { name: /^Ask/ })).toBeNull();
    await userEvent.keyboard('{Enter}');
    expect(JSON.stringify(navigate.mock.calls[0]?.[0])).not.toMatch(/devbox|build/);
  });
});
