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
import { act, cleanup, render, screen, within } from '@testing-library/react';
import type { ReactElement } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { openAskDock, useAskDock } from '@kit/ask';
import { previewTheme } from '@core/themeApply';
import { HUB_LANGUAGES } from '@kit/lang';
import '../app/fixtures'; // the shell reads the sample data
import { definePage, type PageManifest } from '@kit/page';
import { CURRENT } from '@kit/theme/v3/catalogue';
import { buildFull } from '@kit/theme/v3/documents';
import { canonicalText, readReadyMade } from '@kit/theme/v3/read';
import { buildPageRouter } from '../app/pageRouter';
import { AppShell } from './AppShell';
import { drawnTier, fullShell, type ShellTier, type TierId } from './grid/shellGrid';
import words from './strings.en.json';
import { installThemeApply } from './themePreview';

vi.mock('../ask', () => ({
  AskPanel: () => null,
  focusAsk: () => false,
  askHasFocus: () => false,
  useAskWaiting: () => false,
  useOpenGates: () => new Set<string>(),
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
  definePage({ id, path: `/${id}`, title: 'title', nav: { group: 'main', order: 0, icon: 'hoody-overview', label: 'title' }, layout: 'settings', load: async () => ({ default: titled(name) }), status: 'ready', sensitive: false, strings: { title: name } });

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

describe('the top bar draws the parts the tier names, and the account menu always', () => {
  const bar = () => document.querySelector('header')!;
  /** The controls in the bar, by their names. Not the hidden one the kit's Popover keeps where it has no button of its own. */
  const names = () => [...bar().querySelectorAll('button:not([hidden]), a')].map((x) => x.getAttribute('aria-label') ?? x.textContent ?? '');
  /** The search field: the Hub's own bar marks its place, a design's bar the field's width step. */
  const field = () => bar().querySelector('[data-hub-bar-field] button, [data-step]');
  const account = () => screen.queryByRole('button', { name: words['top.account'] });
  const withZones = (zones: string[]) => {
    const d = fullJson();
    d.layout.shell.tiers.desktop.topbar = zones;
    return d;
  };
  it('every part at 1440 draws the same bar as a Hub without a design', async () => {
    await drawn(1440, null);
    const before = names();
    expect(field()).not.toBeNull();
    expect(before).toContain(words['top.ask']);
    act(() => void previewTheme(read(withZones(['brand', 'context', 'palette', 'actions', 'account']))));
    expect(names()).toEqual(before);
  });
  it('only the search field: no pickers, no AI, the account menu stays', async () => {
    await drawn(1440, null);
    const before = names().length;
    act(() => void previewTheme(read(withZones(['palette', 'account']))));
    expect(field()).not.toBeNull();
    expect(names()).toHaveLength(2);
    expect(before).toBeGreaterThan(2);
    expect(account()).not.toBeNull();
  });
  it('a design that leaves the account out still has it, and nothing else', async () => {
    await drawn(1440, withZones(['brand']));
    expect(field()).toBeNull();
    expect(names()).toEqual([words['social.x'], words['social.github'], words['top.account']]);
    expect(account()).not.toBeNull();
  });
  it('without "brand" X and GitHub leave the bar, and AI stays', async () => {
    await drawn(1440, withZones(['palette', 'actions', 'account']));
    expect(names()).toContain(words['top.ask']);
    expect(names()).not.toContain(words['social.x']);
    expect(names()).not.toContain(words['social.github']);
  });
});

describe('a design without a menu has its way Home in the top bar', () => {
  const home = () => document.querySelector<HTMLAnchorElement>('header a[data-hub-home]');
  /** FULL with `edit` applied to the tier drawn at `width`. */
  const tier = (width: number, edit: (t: Doc, d: Doc) => void) => {
    const d = fullJson();
    edit(d.layout.shell.tiers[width < 768 ? 'phone' : width < 1280 ? 'tablet' : 'desktop'], d);
    return d;
  };
  const noMenu = (t: Doc) => void (t.nav = 'none');
  it.each([1440, 800])('no menu at %i: the first thing in the bar, named Home, and it goes there', async (width) => {
    await drawn(width, tier(width, noMenu));
    expect(sidebar()).toBeNull();
    expect(document.querySelector('header a, header button')).toBe(home());
    expect(within(document.querySelector('header')!).getByRole('link', { name: 'Home' })).toBe(home());
    expect(home()!.getAttribute('href')).toMatch(/\/home$/);
    expect(home()!.getAttribute('aria-current')).toBe('page');
  });
  it('its word stands beside the icon at 1440, the icon alone at 800', async () => {
    await drawn(1440, tier(1440, noMenu));
    expect(home()!.textContent).toBe('Home');
    cleanup();
    await drawn(800, tier(800, noMenu));
    expect(home()!.textContent).toBe('');
  });
  it('a bar that names no pickers, or nothing at all, still has it first', async () => {
    await drawn(1440, tier(1440, (t) => { t.nav = 'none'; t.topbar = ['palette', 'account']; }));
    expect(document.querySelector('header a, header button')).toBe(home());
    act(() => void previewTheme(read(tier(1440, (t) => { t.nav = 'none'; t.topbar = ['account']; }))));
    expect(home()).not.toBeNull();
  });
  it('a design that renames Home says its word', async () => {
    await drawn(1440, tier(1440, (t, d) => {
      t.nav = 'none';
      d.nav.groups.flatMap((g: Doc) => g.entries).find((e: Doc) => e.id === 'home').label = { text: Object.fromEntries(HUB_LANGUAGES.map((l) => [l.tag, l.tag === 'en' ? 'Bridge' : 'Brücke'])) };
    }));
    expect(home()!.textContent).toBe('Bridge');
  });
  /** A menu and tabs that list no Home. */
  const unlisted = (width: number, more: string) => tier(width, (_t, d) => {
    d.nav.more = more;
    for (const g of d.nav.groups) g.entries = g.entries.filter((e: Doc) => e.id !== 'home');
    d.nav.tabs = ['ai', 'computers'];
  });
  const menuAt = (width: number) => (width < 768 ? tabbar() : sidebar());
  it.each([1440, 375])('a menu or tabs without Home and more "none" at %i: there', async (width) => {
    await drawn(width, unlisted(width, 'none'));
    expect(menuAt(width)).not.toBeNull();
    expect(home()).not.toBeNull();
  });
  it.each([1440, 375])('a menu or tabs without Home and more "drawer" at %i: not there, Home is under More', async (width) => {
    await drawn(width, unlisted(width, 'drawer'));
    expect(menuAt(width)).not.toBeNull();
    expect(home()).toBeNull();
    if (width < 768) act(() => document.querySelector<HTMLElement>('[data-hub-tabbar] button')!.click());
    expect(sidebar()!.querySelector('a[href$="/home"]')).not.toBeNull();
  });
  it('a phone: only without the tab bar', async () => {
    await drawn(375, tier(375, noMenu));
    expect(tabbar()).not.toBeNull();
    expect(home()).toBeNull();
    act(() => void previewTheme(read(tier(375, (t) => { t.nav = 'none'; t.tabbar = 'none'; }))));
    expect(tabbar()).toBeNull();
    expect(home()).not.toBeNull();
  });
  it('the usual menu, the rail and a menu on the right: not there', async () => {
    await drawn(1440, null);
    expect(home()).toBeNull();
    act(() => void previewTheme(read(tier(1440, (t) => void (t.nav = 'rail')))));
    expect(sidebar()).not.toBeNull();
    expect(home()).toBeNull();
    act(() => void previewTheme(read(tier(1440, (t) => {
      t.areas = (t.areas as string[][]).map((row) => [...row].reverse());
      t.cols = [...t.cols].reverse();
    }))));
    expect(sidebar()).not.toBeNull();
    expect(home()).toBeNull();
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
