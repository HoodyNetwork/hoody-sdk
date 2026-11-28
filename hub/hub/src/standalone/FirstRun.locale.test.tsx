// The first-run root gives React Aria the Hub's own locale (FirstRunRoot), as the Hub's root does: a menu's "start"
// and "end" follow the page's language, never the browser's. Both ways round: an English browser on a page in Arabic,
// and an Arabic browser on a page in English.
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { useLocale } from 'react-aria-components';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { installLanguage } from '@kit/lang';
import type * as Kit from '@kit';
import type * as Origin from '@core/origin';

const m = vi.hoisted(() => ({ seen: [] as string[] }));
vi.mock('@core/origin', async (orig) => ({
  ...(await orig<typeof Origin>()),
  checkApiOrigin: (v: string) => v,
  readHubConfig: () => Promise.resolve({ ok: true, realmApiDomain: 'api.cloud.test', proxyDomain: 'computers.cloud.test', fileMin: null }),
  setStandaloneApi: () => 'set',
}));
// The language button as a probe too: what React Aria holds where the picker is drawn.
vi.mock('./ThemeSwitch', () => ({
  ThemeSwitch: () => {
    const { locale, direction } = useLocale();
    m.seen.push(`${locale} ${direction}`);
    return null;
  },
}));
vi.mock('@kit', async (orig) => ({ ...(await orig<typeof Kit>()), chooseLanguage: vi.fn() }));

const { FirstRun, FirstRunRoot } = await import('./FirstRun');

const START = { kind: 'first-run', step: 'sign-in', choice: { origin: 'https://example.test', asked: 'default' } } as const;
const browser = (language: string) => {
  Object.defineProperty(window.navigator, 'language', { configurable: true, value: language });
  Object.defineProperty(window.navigator, 'languages', { configurable: true, value: [language] });
  window.dispatchEvent(new Event('languagechange'));
};

beforeEach(() => {
  m.seen = [];
  (globalThis as { isSecureContext?: boolean }).isSecureContext = true;
});
afterEach(() => {
  cleanup();
  installLanguage('en', null, ['en', 'ar']);
  browser('en-US');
});

describe('the first-run root takes its direction from the Hub\'s language, not the browser\'s', () => {
  for (const [page, lang, dir, name] of [['ar', 'en-US', 'rtl', /العربية$/], ['en', 'ar-SA', 'ltr', /English$/]] as const) {
    it(`a page in ${page} in a browser set to ${lang}: the picker opens ${dir}`, async () => {
      browser(lang);
      installLanguage(page, page === 'en' ? null : {}, ['en', 'ar']);
      render(<FirstRunRoot start={START} />);
      await waitFor(() => { expect(document.querySelector('form')).not.toBeNull(); });
      expect(m.seen.at(-1)).toMatch(new RegExp(`^${page}\\b.* ${dir}$`));
      // The picker itself: opened, its menu is laid out in the page's direction.
      await act(async () => { fireEvent.click(screen.getByRole('button', { name })); });
      const menu = screen.getByRole('menu');
      expect(menu.closest('[dir]')?.getAttribute('dir') ?? dir).toBe(dir);
      expect(screen.getAllByRole('menuitemradio').length).toBeGreaterThan(1);
    });
  }

  it('without the root\'s provider React Aria would follow the browser (what the root is for)', async () => {
    browser('en-US');
    installLanguage('ar', {}, ['en', 'ar']);
    render(<FirstRun start={START} />);
    await waitFor(() => { expect(document.querySelector('form')).not.toBeNull(); });
    expect(m.seen.at(-1)).toBe('en-US ltr');
  });
});
