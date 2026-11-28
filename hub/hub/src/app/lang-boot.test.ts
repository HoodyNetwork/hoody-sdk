// The language boot: the choice is settled and its translation is loaded before any strings table is read, the page's
// <html> says the language and its direction, and a translation that does not arrive leaves the page in English.
import fs from 'node:fs';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { HUB_LANGUAGE_KEY } from '@kit/lang';
import type * as LangModule from '@kit/lang';

type Lang = typeof LangModule;
type Loaders = Record<string, () => Promise<{ default: Record<string, Record<string, string>> }>>;

const html = document.documentElement;
const browser = (languages: string[]) => vi.spyOn(window.navigator, 'languages', 'get').mockReturnValue(languages);
const address = (search: string) => vi.spyOn(window, 'location', 'get').mockReturnValue({ ...window.location, search } as Location);

/** A fresh page load: new module instances, then the boot module. `loaders` stands in for the build's translations; none = the real ones. */
async function boot(loaders?: Loaders): Promise<Lang> {
  vi.resetModules();
  if (loaders) vi.doMock('virtual:hub-languages', () => ({ default: loaders }));
  else vi.doUnmock('virtual:hub-languages');
  await import('./lang-boot');
  return import('@kit/lang');
}

let noise: Array<ReturnType<typeof vi.spyOn>>;
beforeEach(() => {
  window.localStorage.clear();
  html.removeAttribute('lang');
  html.removeAttribute('dir');
  noise = [vi.spyOn(console, 'error'), vi.spyOn(console, 'warn')];
});
afterEach(() => {
  vi.restoreAllMocks();
  vi.doUnmock('virtual:hub-languages');
  vi.resetModules();
  window.localStorage.clear();
});
const quiet = () => noise.every((n) => n.mock.calls.length === 0);

describe('language boot', () => {
  it('nothing stored, an English browser: English, no translation asked for', async () => {
    browser(['en-US', 'fr']);
    const fr = vi.fn();
    const lang = await boot({ fr });
    expect(lang.hubLanguage()).toBe('en');
    expect(fr).not.toHaveBeenCalled();
    expect([html.lang, html.dir]).toEqual(['en', 'ltr']);
    expect(lang.hubLanguagesBuilt()).toEqual(['en', 'fr']);
  });

  it('the stored choice is used, over the address and the browser', async () => {
    window.localStorage.setItem(HUB_LANGUAGE_KEY, 'ja');
    address('?lang=fr');
    browser(['de-DE']);
    const lang = await boot({ fr: vi.fn(), de: vi.fn(), ja: async () => ({ default: { 'kit/strings.en.json': { 'action.cancel': 'キャンセル' } } }) });
    expect(lang.hubLanguage()).toBe('ja');
    expect([html.lang, html.dir]).toEqual(['ja', 'ltr']);
  });

  it('no choice: the sign-in pages’ language from the address (their code br is pt-BR)', async () => {
    address('?hub=v3&lang=br');
    browser(['de-DE']);
    const lang = await boot({ de: vi.fn(), 'pt-BR': async () => ({ default: {} }) });
    expect(lang.hubLanguage()).toBe('pt-BR');
    expect(html.lang).toBe('pt-BR');
  });

  it('no choice, no address language: English, whatever the browser asks for; no translation asked for', async () => {
    browser(['fr-FR', 'tr', 'fr']);
    const [fr, tr] = [vi.fn(), vi.fn()];
    const lang = await boot({ fr, tr });
    expect(lang.hubLanguage()).toBe('en');
    expect([fr.mock.calls.length, tr.mock.calls.length]).toEqual([0, 0]);
    expect([html.lang, html.dir]).toEqual(['en', 'ltr']);
  });

  it('Arabic sets dir="rtl"', async () => {
    window.localStorage.setItem(HUB_LANGUAGE_KEY, 'ar');
    const lang = await boot({ ar: async () => ({ default: {} }) });
    expect([html.lang, html.dir]).toEqual(['ar', 'rtl']);
    expect(lang.hubLocale()).toBe('ar-u-nu-latn');
  });

  it('a language this build does not hold is not asked for: English', async () => {
    window.localStorage.setItem(HUB_LANGUAGE_KEY, 'fr');
    browser(['fr-FR']);
    const lang = await boot({});
    expect(lang.hubLanguage()).toBe('en');
    expect(lang.hubLanguagesBuilt()).toEqual(['en']);
    expect(html.lang).toBe('en');
  });

  it('a translation that fails to load: English, the choice kept for the next load, nothing said', async () => {
    window.localStorage.setItem(HUB_LANGUAGE_KEY, 'fr');
    html.lang = 'fr';
    const lang = await boot({ fr: () => Promise.reject(new TypeError('Failed to fetch dynamically imported module')) });
    expect(lang.hubLanguage()).toBe('en');
    expect([html.lang, html.dir]).toEqual(['en', 'ltr']);
    expect(window.localStorage.getItem(HUB_LANGUAGE_KEY)).toBe('fr');
    // The language can still be chosen (the next load tries again).
    expect(lang.hubLanguagesBuilt()).toEqual(['en', 'fr']);
    expect(quiet()).toBe(true);
  });

  it('a translation that never arrives: the page draws in English after the wait', async () => {
    window.localStorage.setItem(HUB_LANGUAGE_KEY, 'de');
    // The wait is the only long timer the boot sets: it is run at once here, and its length checked.
    const real = globalThis.setTimeout;
    const waits: number[] = [];
    vi.spyOn(globalThis, 'setTimeout').mockImplementation(((fn: () => void, ms?: number, ...rest: unknown[]) => {
      if ((ms ?? 0) < 1000) return real(fn, ms, ...rest);
      waits.push(ms ?? 0);
      return real(fn, 0);
    }) as typeof setTimeout);
    const lang = await boot({ de: () => new Promise(() => undefined) });
    expect(waits).toEqual([8000]);
    expect(lang.hubLanguage()).toBe('en');
    expect([html.lang, html.dir]).toEqual(['en', 'ltr']);
    expect(quiet()).toBe(true);
  });

  it('end to end with the real translations: a strings file imported after the boot is in the chosen language, key by key', async () => {
    window.localStorage.setItem(HUB_LANGUAGE_KEY, 'fr');
    const lang = await boot();
    expect(lang.hubLanguage()).toBe('fr');
    expect(lang.hubLanguagesBuilt()).toEqual(lang.HUB_LANGUAGES.map((l) => l.tag));
    const { default: fr } = await import('@kit/pickers/LanguageMenu.strings.en.json');
    expect(fr['language.title']).toBe('Langue');
    // The same import in English, for the fallback: a fresh load with no choice.
    window.localStorage.clear();
    browser(['en']);
    await boot();
    const { default: en } = await import('@kit/pickers/LanguageMenu.strings.en.json');
    expect(en['language.title']).toBe('Language');
  });
});

// The boot is automatic: nothing calls it. A module that reads a strings table (here the Account page's table, and a
// module built from one) is all a page imports, and that import alone must settle the language first. This fails when
// the strings modules stop waiting on app/lang-boot.ts (vite.config.mts hubLanguages), whatever else still passes.
describe('automatic: importing a strings table is enough', () => {
  it('a stored French choice: the table a module imports is already French, and <html> says so; this file never imports the boot', async () => {
    vi.resetModules();
    vi.doUnmock('virtual:hub-languages');
    window.localStorage.setItem(HUB_LANGUAGE_KEY, 'fr');
    const [{ default: table }, { default: fr }, en] = await Promise.all([
      import('../pages/account/strings.en.json'),
      import('../pages/account/strings.fr.json'),
      // The file as it is on disk, not through the language plugin.
      Promise.resolve(JSON.parse(fs.readFileSync(path.resolve(__dirname, '../pages/account/strings.en.json'), 'utf8')) as Record<string, string>),
    ]);
    expect(fr.title).not.toBe(en.title);
    expect((table as Record<string, string>).title).toBe(fr.title);
    expect([html.lang, html.dir]).toEqual(['fr', 'ltr']);
    // A value a module computes once, when it is first read (the Account page's manifest names its title's table).
    const { default: page } = await import('../pages/account/page');
    expect((page.strings as Record<string, string>)[page.title as string]).toBe(fr.title);
    const lang = await import('@kit/lang');
    expect(lang.hubLanguage()).toBe('fr');
  });
});
