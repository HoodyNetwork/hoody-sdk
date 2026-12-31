// Who gets the focus handoff (handoff.ts): the shell of a theme does, the default Hub's shell does not (a resize there
// moves no focus). FULL is told by the identity of fullShell(), one object for every render.
import '@app/fixtures';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { createMemoryHistory, RouterProvider } from '@tanstack/react-router';
import { act, cleanup, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { definePage, type PageManifest } from '@kit/page';
import { buildSimple } from '@kit/theme/v3/documents';
import { canonicalText, readReadyMade } from '@kit/theme/v3/read';
import { buildPageRouter } from '../app/pageRouter';
import { AppShell } from './AppShell';
import { shellOf, type ShellDoc } from './grid/shellGrid';
import { __resetLoadSeams } from './resetLoad';

const handoff = vi.hoisted(() => ({ on: [] as boolean[] }));
vi.mock('./handoff', () => ({
  useFocusHandoff: (_ref: unknown, on: boolean) => {
    handoff.on.push(on);
  },
}));
vi.mock('../ask', () => ({
  AskPanel: () => null,
  focusAsk: () => false,
  askHasFocus: () => false,
  useAskWaiting: () => false,
  useOpenGates: () => new Set<string>(),
  useAskActivityLabel: () => ({ activity: null, label: '' }),
}));

const page = (id: string, name: string): PageManifest =>
  definePage({
    id,
    path: `/${id}`,
    title: 'title',
    layout: 'settings',
    load: async () => ({ default: () => <h1 data-hub-title tabIndex={-1}>{name}</h1> }),
    status: 'ready',
    sensitive: false,
    strings: { title: name },
  });

async function draw(shell?: ShellDoc) {
  const history = createMemoryHistory({ initialEntries: ['/home'] });
  const router = buildPageRouter([page('home', 'Home'), page('files', 'Files')], { queryClient: new QueryClient(), history }, (pages, routed) => (
    <AppShell pages={pages} dock={null} shell={shell}>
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
  await act(async () => {
    history.push('/files');
    await router.load();
  });
  await screen.findByRole('heading', { level: 1, name: 'Files' });
}

beforeEach(() => {
  __resetLoadSeams.set(false);
  handoff.on.length = 0;
});
afterEach(() => {
  cleanup();
  localStorage.clear();
  sessionStorage.clear();
});

describe('the focus handoff', () => {
  it('is off in the default Hub on every render, a route change included', async () => {
    await draw();
    expect(handoff.on.length).toBeGreaterThan(1);
    expect(new Set(handoff.on)).toEqual(new Set([false]));
  });
  it('is on under a theme\'s shell', async () => {
    const r = readReadyMade(canonicalText(buildSimple()));
    if (!r.ok) throw new Error(`simple refused: ${r.code}`);
    await draw(shellOf(r.value));
    expect(new Set(handoff.on)).toEqual(new Set([true]));
  });
});
