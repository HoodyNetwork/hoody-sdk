// The language control is a small button in the top bar's actions, before the account menu: the flag of the language
// in use and its short code, named "Language: EN English" (the code it shows is in its name). It opens the kit's language menu: twelve languages, each with
// its flag, the one in use checked. Choosing another keeps it on this device and reloads the page; nothing is sent.
// A phone's bar has no room for it (Account > This browser has the row), and the account menu has no Language row.
import { createMemoryHistory, createRootRoute, createRouter, RouterProvider } from '@tanstack/react-router';
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { HUB_LANGUAGES, HUB_LANGUAGE_KEY, LANGUAGE_FLAGS, installLanguage } from '@kit/lang';
import type { PageManifest } from '@kit/page';
import { ShellDataProvider } from './context';
import { PagesProvider } from './pageLinks';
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
async function show(width = 1440) {
  vw = width;
  const router = createRouter({
    routeTree: createRootRoute({ component: () => <PagesProvider pages={[pg('home'), pg('account')]}><TopBar onOpenPalette={() => {}} onOpenShortcuts={() => {}} /></PagesProvider> }),
    history: createMemoryHistory({ initialEntries: ['/home'] }),
  });
  await act(async () => {
    render(
      <ShellDataProvider value={{ realms: [], realmId: 'all', computers: [], account: { name: 'Ada' }, signOut: () => undefined }}>
        <RouterProvider router={router} />
      </ShellDataProvider>,
    );
    await router.load();
  });
}
const press = async (el: Element) => act(async () => { fireEvent.click(el); });
const button = (name = 'EN English') => screen.getByRole('button', { name: `Language: ${name}` });
const account = () => screen.getByRole('button', { name: 'Account menu' });
const flagOf = (el: Element) => el.querySelector('svg[data-language-flag]')?.getAttribute('data-language-flag');
const after = (a: Element, b: Element) => !!(a.compareDocumentPosition(b) & Node.DOCUMENT_POSITION_FOLLOWING);

const TRANSLATIONS = HUB_LANGUAGES.map((l) => l.tag).filter((t) => t !== 'en');
let reload: ReturnType<typeof vi.fn>;
let fetched: ReturnType<typeof vi.fn>;
beforeEach(() => {
  installLanguage('en', null, TRANSLATIONS);
  reload = vi.fn();
  vi.spyOn(window, 'location', 'get').mockReturnValue({ ...window.location, reload } as unknown as Location);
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

describe('top bar: the language button', () => {
  it('a small button before the account menu: the flag and the short code, named by the language', async () => {
    await show();
    expect(button()).toHaveTextContent(/^EN$/);
    expect(flagOf(button())).toBe(LANGUAGE_FLAGS.en);
    expect(button().querySelector('svg')).toHaveAttribute('aria-hidden', 'true');
    expect(after(button(), account())).toBe(true);
    expect(button().closest('header')).not.toBeNull();
  });

  it('it shows the language in use: Arabic reads AR with its flag, Brazilian Portuguese PT', async () => {
    installLanguage('ar', {}, TRANSLATIONS);
    await show();
    expect(button('AR العربية')).toHaveTextContent(/^AR$/);
    expect(flagOf(button('AR العربية'))).toBe('ar-script');
    cleanup();
    installLanguage('pt-BR', {}, TRANSLATIONS);
    await show();
    expect(button('PT Português (Brasil)')).toHaveTextContent(/^PT$/);
    expect(flagOf(button('PT Português (Brasil)'))).toBe('br');
  });

  it('it opens the list: twelve languages under their own names, each with its flag, the one in use checked', async () => {
    await show();
    await press(button());
    const menu = await screen.findByRole('menu', { name: 'Language: EN English' });
    const rows = within(menu).getAllByRole('menuitemradio');
    expect(rows.map((r) => r.textContent)).toEqual(HUB_LANGUAGES.map((l) => l.name));
    expect(rows.map(flagOf)).toEqual(HUB_LANGUAGES.map((l) => LANGUAGE_FLAGS[l.tag]));
    expect(rows.filter((r) => r.getAttribute('aria-checked') === 'true').map((r) => r.textContent)).toEqual(['English']);
    expect(rows.filter((r) => r.getAttribute('aria-disabled') === 'true')).toHaveLength(0);
  });

  it('choosing a language keeps it on this device and reloads: nothing sent', async () => {
    await show();
    await press(button());
    await screen.findByRole('menu', { name: 'Language: EN English' });
    await press(screen.getByRole('menuitemradio', { name: '日本語' }));
    expect(window.localStorage.getItem(HUB_LANGUAGE_KEY)).toBe('ja');
    expect(reload).toHaveBeenCalledTimes(1);
    expect(fetched).not.toHaveBeenCalled();
  });

  it('keyboard: Enter opens the list on the language in use, Escape closes it and focus is back on the button', async () => {
    await show();
    button().focus();
    await userEvent.keyboard('{Enter}');
    const menu = await screen.findByRole('menu', { name: 'Language: EN English' });
    await waitFor(() => expect(within(menu).getByRole('menuitemradio', { name: 'English' })).toHaveFocus());
    await userEvent.keyboard('{Escape}');
    await waitFor(() => expect(screen.queryByRole('menu')).toBeNull());
    await waitFor(() => expect(button()).toHaveFocus());
  });

  it('a phone bar has no language button (Account has the row)', async () => {
    await show(390);
    expect(screen.queryByRole('button', { name: /^Language:/ })).toBeNull();
  });

  it('the account menu has no Language row any more', async () => {
    await show();
    await press(account());
    const menu = await screen.findByRole('menu');
    expect(within(menu).queryByRole('menuitem', { name: /Language/ })).toBeNull();
    expect(within(menu).getByRole('menuitem', { name: /Keyboard shortcuts/ })).toBeInTheDocument();
  });
});
