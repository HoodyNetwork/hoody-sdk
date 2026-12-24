// What the shell draws of a tier the reader accepts but the shell cannot draw as written.
// Each is drawn as the tier says, or as the one documented
// fallback (grid/shellGrid.ts drawnTier):
// - a tier whose areas leave out `side` draws no sidebar (it fell into an implicit grid track);
// - a phone tier with tabbar "none" draws no tab bar;
// - a phone tier with navAt "inline" draws the drawer (the sidebar's place is set by width in CSS), its track 0;
// - ask "none" draws no dock, not even when Ask is opened; ask "page" draws FULL's mode for the width.
// Each case is checked against FULL at the same width, so the test fails if the shell stops drawing the part at all.
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { createMemoryHistory, RouterProvider } from '@tanstack/react-router';
import { act, cleanup, render, screen } from '@testing-library/react';
import type { ReactElement } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { openAskDock, useAskDock } from '@kit/ask';
import { previewTheme } from '@core/themeApply';
import { definePage, type PageManifest } from '@kit/page';
import { CURRENT } from '@kit/theme/v3/catalogue';
import { buildFull } from '@kit/theme/v3/documents';
import { canonicalText, readReadyMade } from '@kit/theme/v3/read';
import { buildPageRouter } from '../app/pageRouter';
import { AppShell } from './AppShell';
import { drawnTier, fullShell, type ShellTier, type TierId } from './grid/shellGrid';
import { installThemeApply } from './themePreview';

vi.mock('../ask', () => ({
  AskPanel: () => null,
  focusAsk: () => false,
  askHasFocus: () => false,
  useAskWaiting: () => false,
  useAskActivityLabel: () => ({ activity: null, label: '' }),
}));

// eslint-disable-next-line @typescript-eslint/no-explicit-any -- a test edits the canonical JSON by path
type Doc = Record<string, any>;
const fullJson = (): Doc => JSON.parse(canonicalText(buildFull(CURRENT))) as Doc;
function read(d: Doc) {
  const r = readReadyMade(canonicalText(d as never));
  if (!r.ok) throw new Error(`refused: ${r.code} at ${r.path}`);
  return r.value;
}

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
const page = (id: string, name: string): PageManifest =>
  definePage({ id, path: `/${id}`, title: 'title', layout: 'settings', load: async () => ({ default: titled(name) }), status: 'ready', sensitive: false, strings: { title: name } });

/** Closes Ask when the test ends (the dock's state is kept for the process). */
function AskCloser({ on }: { on: { close?: () => void } }) {
  on.close = useAskDock().close;
  return null;
}
const ask: { close?: () => void } = {};

async function shellAt(width: number) {
  setViewport(width);
  const history = createMemoryHistory({ initialEntries: ['/home'] });
  const router = buildPageRouter([page('home', 'Home')], { queryClient: new QueryClient(), history }, (pages, routed) => (
    <AppShell pages={pages} dock={<p data-test-dock="">dock</p>}>
      <AskCloser on={ask} />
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
const shellEl = () => document.querySelector<HTMLElement>('[data-hub-shell]')!;
const cols = () => shellEl().style.gridTemplateColumns;
const sidebar = () => document.querySelector('[data-hub-sidebar]');
const tabbar = () => document.querySelector('[data-hub-tabbar]');
const dock = () => document.querySelector('[data-test-dock]');

const offs: Array<() => void> = [];
afterEach(() => {
  act(() => ask.close?.());
  while (offs.length) offs.pop()!();
  cleanup();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  localStorage.clear();
  sessionStorage.clear();
});

/** Draws `d` as a preview over FULL at `width`. */
async function drawn(width: number, d: Doc | null) {
  offs.push(installThemeApply());
  await shellAt(width);
  if (d) act(() => void previewTheme(read(d)));
}

describe('drawnTier (one answer for the grid, the controller and the regions)', () => {
  const tiers = fullShell().tiers as unknown as Record<TierId, ShellTier>;
  it('FULL draws exactly as written at every tier', () => {
    for (const t of ['phone', 'tablet', 'desktop', 'wide'] as const) expect(drawnTier(tiers[t], t)).toBe(tiers[t]);
  });
  it('page -> FULL\'s mode for the width; none stays none; navAt and tabbar follow the width', () => {
    expect(drawnTier({ ...tiers.desktop, ask: 'page' }, 'desktop').ask).toBe('push');
    expect(drawnTier({ ...tiers.tablet, ask: 'page' }, 'tablet').ask).toBe('overlay');
    expect(drawnTier({ ...tiers.phone, ask: 'page' }, 'phone').ask).toBe('sheet');
    expect(drawnTier({ ...tiers.desktop, ask: 'none' }, 'desktop').ask).toBe('none');
    expect(drawnTier({ ...tiers.phone, navAt: 'inline' }, 'phone').navAt).toBe('drawer');
    expect(drawnTier({ ...tiers.desktop, navAt: 'drawer' }, 'desktop').navAt).toBe('inline');
    expect(drawnTier({ ...tiers.desktop, tabbar: 'tabs' }, 'desktop').tabbar).toBe('none');
    expect(drawnTier({ ...tiers.phone, tabbar: 'none' }, 'phone').tabbar).toBe('none');
  });
});

describe('a tier without side draws no sidebar', () => {
  const noSide = () => {
    const d = fullJson();
    const t = d.layout.shell.tiers.desktop;
    t.areas = [['notice', 'notice'], ['top', 'top'], ['line', 'line'], ['main', 'dock']];
    t.cols = ['fr', { runtime: 'dock' }];
    return d;
  };
  it('FULL at 1440 draws the sidebar', async () => {
    await drawn(1440, null);
    expect(sidebar()).not.toBeNull();
  });
  it('the tier without side at 1440: no sidebar', async () => {
    await drawn(1440, noSide());
    expect(sidebar()).toBeNull();
    expect(cols()).toBe('minmax(0, 1fr) 0');
  });
});

describe('a phone tier with tabbar "none" draws no tab bar; navAt "inline" draws the drawer', () => {
  it('FULL at 375 draws the tab bar', async () => {
    await drawn(375, null);
    expect(tabbar()).not.toBeNull();
  });
  it('tabbar "none" + navAt "inline" at 375: no tab bar, the sidebar track 0 (the nav is the drawer)', async () => {
    const d = fullJson();
    const t = d.layout.shell.tiers.phone;
    t.navAt = 'inline';
    t.tabbar = 'none';
    t.areas = [['notice', 'notice'], ['top', 'top'], ['line', 'line'], ['side', 'main']];
    t.cols = [{ runtime: 'sidebar' }, 'fr'];
    await drawn(375, d);
    expect(tabbar()).toBeNull();
    expect(cols()).toBe('0 minmax(0, 1fr)');
  });
});

describe('ask "none" draws no dock; ask "page" draws FULL\'s mode', () => {
  const withAsk = (mode: string) => {
    const d = fullJson();
    d.layout.shell.tiers.desktop.ask = mode;
    return d;
  };
  it('FULL at 1440: Ask opens the push dock', async () => {
    await drawn(1440, null);
    act(() => void openAskDock());
    expect(dock()).not.toBeNull();
    expect(cols().endsWith('var(--dock-cur)')).toBe(true);
  });
  it('ask "none" at 1440: Ask opened draws no dock, its track stays 0', async () => {
    await drawn(1440, withAsk('none'));
    act(() => void openAskDock());
    expect(dock()).toBeNull();
    expect(cols().endsWith(' 0')).toBe(true);
  });
  it('ask "page" at 1440: drawn as FULL\'s push dock', async () => {
    await drawn(1440, withAsk('page'));
    act(() => void openAskDock());
    expect(dock()).not.toBeNull();
    expect(cols().endsWith('var(--dock-cur)')).toBe(true);
  });
});
