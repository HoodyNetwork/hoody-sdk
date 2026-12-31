// The account menu's Theme rows (Switchers.tsx ThemeRows): Full Hub and Simple under Appearance with where a pick applies, the
// drawn one checked; a pick starts the switch; the one status row for each state, and its action.
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import type { ReactNode } from 'react';
import { RouterProvider } from 'react-aria-components';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type * as Core from '@core';
import type { PageManifest } from '@kit/page';
import { ShellDataProvider } from './context';
import { PagesProvider } from './pageLinks';
import { __resetLoadSeams } from './resetLoad';
import { AccountMenu } from './Switchers';
import { previewTheme, themePreviewLive, type PreviewEnd } from '@core/themeApply';
import { buildSimple } from '@kit/theme/v3/documents';
import { canonicalText, readReadyMade } from '@kit/theme/v3/read';
import { installThemeApply } from './themePreview';

function simple() {
  const r = readReadyMade(canonicalText(buildSimple()));
  if (!r.ok) throw new Error(r.code);
  return r.value;
}

const sw = vi.hoisted(() => ({
  state: { busy: false, row: null as unknown },
  writable: true,
  switchReadyTheme: vi.fn(async () => {}),
  undoThemeChange: vi.fn(async () => {}),
  checkAgain: vi.fn(async () => {}),
  switchAgain: vi.fn(async () => {}),
  choosePageOnly: vi.fn(),
}));
vi.mock('./themeSwitch', () => ({
  useThemeSwitch: () => sw.state,
  canWriteReadyTheme: () => sw.writable,
  switchReadyTheme: sw.switchReadyTheme,
  undoThemeChange: sw.undoThemeChange,
  checkAgain: sw.checkAgain,
  switchAgain: sw.switchAgain,
  choosePageOnly: sw.choosePageOnly,
}));
const rt = vi.hoisted(() => ({ drawn: null as string | null, account: null as unknown, pageOnly: null as string | null }));
vi.mock('./readyTheme', () => ({ useDrawnReadyTheme: () => rt.drawn, useReadyTheme: () => rt.account, useRecordedReadyTheme: () => rt.account, usePageOnlyReadyTheme: () => rt.pageOnly }));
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
const value = (ready: string) => ({ account: 'u1', read: { kind: 'value', ready, rev: 3 } });

beforeEach(() => {
  sw.state = { busy: false, row: null };
  sw.writable = true;
  rt.drawn = null;
  rt.account = value('full');
  rt.pageOnly = null;
  for (const f of [sw.switchReadyTheme, sw.undoThemeChange, sw.checkAgain, sw.switchAgain, sw.choosePageOnly]) f.mockClear();
});
afterEach(cleanup);

describe('the Theme rows', () => {
  it('Full Hub and Simple under Theme, after the light and dark rows; Full checked by default; "In the web Hub, on all your devices"', async () => {
    mount(<AccountMenu />);
    await open();
    const full = screen.getByRole('menuitemradio', { name: /Full Hub/ });
    const simple = screen.getByRole('menuitemradio', { name: /Simple/ });
    expect(full).toHaveAttribute('aria-checked', 'true');
    expect(simple).toHaveAttribute('aria-checked', 'false');
    expect(full).toHaveTextContent('In the web Hub, on all your devices');
    const items = Array.from(document.querySelectorAll('[role^="menuitem"]'));
    expect(items.indexOf(full)).toBeGreaterThan(items.indexOf(screen.getByRole('menuitemradio', { name: 'System' })));
    expect(document.querySelector('[data-hub-theme-row]')).toBeNull();
  });
  it('a pick starts the switch', async () => {
    mount(<AccountMenu />);
    await open();
    await press(screen.getByRole('menuitemradio', { name: /Simple/ }));
    expect(sw.switchReadyTheme).toHaveBeenCalledWith('simple');
  });
  it('a session that cannot write says "This page only"; the drawn theme is checked', async () => {
    sw.writable = false;
    rt.drawn = 'simple';
    mount(<AccountMenu />);
    await open();
    const simple = screen.getByRole('menuitemradio', { name: /Simple/ });
    expect(simple).toHaveAttribute('aria-checked', 'true');
    expect(simple).toHaveTextContent('This page only');
  });
  it('"Switching…" disables the rows', async () => {
    sw.state = { busy: true, row: null };
    mount(<AccountMenu />);
    await open();
    expect(screen.getByRole('menuitemradio', { name: /Simple/ })).toHaveAttribute('aria-disabled', 'true');
    expect(screen.getByRole('menuitem', { name: 'Switching…' })).toHaveAttribute('aria-disabled', 'true');
  });
  it.each([
    [{ kind: 'undo', to: 'full', rev: 4 }, 'Undo theme change', 'undoThemeChange'],
    [{ kind: 'undoLocal', to: null }, 'Undo theme change', 'undoThemeChange'],
    [{ kind: 'changed', want: 'simple' }, 'Changed on another device · Use Simple', 'switchAgain'],
    [{ kind: 'reconnect', want: 'simple' }, 'Reconnect to switch', 'checkAgain'],
    [{ kind: 'unconfirmed', want: 'simple' }, "Couldn't confirm · Check again", 'checkAgain'],
    [{ kind: 'pageOnlyOffer', want: 'simple' }, 'Use Simple on this page only', 'choosePageOnly'],
  ] as const)('row %o reads "%s" and runs %s', async (row, text, fn) => {
    sw.state = { busy: false, row };
    mount(<AccountMenu />);
    await open();
    await press(screen.getByRole('menuitem', { name: text }));
    expect(sw[fn]).toHaveBeenCalledTimes(1);
  });
  it('a reset load over an account holding Simple: "Default Hub for this visit · Keep it" switches to Full', async () => {
    __resetLoadSeams.set(true);
    rt.account = value('simple');
    try {
      mount(<AccountMenu />);
      await open();
      expect(screen.getByRole('menuitemradio', { name: /Full Hub/ })).toHaveAttribute('aria-checked', 'true');
      await press(screen.getByRole('menuitem', { name: 'Default Hub for this visit · Keep it' }));
      expect(sw.switchReadyTheme).toHaveBeenCalledWith('full');
    } finally {
      __resetLoadSeams.set(false);
    }
  });
  it('a reset load of a session that cannot write: no Keep row, nothing could keep it', async () => {
    __resetLoadSeams.set(true);
    sw.writable = false;
    rt.account = value('simple');
    try {
      mount(<AccountMenu />);
      await open();
      expect(screen.getByRole('menuitemradio', { name: /Full Hub/ })).toHaveTextContent('This page only');
      expect(document.querySelector('[data-hub-theme-row]')).toBeNull();
    } finally {
      __resetLoadSeams.set(false);
    }
  });
  it('an account holding a theme this Hub does not know: neither row is checked, and Full Hub can be picked', async () => {
    rt.drawn = 'full';
    rt.account = { account: 'u1', read: { kind: 'value', ready: 'full', rev: 3, unknown: true } };
    mount(<AccountMenu />);
    await open();
    const full = screen.getByRole('menuitemradio', { name: /Full Hub/ });
    expect(full).toHaveAttribute('aria-checked', 'false');
    expect(screen.getByRole('menuitemradio', { name: /Simple/ })).toHaveAttribute('aria-checked', 'false');
    await press(full);
    expect(sw.switchReadyTheme).toHaveBeenCalledWith('full');
  });
  it('a page-only choice over the account\'s value says so', async () => {
    rt.drawn = 'simple';
    rt.pageOnly = 'simple';
    rt.account = value('full');
    mount(<AccountMenu />);
    await open();
    expect(screen.getByRole('menuitem', { name: 'Using Simple on this page only' })).toHaveAttribute('aria-disabled', 'true');
  });
  it('while a preview draws: the rows are disabled; "Previewing a theme · End preview" ends it', async () => {
    const ended: PreviewEnd[] = [];
    const offs = [installThemeApply()];
    try {
      act(() => void previewTheme(simple(), { onEnded: (w) => ended.push(w) }));
      sw.state = { busy: false, row: { kind: 'undo', to: 'full', rev: 4 } };
      mount(<AccountMenu />);
      await open();
      expect(screen.getByRole('menuitemradio', { name: /Simple/ })).toHaveAttribute('aria-disabled', 'true');
      expect(screen.queryByRole('menuitem', { name: 'Undo theme change' })).toBeNull();
      await press(screen.getByRole('menuitem', { name: 'Previewing a theme · End preview' }));
      expect(ended).toEqual(['ended']);
      expect(themePreviewLive()).toBe(false);
    } finally {
      for (const off of offs) off();
    }
  });
});
