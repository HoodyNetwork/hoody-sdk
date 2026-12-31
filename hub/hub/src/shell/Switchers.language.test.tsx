// The language control is a row of the account menu, which stands in the left menu and on a phone in the bar: the flag of the
// language in use, "Language" and its own name (read out as "Language: English"). It opens the kit's language menu on the person's button: twelve
// languages, each with its flag, the one in use checked. Choosing another keeps it on this device and reloads the page; nothing
// is sent. A design's own bar has a small button instead ("Language: EN English"), and no row in the account menu beside it.
import '@app/fixtures'; // what is in the account menu reads the sample data
import { createMemoryHistory, createRootRoute, createRouter, RouterProvider } from '@tanstack/react-router';
import { act, cleanup, fireEvent, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { ReactElement } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { HUB_LANGUAGES, HUB_LANGUAGE_KEY, LANGUAGE_FLAGS, installLanguage } from '@kit/lang';
import type { PageManifest } from '@kit/page';
import { ShellDataProvider } from './context';
import { render } from './menu.testkit';
import { PagesProvider } from './pageLinks';
import { Sidebar } from './Sidebar';
import { TopBar } from './TopBar';

vi.mock('../ask', () => ({
  useAskWaiting: () => false,
  useAskActivityLabel: () => ({ activity: null, label: '' }),
}));
vi.mock('./RenameRealms', () => ({ useRenameRealms: () => null }));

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

const pg = (id: string) => ({ id, path: `/${id}`, title: id, strings: {}, status: 'ready' }) as unknown as PageManifest;
const inMenu = (id: string, title: string, group: string) =>
  ({ ...pg(id), title, strings: { [title]: title }, load: async () => ({ default: () => null }), nav: { group, order: 0, icon: 'apps', label: title } }) as unknown as PageManifest;
const MENU_PAGES = [inMenu('home', 'Home', 'main'), inMenu('account', 'Account', 'account')];

async function draw(at: string, component: () => ReactElement) {
  const router = createRouter({ routeTree: createRootRoute({ component }), history: createMemoryHistory({ initialEntries: [at] }) });
  await act(async () => {
    render(
      <ShellDataProvider value={{ realms: [], realmId: 'all', computers: [], account: { name: 'Ada' }, signOut: () => undefined }}>
        <RouterProvider router={router} />
      </ShellDataProvider>,
    );
    await router.load();
  });
}
/** The top bar. `zones`: a design's own bar with these parts. */
async function showBar(width = 1440, zones?: readonly string[]) {
  vw = width;
  await draw('/home', () => <PagesProvider pages={[pg('home'), pg('account')]}><TopBar zones={zones} onOpenPalette={() => {}} onOpenShortcuts={() => {}} /></PagesProvider>);
}
/** The left menu with Account open, where the person's button stands. */
const showMenu = () => draw('/account', () => <PagesProvider pages={MENU_PAGES}><Sidebar pages={MENU_PAGES} collapsed={false} onToggleCollapsed={() => {}} onNavigate={() => {}} /></PagesProvider>);

const press = async (el: Element) => act(async () => { fireEvent.click(el); });
const person = () => screen.getByRole('button', { name: 'Ada, Account menu' });
/** What is in the menu loads as it is first opened (account/PersonMenu.tsx). */
const row = () => screen.findByRole('menuitem', { name: /^Language:/ }, { timeout: 20_000 });
/** Opens the account menu of the left menu, then its Language row: the list of languages. */
async function openLanguages() {
  await showMenu();
  await press(person());
  await press(await row());
  return screen.findByRole('menu', { name: 'Language' });
}
const flagOf = (el: Element) => el.querySelector('svg[data-language-flag]')?.getAttribute('data-language-flag');
const after = (a: Element, b: Element) => !!(a.compareDocumentPosition(b) & Node.DOCUMENT_POSITION_FOLLOWING);

const TRANSLATIONS = HUB_LANGUAGES.map((l) => l.tag).filter((t) => t !== 'en');
let reload: ReturnType<typeof vi.fn>;
let fetched: ReturnType<typeof vi.fn>;
beforeEach(() => {
  installLanguage('en', null, TRANSLATIONS);
  reload = vi.fn();
  // The page's own address with another `reload`: the shell reads the rest of it as it is.
  const real = window.location;
  vi.spyOn(window, 'location', 'get').mockReturnValue(new Proxy(real, {
    get: (at, key) => {
      if (key === 'reload') return reload;
      const value: unknown = Reflect.get(at, key, at);
      return typeof value === 'function' ? value.bind(at) : value;
    },
  }));
  fetched = vi.fn(() => Promise.reject(new Error('no request expected')));
  vi.spyOn(globalThis, 'fetch').mockImplementation(fetched as unknown as typeof fetch);
});
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  vw = 1440;
  window.localStorage.removeItem(HUB_LANGUAGE_KEY);
  installLanguage('en', null, TRANSLATIONS);
});

describe('account menu: the language row', () => {
  it('a row of This Hub, after the theme, in the menu of the person\'s button: the flag and the language by name', async () => {
    await showMenu();
    expect(person().closest('[data-column="panel"]')).not.toBeNull();
    await press(person());
    const language = await row();
    expect(language).toHaveAccessibleName('Language: English');
    expect(language).toHaveTextContent(/^Language\s?English$/);
    expect(flagOf(language)).toBe(LANGUAGE_FLAGS.en);
    expect(language.querySelector('svg')).toHaveAttribute('aria-hidden', 'true');
    expect(after(screen.getByRole('menuitemradio', { name: 'Light' }), language)).toBe(true);
  });

  it('it shows the language in use, by its own name and with its flag: Arabic, Brazilian Portuguese', async () => {
    installLanguage('ar', {}, TRANSLATIONS);
    await showMenu();
    await press(person());
    expect(await row()).toHaveAccessibleName('Language: العربية');
    expect(await row()).toHaveTextContent(/العربية$/);
    expect(flagOf(await row())).toBe('ar-script');
    cleanup();
    installLanguage('pt-BR', {}, TRANSLATIONS);
    await showMenu();
    await press(person());
    expect(await row()).toHaveAccessibleName('Language: Português (Brasil)');
    expect(await row()).toHaveTextContent(/Português \(Brasil\)$/);
    expect(flagOf(await row())).toBe('br');
  });

  it('it opens the list: twelve languages under their own names, each with its flag, the one in use checked', async () => {
    const menu = await openLanguages();
    const rows = within(menu).getAllByRole('menuitemradio');
    expect(rows).toHaveLength(12);
    expect(rows.map((r) => r.textContent)).toEqual(HUB_LANGUAGES.map((l) => l.name));
    expect(rows.map(flagOf)).toEqual(HUB_LANGUAGES.map((l) => LANGUAGE_FLAGS[l.tag]));
    expect(rows.filter((r) => r.getAttribute('aria-checked') === 'true').map((r) => r.textContent)).toEqual(['English']);
    expect(rows.filter((r) => r.getAttribute('aria-disabled') === 'true')).toHaveLength(0);
  });

  it('choosing a language keeps it on this device and reloads: nothing sent', async () => {
    const menu = await openLanguages();
    await press(within(menu).getByRole('menuitemradio', { name: '日本語' }));
    expect(window.localStorage.getItem(HUB_LANGUAGE_KEY)).toBe('ja');
    expect(reload).toHaveBeenCalledTimes(1);
    expect(fetched).not.toHaveBeenCalled();
  });

  it('keyboard: Enter on the row opens the list on the language in use, Escape closes it and focus is back on the person\'s button', async () => {
    await showMenu();
    act(() => person().focus());
    await userEvent.keyboard('{Enter}');
    await row();
    // This DOM gives the opened menu no focus of its own, so the arrows have nowhere to start. The menu's code arrives as it opens
    // (account/PersonMenu.tsx): the row is taken as it stands then.
    await waitFor(() => {
      const language = screen.getByRole('menuitem', { name: /^Language:/ });
      act(() => language.focus());
      expect(language).toHaveFocus();
    });
    await userEvent.keyboard('{Enter}');
    const menu = await screen.findByRole('menu', { name: 'Language' });
    await waitFor(() => expect(within(menu).getByRole('menuitemradio', { name: 'English' })).toHaveFocus());
    await userEvent.keyboard('{Escape}');
    await waitFor(() => expect(screen.queryByRole('menu')).toBeNull());
    await waitFor(() => expect(person()).toHaveFocus());
  });
});

describe('top bar: the language button', () => {
  it('a phone bar has no language button (Account has the row)', async () => {
    await showBar(390);
    expect(screen.getByRole('button', { name: 'Account menu' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /^Language:/ })).toBeNull();
  });

  it('a design\'s own bar has the button before the account menu, and that menu has no Language row', async () => {
    await showBar(1440, ['context', 'palette', 'actions', 'brand']);
    const button = screen.getByRole('button', { name: 'Language: EN English' });
    const account = screen.getByRole('button', { name: 'Account menu' });
    expect(button).toHaveTextContent(/^EN$/);
    expect(flagOf(button)).toBe(LANGUAGE_FLAGS.en);
    expect(after(button, account)).toBe(true);
    expect(button.closest('header')).not.toBeNull();
    await press(account);
    const menu = await screen.findByRole('menu');
    expect(within(menu).queryByRole('menuitem', { name: /Language/ })).toBeNull();
    expect(within(menu).getByRole('menuitem', { name: /Keyboard shortcuts/ })).toBeInTheDocument();
  });
});
