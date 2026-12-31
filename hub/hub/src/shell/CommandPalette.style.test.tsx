// The looks (Style) and light, dark and system in the search: found by name and by the words for them, drawn and saved
// at once; the ones chosen now are not listed, and none is while a preview draws (no preference changes then).
// drawn: the order of the results across pages, computers and looks is put together in the drawn search, and Enter runs there
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { createMemoryHistory, createRootRoute, createRouter, RouterProvider } from '@tanstack/react-router';
import { act, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { PageManifest } from '@kit/page';
import { CommandPalette } from './CommandPalette';
import { ShellDataProvider } from './context';
import { DEFAULT_LOOK } from './looks';
import { useShellPrefs } from './prefs';

const preview = vi.hoisted(() => ({ on: false }));
vi.mock('./search/deep', () => ({ loadDeep: () => Promise.resolve([]) }));
vi.mock('@core/themeApply', async (real) => ({ ...(await real<object>()), themePreviewLive: () => preview.on }));

const HOME = { id: 'home', path: '/home', title: 'title', strings: { title: 'Home', nav: 'Home' }, status: 'ready', nav: { icon: 'home', group: 'main', label: 'nav' } };
let computers: { id: string; name: string }[] = [];
let set: ReturnType<typeof useShellPrefs>;
function Prefs() {
  set = useShellPrefs();
  return null;
}

async function open(...more: Array<typeof HOME>) {
  const onOpenChange = vi.fn();
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const router = createRouter({
    routeTree: createRootRoute({
      component: () => (
        <QueryClientProvider client={client}>
          <ShellDataProvider value={{ realms: [], realmId: 'all', computers: computers as never }}>
            <Prefs />
            <CommandPalette pages={[HOME, ...more] as unknown as PageManifest[]} isOpen onOpenChange={onOpenChange} />
          </ShellDataProvider>
        </QueryClientProvider>
      ),
    }),
    history: createMemoryHistory({ initialEntries: ['/home'] }),
  });
  await act(async () => {
    render(<RouterProvider router={router} />);
    await router.load();
  });
  act(() => {
    set.setLook('studio');
    set.setTheme('light');
  });
  await userEvent.click(screen.getByRole('searchbox'));
  await act(async () => {});
  return onOpenChange;
}
const type = async (text: string) => {
  await userEvent.clear(screen.getByRole('searchbox'));
  await userEvent.keyboard(text);
};
const keys = () => screen.queryAllByRole('menuitem').map((e) => e.dataset.key ?? '');

beforeEach(() => {
  preview.on = false;
  computers = [];
});
afterEach(() => window.localStorage.clear());

describe('CommandPalette: Style, light and dark', () => {
  it.each(['theme', 'style', 'look', 'colors', 'colours'])('"%s" finds the looks, not the one chosen now', async (words) => {
    await open();
    await type(words);
    expect(keys()).toEqual(expect.arrayContaining(['look:hoody', 'look:paper', 'look:swiss']));
    expect(keys()[0]).toBe(words === 'theme' ? 'mode:dark' : `look:${DEFAULT_LOOK}`);
    expect(keys().includes('mode:system')).toBe(words === 'theme');
    expect(keys()).not.toContain('look:studio');
    expect(keys()).not.toContain('mode:light');
  });

  it.each(['dark mode', 'night mode', 'night', 'dark theme'])('"%s" finds Dark and no look', async (words) => {
    await open();
    await type(words);
    expect(keys()[0]).toBe('mode:dark');
    expect(keys().filter((k) => k.startsWith('look:'))).toEqual([]);
  });

  it('while dark is on, "dark mode" offers no look in its place', async () => {
    await open();
    act(() => set.setTheme('dark'));
    for (const words of ['dark mode', 'night mode', 'dark theme']) {
      await type(words);
      expect(keys().filter((k) => /^(look|mode):/.test(k)), words).toEqual([]);
    }
    for (const words of ['light mode', 'theme']) {
      await type(words);
      expect(keys()[0], words).toBe('mode:light');
    }
  });

  it('with neither chosen, "light mode" offers Light alone', async () => {
    await open();
    act(() => set.setTheme('system'));
    await type('light mode');
    expect(keys().filter((k) => k.startsWith('mode:'))).toEqual(['mode:light']);
  });

  it('a page found by name goes before a look of the same name, and a common word lists the styles last', async () => {
    await open({ ...HOME, id: 'paper', path: '/paper', strings: { title: 'Paper', nav: 'Paper' } }, { ...HOME, id: 'mode', path: '/mode', strings: { title: 'Performance mode', nav: 'Mode' } });
    await type('paper');
    expect(keys().slice(0, 2)).toEqual(['page:paper', 'look:paper']);
    await type('mode');
    expect(keys()[0]).toBe('page:mode');
  });

  it('the product\'s name finds what is called so before the look of that name', async () => {
    await open({ ...HOME, id: 'guide', path: '/guide', strings: { title: 'What is Hoody?', nav: 'Guide' } });
    await type('hoody');
    // The page first, then the SDK's row, which is called so too; the look after both.
    expect(keys().slice(0, 3)).toEqual(['page:guide', 'do:sdk', 'look:hoody']);
  });

  it('a look goes after a computer, a page and a page\'s own words, for two letters and for its whole name', async () => {
    computers = [{ id: 'c1', name: 'staging box' }, { id: 'c2', name: 'my paper mill' }];
    await open(
      { ...HOME, id: 'storage', path: '/storage', strings: { title: 'Storage', nav: 'Storage' } },
      { ...HOME, id: 'computers', path: '/computers', strings: { title: 'Computers', nav: 'Computers' } },
    );
    for (const [words, found] of [['st', ['computer:c1', 'page:storage']], ['paper', ['computer:c2']]] as const) {
      await type(words);
      const all = keys();
      const look = all.findIndex((k) => k.startsWith('look:'));
      expect(look).toBeGreaterThan(0);
      for (const k of found) expect(all.slice(0, look)).toContain(k);
    }
  });

  it.each(['day', 'back', 'block'])('"%s" is no word for light or dark', async (words) => {
    await open();
    await type(words);
    expect(keys().filter((k) => k.startsWith('mode:'))).toEqual([]);
    act(() => set.setTheme('dark'));
    expect(keys().filter((k) => k.startsWith('mode:'))).toEqual([]);
  });

  it('Enter draws the look and saves it', async () => {
    const onOpenChange = await open();
    await type('paper');
    expect(keys()[0]).toBe('look:paper');
    await userEvent.keyboard('{Enter}');
    expect(onOpenChange).toHaveBeenCalledWith(false);
    expect(document.documentElement.getAttribute('data-hx-look')).toBe('paper');
    expect(window.localStorage.getItem('hub_look_v1')).toBe('paper');
  });

  it('Enter draws dark and saves it', async () => {
    const onOpenChange = await open();
    await type('dark');
    expect(keys()[0]).toBe('mode:dark');
    await userEvent.keyboard('{Enter}');
    expect(onOpenChange).toHaveBeenCalledWith(false);
    expect(document.documentElement.getAttribute('data-hx-theme')).toBe('dark');
    expect(window.localStorage.getItem('hub_theme_v1')).toBe('dark');
  });

  it('while a preview draws none is offered', async () => {
    await open();
    preview.on = true;
    await type('dark mode');
    expect(keys().filter((k) => /^(look|mode):/.test(k))).toEqual([]);
  });
});
