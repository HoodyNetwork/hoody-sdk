// This browser on the account page has the Language row: the kit's language menu, as in the account menu. Choosing a
// language keeps it on this device and reloads the page; nothing is sent.
import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { bootFixtureCore } from '@core';
import { renderPage } from '@app/testing';
import { HUB_LANGUAGES, HUB_LANGUAGE_KEY, installLanguage } from '@kit/lang';
import perfStrings from '@kit/perf.strings.en.json';
import languageStrings from '@kit/pickers/LanguageMenu.strings.en.json';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import page from './page';
import { LanguageRow } from './parts/LanguageRow';
import strings from './strings.en.json';

const TRANSLATIONS = HUB_LANGUAGES.map((l) => l.tag).filter((t) => t !== 'en');
let reload: ReturnType<typeof vi.fn>;
let setItem: ReturnType<typeof vi.spyOn>;
let fetched: ReturnType<typeof vi.fn>;
beforeEach(() => {
  installLanguage('en', null, TRANSLATIONS);
  reload = vi.fn();
  // Nothing is really stored: the write is what is checked.
  setItem = vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => undefined);
  const { hash, href, origin, pathname, search } = window.location;
  vi.spyOn(window, 'location', 'get').mockReturnValue({ ...window.location, hash, href, origin, pathname, search, reload } as unknown as Location);
  fetched = vi.fn(() => Promise.reject(new Error('no request expected')));
  vi.stubGlobal('fetch', fetched);
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  installLanguage('en', null, TRANSLATIONS);
});

describe('account: Language', () => {
  it('a row named Language that says what the setting is, with the current language on its button', () => {
    render(<LanguageRow />);
    expect(screen.getByText(strings['lang.label'])).toBeInTheDocument();
    expect(screen.getByText(strings['lang.helpReloads'])).toBeInTheDocument();
    expect(strings['lang.helpReloads']).toMatch(/reloads/);
    expect(strings['lang.help']).not.toMatch(/reloads/);
    expect(screen.getByRole('button', { name: 'Language: English' })).toHaveTextContent('English');
  });

  it('the list: twelve languages under their own names, English checked, every one to choose', async () => {
    render(<LanguageRow />);
    await act(async () => { fireEvent.click(screen.getByRole('button', { name: 'Language: English' })); });
    const rows = within(screen.getByRole('menu')).getAllByRole('menuitemradio');
    expect(rows.map((r) => r.textContent)).toEqual(HUB_LANGUAGES.map((l) => l.name));
    expect(rows.filter((r) => r.getAttribute('aria-checked') === 'true').map((r) => r.textContent)).toEqual(['English']);
    expect(rows.filter((r) => r.getAttribute('aria-disabled') === 'true')).toHaveLength(0);
    expect(screen.queryByText(languageStrings['language.note'])).toBeNull();
  });

  it('choosing a language keeps it on this device and reloads; nothing is sent', async () => {
    render(<LanguageRow />);
    await act(async () => { fireEvent.click(screen.getByRole('button', { name: 'Language: English' })); });
    await act(async () => { fireEvent.click(screen.getByRole('menuitemradio', { name: 'Français' })); });
    expect(setItem).toHaveBeenCalledWith(HUB_LANGUAGE_KEY, 'fr');
    expect(reload).toHaveBeenCalledTimes(1);
    expect(fetched).not.toHaveBeenCalled();
  });

  it('choosing the language in use changes nothing', async () => {
    render(<LanguageRow />);
    await act(async () => { fireEvent.click(screen.getByRole('button', { name: 'Language: English' })); });
    await act(async () => { fireEvent.click(screen.getByRole('menuitemradio', { name: 'English' })); });
    expect(setItem).not.toHaveBeenCalledWith(HUB_LANGUAGE_KEY, expect.anything());
    expect(reload).not.toHaveBeenCalled();
  });

  it('the row shows the language in use', () => {
    installLanguage('ja', {}, TRANSLATIONS);
    render(<LanguageRow />);
    expect(screen.getByRole('button', { name: 'Language: 日本語' })).toHaveTextContent('日本語');
  });

  it('the page: Language is the first row of This browser, above Performance mode', async () => {
    bootFixtureCore();
    await renderPage(page, { path: '/account?section=browser' });
    const button = await screen.findByRole('button', { name: 'Language: English' });
    const perf = screen.getByRole('switch', { name: perfStrings['perf.label'] });
    expect(button.compareDocumentPosition(perf) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    const heading = screen.getByRole('heading', { name: strings['w.section'] });
    expect(heading.compareDocumentPosition(button) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(screen.getByText(strings['lang.helpReloads'])).toBeInTheDocument();
  });

  it('a build that holds English only: the others are listed as coming soon, said once, and choosing one does nothing', async () => {
    installLanguage('en', null, []);
    render(<LanguageRow />);
    expect(strings['lang.help']).not.toBe(languageStrings['language.note']);
    await act(async () => { fireEvent.click(screen.getByRole('button', { name: 'Language: English' })); });
    const rows = within(screen.getByRole('menu')).getAllByRole('menuitemradio');
    expect(rows.filter((r) => r.getAttribute('aria-disabled') === 'true')).toHaveLength(11);
    expect(screen.getAllByText(languageStrings['language.note'])).toHaveLength(1);
    await act(async () => { fireEvent.click(screen.getByRole('menuitemradio', { name: 'Français' })); });
    expect(setItem).not.toHaveBeenCalledWith(HUB_LANGUAGE_KEY, expect.anything());
    expect(reload).not.toHaveBeenCalled();
  });
});
