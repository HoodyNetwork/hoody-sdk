// The language menu: every language of the Hub, the current one checked; one that is not available (a build without
// its translation) stays in the arrow-key order, says it is coming soon and does nothing when chosen. The menu itself
// stores nothing and sends nothing: its caller is told the choice.
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { HUB_LANGUAGES, HUB_SOURCE_LANGUAGE, installLanguage } from '../lang';
import { chooseLanguage } from '../chooseLanguage';
import { LanguageMenu } from './LanguageMenu';
import strings from './LanguageMenu.strings.en.json';

const TAGS = ['en', 'ar', 'de', 'es', 'fr', 'id', 'it', 'ja', 'ko', 'pt-BR', 'tr', 'zh-Hans'];
const rows = () => screen.getAllByRole('menuitemradio');
const open = async () => act(async () => { fireEvent.click(screen.getByRole('button', { name: 'Language: English' })); });

let setItem: ReturnType<typeof vi.spyOn>;
let fetched: ReturnType<typeof vi.fn>;
beforeEach(() => {
  setItem = vi.spyOn(Storage.prototype, 'setItem');
  fetched = vi.fn(() => Promise.reject(new Error('no request expected')));
  vi.stubGlobal('fetch', fetched);
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe('LanguageMenu', () => {
  it('the list is the Hub’s twelve languages, each once, English first', () => {
    expect(HUB_LANGUAGES.map((l) => l.tag)).toEqual(TAGS);
    expect(new Set(HUB_LANGUAGES.map((l) => l.name)).size).toBe(12);
    expect(HUB_SOURCE_LANGUAGE).toBe('en');
  });

  it('its button names the language in use; the menu lists all twelve with English checked', async () => {
    render(<LanguageMenu available={['en']} current="en" />);
    const button = screen.getByRole('button', { name: 'Language: English' });
    expect(button).toHaveTextContent('English');
    await open();
    expect(rows().map((r) => r.textContent)).toEqual(HUB_LANGUAGES.map((l) => l.name));
    expect(rows().filter((r) => r.getAttribute('aria-checked') === 'true').map((r) => r.textContent)).toEqual(['English']);
  });

  it('a build with English only: every other language is aria-disabled and described as coming soon', async () => {
    render(<LanguageMenu available={['en']} current="en" />);
    await open();
    const [english, ...others] = rows();
    expect(english).not.toHaveAttribute('aria-disabled');
    expect(others).toHaveLength(11);
    for (const row of others) {
      expect(row).toHaveAttribute('aria-disabled', 'true');
      expect(row).toHaveAccessibleDescription(strings['language.note']);
    }
    expect(strings['language.note']).toMatch(/coming soon/);
    // Said once, at the top of the list.
    expect(screen.getAllByText(strings['language.note'])).toHaveLength(1);
  });

  it('choosing a coming-soon language does nothing: the menu stays, nothing changes, is stored or is sent', async () => {
    const onChange = vi.fn();
    render(<LanguageMenu available={['en']} current="en" onChange={onChange} />);
    await open();
    await userEvent.click(screen.getByRole('menuitemradio', { name: 'Deutsch' }));
    await userEvent.keyboard('{ArrowDown}{Enter}');
    expect(screen.getByRole('menu')).toBeInTheDocument();
    expect(rows().filter((r) => r.getAttribute('aria-checked') === 'true').map((r) => r.textContent)).toEqual(['English']);
    expect(onChange).not.toHaveBeenCalled();
    expect(setItem).not.toHaveBeenCalled();
    expect(fetched).not.toHaveBeenCalled();
  });

  it('keyboard: Enter opens on the current language, arrows reach the coming-soon ones, Escape gives focus back', async () => {
    render(<LanguageMenu available={['en']} current="en" />);
    const button = screen.getByRole('button', { name: 'Language: English' });
    button.focus();
    await userEvent.keyboard('{Enter}');
    await vi.waitFor(() => expect(screen.getByRole('menuitemradio', { name: 'English' })).toHaveFocus());
    await userEvent.keyboard('{ArrowDown}');
    expect(screen.getByRole('menuitemradio', { name: 'العربية' })).toHaveFocus();
    await userEvent.keyboard('{ArrowDown}');
    expect(screen.getByRole('menuitemradio', { name: 'Deutsch' })).toHaveFocus();
    await userEvent.keyboard('{Escape}');
    await vi.waitFor(() => expect(screen.queryByRole('menu')).toBeNull());
    expect(button).toHaveFocus();
  });

  it('an available language is chosen through onChange with its tag, and the current one is checked', async () => {
    const onChange = vi.fn();
    render(<LanguageMenu available={['en', 'fr', 'de']} current="fr" onChange={onChange} />);
    await act(async () => { fireEvent.click(screen.getByRole('button', { name: 'Language: Français' })); });
    expect(rows().filter((r) => r.getAttribute('aria-checked') === 'true').map((r) => r.textContent)).toEqual(['Français']);
    expect(screen.getByRole('menuitemradio', { name: 'Deutsch' })).not.toHaveAttribute('aria-disabled');
    expect(screen.getByRole('menuitemradio', { name: '日本語' })).toHaveAttribute('aria-disabled', 'true');
    await userEvent.click(screen.getByRole('menuitemradio', { name: 'Deutsch' }));
    expect(onChange).toHaveBeenCalledTimes(1);
    expect(onChange).toHaveBeenCalledWith('de');
  });

  it('with no available or current given, it shows the Hub’s own: the language in use checked, the built ones to choose', async () => {
    installLanguage('fr', {}, ['fr', 'de']);
    try {
      render(<LanguageMenu />);
      await act(async () => { fireEvent.click(screen.getByRole('button', { name: /Français/ })); });
      expect(rows().filter((r) => r.getAttribute('aria-checked') === 'true').map((r) => r.textContent)).toEqual(['Français']);
      expect(rows().filter((r) => r.getAttribute('aria-disabled') !== 'true').map((r) => r.textContent)).toEqual(['English', 'Deutsch', 'Français']);
    } finally {
      installLanguage('en', null, []);
    }
  });

  it('a Hub opened as a file asks before a change (it signs out there); the sign-in card (warnsSignOut false) does not', async () => {
    document.documentElement.setAttribute('data-hub-memory-only', '');
    try {
      const onChange = vi.fn();
      const { unmount } = render(<LanguageMenu available={TAGS} current="en" onChange={onChange} />);
      await open();
      await userEvent.click(screen.getByRole('menuitemradio', { name: 'Deutsch' }));
      expect(onChange).not.toHaveBeenCalled();
      const dialog = await screen.findByRole('alertdialog', { name: 'Change the language to Deutsch?' });
      expect(dialog).toHaveTextContent(strings['language.fileBody']);
      expect(strings['language.fileBody']).toMatch(/signs you out/);
      // Cancel changes nothing.
      await userEvent.keyboard('{Escape}');
      expect(onChange).not.toHaveBeenCalled();
      await open();
      await userEvent.click(screen.getByRole('menuitemradio', { name: 'Deutsch' }));
      await userEvent.click(await screen.findByRole('button', { name: strings['language.fileConfirm'] }));
      expect(onChange).toHaveBeenCalledTimes(1);
      expect(onChange).toHaveBeenCalledWith('de');
      unmount();
      render(<LanguageMenu available={TAGS} current="en" onChange={onChange} warnsSignOut={false} />);
      await open();
      await userEvent.click(screen.getByRole('menuitemradio', { name: 'Français' }));
      expect(onChange).toHaveBeenLastCalledWith('fr');
      expect(screen.queryByRole('alertdialog')).toBeNull();
    } finally {
      document.documentElement.removeAttribute('data-hub-memory-only');
    }
  });

  it('a signed-in Hub opened as a file: cancelling the question keeps the session (no reload, same address, storage untouched)', async () => {
    const href = 'file:///home/ada/hoody-hub.html?hoody=localhost:5173#/account';
    const reload = vi.fn();
    const replace = vi.fn();
    vi.spyOn(window, 'location', 'get').mockReturnValue({ ...window.location, href, reload, replace } as unknown as Location);
    document.documentElement.setAttribute('data-hub-memory-only', '');
    window.localStorage.clear();
    setItem.mockClear();
    window.localStorage.setItem('access_token', 'held');
    const before = JSON.stringify(Object.entries(window.localStorage));
    setItem.mockClear();
    const removeItem = vi.spyOn(Storage.prototype, 'removeItem');
    installLanguage('en', null, ['de']);
    try {
      render(<LanguageMenu onChange={chooseLanguage} />);
      await open();
      await userEvent.click(screen.getByRole('menuitemradio', { name: 'Deutsch' }));
      await screen.findByRole('alertdialog', { name: 'Change the language to Deutsch?' });
      await userEvent.click(screen.getByRole('button', { name: 'Cancel' }));
      expect(screen.queryByRole('alertdialog')).toBeNull();
      expect([reload.mock.calls.length, replace.mock.calls.length, window.location.href]).toEqual([0, 0, href]);
      expect([setItem.mock.calls.length, removeItem.mock.calls.length]).toEqual([0, 0]);
      expect(JSON.stringify(Object.entries(window.localStorage))).toBe(before);
      expect(window.localStorage.getItem('access_token')).toBe('held');
      // The same question answered yes is the change: the address carries it, every other part as typed.
      await open();
      await userEvent.click(screen.getByRole('menuitemradio', { name: 'Deutsch' }));
      await userEvent.click(await screen.findByRole('button', { name: strings['language.fileConfirm'] }));
      expect(replace.mock.calls).toEqual([['file:///home/ada/hoody-hub.html?hoody=localhost:5173&lang=de#/account']]);
      expect(reload).not.toHaveBeenCalled();
    } finally {
      document.documentElement.removeAttribute('data-hub-memory-only');
      installLanguage('en', null, []);
      window.localStorage.clear();
    }
  });

  it('choosing the language in use passes it on too (the caller keeps it as the person’s own choice)', async () => {
    const onChange = vi.fn();
    render(<LanguageMenu available={TAGS} current="pt-BR" onChange={onChange} />);
    await act(async () => { fireEvent.click(screen.getByRole('button', { name: 'Language: Português (Brasil)' })); });
    await userEvent.click(screen.getByRole('menuitemradio', { name: 'Português (Brasil)' }));
    expect(onChange).toHaveBeenCalledTimes(1);
    expect(onChange).toHaveBeenCalledWith('pt-BR');
    expect(setItem).not.toHaveBeenCalled();
  });

  it('every language available: no coming-soon note', async () => {
    render(<LanguageMenu available={TAGS} current="en" />);
    await open();
    expect(screen.queryByText(strings['language.note'])).toBeNull();
    expect(rows().every((r) => !r.hasAttribute('aria-disabled'))).toBe(true);
  });
});
