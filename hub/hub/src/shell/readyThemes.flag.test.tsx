// The account's ready-made theme behind __HUB_READY_THEMES__ (app/env.d.ts), with the REAL shell/readyTheme.ts and
// core/hubReadyTheme.ts (only the switch's network side is mocked):
// - off: the account menu has no Theme rows (its rows are the rows of a Hub without ready-made themes), the account's
//   value is never read (projectReadyTheme tells nobody, so the shell draws FULL), and no theme-only re-read starts;
// - on, with an API that does not answer the theme field: the menu has no Theme rows either;
// - on: a reset load over an account holding Simple shows "Default Hub for this visit · Keep it" (it never showed while
//   ThemeRows read the account through useReadyTheme, which answers null on a reset load).
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import type { ReactNode } from 'react';
import { RouterProvider } from 'react-aria-components';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type * as Core from '@core';
import type { PageManifest } from '@kit/page';
import { forgetReadyThemes, onReadyTheme, projectReadyTheme } from '@core/hubReadyTheme';
import { rereadReadyTheme } from '@core/lifecycle';
import { ShellDataProvider } from './context';
import { PagesProvider } from './pageLinks';
import { recordReadyThemes, recordedReadyTheme } from './readyTheme';
import { __resetLoadSeams } from './resetLoad';
import { AccountMenu } from './Switchers';

const sw = vi.hoisted(() => ({ switchReadyTheme: vi.fn(async () => {}) }));
vi.mock('./themeSwitch', () => ({
  useThemeSwitch: () => ({ busy: false, row: null }),
  canWriteReadyTheme: () => true,
  switchReadyTheme: sw.switchReadyTheme,
  undoThemeChange: vi.fn(async () => {}),
  checkAgain: vi.fn(async () => {}),
  switchAgain: vi.fn(async () => {}),
  choosePageOnly: vi.fn(),
}));
vi.mock('@core', async (original) => ({ ...(await original<typeof Core>()), useCan: () => true }));

const pg = (id: string) => ({ id, path: `/${id}`, title: id, strings: {}, status: 'ready' }) as unknown as PageManifest;
function mount(node: ReactNode) {
  render(
    <RouterProvider navigate={() => {}}>
      <PagesProvider pages={[pg('account')]}>
        <ShellDataProvider value={{ realms: [], realmId: 'all', computers: [], account: { name: 'Ada' } }}>{node}</ShellDataProvider>
      </PagesProvider>
    </RouterProvider>,
  );
}
const press = async (el: Element) => act(async () => { fireEvent.click(el); });
const open = () => press(screen.getByRole('button', { name: 'Account menu' }));
const me = (ready: string, rev: number) => ({ data: { id: 'u1', hub_ready_theme: ready, hub_ready_theme_rev: rev } });
/** The open menu's rows, in order: each item's accessible name. */
const rows = () => Array.from(document.querySelectorAll('[role^="menuitem"]')).map((e) => e.getAttribute('aria-label') ?? (e.textContent ?? '').trim());
const THEME_ROW = /^(Full Hub|Simple)|Default Hub for this visit|on this page only|Undo theme change/;

let stop: (() => void) | null = null;
beforeEach(() => {
  forgetReadyThemes();
  stop = recordReadyThemes();
  sw.switchReadyTheme.mockClear();
});
afterEach(() => {
  cleanup();
  stop?.();
  stop = null;
  __resetLoadSeams.set(false);
  forgetReadyThemes();
  vi.unstubAllGlobals();
});

describe('__HUB_READY_THEMES__ off', () => {
  it('the account menu has no Theme rows: its rows are the flag-on rows without them', async () => {
    projectReadyTheme('u1', me('full', 1));
    mount(<AccountMenu />);
    await open();
    const on = rows();
    expect(on.some((r) => THEME_ROW.test(r)), 'the Theme rows are there with the flag on').toBe(true);
    cleanup();
    vi.stubGlobal('__HUB_READY_THEMES__', false);
    mount(<AccountMenu />);
    await open();
    const off = rows();
    expect(off.filter((r) => THEME_ROW.test(r))).toEqual([]);
    expect(screen.queryByRole('menuitemradio', { name: /Full Hub/ })).toBeNull();
    expect(off).toEqual(on.filter((r) => !THEME_ROW.test(r)));
  });
  it("the account's value is never read: no listener is told, nothing is recorded", () => {
    vi.stubGlobal('__HUB_READY_THEMES__', false);
    const told = vi.fn();
    const offTold = onReadyTheme(told);
    try {
      expect(projectReadyTheme('u1', me('simple', 4))).toEqual({ kind: 'absent' });
      expect(told).not.toHaveBeenCalled();
      expect(recordedReadyTheme()).toBeNull();
    } finally {
      offTold();
    }
  });
  it('no theme-only re-read of the account starts (no request)', () => {
    vi.stubGlobal('__HUB_READY_THEMES__', false);
    const fetchSpy = vi.spyOn(globalThis, 'fetch');
    try {
      expect(rereadReadyTheme(Date.now() + 10 * 60_000)).toBeNull();
      expect(fetchSpy).not.toHaveBeenCalled();
    } finally {
      fetchSpy.mockRestore();
    }
  });
});

describe('__HUB_READY_THEMES__ on (as built)', () => {
  it("an API that answers without the theme field: the menu's rows are the flag-off rows; they come with the first value", async () => {
    vi.stubGlobal('__HUB_READY_THEMES__', false);
    mount(<AccountMenu />);
    await open();
    const off = rows();
    cleanup();
    vi.unstubAllGlobals();
    // Before any answer, then after one without the field.
    mount(<AccountMenu />);
    await open();
    expect(rows()).toEqual(off);
    await act(async () => { projectReadyTheme('u1', { data: { id: 'u1' } }); });
    expect(recordedReadyTheme()?.read).toEqual({ kind: 'absent' });
    expect(rows()).toEqual(off);
    await act(async () => { projectReadyTheme('u1', me('full', 1)); });
    expect(rows().filter((r) => THEME_ROW.test(r))).toHaveLength(2);
  });
  it('a reset load over an account holding Simple shows "Default Hub for this visit · Keep it", which switches to Full', async () => {
    __resetLoadSeams.set(true);
    await act(async () => { projectReadyTheme('u1', me('simple', 7)); });
    expect(recordedReadyTheme()?.read).toEqual({ kind: 'value', ready: 'simple', rev: 7 });
    mount(<AccountMenu />);
    await open();
    // The reset load draws FULL: Full Hub is the checked row.
    expect(screen.getByRole('menuitemradio', { name: /Full Hub/ })).toHaveAttribute('aria-checked', 'true');
    await press(screen.getByRole('menuitem', { name: 'Default Hub for this visit · Keep it' }));
    expect(sw.switchReadyTheme).toHaveBeenCalledWith('full');
  });
  it('a reset load over an account holding Full shows no Keep row', async () => {
    __resetLoadSeams.set(true);
    await act(async () => { projectReadyTheme('u1', me('full', 8)); });
    mount(<AccountMenu />);
    await open();
    expect(screen.queryByRole('menuitem', { name: 'Default Hub for this visit · Keep it' })).toBeNull();
  });
});
