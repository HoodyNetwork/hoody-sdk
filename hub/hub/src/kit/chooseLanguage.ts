// The one way the Hub's language changes (the language menu's callers pass it as onChange). Apart from lang.ts, which
// the pure entries reach: this module touches the browser. The terminal has its own (chooseLanguage.term.ts).
import { HUB_LANGUAGE_KEY, hubLanguage, hubLanguagesBuilt, languagePartly } from './lang';

/** True where a change of language reloads the page (the web Hub). The terminal Hub has no page to reload. */
export function languageChangeReloads(): boolean {
  return true;
}

/** True on a page that keeps its storage in memory (a Hub opened as a file): a reload there forgets a stored choice
 *  and signs out. */
export function languageChangeSignsOut(): boolean {
  return typeof document !== 'undefined' && document.documentElement.hasAttribute('data-hub-memory-only');
}

/** A field of a query whose key reads "lang" once decoded, as the page's first script reads it (public/auth/fouc.js
 *  matches the same way, so `%6cang=fr` is the language for the reader and for both editors). */
function isLanguageField(part: string): boolean {
  let key = part.split('=')[0] ?? '';
  try {
    key = decodeURIComponent(key.replace(/\+/g, ' '));
  } catch {
    // Not decodable: the key as written.
  }
  return key === 'lang';
}

/**
 * An address with `lang=<tag>` as its one language choice, in the place of the first one it had (else last). The
 * query is edited as text: every other field (an empty one too), their order and the fragment keep their exact
 * characters (the one-file Hub reads `?hoody=localhost:5173` undecoded, and URLSearchParams would write the colon
 * as %3A).
 */
export function addressWithLanguage(href: string, tag: string): string {
  const hashAt = href.indexOf('#');
  const hash = hashAt < 0 ? '' : href.slice(hashAt);
  const rest = hashAt < 0 ? href : href.slice(0, hashAt);
  const queryAt = rest.indexOf('?');
  const base = queryAt < 0 ? rest : rest.slice(0, queryAt);
  const pair = `lang=${encodeURIComponent(tag)}`;
  const query = queryAt < 0 ? '' : rest.slice(queryAt + 1);
  if (query === '') return `${base}?${pair}${hash}`;
  const fields = query.split('&');
  const first = fields.findIndex(isLanguageField);
  const next = first < 0 ? [...fields, pair] : fields.flatMap((part, i) => (i === first ? [pair] : isLanguageField(part) ? [] : [part]));
  return `${base}?${next.join('&')}${hash}`;
}

/**
 * Keep the choice on this device and, when it is not the language shown, reload: the page is drawn in one language
 * from its first module on, so a change takes a fresh load. A choice equal to what is shown is still stored, so it
 * stands as the person's own (English chosen after a translation failed to load stops the next load from trying it
 * again; a language that came from the browser stays when the browser's changes). Where a part of the language shown did
 * not arrive, choosing it again reloads, which asks for all of it once more. A language this build does not
 * hold does nothing, and refused storage changes nothing (the reload would only draw the same language again).
 */
export function chooseLanguage(tag: string): void {
  if (!hubLanguagesBuilt().includes(tag)) return;
  try {
    if (window.localStorage.getItem(HUB_LANGUAGE_KEY) !== tag) window.localStorage.setItem(HUB_LANGUAGE_KEY, tag);
  } catch {
    return;
  }
  if (tag === hubLanguage() && !languagePartly()) {
    // Nothing to draw again. A page opened as a file reads its language from the address on its next load, so the
    // choice is written there now, in place, with no load of the page (and so no sign-out).
    if (languageChangeSignsOut()) {
      const to = addressWithLanguage(window.location.href, tag);
      try {
        if (to !== window.location.href) window.history.replaceState(window.history.state, '', to);
      } catch {
        // The address stays as it is.
      }
    }
    return;
  }
  // A page opened as a file keeps its storage in memory, which a reload empties: there the choice rides in the address
  // (`?lang=`, read like the sign-in pages' language), and the reload signs out as any reload of such a page does.
  if (languageChangeSignsOut()) {
    window.location.replace(addressWithLanguage(window.location.href, tag));
    return;
  }
  window.location.reload();
}
