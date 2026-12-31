// The account's ready-made theme in the shell: "simple" draws SIMPLE's nav (its own list, the rest in More tools) and
// its shell; "full", no value or a reset load draw FULL; an account ending forgets it, a realm switch keeps it; a shell
// the caller gives and a preview come first.
import '@app/fixtures';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { createMemoryHistory, RouterProvider } from '@tanstack/react-router';
import { act, cleanup, render, screen } from '@testing-library/react';
import type { ReactElement } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { projectReadyTheme } from '@core/hubReadyTheme';
import { wipe } from '@core/realm';
import { definePage, type PageManifest } from '@kit/page';
import { buildPageRouter } from '../app/pageRouter';
import { AppShell } from './AppShell';
import { fullShell } from './grid/shellGrid';
import { recordReadyThemes, simpleShellTheme } from './readyTheme';
import { __resetLoadSeams } from './resetLoad';

vi.mock('../ask', () => ({
  AskPanel: () => null,
  focusAsk: () => false,
  askHasFocus: () => false,
  useAskWaiting: () => false,
  useOpenGates: () => new Set<string>(),
  useAskActivityLabel: () => ({ activity: null, label: '' }),
}));

function setViewport(w: number) {
  Object.defineProperty(window, 'innerWidth', { configurable: true, value: w });
  vi.stubGlobal('matchMedia', (q: string) => {
    const m = /\(width\s*(<|>=)\s*(\d+)px\)/.exec(q);
    return {
      matches: m ? (m[1] === '<' ? w < Number(m[2]) : w >= Number(m[2])) : false,
      media: q,
      addEventListener: () => {},
      removeEventListener: () => {},
      addListener: () => {},
      removeListener: () => {},
      onchange: null,
      dispatchEvent: () => false,
    };
  });
}
const titled = (name: string) =>
  function Page(): ReactElement {
    return (
      <h1 data-hub-title tabIndex={-1}>
        {name}
      </h1>
    );
  };
const page = (id: string, name: string, group = 'main', order = 0): PageManifest =>
  definePage({ id, path: `/${id}`, title: 'title', layout: 'settings', load: async () => ({ default: titled(name) }), status: 'ready', sensitive: false, strings: { title: name }, nav: { group, order, icon: 'apps', label: 'title' } } as never);

async function shell(o: { given?: boolean } = {}) {
  setViewport(1440);
  const history = createMemoryHistory({ initialEntries: ['/home'] });
  const pages = [page('home', 'Home'), page('mail', 'Email'), page('programs', 'Programs', 'build', 10)];
  const router = buildPageRouter(pages, { queryClient: new QueryClient(), history }, (ps, routed) => (
    <AppShell pages={ps} dock={null} shell={o.given ? fullShell() : undefined}>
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
}
const me = (ready: string, rev: number) => ({ data: { hub_ready_theme: ready, hub_ready_theme_rev: rev } });
const moreTools = () => screen.queryByRole('button', { name: 'More tools' });

const offs: Array<() => void> = [];
let rev = 100;
beforeEach(() => {
  __resetLoadSeams.set(false);
  localStorage.clear();
  localStorage.setItem('hub.v3.shell', JSON.stringify({ collapsed: false }));
  offs.push(recordReadyThemes());
});
afterEach(() => {
  while (offs.length) offs.pop()!();
  cleanup();
  vi.unstubAllGlobals();
  localStorage.clear();
  __resetLoadSeams.set(false);
});

describe('the account\'s ready-made theme', () => {
  it('SIMPLE reads through the v3 reader into a shell, FULL\'s frame and its own nav', () => {
    const t = simpleShellTheme();
    // The SIMPLE document as it ships: AI is in its first group.
    expect(t.nav.groups.map((g) => g.entries.map((e) => e.id))).toEqual([
      ['home', 'ai', 'computers', 'files', 'bots', 'mail'],
      ['billing', 'account'],
      ['guide', 'support'],
    ]);
    expect(simpleShellTheme()).toBe(t);
  });
  it('"simple" draws SIMPLE (More tools holds the rest); "full" draws FULL again', async () => {
    await shell();
    expect(moreTools()).toBeNull();
    act(() => void projectReadyTheme('u1', me('simple', ++rev)));
    expect(moreTools()).not.toBeNull();
    act(() => void projectReadyTheme('u1', me('full', ++rev)));
    expect(moreTools()).toBeNull();
  });
  it('a reset load draws FULL whatever the account says', async () => {
    __resetLoadSeams.set(true);
    projectReadyTheme('u2', me('simple', ++rev));
    await shell();
    expect(moreTools()).toBeNull();
  });
  it('an account ending forgets it; a realm switch keeps it', async () => {
    projectReadyTheme('u3', me('simple', ++rev));
    await shell();
    expect(moreTools()).not.toBeNull();
    act(() => wipe('switch'));
    expect(moreTools()).not.toBeNull();
    act(() => wipe('logout'));
    expect(moreTools()).toBeNull();
  });
  it('a shell the caller gives comes before it', async () => {
    projectReadyTheme('u4', me('simple', ++rev));
    await shell({ given: true });
    expect(moreTools()).toBeNull();
  });
});
