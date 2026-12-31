// A Hub without a theme draws its shell without reading a theme document: the strict reader and the resolver are not
// called for Full, for a person the API says nothing about, or on a reset load. Simple is read once, when it is drawn.
import '@app/fixtures';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { createMemoryHistory, RouterProvider } from '@tanstack/react-router';
import { act, cleanup, render, screen } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import { projectReadyTheme } from '@core/hubReadyTheme';
import { definePage } from '@kit/page';
import type * as Read from '@kit/theme/v3/read';

const calls = vi.hoisted(() => ({ read: 0, resolve: 0 }));
vi.mock('@kit/theme/v3/read', async (orig) => {
  const mod = await orig<typeof Read>();
  return {
    ...mod,
    readReadyMade: (...a: Parameters<typeof mod.readReadyMade>) => (calls.read++, mod.readReadyMade(...a)),
    resolve: (...a: Parameters<typeof mod.resolve>) => (calls.resolve++, mod.resolve(...a)),
  };
});
vi.mock('../ask', () => ({
  AskPanel: () => null,
  focusAsk: () => false,
  askHasFocus: () => false,
  useAskWaiting: () => false,
  useOpenGates: () => new Set<string>(),
  useAskActivityLabel: () => ({ activity: null, label: '' }),
}));

import { buildPageRouter } from '../app/pageRouter';
import { AppShell } from './AppShell';
import { recordReadyThemes } from './readyTheme';

const page = definePage({
  id: 'home', path: '/home', title: 'title', layout: 'settings', status: 'ready', sensitive: false, strings: { title: 'Home' },
  load: async () => ({ default: () => <h1 data-hub-title tabIndex={-1}>Home</h1> }),
  nav: { group: 'main', order: 0, icon: 'apps', label: 'title' },
} as never);

const off = recordReadyThemes();
afterEach(() => {
  off();
  cleanup();
});

it('Full is drawn without the reader; Simple reads its document when it is drawn', async () => {
  const router = buildPageRouter([page], { queryClient: new QueryClient(), history: createMemoryHistory({ initialEntries: ['/home'] }) }, (ps, routed) => (
    <AppShell pages={ps} dock={null}>
      {routed}
    </AppShell>
  ));
  await act(async () => {
    render(
      <QueryClientProvider client={new QueryClient()}>
        <RouterProvider router={router} />
      </QueryClientProvider>,
    );
    await router.load();
  });
  await screen.findByRole('heading', { level: 1, name: 'Home' });
  act(() => void projectReadyTheme('u1', { data: { hub_ready_theme: 'full', hub_ready_theme_rev: 1 } }));
  expect(calls).toEqual({ read: 0, resolve: 0 });
  act(() => void projectReadyTheme('u1', { data: { hub_ready_theme: 'simple', hub_ready_theme_rev: 2 } }));
  expect(calls.read).toBeGreaterThan(0);
});
