// Plans in the menu: the filled tile only for somebody who pays for no server, from the first picture on, and never an ordinary entry
// that was the filled tile a moment ago.
import { createMemoryHistory, createRootRoute, createRouter, RouterProvider } from '@tanstack/react-router';
import { act, cleanup, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import type { PageManifest } from '@kit/page';
import type * as Core from '@core';
import { useSyncExternalStore } from 'react';
import { render } from './menu.testkit';
import { ShellDataProvider } from './context';
import { PagesProvider } from './pageLinks';
import { Sidebar } from './Sidebar';

const money = vi.hoisted(() => ({ now: {} as { pays?: boolean }, tell: new Set<() => void>() }));
const saved = vi.hoisted(() => ({ value: null as string | null, tell: new Set<() => void>() }));
const key = vi.hoisted(() => ({ whole: true }));
vi.mock('../pages/billing/bar', () => ({
  useBarMoney: () => useSyncExternalStore((f) => { money.tell.add(f); return () => { money.tell.delete(f); }; }, () => money.now),
}));
// The account's saved answer, without an account that is signed in.
vi.mock('@core', async (load) => ({
  ...(await load<typeof Core>()),
  useCan: () => key.whole,
  localSetting: (key: string) => ({ key, get: () => saved.value, set: (v: string) => { saved.value = v; saved.tell.forEach((f) => f()); return true; } }),
  useLocalSetting: () => [useSyncExternalStore((f) => { saved.tell.add(f); return () => { saved.tell.delete(f); }; }, () => saved.value), () => true],
}));

const page = (id: string, label: string) => ({ id, path: `/${id}`, title: label, strings: { [label]: label }, load: async () => ({ default: () => null }), status: 'ready', nav: { group: 'main', order: 0, icon: 'apps', label } });
const PAGES = [page('computers', 'Computers'), page('billing', 'Billing'), { ...page('plans', 'Plans'), nav: undefined }] as unknown as PageManifest[];

beforeEach(() => { localStorage.clear(); money.now = {}; saved.value = null; key.whole = true; });
afterEach(cleanup);

async function menu(drawer = false) {
  const Component = () => (
    <PagesProvider pages={PAGES}>
      <ShellDataProvider value={{ realms: [], realmId: 'all', computers: [] }}>
        <Sidebar pages={PAGES} collapsed={false} drawer={drawer} onToggleCollapsed={() => {}} onNavigate={() => {}} />
      </ShellDataProvider>
    </PagesProvider>
  );
  const router = createRouter({ routeTree: createRootRoute({ component: Component }), history: createMemoryHistory({ initialEntries: ['/computers'] }) });
  await act(async () => { render(<RouterProvider router={router} />); await router.load(); });
  return router;
}
const entry = () => document.querySelector<HTMLElement>('[data-hub-sidebar] a[href*="plans"]')!;
const filled = () => !!entry().querySelector('img');
const says = (now: { pays?: boolean }) => act(async () => { money.now = now; money.tell.forEach((f) => f()); await Promise.resolve(); });

it('nothing known yet: the ordinary entry, and the tile once it is known that nothing is paid', async () => {
  await menu();
  expect(entry()).toHaveTextContent('Plans');
  expect(filled()).toBe(false);
  await says({ pays: false });
  await waitFor(() => expect(filled()).toBe(true));
});

it('a paid server: the ordinary entry, also while a later read says nothing', async () => {
  money.now = { pays: true };
  await menu();
  await waitFor(() => expect(saved.value).toBe('1'));
  expect(filled()).toBe(false);
  await says({});
  expect(filled()).toBe(false);
});

it('the last answer is there from the first picture on', async () => {
  saved.value = '0';
  await menu();
  expect(filled()).toBe(true);
});

it('the tile stays until the next page is open, also when a server has been paid meanwhile', async () => {
  saved.value = '0';
  const router = await menu();
  await says({ pays: true });
  await waitFor(() => expect(saved.value).toBe('1'));
  expect(filled()).toBe(true);
  await act(async () => { router.history.push('/billing'); await router.load(); });
  await waitFor(() => expect(filled()).toBe(false));
});

it.each([[false, null], [true, null], [false, '0'], [true, '0']])('a sign-in with a limited key has no way to Plans (phone %s, last answer %s)', async (phone, value) => {
  key.whole = false;
  saved.value = value;
  await menu(phone);
  expect(document.querySelector('[data-hub-sidebar] a[href*="computers"]')).not.toBeNull();
  expect(entry()).toBeNull();
});

it.each([['0', true], ['1', false]])('on the phone it is one row of the menu (%s)', async (value, tile) => {
  saved.value = value;
  await menu(true);
  expect(document.querySelectorAll('[data-hub-sidebar] a[href*="plans"]')).toHaveLength(1);
  expect(filled()).toBe(tile);
});
