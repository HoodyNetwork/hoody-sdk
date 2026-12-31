// The Hub's look (shell/looks.ts, "Look" in the account menu). Nothing saved, or anything that is no offered look,
// is the default; hoody, the base look, sets no attribute. fouc.js draws a look as data-hx-look (a skin as the look it
// stands on, its own name in data-hx-skin) before the first paint and prefs.ts draws the same after it; the pick is saved in localStorage only (hub_look_v1), never a cookie, and is
// independent of Light / Dark / System. The account menu offers the looks once there is one besides the default: one
// Look row under the theme rows, naming the current look, opens the choice Home has too (kit/look/LookRow). A look held back
// (Fresh) is offered in a fixture build only.
import { act, cleanup, fireEvent, render, renderHook, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type * as Core from '@core';
import lookStrings from '@kit/look/looks.strings.en.json';
import { RouterProvider } from 'react-aria-components';
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import foucSource from '../../../public/auth/fouc.js?raw';
import sharedSource from '../../../public/auth/shared.js?raw';
import mainSource from '../app/main.tsx?raw';
import ts from 'typescript';
import looksSource from './looks.ts?raw';
import { DEFAULT_LOOK, LOOK_NAMES, SKIN_BASE, SKINS } from './looks';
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
/** Every look but the base one, the default first: the looks that set an attribute. */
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
/** The real core with every right held: the account menu reads more of the core than its rights. */
const mockCore = () => vi.doMock('@core', async (original) => ({ ...(await original<typeof Core>()), useCan: () => true }));
/** The look drawn: a skin by its own name (data-hx-look names the look it stands on), any other by data-hx-look. */
const look = () => root.getAttribute('data-hx-skin') ?? root.getAttribute('data-hx-look');
/** No look drawn. */
const bare = () => { for (const a of ['data-hx-look', 'data-hx-skin']) root.removeAttribute(a); };

let cookieWrites: string[];
beforeEach(() => {
  localStorage.clear();
  bare();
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
  bare();
  root.removeAttribute('data-hx-theme');
  expect(cookieWrites).toEqual([]);
});

describe('fouc.js: the look at the first paint', () => {
  it('nothing saved draws the default', () => {
    expect(OTHERS[0]).toBe(DEFAULT_LOOK);
    fouc();
    expect(look()).toBe(DEFAULT_LOOK);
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
      bare();
      localStorage.setItem(KEY, v);
      foucWith(OTHERS);
      expect(look(), v).toBe(DEFAULT_LOOK);
    }
  });
  it('a saved look that is named but not offered draws the default', () => {
    localStorage.setItem(KEY, 'paper');
    foucWith([DEFAULT_LOOK, 'console']);
    expect(look()).toBe(DEFAULT_LOOK);
  });
  it('the real fouc.js draws exactly the looks a built Hub offers today, for every named value and junk', () => {
    const { lookOf } = built();
    for (const v of [...LOOK_NAMES, ...JUNK]) {
      bare();
      localStorage.setItem(KEY, v);
      fouc();
      expect(named(), `stored "${v}"`).toBe(lookOf(v));
    }
  });
  it('a saved Fresh (held back while it is redone) draws the default: no flash of it before the bundle', () => {
    localStorage.setItem(KEY, 'fresh');
    fouc();
    expect(look()).toBe(DEFAULT_LOOK);
  });
  it('refused storage draws the default, and the theme still follows the device', () => {
    device(true);
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => { throw new Error('denied'); });
    fouc();
    expect(look()).toBe(DEFAULT_LOOK);
    expect(root.getAttribute('data-hx-theme')).toBe('dark');
  });
});

describe('prefs.ts: the look after load', () => {
  it('a skin is drawn as the look it stands on plus its own name, and leaves with the next look (fouc.js and prefs.ts)', async () => {
    const marks = () => [root.getAttribute('data-hx-look'), root.getAttribute('data-hx-skin')];
    offerAll();
    for (const skin of SKINS) {
      bare();
      localStorage.setItem(KEY, skin);
      foucWith(OTHERS);
      expect(marks(), skin).toEqual([SKIN_BASE, skin]);
      const p = await loadPrefs();
      p.applyTheme();
      expect(marks(), skin).toEqual([SKIN_BASE, skin]);
      const hook = renderHook(() => p.useShellPrefs());
      act(() => hook.result.current.setLook(SKIN_BASE));
      expect(marks(), skin).toEqual([SKIN_BASE, null]);
    }
  });
  it('nothing saved: the default, and nothing is stored for it', async () => {
    const p = await loadPrefs();
    expect(renderHook(() => p.useShellPrefs()).result.current.look).toBe(DEFAULT_LOOK);
    p.applyTheme();
    expect(look()).toBe(DEFAULT_LOOK);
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
    offer([DEFAULT_LOOK, 'hoody']);
    localStorage.setItem(KEY, 'paper');
    const p = await loadPrefs();
    expect(renderHook(() => p.useShellPrefs()).result.current.look).toBe(DEFAULT_LOOK);
    root.setAttribute('data-hx-look', 'paper');
    p.applyTheme();
    expect(look()).toBe(DEFAULT_LOOK);
  });
  it('a saved value that names no look reads as the default and is not drawn', async () => {
    localStorage.setItem(KEY, 'neon');
    const p = await loadPrefs();
    expect(renderHook(() => p.useShellPrefs()).result.current.look).toBe(DEFAULT_LOOK);
    root.setAttribute('data-hx-look', 'neon');
    p.applyTheme();
    expect(look()).toBe(DEFAULT_LOOK);
  });
  it('fouc.js and prefs.ts draw the same look for every stored value (every look offered)', async () => {
    offerAll();
    for (const v of [...LOOK_NAMES, ...JUNK]) {
      localStorage.setItem(KEY, v);
      bare();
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
      bare();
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
    offer([DEFAULT_LOOK, 'hoody']);
    const p = await loadPrefs();
    const hook = renderHook(() => p.useShellPrefs());
    act(() => hook.result.current.setLook('swiss'));
    expect(localStorage.getItem(KEY)).toBe(DEFAULT_LOOK);
    expect(look()).toBe(DEFAULT_LOOK);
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
    expect(look()).toBe(DEFAULT_LOOK);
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
    bare();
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
    expect(renderHook(() => p.useShellPrefs()).result.current.look).toBe(DEFAULT_LOOK);
    p.startPrefs({ fixtures: false, theme: null });
    expect(look()).toBe(DEFAULT_LOOK);
    expect(localStorage.getItem(KEY)).toBe('fresh');
  });
  it('a built Hub turns a pick of Fresh into the default', async () => {
    asBuilt();
    const p = await loadPrefs();
    const hook = renderHook(() => p.useShellPrefs());
    act(() => hook.result.current.setLook('fresh'));
    expect(hook.result.current.look).toBe(DEFAULT_LOOK);
    expect(look()).toBe(DEFAULT_LOOK);
  });
  // A guard, not a proof of the hold: a fixture build drew a saved Fresh before Fresh was held back too, and must still.
  it('guard: a fixture build still draws a saved Fresh, from startPrefs, with or without ?theme=', async () => {
    localStorage.setItem(KEY, 'fresh');
    (await loadPrefs()).startPrefs({ fixtures: true, theme: 'dark' });
    expect(look()).toBe('fresh');
    bare();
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

describe('the account menu: Look', () => {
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
  // In the menu's order: the default first, the other skins, Studio, then the base look.
  const LABEL = { objects: strings['look.objects'], precise: strings['look.precise'], ink: strings['look.ink'], tonal: strings['look.tonal'], studio: strings['look.studio'], hoody: strings['look.hoody'], console: strings['look.console'], paper: strings['look.paper'], aurora: strings['look.aurora'], swiss: strings['look.swiss'], fresh: strings['look.fresh'] } as const;
  const choice = () => within(screen.getByRole('radiogroup', { name: lookStrings.looks }));
  const looks = () => choice().getAllByRole('radio').map((e) => e.textContent);
  const item = (name: keyof typeof LABEL) => choice().getByRole('radio', { name: LABEL[name] });
  // The account menu's Look row: named "Look", the current look's name its description.
  const lookRow = () => screen.getByRole('menuitem', { name: strings['account.style'] });
  const openLooks = () => act(async () => { await userEvent.click(lookRow()); });
  const accountMenu = () => screen.getByRole('menu', { name: 'Account menu' });
  const THEMES = [strings['theme.light'], strings['theme.dark'], strings['theme.system']];

  it('with the default alone, the menu has no Look row (the theme rows as before)', async () => {
    mockCore();
    offer([DEFAULT_LOOK]);
    await loadPrefs();
    await mount();
    expect(screen.queryByText(strings['account.style'])).toBeNull();
    expect(screen.getAllByRole('menuitemradio').map((e) => e.textContent)).toEqual(THEMES);
  });
  it('one Look row right after the theme rows, naming the current look; no look rows of its own', async () => {
    mockCore();
    offerAll();
    await loadPrefs();
    await mount();
    // The menu's checked rows are the theme's alone: the looks wait behind the Look row.
    expect(within(accountMenu()).getAllByRole('menuitemradio').map((e) => e.textContent)).toEqual(THEMES);
    const rows = [...accountMenu().querySelectorAll<HTMLElement>('[role^="menuitem"]')];
    const system = rows.findIndex((r) => r.textContent === strings['theme.system']);
    expect(rows[system + 1]).toBe(lookRow());
    expect(lookRow()).toHaveTextContent(`${strings['account.style']}${LABEL[DEFAULT_LOOK]}`);
    expect(lookRow()).toHaveAccessibleDescription(LABEL[DEFAULT_LOOK]);
    // Its icon first, like the theme rows (Light, Dark, System), so the names line up; the chevron last.
    for (const row of within(accountMenu()).getAllByRole('menuitemradio')) expect(row.firstElementChild?.tagName.toLowerCase(), row.textContent ?? '').toBe('svg');
    expect(lookRow().firstElementChild?.tagName.toLowerCase()).toBe('svg');
    expect(lookRow().lastElementChild?.tagName.toLowerCase()).toBe('svg');
    expect(screen.queryByRole('radiogroup')).toBeNull();
  });
  it('a press, or Enter, closes the menu and opens the choice Home has: every look by name, the current one chosen', async () => {
    mockCore();
    offerAll();
    await loadPrefs();
    await mount();
    await openLooks();
    expect(screen.queryByRole('menu')).toBeNull();
    expect(looks()).toEqual(Object.values(LABEL).slice(0, 4));
    expect(item(DEFAULT_LOOK)).toBeChecked();
    fireEvent.click(screen.getByRole('button', { name: lookStrings.more }));
    expect(looks()).toEqual(Object.values(LABEL));
    await act(async () => { await userEvent.keyboard('{Escape}'); });
    expect(screen.queryByRole('dialog')).toBeNull();
    await act(async () => { fireEvent.click(screen.getByRole('button', { name: 'Account menu' })); });
    act(() => lookRow().focus());
    await act(async () => { await userEvent.keyboard('{Enter}'); });
    expect(screen.getByRole('dialog', { name: lookStrings.looks })).toBeInTheDocument();
  });
  it('picking a look saves and draws it and leaves the choice open; the Look row names it when the menu opens again', async () => {
    mockCore();
    offerAll();
    const p = await loadPrefs();
    p.applyTheme();
    await mount();
    await openLooks();
    await act(async () => { fireEvent.click(item('ink')); });
    expect(localStorage.getItem(KEY)).toBe('ink');
    expect(look()).toBe('ink');
    expect(localStorage.getItem(THEME_KEY)).toBeNull();
    expect(item('ink')).toBeChecked();
    await act(async () => { await userEvent.keyboard('{Escape}'); });
    await act(async () => { fireEvent.click(screen.getByRole('button', { name: 'Account menu' })); });
    expect(lookRow()).toHaveTextContent(`${strings['account.style']}${LABEL.ink}`);
  });
  it('a built Hub lists no held look (Fresh); a fixture build lists it', async () => {
    mockCore();
    asBuilt();
    await loadPrefs();
    await mount();
    await openLooks();
    fireEvent.click(screen.getByRole('button', { name: lookStrings.more }));
    expect(looks()).toEqual(LOOK_NAMES.filter((l) => l !== 'fresh').map((l) => LABEL[l]));
    cleanup();
    vi.doUnmock('./looks');
    await loadPrefs();
    await mount();
    await openLooks();
    fireEvent.click(screen.getByRole('button', { name: lookStrings.more }));
    expect(looks()).toContain(LABEL.fresh);
  });
});
