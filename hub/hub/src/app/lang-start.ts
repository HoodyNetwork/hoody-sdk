// The two halves every way of starting the Hub's language shares: where the choice is read from, and what a settled
// choice sets. app/lang-boot.ts (the served Hub: one chunk per language) and standalone/language.ts (the one-file Hub:
// the languages are data blocks in the page) each load the translation their own way between the two.
import { HUB_LANGUAGE_KEY, HUB_LANGUAGE_LINK_KEY, hubDir, hubLanguage, installLanguage, type LanguageSources, type LanguageTables } from '@kit/lang';
import { installIsolateCopy } from '@kit/bidiCopy';

/** The menu's stored choice, the address's `?lang=` (public/auth/fouc.js stores a link's value and takes it out of
 *  the address before this runs; a page opened as a file keeps its choice there), the language an earlier link
 *  asked for, and the browser's languages. */
export function languageSources(): LanguageSources {
  const kept = (key: string): string | null => {
    try {
      return window.localStorage.getItem(key);
    } catch {
      return null;
    }
  };
  const link = new URLSearchParams(window.location.search).get('lang');
  const nav = window.navigator;
  return { stored: kept(HUB_LANGUAGE_KEY), link, storedLink: kept(HUB_LANGUAGE_LINK_KEY), browser: nav?.languages?.length ? nav.languages : nav?.language ? [nav.language] : [] };
}

/** Puts the language in use (English when its tables did not arrive) and says so on <html>. */
export function startLanguage(wanted: string, tables: LanguageTables | null, built: readonly string[]): void {
  installLanguage(wanted, tables, built);
  if (typeof document === 'undefined') return;
  document.documentElement.lang = hubLanguage();
  document.documentElement.dir = hubDir();
  // The RTL page isolates Latin runs with invisible marks (kit/strings.ts isolateLatin); a copy never carries them.
  if (hubDir() === 'rtl') installIsolateCopy(document);
}
