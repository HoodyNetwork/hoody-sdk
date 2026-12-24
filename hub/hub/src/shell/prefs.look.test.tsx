// The Hub's look (shell/looks.ts, "Style" in the account menu). Nothing saved, or anything that is no offered look,
// is the default, studio; hoody, the base look, sets no attribute. fouc.js draws either as data-hx-look before the first
// paint and prefs.ts draws the same after it; the pick is saved in localStorage only (hub_look_v1), never a cookie, and is
// independent of Light / Dark / System. The account menu offers the looks once there is one besides the default: one
// Style row under the theme rows, naming the current look, opens them as checked items (a submenu; below 640 px, a
// phone too, in place of the menu's rows with Back first). A look held back (Fresh) is offered in a fixture build only.
import { act, cleanup, fireEvent, render, renderHook, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import kitStrings from '@kit/strings.en.json';
import { RouterProvider } from 'react-aria-components';
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import foucSource from '../../../public/auth/fouc.js?raw';
import sharedSource from '../../../public/auth/shared.js?raw';
import mainSource from '../app/main.tsx?raw';
import ts from 'typescript';
import looksSource from './looks.ts?raw';
import { LOOK_NAMES } from './looks';
import type * as Looks from './looks';
import strings from './strings.en.json';

const root = document.documentElement;
const KEY = 'hub_look_v1';
const THEME_KEY = 'hub_theme_v1';

function device(dark: boolean) {
  const mql = (q: string) => ({
    matches: /prefers-color-scheme:\s*dark/.test(q) ? dark : false,
    media: q,
    addEventListener: () => {},
    removeEventListener: () => {},
    addListener: () => {},
    removeListener: () => {},
    onchange: null,
    dispatchEvent: () => true,
  });
  vi.stubGlobal('matchMedia', vi.fn(mql));
}
/** The real fouc.js, as the page runs it. */
const fouc = () => new Function(foucSource as string)();
/** fouc.js with its list of looks on offer replaced (as a later change that ships those looks writes it); the first one is
 *  the default. */
const FOUC_LIST = /^ {2}var looks = \[[^\]\n]*\];$/m;
function foucWith(looks: readonly string[]) {
  expect(foucSource).toMatch(FOUC_LIST);
  new Function((foucSource as string).replace(FOUC_LIST, `  var looks = ${JSON.stringify(looks)};`))();
}
/** Every look but the base one, the default (studio) first: the looks that set an attribute. */
const OTHERS = LOOK_NAMES.filter((l) => l !== 'hoody');
/** The look the attribute names: hoody, the base look, sets none. */
const named = () => look() ?? 'hoody';
/** Stored values that name no look. */
const JUNK = ['Console', 'console ', 'neon', '', '<b>', 'paper|x', 'hasOwnProperty', 'toString'];
/** Offers the given looks (the default first) in place of the real list. */
function offer(list: readonly string[]) {
  vi.doMock('./looks', async (load) => {
    const real = await load<typeof Looks>();
    // lookOf reads the module's own list: it is replaced with the same rule over the given one.
    return { ...real, LOOKS: list, OFFERED: list, lookOf: (v: unknown) => (list as readonly unknown[]).includes(v) ? v : real.DEFAULT_LOOK };
  });
}
/** Offers every named look, as once every stylesheet ships. */
const offerAll = () => offer(LOOK_NAMES);

/** looks.ts as a build compiles it (vite's define: __HUB_FIXTURES__ -> false for a built Hub, true for the dev server
 *  and shots). Vitest compiles every file as a fixture build, so a built Hub's lists are read this way (pattern:
 *  pages/files/shares/flag.test.ts). Compiled inside the tests that read it, so a looks.ts without the flag fails those
 *  tests on what they check, not the file at load. */
function looksAs(fixtures: boolean): typeof Looks {
  const defined = (looksSource as string).replace(/\b__HUB_FIXTURES__\b/g, JSON.stringify(fixtures));
  const { outputText } = ts.transpileModule(defined, { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } });
  const mod = { exports: {} as Record<string, unknown> };
  new Function('module', 'exports', 'require', outputText)(mod, mod.exports, () => {
    throw new Error('looks.ts gained a runtime import: compile it with that module too');
  });
  return mod.exports as unknown as typeof Looks;
}
/** The looks as a built Hub has them. */
const built = () => looksAs(false);
/** prefs.ts reads the looks as a built Hub has them. */
const asBuilt = () => {
  const m = built();
  vi.doMock('./looks', () => m);
};
/** prefs.ts as a page load reads it: a fresh module. */
const loadPrefs = async () => {
  vi.resetModules();
  return import('./prefs');
};
const look = () => root.getAttribute('data-hx-look');

let cookieWrites: string[];
beforeEach(() => {
  localStorage.clear();
  root.removeAttribute('data-hx-look');
  root.removeAttribute('data-hx-theme');
  cookieWrites = [];
  vi.spyOn(document, 'cookie', 'set').mockImplementation((v: string) => { cookieWrites.push(v); });
  device(false);
});
afterEach(() => {
  vi.doUnmock('./looks');
  vi.doUnmock('@core');
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  localStorage.clear();
  root.removeAttribute('data-hx-look');
  root.removeAttribute('data-hx-theme');
  expect(cookieWrites).toEqual([]);
});

describe('fouc.js: the look at the first paint', () => {
  it('nothing saved draws the default, studio', () => {
    expect(OTHERS[0]).toBe('studio');
    fouc();
    expect(look()).toBe('studio');
  });
  it.each(OTHERS)('a saved %s, once offered, draws it', (name) => {
    localStorage.setItem(KEY, name);
    foucWith(OTHERS);
    expect(look()).toBe(name);
  });
  it('a saved hoody draws no attribute: who picked it keeps it', () => {
    localStorage.setItem(KEY, 'hoody');
    foucWith(OTHERS);
    expect(look()).toBeNull();
  });
  it('anything else saved draws the default', () => {
    for (const v of JUNK) {
      root.removeAttribute('data-hx-look');
      localStorage.setItem(KEY, v);
      foucWith(OTHERS);
      expect(look(), v).toBe('studio');
    }
  });
  it('a saved look that is named but not offered draws the default', () => {
    localStorage.setItem(KEY, 'paper');
    foucWith(['studio', 'console']);
    expect(look()).toBe('studio');
  });
  it('the real fouc.js draws exactly the looks a built Hub offers today, for every named value and junk', () => {
    const { lookOf } = built();
    for (const v of [...LOOK_NAMES, ...JUNK]) {
      root.removeAttribute('data-hx-look');
      localStorage.setItem(KEY, v);
      fouc();
      expect(named(), `stored "${v}"`).toBe(lookOf(v));
    }
  });
  it('a saved Fresh (held back while it is redone) draws the default: no flash of it before the bundle', () => {
    localStorage.setItem(KEY, 'fresh');
    fouc();
    expect(look()).toBe('studio');
  });
  it('refused storage draws the default, and the theme still follows the device', () => {
    device(true);
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => { throw new Error('denied'); });
    fouc();
    expect(look()).toBe('studio');
    expect(root.getAttribute('data-hx-theme')).toBe('dark');
  });
});

describe('prefs.ts: the look after load', () => {
  it('nothing saved: the default, studio, and nothing is stored for it', async () => {
    const p = await loadPrefs();
    expect(renderHook(() => p.useShellPrefs()).result.current.look).toBe('studio');
    p.applyTheme();
    expect(look()).toBe('studio');
    expect(localStorage.getItem(KEY)).toBeNull();
  });
  it('a saved hoody is drawn without an attribute, over whatever stood there', async () => {
    localStorage.setItem(KEY, 'hoody');
    const p = await loadPrefs();
    expect(renderHook(() => p.useShellPrefs()).result.current.look).toBe('hoody');
    root.setAttribute('data-hx-look', 'studio');
    p.applyTheme();
    expect(look()).toBeNull();
  });
  it('a saved look that is not offered reads as the default and is not drawn', async () => {
    offer(['studio', 'hoody']);
    localStorage.setItem(KEY, 'paper');
    const p = await loadPrefs();
    expect(renderHook(() => p.useShellPrefs()).result.current.look).toBe('studio');
    root.setAttribute('data-hx-look', 'paper');
    p.applyTheme();
    expect(look()).toBe('studio');
  });
  it('a saved value that names no look reads as the default and is not drawn', async () => {
    localStorage.setItem(KEY, 'neon');
    const p = await loadPrefs();
    expect(renderHook(() => p.useShellPrefs()).result.current.look).toBe('studio');
    root.setAttribute('data-hx-look', 'neon');
    p.applyTheme();
    expect(look()).toBe('studio');
  });
  it('fouc.js and prefs.ts draw the same look for every stored value (every look offered)', async () => {
    offerAll();
    for (const v of [...LOOK_NAMES, ...JUNK]) {
      localStorage.setItem(KEY, v);
      root.removeAttribute('data-hx-look');
      foucWith(OTHERS);
      const first = look();
      const p = await loadPrefs();
      p.applyTheme();
      expect(look(), `stored "${v}"`).toBe(first);
      expect(renderHook(() => p.useShellPrefs()).result.current.look).toBe(first ?? 'hoody');
    }
  });
  it('the real fouc.js and prefs.ts agree on every named value and junk, with the looks a built Hub offers today', async () => {
    asBuilt();
    for (const v of [...LOOK_NAMES, ...JUNK]) {
      localStorage.setItem(KEY, v);
      root.removeAttribute('data-hx-look');
      fouc();
      const first = look();
      const p = await loadPrefs();
      p.applyTheme();
      expect(look(), v).toBe(first);
      expect(renderHook(() => p.useShellPrefs()).result.current.look, v).toBe(first ?? 'hoody');
    }
  });
  it('setLook saves the look in localStorage only and draws it at once; hoody is saved too and removes the attribute', async () => {
    offerAll();
    const p = await loadPrefs();
    const hook = renderHook(() => p.useShellPrefs());
    act(() => hook.result.current.setLook('paper'));
    expect(localStorage.getItem(KEY)).toBe('paper');
    expect(look()).toBe('paper');
    expect(hook.result.current.look).toBe('paper');
    act(() => hook.result.current.setLook('hoody'));
    expect(localStorage.getItem(KEY)).toBe('hoody');
    expect(look()).toBeNull();
    expect(hook.result.current.look).toBe('hoody');
    // The next load draws it again: a picked hoody is never read as "nothing saved".
    fouc();
    expect(look()).toBeNull();
    expect(renderHook(() => p.useShellPrefs()).result.current.look).toBe('hoody');
  });
  it('a look not offered is the default when picked', async () => {
    offer(['studio', 'hoody']);
    const p = await loadPrefs();
    const hook = renderHook(() => p.useShellPrefs());
    act(() => hook.result.current.setLook('swiss'));
    expect(localStorage.getItem(KEY)).toBe('studio');
    expect(look()).toBe('studio');
  });
  it('a look pick writes the look key only: the sidebar choice another tab saved stays', async () => {
    offerAll();
    const p = await loadPrefs();
    const hook = renderHook(() => p.useShellPrefs());
    localStorage.setItem('hub.v3.shell', '{"collapsed":true}');
    act(() => hook.result.current.setLook('paper'));
    expect(localStorage.getItem('hub.v3.shell')).toBe('{"collapsed":true}');
    expect(localStorage.getItem(KEY)).toBe('paper');
  });
  it('the look and the theme are independent: each keeps the other', async () => {
    offerAll();
    const p = await loadPrefs();
    const hook = renderHook(() => p.useShellPrefs());
    act(() => hook.result.current.setLook('console'));
    act(() => hook.result.current.setTheme('dark'));
    expect(look()).toBe('console');
    expect(root.getAttribute('data-hx-theme')).toBe('dark');
    act(() => hook.result.current.setLook('aurora'));
    expect(root.getAttribute('data-hx-theme')).toBe('dark');
    expect(localStorage.getItem(THEME_KEY)).toBe('dark');
    p.pinTheme('light');
    expect(look()).toBe('aurora');
  });
  it('a reload keeps the pick', async () => {
    offerAll();
    const p = await loadPrefs();
    const hook = renderHook(() => p.useShellPrefs());
    act(() => hook.result.current.setLook('swiss'));
    const q = await loadPrefs();
    expect(renderHook(() => q.useShellPrefs()).result.current.look).toBe('swiss');
  });

  it('a built Hub under a cached fouc.js older than the bundle: startPrefs draws the saved newer look', async () => {
    const newest = OTHERS[OTHERS.length - 1];
    if (newest === undefined) throw new Error('no look besides the default');
    localStorage.setItem(KEY, newest);
    offerAll();
    foucWith(OTHERS.filter((l) => l !== newest));
    expect(look()).toBe('studio');
    const p = await loadPrefs();
    expect(renderHook(() => p.useShellPrefs()).result.current.look).toBe(newest);
    p.startPrefs({ fixtures: false, theme: null });
    expect(look()).toBe(newest);
    // The base look saved: a stale attribute goes.
    root.setAttribute('data-hx-look', 'console');
    localStorage.setItem(KEY, 'hoody');
    (await loadPrefs()).startPrefs({ fixtures: false, theme: null });
    expect(look()).toBeNull();
  });

  it('startPrefs in fixtures mode pins ?theme= or draws the saved choice, and draws the saved look either way', async () => {
    offerAll();
    localStorage.setItem(KEY, 'paper');
    (await loadPrefs()).startPrefs({ fixtures: true, theme: 'dark' });
    expect(root.getAttribute('data-hx-theme')).toBe('dark');
    expect(look()).toBe('paper');
    root.removeAttribute('data-hx-look');
    localStorage.setItem(THEME_KEY, 'light');
    (await loadPrefs()).startPrefs({ fixtures: true, theme: 'junk' });
    expect(root.getAttribute('data-hx-theme')).toBe('light');
    expect(look()).toBe('paper');
  });

  it('main.tsx runs startPrefs once, before the first render', () => {
    const calls = mainSource.split('startPrefs(').length - 1;
    expect(calls).toBe(1);
    expect(mainSource.indexOf('startPrefs(')).toBeGreaterThan(-1);
    expect(mainSource.indexOf('startPrefs(')).toBeLessThan(mainSource.indexOf('createRoot('));
  });
});

// A look held back while it is redone (HELD_LOOKS: Fresh) keeps its stylesheet and its code. A built Hub neither offers
// it nor draws one a device saved (the default instead, the saved value left alone); a fixture build (the dev server,
// shots, these tests) still offers it, so a preview can show it.
describe('a held look: kept, offered only in a fixture build', () => {
  it('a built Hub reads Fresh as the default and every other shipped look as itself; a fixture build reads them all', () => {
    const inBuild = built();
    const inFixtures = looksAs(true);
    // Its stylesheet still ships, and it is never the default.
    expect(inBuild.LOOKS).toContain('fresh');
    expect(inBuild.DEFAULT_LOOK).not.toBe('fresh');
    expect(inBuild.lookOf('fresh')).toBe(inBuild.DEFAULT_LOOK);
    for (const l of inBuild.LOOKS.filter((x) => x !== 'fresh')) expect(inBuild.lookOf(l), l).toBe(l);
    for (const l of inFixtures.LOOKS) expect(inFixtures.lookOf(l), l).toBe(l);
  });
  it('a built Hub reads a saved Fresh as the default, takes a stale attribute away and keeps the saved value', async () => {
    asBuilt();
    localStorage.setItem(KEY, 'fresh');
    // A cached fouc.js from before the hold drew it.
    root.setAttribute('data-hx-look', 'fresh');
    const p = await loadPrefs();
    expect(renderHook(() => p.useShellPrefs()).result.current.look).toBe('studio');
    p.startPrefs({ fixtures: false, theme: null });
    expect(look()).toBe('studio');
    expect(localStorage.getItem(KEY)).toBe('fresh');
  });
  it('a built Hub turns a pick of Fresh into the default', async () => {
    asBuilt();
    const p = await loadPrefs();
    const hook = renderHook(() => p.useShellPrefs());
    act(() => hook.result.current.setLook('fresh'));
    expect(hook.result.current.look).toBe('studio');
    expect(look()).toBe('studio');
  });
  // A guard, not a proof of the hold: a fixture build drew a saved Fresh before Fresh was held back too, and must still.
  it('guard: a fixture build still draws a saved Fresh, from startPrefs, with or without ?theme=', async () => {
    localStorage.setItem(KEY, 'fresh');
    (await loadPrefs()).startPrefs({ fixtures: true, theme: 'dark' });
    expect(look()).toBe('fresh');
    root.removeAttribute('data-hx-look');
    (await loadPrefs()).startPrefs({ fixtures: true, theme: null });
    expect(look()).toBe('fresh');
  });
});

// The look key is a device preference in the storage registry (core/registry.ts and its source, shared.js
// AUTH_STORAGE_REGISTRY): kept at sign-out, written only by prefs.ts. core/registry.test.ts keeps the two lists equal;
// this keeps the row itself, so dropping it from both is noticed.
const LOOK_ROW = { area: 'local', key: KEY, purge: false };
const LOOK_ROW_LINE = `  { area: 'local', key: '${KEY}', purge: false },`;
function lookRowProblems(entry: unknown, shared: string): string[] {
  const bad: string[] = [];
  if (JSON.stringify(entry) !== JSON.stringify(LOOK_ROW)) bad.push(`core/registry.ts: ${JSON.stringify(entry)}`);
  if (shared.split('\n').filter((l) => l === LOOK_ROW_LINE).length !== 1) bad.push('shared.js: the row is not there once');
  return bad;
}
describe('the look key in the storage registry', () => {
  it('is one purge:false row in core/registry.ts and in shared.js', async () => {
    const { registryEntry } = await import('@core/registry');
    expect(lookRowProblems(registryEntry('local', KEY), sharedSource as string)).toEqual([]);
  });
  it('a row dropped, purged, forgotten or doubled is caught', () => {
    const shared = sharedSource as string;
    expect(lookRowProblems(null, shared)).not.toEqual([]);
    expect(lookRowProblems({ ...LOOK_ROW, purge: true }, shared)).not.toEqual([]);
    expect(lookRowProblems({ ...LOOK_ROW, forget: true }, shared)).not.toEqual([]);
    expect(lookRowProblems(LOOK_ROW, shared.replace(LOOK_ROW_LINE, ''))).not.toEqual([]);
    expect(lookRowProblems(LOOK_ROW, shared.replace(LOOK_ROW_LINE, `${LOOK_ROW_LINE}\n${LOOK_ROW_LINE}`))).not.toEqual([]);
  });
});

describe('the account menu: Style', () => {
  beforeAll(async () => {
    await import('./Switchers');
  }, 120_000);
  async function mount() {
    const { ShellDataProvider } = await import('./context');
    const { PagesProvider } = await import('./pageLinks');
    const { AccountMenu } = await import('./Switchers');
    render(
      <RouterProvider navigate={vi.fn()}>
        <PagesProvider pages={[]}>
          <ShellDataProvider value={{ realms: [], realmId: 'all', computers: [], account: { name: 'Ada' } }}>
            <AccountMenu />
          </ShellDataProvider>
        </PagesProvider>
      </RouterProvider>,
    );
    await act(async () => { fireEvent.click(screen.getByRole('button', { name: 'Account menu' })); });
  }
  // In the menu's order: the default first, then the base look.
  const LABEL = { studio: strings['look.studio'], hoody: strings['look.hoody'], console: strings['look.console'], paper: strings['look.paper'], aurora: strings['look.aurora'], swiss: strings['look.swiss'], fresh: strings['look.fresh'] } as const;
  const item = (name: keyof typeof LABEL) => screen.getByRole('menuitemradio', { name: LABEL[name] });
  // The account menu's Style row: named "Style", the current look's name its description.
  const styleRow = () => screen.getByRole('menuitem', { name: strings['account.style'] });
  const rowsOf = (menu: HTMLElement) => [...menu.querySelectorAll<HTMLElement>('[role^="menuitem"]')];
  const accountMenu = () => screen.getByRole('menu', { name: 'Account menu' });
  const styleMenu = () => screen.getByRole('menu', { name: strings['account.style'] });
  // A key as the keyboard sends it (down and up on the focused element, React Aria's modality set to keyboard).
  const press = async (key: string) => {
    await act(async () => { await userEvent.keyboard(`{${key}}`); });
  };
  // React Aria's first focus of a menu drawn again, then ours (the Style row).
  const settle = () => act(async () => { await new Promise((r) => setTimeout(r, 20)); });
  const THEMES = [strings['theme.light'], strings['theme.dark'], strings['theme.system']];
  // The tokens the in-place breakpoint is read from, as kit/tokens.css draws them (the test loads no stylesheet).
  const WIDTH_TOKENS = ['--popover-w', '--popover-w-sm', '--sp-5'] as const;
  const drawTokens = (menu = '320px') => {
    root.style.setProperty('--popover-w', menu);
    root.style.setProperty('--popover-w-sm', '280px');
    root.style.setProperty('--sp-5', '20px');
  };
  afterEach(() => {
    for (const n of WIDTH_TOKENS) root.style.removeProperty(n);
  });

  it('the looks open in place below the two menus side by side, read in px from their tokens (no em, no font size)', async () => {
    vi.doMock('@core', () => ({ useCan: () => true }));
    offerAll();
    const asked: string[] = [];
    const plain = window.matchMedia;
    vi.stubGlobal('matchMedia', vi.fn((q: string) => {
      asked.push(q);
      return plain(q);
    }));
    drawTokens();
    await loadPrefs();
    await mount();
    expect(asked).toContain('(width < 640px)');
    expect(asked.filter((q) => /width/.test(q) && /\d(r?em)\)/.test(q))).toEqual([]);
    // A wider menu moves it with it.
    cleanup();
    asked.length = 0;
    drawTokens('360px');
    await loadPrefs();
    await mount();
    expect(asked).toContain('(width < 680px)');
  });

  it('with the default alone, the menu has no Style row (the theme rows as before)', async () => {
    vi.doMock('@core', () => ({ useCan: () => true }));
    offer(['studio']);
    await loadPrefs();
    await mount();
    expect(screen.queryByText(strings['account.style'])).toBeNull();
    expect(screen.getAllByRole('menuitemradio').map((e) => e.textContent)).toEqual(THEMES);
  });
  it('one Style row right after the theme rows, naming the current look and opening a submenu; no look rows of its own', async () => {
    vi.doMock('@core', () => ({ useCan: () => true }));
    offerAll();
    await loadPrefs();
    await mount();
    // The menu's checked rows are the theme's alone: the looks wait behind the Style row.
    expect(within(accountMenu()).getAllByRole('menuitemradio').map((e) => e.textContent)).toEqual(THEMES);
    const rows = rowsOf(accountMenu());
    const system = rows.findIndex((r) => r.textContent === strings['theme.system']);
    expect(rows[system + 1]).toBe(styleRow());
    expect(styleRow()).toHaveTextContent(`${strings['account.style']}${LABEL.studio}`);
    expect(styleRow()).toHaveAccessibleDescription(LABEL.studio);
    expect(styleRow()).toHaveAttribute('aria-haspopup', 'menu');
    expect(styleRow()).toHaveAttribute('aria-expanded', 'false');
    // Its icon first, like the theme rows (Light, Dark, System), so the names line up; the chevron last.
    for (const row of within(accountMenu()).getAllByRole('menuitemradio')) expect(row.firstElementChild?.tagName.toLowerCase(), row.textContent ?? '').toBe('svg');
    expect(styleRow().firstElementChild?.tagName.toLowerCase()).toBe('svg');
    expect(styleRow().lastElementChild?.tagName.toLowerCase()).toBe('svg');
    expect(screen.queryByRole('menu', { name: strings['account.style'] })).toBeNull();
  });
  it('the submenu lists every offered look, the current one checked, the theme rows keeping their own check', async () => {
    vi.doMock('@core', () => ({ useCan: () => true }));
    offerAll();
    await loadPrefs();
    await mount();
    await act(async () => { fireEvent.click(styleRow()); });
    expect(styleRow()).toHaveAttribute('aria-expanded', 'true');
    expect(within(styleMenu()).getAllByRole('menuitemradio').map((e) => e.textContent)).toEqual(Object.values(LABEL));
    expect(item('studio')).toHaveAttribute('aria-checked', 'true');
    expect(item('studio').querySelectorAll('svg')).toHaveLength(2);
    for (const n of LOOK_NAMES.filter((l) => l !== 'studio')) {
      expect(item(n)).toHaveAttribute('aria-checked', 'false');
      expect(item(n).querySelectorAll('svg'), n).toHaveLength(1);
    }
    expect(screen.getByRole('menuitemradio', { name: strings['theme.system'] })).toHaveAttribute('aria-checked', 'true');
    for (const row of within(styleMenu()).getAllByRole('menuitemradio')) expect(row.firstElementChild?.tagName.toLowerCase(), row.textContent ?? '').toBe('svg');
  });
  it('picking a look saves and draws it, closes the menu, and the Style row names it when the menu opens again', async () => {
    vi.doMock('@core', () => ({ useCan: () => true }));
    offerAll();
    const p = await loadPrefs();
    p.applyTheme();
    await mount();
    await act(async () => { fireEvent.click(styleRow()); });
    await act(async () => { fireEvent.click(item('paper')); });
    expect(localStorage.getItem(KEY)).toBe('paper');
    expect(look()).toBe('paper');
    expect(localStorage.getItem(THEME_KEY)).toBeNull();
    expect(screen.queryByRole('menu')).toBeNull();
    await act(async () => { fireEvent.click(screen.getByRole('button', { name: 'Account menu' })); });
    expect(styleRow()).toHaveTextContent(`${strings['account.style']}${LABEL.paper}`);
    await act(async () => { fireEvent.click(styleRow()); });
    expect(item('paper')).toHaveAttribute('aria-checked', 'true');
    expect(item('hoody')).toHaveAttribute('aria-checked', 'false');
    await act(async () => { fireEvent.click(item('hoody')); });
    expect(localStorage.getItem(KEY)).toBe('hoody');
    expect(look()).toBeNull();
  });
  it('the keyboard: ArrowRight or Enter opens the submenu, ArrowLeft or Escape goes back to the Style row', async () => {
    vi.doMock('@core', () => ({ useCan: () => true }));
    offerAll();
    await loadPrefs();
    await mount();
    // A browser lands on the checked look when the submenu opens; jsdom leaves the focus on the submenu's own box.
    // Either way it is inside the submenu, and the arrows go on from its rows. Where the focus lands, and ArrowLeft and
    // Escape going back to the Style row, are proven in a browser: accountmenu.style.spec.ts.
    const inSubmenu = () => expect(styleMenu().closest('[data-trigger="SubmenuTrigger"]')).toContainElement(document.activeElement as HTMLElement);
    act(() => styleRow().focus());
    await press('ArrowRight');
    await settle();
    expect(styleRow()).toHaveAttribute('aria-expanded', 'true');
    inSubmenu();
    // From the checked look (the default) down past Hoody to the third row.
    act(() => item('studio').focus());
    await press('ArrowDown');
    expect(document.activeElement).toBe(item('hoody'));
    await press('ArrowDown');
    expect(document.activeElement).toBe(item('console'));
    await press('Enter');
    expect(localStorage.getItem(KEY)).toBe('console');
    expect(look()).toBe('console');
    expect(screen.queryByRole('menu')).toBeNull();
    // Enter on the Style row opens the submenu too.
    await act(async () => { fireEvent.click(screen.getByRole('button', { name: 'Account menu' })); });
    act(() => styleRow().focus());
    await press('Enter');
    await settle();
    expect(styleRow()).toHaveAttribute('aria-expanded', 'true');
    inSubmenu();
  });
  it('a click on the Style row puts the focus in the submenu too, not on the row (so Escape closes the submenu alone)', async () => {
    vi.doMock('@core', () => ({ useCan: () => true }));
    offerAll();
    await loadPrefs();
    await mount();
    // A mouse click (pointer events, as a mouse sends them): React Aria moves no focus for one by itself.
    await act(async () => { await userEvent.click(styleRow()); });
    await settle();
    expect(styleRow()).toHaveAttribute('aria-expanded', 'true');
    expect(document.activeElement).not.toBe(styleRow());
    expect(styleMenu().closest('[data-trigger="SubmenuTrigger"]')).toContainElement(document.activeElement as HTMLElement);
  });

  describe('on a phone: the looks in place of the menu, Back first', () => {
    beforeEach(() => {
      drawTokens();
      const plain = window.matchMedia;
      vi.stubGlobal('matchMedia', vi.fn((q: string) => ({ ...plain(q), matches: /width < (600|640)px/.test(q) || plain(q).matches })));
    });
    it('the Style row swaps the rows for Back and the looks, the current one checked; Back brings the menu back on Style', async () => {
      vi.doMock('@core', () => ({ useCan: () => true }));
      offerAll();
      await loadPrefs();
      await mount();
      expect(styleRow()).toHaveTextContent(`${strings['account.style']}${LABEL.studio}`);
      // It says it opens a list of its own, as the submenu's row does.
      expect(styleRow()).toHaveAttribute('aria-haspopup', 'menu');
      expect(styleRow()).toHaveAttribute('aria-expanded', 'false');
      await act(async () => { fireEvent.click(styleRow()); });
      await settle();
      // One menu, named Style: Back, then every offered look; the account rows are gone until Back.
      expect(screen.getAllByRole('menu')).toEqual([styleMenu()]);
      const rows = rowsOf(styleMenu());
      expect(rows.map((r) => r.textContent)).toEqual([kitStrings['action.back'], ...Object.values(LABEL)]);
      expect(document.activeElement).toBe(rows[0]);
      expect(item('studio')).toHaveAttribute('aria-checked', 'true');
      expect(item('paper')).toHaveAttribute('aria-checked', 'false');
      expect(screen.queryByRole('menuitem', { name: strings['account.signOut'] })).toBeNull();
      await act(async () => { fireEvent.click(rows[0]!); });
      await settle();
      expect(accountMenu()).toBeInTheDocument();
      expect(document.activeElement).toBe(styleRow());
    });
    it('Escape and ArrowLeft go back to the menu (not closing it); Enter and ArrowRight open the looks', async () => {
      vi.doMock('@core', () => ({ useCan: () => true }));
      offerAll();
      await loadPrefs();
      await mount();
      act(() => styleRow().focus());
      await press('Enter');
      await settle();
      expect(styleMenu()).toBeInTheDocument();
      await press('Escape');
      await settle();
      expect(accountMenu()).toBeInTheDocument();
      expect(document.activeElement).toBe(styleRow());
      await press('ArrowRight');
      await settle();
      expect(styleMenu()).toBeInTheDocument();
      await press('ArrowLeft');
      await settle();
      expect(document.activeElement).toBe(styleRow());
      // Escape on the menu itself still closes it.
      await press('Escape');
      expect(screen.queryByRole('menu')).toBeNull();
    });
    it('picking a look saves it and closes the menu; it opens again on its own rows, the Style row naming the look', async () => {
      vi.doMock('@core', () => ({ useCan: () => true }));
      offerAll();
      await loadPrefs();
      await mount();
      await act(async () => { fireEvent.click(styleRow()); });
      await settle();
      await act(async () => { fireEvent.click(item('swiss')); });
      expect(localStorage.getItem(KEY)).toBe('swiss');
      expect(look()).toBe('swiss');
      expect(screen.queryByRole('menu')).toBeNull();
      await act(async () => { fireEvent.click(screen.getByRole('button', { name: 'Account menu' })); });
      expect(accountMenu()).toBeInTheDocument();
      expect(styleRow()).toHaveTextContent(`${strings['account.style']}${LABEL.swiss}`);
    });
  });

  // A window the width of the two menus side by side, or narrower, and one that changes width with the menu open.
  describe('a window with no room for the submenu beside the menu', () => {
    let narrow = false;
    const listeners = new Set<() => void>();
    const resize = (to: boolean) => act(() => {
      narrow = to;
      for (const l of listeners) l();
    });
    beforeEach(() => {
      narrow = false;
      listeners.clear();
      drawTokens();
      const plain = window.matchMedia;
      vi.stubGlobal('matchMedia', vi.fn((q: string) => ({
        ...plain(q),
        // Between the phone breakpoint and the two menus' width: not a phone, no room beside the menu.
        get matches() { return /width < 640px/.test(q) ? narrow : plain(q).matches; },
        addEventListener: (_: string, l: () => void) => { listeners.add(l); },
        removeEventListener: (_: string, l: () => void) => { listeners.delete(l); },
      })));
    });
    it('below 640 px (a phone or not) the looks open in place, not in a submenu that would not fit', async () => {
      narrow = true;
      vi.doMock('@core', () => ({ useCan: () => true }));
      offerAll();
      await loadPrefs();
      await mount();
      await act(async () => { fireEvent.click(styleRow()); });
      await settle();
      expect(screen.getAllByRole('menu')).toEqual([styleMenu()]);
      expect(rowsOf(styleMenu())[0]).toHaveTextContent(kitStrings['action.back']);
    });
    it('turning narrow with the submenu open gives the focus back to the Style row; ArrowDown and Escape still work', async () => {
      vi.doMock('@core', () => ({ useCan: () => true }));
      offerAll();
      await loadPrefs();
      await mount();
      act(() => styleRow().focus());
      await press('ArrowRight');
      await settle();
      expect(styleRow()).toHaveAttribute('aria-expanded', 'true');
      resize(true);
      await settle();
      expect(document.activeElement).toBe(styleRow());
      await press('ArrowDown');
      expect(document.activeElement).toBe(screen.getByRole('menuitemcheckbox'));
      await press('Escape');
      expect(screen.queryByRole('menu')).toBeNull();
    });
    it('turning wide and narrow again with the looks open starts again from the menu', async () => {
      narrow = true;
      vi.doMock('@core', () => ({ useCan: () => true }));
      offerAll();
      await loadPrefs();
      await mount();
      await act(async () => { fireEvent.click(styleRow()); });
      await settle();
      expect(styleMenu()).toBeInTheDocument();
      resize(false);
      expect(accountMenu()).toBeInTheDocument();
      expect(screen.queryByRole('menu', { name: strings['account.style'] })).toBeNull();
      // The menu's rows come back on Style, not on React Aria's first or last row.
      await settle();
      expect(document.activeElement).toBe(styleRow());
      resize(true);
      expect(accountMenu()).toBeInTheDocument();
      expect(screen.queryByRole('menu', { name: strings['account.style'] })).toBeNull();
      expect(styleRow()).toHaveAttribute('aria-expanded', 'false');
    });
  });

  it('a built Hub lists no held look (Fresh) under Style; a fixture build lists it', async () => {
    vi.doMock('@core', () => ({ useCan: () => true }));
    asBuilt();
    await loadPrefs();
    await mount();
    await act(async () => { fireEvent.click(styleRow()); });
    const listed = within(styleMenu()).getAllByRole('menuitemradio').map((e) => e.textContent);
    expect(listed).toEqual(LOOK_NAMES.filter((l) => l !== 'fresh').map((l) => LABEL[l]));
    cleanup();
    vi.doUnmock('./looks');
    await loadPrefs();
    await mount();
    await act(async () => { fireEvent.click(styleRow()); });
    expect(within(styleMenu()).getAllByRole('menuitemradio').map((e) => e.textContent)).toContain(LABEL.fresh);
  });
});
