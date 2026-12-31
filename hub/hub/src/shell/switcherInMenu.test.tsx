// A design whose top bar has no switchers, no search and no AI (TopBar `zones` without "context", "palette", "actions"; the
// words "simple", "icons" and "no-menu"): each is a row of the account menu. The realm and the computer are changed there: the
// row opens the sheet a phone has for them, and so do a page's Pick a computer and Alt+R and Alt+C. No words send the person
// to the top bar then. The usual bar has no such rows.
import '@app/fixtures'; // the usual bar reads the computers and Bots of the account
import { createMemoryHistory, createRootRoute, createRouter, RouterProvider } from '@tanstack/react-router';
import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type * as Core from '@core';
import { CoreQueryProvider } from '@core';
import { useAskDock, type AskDock } from '@kit/ask';
import type { PageManifest } from '@kit/page';
import barStrings from './bar/strings.en.json';
import { ComputerRequired } from './ComputerRequired';
import { ShellDataProvider, type ShellData } from './context';
import { useGlobalKeys } from './keys';
import { PagesProvider } from './pageLinks';
import { Sidebar } from './Sidebar';
import strings from './strings.en.json';
import { TopBar } from './TopBar';

/** What AI does now: a chat that waits for an answer, and how many run. */
const ai = vi.hoisted(() => ({ waiting: false, running: 0 }));
vi.mock('../ask', () => ({
  useAskWaiting: () => ai.waiting,
  useAskActivityLabel: () => (ai.running ? { activity: { running: ai.running, waiting: false }, label: `${ai.running} running` } : { activity: null, label: '' }),
}));
vi.mock('@core', async (orig) => ({ ...(await orig<typeof Core>()), useCan: () => true }));

// matchMedia answers the width queries against `vw` (TopBar.actions.test.tsx does the same).
let vw = 1440;
vi.stubGlobal('matchMedia', (q: string) => {
  const m = /\(width\s*(<|>=)\s*(\d+)px\)/.exec(q);
  return {
    get matches() {
      return m ? (m[1] === '<' ? vw < Number(m[2]) : vw >= Number(m[2])) : false;
    },
    media: q,
    addEventListener: () => {},
    removeEventListener: () => {},
    addListener: () => {},
    removeListener: () => {},
    onchange: null,
    dispatchEvent: () => false,
  };
});

/** The bar of "simple", "icons" and "no-menu" (kit/theme/v3/short.ts QUIET_BAR). */
const QUIET = ['account'] as const;
const openPalette = vi.fn();
const pages = ['home', 'notifications', 'computers'].map((id) => ({ id, path: `/${id}`, title: id, strings: {}, status: 'ready' }) as unknown as PageManifest);
// The left menu's own pages: with Account & help open its account button stands, which the usual bar leaves to it from 768 px.
const menuPages = ([['home', 'main'], ['notifications', 'account'], ['computers', 'main'], ['account', 'account']] as const).map(([id, group]) =>
  ({ id, path: `/${id}`, title: id, strings: { [id]: id }, status: 'ready', load: async () => ({ default: () => null }), nav: { group, order: 0, icon: 'apps', label: id } }) as unknown as PageManifest);
const setRealm = vi.fn();
const setComputer = vi.fn();
const base = {
  realms: [{ id: 'r1', name: 'Lab' }, { id: 'r2', name: 'Studio' }],
  realmId: 'r1',
  computers: [{ id: 'c1', name: 'box-one', running: true }, { id: 'c2', name: 'box-two', running: true }],
  setRealm,
  setComputer,
  signOut: () => {},
} as unknown as ShellData;

/** Whether the account menu stands in the left menu: beside the usual bar, but not on a phone. */
const menuBeside = (zones?: readonly string[]) => zones === undefined && vw >= 768;
/** AI's panel as the page has it. */
let dock: AskDock;
function Page({ zones, stopped }: { zones?: readonly string[]; stopped?: boolean }) {
  dock = useAskDock();
  useGlobalKeys(pages, { palette: openPalette, shortcuts: () => {}, toggleSidebar: () => {}, toggleAsk: () => {}, go: () => {} });
  const beside = menuBeside(zones);
  return (
    <PagesProvider pages={beside ? menuPages : pages}>
      <TopBar zones={zones} onOpenPalette={openPalette} onOpenShortcuts={() => {}} />
      {beside && <Sidebar pages={menuPages} collapsed={false} onToggleCollapsed={() => {}} onNavigate={() => {}} />}
      {stopped ? <ComputerRequired state="stopped" lifecycle="expired" name="box-one" header={{ title: 'Programs' }} /> : <ComputerRequired state="none" header={{ title: 'Programs' }} body="Pick a computer in the top bar to see its programs." />}
    </PagesProvider>
  );
}

async function show(width: number, zones?: readonly string[], data: Partial<ShellData> = {}, stopped = false) {
  vw = width;
  const router = createRouter({
    routeTree: createRootRoute({ component: () => <Page zones={zones} stopped={stopped} /> }),
    history: createMemoryHistory({ initialEntries: [menuBeside(zones) ? '/account' : '/home'] }),
  });
  await act(async () => {
    render(
      // An empty account reads its own next step (kit/states/FreePlanAvailability.tsx).
      <CoreQueryProvider>
        <ShellDataProvider value={{ ...base, ...data }}>
          <RouterProvider router={router} />
        </ShellDataProvider>
      </CoreQueryProvider>,
    );
    await router.load();
  });
}
/** The bar's account menu, or with `left` the left menu's, whose button's name begins with the person's. */
const openAccount = (left = false) => act(() => screen.getByRole('button', { name: (name) => (left ? name.endsWith(`, ${strings['top.account']}`) : name === strings['top.account']) }).click());
const row = () => screen.queryByRole('menuitem', { name: strings['top.context'] });
const sheet = () => screen.queryByRole('dialog', { name: strings['top.context'] });

afterEach(() => {
  act(() => dock.close());
  cleanup();
  for (const f of [setRealm, setComputer, openPalette]) f.mockClear();
  Object.assign(ai, { waiting: false, running: 0 });
  vw = 1440;
});

describe('the realm and the computer in the account menu', () => {
  it.each([1440, 375])('without the switchers a row names what is shown and opens the sheet, which changes both (%i)', async (width) => {
    await show(width, QUIET, { computerId: 'c1' });
    expect(document.querySelector('[data-hub-switch]:not([data-hub-switch="menu"])'), 'no switcher in the bar').toBeNull();
    openAccount();
    expect(row()).toHaveAccessibleDescription('box-one');
    act(() => row()?.click());
    const box = sheet() as HTMLElement;
    expect(box).not.toBeNull();
    act(() => within(box).getByRole('button', { name: /^box-two/ }).click());
    expect(setComputer).toHaveBeenCalledWith('c2');
    expect(sheet()).toBeNull();

    openAccount();
    act(() => row()?.click());
    act(() => within(sheet() as HTMLElement).getByRole('button', { name: /^Studio/ }).click());
    expect(setRealm).toHaveBeenCalledWith('r2');
  });

  it('without a computer the row names the realm', async () => {
    await show(1440, QUIET);
    openAccount();
    expect(row()).toHaveAccessibleDescription('Lab');
  });

  it.each([1440, 375])('the usual bar has no such row, and its pages keep their words (%i)', async (width) => {
    for (const [zones, left] of [[undefined, false], ...(width >= 768 ? [[undefined, true] as const] : []), [['context', 'palette'], false]] as const) {
      await show(width, zones);
      expect(document.querySelector('[data-hub-switch="menu"]')).toBeNull();
      expect(screen.getByText('Pick a computer in the top bar to see its programs.')).toBeInTheDocument();
      openAccount(left);
      expect(row(), String(zones)).toBeNull();
      cleanup();
    }
  });

  it.each([1440, 375])('a page that needs a computer keeps its button, which opens the sheet, and names no top bar (%i)', async (width) => {
    await show(width, QUIET);
    expect(screen.queryByText(/top bar/)).toBeNull();
    act(() => screen.getByRole('button', { name: strings['cr.pickComputer'] }).click());
    expect(sheet()).not.toBeNull();
  });

  it('a computer whose server ended is not answered with the top bar either', async () => {
    await show(1440, QUIET, { computerId: 'c1' }, true);
    expect(screen.getByText(strings['cr.expired.bodyOwn'])).toBeInTheDocument();
    expect(screen.queryByText(/top bar/)).toBeNull();
  });

  it.each(['KeyR', 'KeyC'])('Alt+%s opens the sheet', async (code) => {
    await show(1440, QUIET);
    fireEvent.keyDown(document.body, { code, key: code === 'KeyR' ? 'r' : 'c', altKey: true });
    expect(sheet()).not.toBeNull();
  });

  it('an empty account keeps the row: Get a computer is in its sheet', async () => {
    await show(1440, QUIET, { realms: [], computers: [], setRealm: undefined, realmId: 'all' });
    openAccount();
    act(() => row()?.click());
    expect(within(sheet() as HTMLElement).getByRole('link', { name: strings['top.getComputer'] })).toBeInTheDocument();
  });
});

describe('the search and AI in the account menu', () => {
  const item = (name: string) => screen.queryByRole('menuitem', { name });
  const inBar = (name: string) => within(document.querySelector('header')!).queryByRole('button', { name });
  /** The search's button in the bar, in the usual bar's words or a design's. Its name can go on with its key. */
  const searchInBar = () => within(document.querySelector('header')!).queryByRole('button', { name: (name) => name.startsWith(barStrings['field.search']) || name.startsWith(strings['top.search']) });

  it.each([1440, 375])('the quiet bar holds the bell and the account menu alone; the search and AI are the first rows of the menu (%i)', async (width) => {
    await show(width, QUIET, { computerId: 'c1' });
    const names = within(document.querySelector('header')!).getAllByRole('button').map((b) => b.getAttribute('aria-label') ?? b.textContent);
    expect(names).toEqual([strings['top.notifications'], strings['top.account']]);
    openAccount();
    const rows = screen.getAllByRole('menuitem').map((x) => x.textContent ?? '');
    expect(rows[0]).toContain(strings['top.search']);
    expect(rows[1]).toContain(strings['top.ask']);
    expect(rows[2]).toContain(strings['top.context']);

    act(() => item(strings['top.search'])?.click());
    expect(openPalette).toHaveBeenCalledTimes(1);
    expect(dock.isOpen).toBe(false);
    openAccount();
    act(() => item(strings['top.ask'])?.click());
    expect(dock.isOpen).toBe(true);
    expect(openPalette).toHaveBeenCalledTimes(1);
  });

  it.each([1440, 375])('Ctrl K opens the search without its field in the bar: on the page, on the account button, while typing (%i)', async (width) => {
    await show(width, QUIET);
    expect(searchInBar(), 'no search in the bar').toBeNull();
    const field = document.body.appendChild(document.createElement('input'));
    const from: readonly HTMLElement[] = [document.body, inBar(strings['top.account'])!, field];
    from.forEach((el, i) => {
      el.focus();
      const kept = fireEvent.keyDown(el, { key: 'k', code: 'KeyK', ctrlKey: true });
      expect(openPalette).toHaveBeenCalledTimes(i + 1);
      expect(kept, 'the browser keeps its own Ctrl K out of it').toBe(false);
    });
    field.remove();
  });

  it('on a phone the search is at most one press further away than in the usual bar', async () => {
    /** The presses from the page to the open search, by what the bar shows. */
    const presses = async (zones?: readonly string[]): Promise<number> => {
      openPalette.mockClear();
      await show(375, zones);
      const direct = searchInBar();
      if (direct) act(() => direct.click());
      else {
        openAccount();
        expect(openPalette, 'not open yet').not.toHaveBeenCalled();
        act(() => item(strings['top.search'])!.click());
      }
      expect(openPalette).toHaveBeenCalledTimes(1);
      cleanup();
      return direct ? 1 : 2;
    };
    const usual = await presses();
    expect(usual).toBe(1);
    expect(await presses(QUIET)).toBeLessThanOrEqual(usual + 1);
  });

  it('a bar that keeps one of the two has a row for the other only, and the usual bar for neither', async () => {
    for (const [zones, search, ask, left] of [[['palette', 'account'], false, true], [['actions', 'account'], true, false], [undefined, false, false], [undefined, false, false, true]] as const) {
      await show(1440, zones);
      openAccount(left);
      expect([item(strings['top.search']) !== null, item(strings['top.ask']) !== null], String(zones)).toEqual([search, ask]);
      cleanup();
    }
  });

  it('a chat that waits for an answer is said at the closed menu and at its row, and how many run at the row', async () => {
    ai.waiting = true;
    await show(1440, QUIET);
    // Read out right after the account menu's button, and a mark beside the letter for the eye.
    const said = within(inBar(strings['top.account'])!.parentElement!).getByText(strings['top.askWaiting']);
    expect(said.parentElement!.className).toContain('askDot');
    openAccount();
    expect(item(strings['top.ask'])).toHaveAccessibleDescription(strings['nav.waiting']);
    act(() => item(strings['top.ask'])?.click());
    expect(screen.queryByText(strings['top.askWaiting']), 'the open panel says it itself').toBeNull();
    act(() => dock.close());
    cleanup();
    Object.assign(ai, { waiting: false, running: 2 });
    await show(1440, QUIET);
    openAccount();
    expect(item(strings['top.ask'])).toHaveAccessibleDescription('2 running');
  });
});
