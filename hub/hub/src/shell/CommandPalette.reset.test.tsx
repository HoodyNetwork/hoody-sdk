// "Theme: reset to default", one way back to the default Hub: offered only while a theme draws (FULL drawn: the palette is as
// today); Enter closes the palette, ends a drawing preview as 'reset' and loads this page again as a reset load
// (`?hub-theme=default`, the route kept), the Reset link's way.
import { createMemoryHistory, createRootRoute, createRouter, RouterProvider } from '@tanstack/react-router';
import { act, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { PageManifest } from '@kit/page';
import { CommandPalette } from './CommandPalette';
import { ShellDataProvider } from './context';

const end = vi.hoisted(() => ({ calls: [] as string[] }));
vi.mock('./search/deep', () => ({ loadDeep: () => Promise.resolve([]) }));
vi.mock('./themePreview', () => ({ endThemePreview: (why: string) => end.calls.push(why) }));

const HOME = { id: 'home', path: '/home', title: 'title', strings: { title: 'Home', nav: 'Home' }, status: 'ready', nav: { icon: 'home', group: 'main', label: 'nav' } };

async function open(themed: boolean) {
  const onOpenChange = vi.fn();
  const router = createRouter({
    routeTree: createRootRoute({
      component: () => (
        <ShellDataProvider value={{ realms: [], realmId: 'all', computers: [] }}>
          <CommandPalette pages={[HOME] as unknown as PageManifest[]} isOpen onOpenChange={onOpenChange} themed={themed} />
        </ShellDataProvider>
      ),
    }),
    history: createMemoryHistory({ initialEntries: ['/home'] }),
  });
  await act(async () => {
    render(<RouterProvider router={router} />);
    await router.load();
  });
  await userEvent.click(screen.getByRole('searchbox'));
  await act(async () => {});
  return { onOpenChange };
}
const rows = () => screen.queryAllByRole('menuitem').map((e) => e.textContent).filter((x) => !x?.startsWith('Nothing found'));

afterEach(() => {
  end.calls.length = 0;
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe('CommandPalette: Theme: reset to default', () => {
  it('FULL drawn (no theme): not offered', async () => {
    await open(false);
    await userEvent.keyboard('reset');
    expect(rows().some((r) => r?.includes('Theme: reset to default'))).toBe(false);
  });
  it('a theme drawn: "reset" and "default hub" find it; Enter ends a preview as reset and loads the reset load', async () => {
    const assign = vi.fn();
    vi.stubGlobal('location', { ...window.location, href: 'https://hub.test/auth/home#/home', assign });
    const { onOpenChange } = await open(true);
    await userEvent.keyboard('default hub');
    expect(rows()).toContain('Theme: reset to default');
    await userEvent.clear(screen.getByRole('searchbox'));
    await userEvent.keyboard('reset');
    expect(rows()[0]).toBe('Theme: reset to default');
    await userEvent.keyboard('{Enter}');
    expect(onOpenChange).toHaveBeenCalledWith(false);
    expect(end.calls).toEqual(['reset']);
    expect(assign).toHaveBeenCalledTimes(1);
    const to = new URL(String(assign.mock.calls[0]![0]), 'https://hub.test');
    expect(to.searchParams.get('hub-theme')).toBe('default');
    expect(to.hash).toBe('#/home');
  });
});
