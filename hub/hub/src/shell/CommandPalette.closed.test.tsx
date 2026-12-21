// A closed palette stays mounted (its index stays warm) and renders again on every page change. It must not build its
// rows, field or key guide then: those are made only while the overlay is drawn, once per render of the palette.
// Watched through the words it asks for: the field word is asked only while the contents are built, and the Get a
// computer word on every render of the palette.
import { createMemoryHistory, createRootRoute, createRoute, createRouter, RouterProvider } from '@tanstack/react-router';
import { act, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useMemo, useState } from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { PageManifest } from '@kit/page';
import type * as KitStrings from '@kit/strings';
import { CommandPalette } from './CommandPalette';

const words = vi.hoisted(() => ({ asked: [] as string[] }));

vi.mock('@kit/strings', async (importOriginal) => {
  const real = await importOriginal<typeof KitStrings>();
  return {
    ...real,
    useStrings: ((table: never) => {
      const t = real.useStrings(table) as (key: string, vars?: unknown) => string;
      return useMemo(
        () => (key: string, vars?: unknown) => {
          words.asked.push(key);
          return t(key, vars);
        },
        [t],
      );
    }) as typeof real.useStrings,
  };
});

const pages = [
  { id: 'home', path: '/home', title: 'home', strings: {}, status: 'ready', nav: { icon: 'home', group: 'main' } },
  {
    id: 'ai',
    path: '/ai',
    title: 'ai',
    strings: { 'cmd.spend': 'Spend' },
    status: 'ready',
    nav: { icon: 'home', group: 'main' },
    commands: [{ id: 'spend', label: 'cmd.spend', to: '/ai?section=spending' }],
  },
] as unknown as PageManifest[];

/** Words only built contents ask for: the field, the Pages head and the key guide. */
const BUILT = ['palette.placeholder', 'palette.pages', 'keys.move'];
/** How many times the contents were built, and how many times the palette rendered, since the last reset. */
const builds = () => words.asked.filter((k) => k === 'palette.placeholder').length;
const renders = () => words.asked.filter((k) => k === 'top.getComputer').length;

let setOpen: (open: boolean) => void = () => {};
function Host() {
  const [isOpen, set] = useState(false);
  setOpen = set;
  return <CommandPalette pages={pages} isOpen={isOpen} onOpenChange={set} />;
}

async function mount() {
  const root = createRootRoute({ component: Host });
  const home = createRoute({ getParentRoute: () => root, path: '/home' });
  const ai = createRoute({ getParentRoute: () => root, path: '/ai' });
  const router = createRouter({ routeTree: root.addChildren([home, ai]), history: createMemoryHistory({ initialEntries: ['/home'] }) });
  await act(async () => {
    render(<RouterProvider router={router} />);
    await router.load();
  });
  return router;
}

/** A page change as the address bar makes it (the app's own route names are not this test's two pages). */
async function go(router: Awaited<ReturnType<typeof mount>>, path: string) {
  await act(async () => {
    router.history.push(path);
    await vi.waitFor(() => expect(router.state.location.pathname).toBe(path));
  });
}

beforeEach(() => {
  words.asked.length = 0;
});

describe('CommandPalette while closed', () => {
  it('a page change renders it again without building its rows; opening builds them', async () => {
    const router = await mount();
    words.asked.length = 0;
    await go(router, '/ai');
    // It did render again for the new page...
    expect(renders()).toBeGreaterThan(0);
    // ...and built nothing a closed overlay never shows.
    expect(words.asked.filter((k) => BUILT.includes(k))).toEqual([]);

    await act(async () => setOpen(true));
    expect(await screen.findByRole('menuitem', { name: 'Spend' })).toBeInTheDocument();
    expect(words.asked).toEqual(expect.arrayContaining(BUILT));
  });

  it('open, then a row run: built once per render while open, never after it closed and the page changed', async () => {
    const router = await mount();
    words.asked.length = 0;
    await act(async () => setOpen(true));
    await screen.findByRole('menuitem', { name: 'Spend' });
    // The test DOM does not run the field's autoFocus on a portal mount: put the caret there as the open does.
    await userEvent.click(screen.getByRole('searchbox'));
    // Typing renders the palette again (a new list per text): each render builds the contents at most once, however
    // often the overlay draws them in between.
    await userEvent.keyboard('Spe');
    expect(builds()).toBeGreaterThan(0);
    expect(builds()).toBeLessThanOrEqual(renders());

    words.asked.length = 0;
    await userEvent.keyboard('{Enter}');
    await vi.waitFor(() => expect(router.state.location.pathname).toBe('/ai'));
    expect(screen.queryByRole('dialog')).toBeNull();
    // Closed and on the new page: rendered again, built nothing past the render that closed it.
    expect(renders()).toBeGreaterThan(0);
    words.asked.length = 0;
    await go(router, '/home');
    expect(renders()).toBeGreaterThan(0);
    expect(builds()).toBe(0);
  });
});
