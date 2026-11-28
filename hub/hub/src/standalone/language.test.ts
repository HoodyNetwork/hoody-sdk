// The one-file Hub's languages: the page carries the keys once and one data block per language; only the keys and the
// chosen language are decoded, the others are never read, all of them leave the page, and a block that does not decode
// gives English and says nothing.
import { gzipSync } from 'node:zlib';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { HUB_LANGUAGE_KEY, hubLanguage, hubLanguagesBuilt, hubLocale, installLanguage, localized } from '@kit/lang';
import { languageBlocks } from '../../scripts/build-single-assemble';
import { LANGUAGE_BLOCK, LANGUAGE_KEYS_BLOCK, bootPageLanguage, decodeBlock, joinLanguage } from './language';

const EN = { hello: 'Hello', bye: 'Goodbye' };
const FILE = 'x/strings.en.json';
const tables = (hello: string) => JSON.stringify({ [FILE]: { hello } });
const html = document.documentElement;
const gzip = (text: string) => gzipSync(text);

const ANY_BLOCK = `${LANGUAGE_BLOCK}, ${LANGUAGE_KEYS_BLOCK}`;

/** A page with these languages' blocks, built by the build's own writer. `reads` counts each language block's text
 *  reads, `keys.reads` the keys block's. */
function page(langs: Record<string, string>, encoding: 'gzip' | 'json' = 'gzip'): { doc: Document; reads: Record<string, number>; keys: { reads: number } } {
  const doc = document.implementation.createHTMLDocument('hub');
  const made = languageBlocks(Object.entries(langs), encoding, gzip);
  expect(made.problems).toEqual([]);
  doc.body.innerHTML = `<div id="root"></div>${made.html}`;
  const reads: Record<string, number> = {};
  for (const el of Array.from(doc.querySelectorAll(LANGUAGE_BLOCK))) {
    const tag = el.getAttribute('data-hub-language') ?? '';
    const text = el.textContent;
    reads[tag] = 0;
    Object.defineProperty(el, 'textContent', { configurable: true, get: () => { reads[tag] = (reads[tag] ?? 0) + 1; return text; } });
    Object.defineProperty(el, 'innerHTML', { configurable: true, get: () => { reads[tag] = (reads[tag] ?? 0) + 1; return text; } });
  }
  const keys = { reads: 0 };
  const keysEl = doc.querySelector(LANGUAGE_KEYS_BLOCK);
  if (keysEl) {
    const text = keysEl.textContent;
    Object.defineProperty(keysEl, 'textContent', { configurable: true, get: () => { keys.reads++; return text; } });
  }
  return { doc, reads, keys };
}
const browser = (languages: string[]) => vi.spyOn(window.navigator, 'languages', 'get').mockReturnValue(languages);
const address = (search: string) => vi.spyOn(window, 'location', 'get').mockReturnValue({ ...window.location, search } as Location);

let noise: Array<ReturnType<typeof vi.spyOn>>;
beforeEach(() => {
  window.localStorage.clear();
  browser(['en-US']);
  noise = [vi.spyOn(console, 'error'), vi.spyOn(console, 'warn')];
});
afterEach(() => {
  const quiet = noise.every((n) => n.mock.calls.length === 0);
  vi.restoreAllMocks();
  installLanguage('en', null, []);
  window.localStorage.clear();
  html.lang = 'en';
  html.dir = 'ltr';
  expect(quiet, 'nothing is logged about a language').toBe(true);
});

describe.each(['gzip', 'json'] as const)('one-file languages (%s blocks)', (encoding) => {
  it('the chosen language is decoded; the others are not read; every block leaves the page', async () => {
    window.localStorage.setItem(HUB_LANGUAGE_KEY, 'fr');
    const { doc, reads, keys } = page({ ar: tables('مرحبا'), fr: tables('Bonjour'), ja: tables('こんにちは') }, encoding);
    expect(doc.querySelectorAll(ANY_BLOCK)).toHaveLength(4);
    await bootPageLanguage(doc);
    expect(keys.reads).toBe(1);
    expect(hubLanguage()).toBe('fr');
    expect(localized(FILE, EN)).toEqual({ hello: 'Bonjour', bye: 'Goodbye' });
    expect(reads).toEqual({ ar: 0, fr: 1, ja: 0 });
    expect(doc.querySelectorAll(ANY_BLOCK)).toHaveLength(0);
    expect(doc.getElementById('root')).not.toBeNull();
    expect(hubLanguagesBuilt()).toEqual(['en', 'ar', 'fr', 'ja']);
    expect([html.lang, html.dir]).toEqual(['fr', 'ltr']);
  });

  it('English reads no block at all', async () => {
    const { doc, reads, keys } = page({ ar: tables('مرحبا'), fr: tables('Bonjour') }, encoding);
    await bootPageLanguage(doc);
    expect(keys.reads).toBe(0);
    expect(hubLanguage()).toBe('en');
    expect(localized(FILE, EN)).toBe(EN);
    expect(reads).toEqual({ ar: 0, fr: 0 });
    expect(doc.querySelectorAll(ANY_BLOCK)).toHaveLength(0);
    expect(hubLanguagesBuilt()).toEqual(['en', 'ar', 'fr']);
  });

  it('the same order as the served Hub: stored, then ?lang=, then English (the browser is not asked)', async () => {
    const langs = { ar: tables('a'), de: tables('d'), 'pt-BR': tables('p'), 'zh-Hans': tables('z') };
    address('?hoody=dev&lang=ar');
    browser(['de-DE']);
    window.localStorage.setItem(HUB_LANGUAGE_KEY, 'zh-Hans');
    await bootPageLanguage(page(langs, encoding).doc);
    expect(hubLanguage()).toBe('zh-Hans');
    window.localStorage.clear();
    await bootPageLanguage(page(langs, encoding).doc);
    expect([hubLanguage(), html.dir, hubLocale()]).toEqual(['ar', 'rtl', 'ar-u-nu-latn']);
    address('?lang=pt-BR');
    await bootPageLanguage(page(langs, encoding).doc);
    expect(hubLanguage()).toBe('pt-BR');
    address('');
    await bootPageLanguage(page(langs, encoding).doc);
    expect(hubLanguage()).toBe('en');
  });
});

describe('a block that cannot be used gives English, silently', () => {
  const keysOf = (el: Element) => el.ownerDocument.querySelector(LANGUAGE_KEYS_BLOCK) as Element;
  const broken: Array<[string, (el: Element) => void]> = [
    ['no keys block', (el) => { keysOf(el).remove(); }],
    ['a keys block cut short', (el) => { keysOf(el).textContent = (keysOf(el).textContent ?? '').slice(0, 20); }],
    ['keys that are not a set of lists', (el) => { keysOf(el).removeAttribute('data-hub-encoding'); keysOf(el).textContent = '{"x/strings.en.json":"hello"}'; }],
    ['one key more than the language has values', (el) => { keysOf(el).removeAttribute('data-hub-encoding'); keysOf(el).textContent = '{"x/strings.en.json":["hello","bye"]}'; }],
    ['one file more than the language has', (el) => { keysOf(el).removeAttribute('data-hub-encoding'); keysOf(el).textContent = '{"x/strings.en.json":["hello"],"y/strings.en.json":["a"]}'; }],
    ['a value that is not a text', (el) => { el.removeAttribute('data-hub-encoding'); el.textContent = '[[5]]'; }],
    ['a language with no table at all', (el) => { el.removeAttribute('data-hub-encoding'); el.textContent = '[null]'; }],
    ['tables with no text in them', (el) => { el.removeAttribute('data-hub-encoding'); el.textContent = '[[null]]'; }],
    ['cut short', (el) => { el.textContent = (el.textContent ?? '').slice(0, 20); }],
    ['empty', (el) => { el.textContent = ''; }],
    ['not base64', (el) => { el.textContent = '{"x":{"hello":"Bonjour"}}'; }],
    ['base64 of something that is not gzip', (el) => { el.textContent = btoa('hello hello hello'); }],
    ['an encoding this file does not know', (el) => { el.setAttribute('data-hub-encoding', 'br'); }],
    ['JSON that is not a table set', (el) => { el.removeAttribute('data-hub-encoding'); el.textContent = '[1,2]'; }],
    ['plain JSON cut short', (el) => { el.removeAttribute('data-hub-encoding'); el.textContent = '{"x":{"hello":"Bonj'; }],
  ];
  it.each(broken)('%s', async (_name, breakIt) => {
    window.localStorage.setItem(HUB_LANGUAGE_KEY, 'fr');
    const doc = document.implementation.createHTMLDocument('hub');
    doc.body.innerHTML = languageBlocks([['fr', tables('Bonjour')], ['de', tables('Hallo')]], 'gzip', gzip).html;
    breakIt(doc.querySelector('[data-hub-language="fr"]') as Element);
    await expect(bootPageLanguage(doc)).resolves.toBeUndefined();
    expect(hubLanguage()).toBe('en');
    expect(localized(FILE, EN)).toBe(EN);
    expect([html.lang, html.dir]).toEqual(['en', 'ltr']);
    // The language can still be chosen, and the choice is kept for the next load.
    expect(hubLanguagesBuilt()).toEqual(['en', 'de', 'fr']);
    expect(window.localStorage.getItem(HUB_LANGUAGE_KEY)).toBe('fr');
    expect(doc.querySelectorAll(ANY_BLOCK)).toHaveLength(0);
  });

  it('a page with no blocks (an English-only file) is English with nothing to choose', async () => {
    window.localStorage.setItem(HUB_LANGUAGE_KEY, 'fr');
    await bootPageLanguage(document.implementation.createHTMLDocument('hub'));
    expect(hubLanguage()).toBe('en');
    expect(hubLanguagesBuilt()).toEqual(['en']);
  });

  it('storage that throws is no choice', async () => {
    vi.spyOn(window, 'localStorage', 'get').mockImplementation(() => { throw new Error('refused'); });
    browser(['fr-FR']);
    await bootPageLanguage(page({ fr: tables('Bonjour') }).doc);
    expect(hubLanguage()).toBe('en');
    address('?lang=fr');
    await bootPageLanguage(page({ fr: tables('Bonjour') }).doc);
    expect(hubLanguage()).toBe('fr');
    address('');
  });
});

describe('decodeBlock and joinLanguage', () => {
  const read = async (markup: string, tag: string) => {
    const doc = document.implementation.createHTMLDocument('hub');
    doc.body.innerHTML = markup;
    const [keys, values] = [doc.querySelector(LANGUAGE_KEYS_BLOCK), doc.querySelector(`[data-hub-language="${tag}"]`)] as [Element, Element];
    return joinLanguage(await decodeBlock(keys.textContent ?? '', keys.getAttribute('data-hub-encoding')), await decodeBlock(values.textContent ?? '', values.getAttribute('data-hub-encoding')));
  };

  it('gzip + base64 and plain JSON give the same tables, text outside ASCII included', async () => {
    const json = JSON.stringify({ [FILE]: { hello: 'こんにちは </script> <!-- العربية' } });
    expect(await read(languageBlocks([['ja', json]], 'gzip', gzip).html, 'ja')).toEqual(JSON.parse(json));
    const plain = languageBlocks([['ja', json]], 'json', gzip).html;
    expect(plain.match(/<\/script>/g)).toHaveLength(2);
    expect(await read(plain, 'ja')).toEqual(JSON.parse(json));
  });

  it('keys are written once: each language reads back exactly its own tables, whatever the others hold', async () => {
    const ar = { [FILE]: { files_zero: 'ص', files_one: 'و', files_other: '{{count}} م', hello: 'مرحبا' }, 'y/strings.en.json': { a: 'أ' } };
    const fr = { [FILE]: { hello: 'Bonjour', files_one: '{{count}} fichier', files_other: '{{count}} fichiers', 404: 'Introuvable' } };
    const ja = { 'z/strings.en.json': { only: 'のみ' } };
    for (const encoding of ['gzip', 'json'] as const) {
      const made = languageBlocks([['ar', JSON.stringify(ar)], ['fr', JSON.stringify(fr)], ['ja', JSON.stringify(ja)], ['ko', '{}']], encoding, gzip);
      expect(made.problems).toEqual([]);
      expect(made.html.match(/data-hub-language-keys/g)).toHaveLength(1);
      // Each key's name is in the page once, however many languages translate it.
      if (encoding === 'json') expect(made.html.match(/"files_one"/g)).toHaveLength(1);
      expect(await read(made.html, 'ar')).toEqual(ar);
      expect(await read(made.html, 'fr')).toEqual(fr);
      expect(await read(made.html, 'ja')).toEqual(ja);
      expect(await read(made.html, 'ko')).toEqual({});
    }
  });

  it('joinLanguage refuses what does not fit', () => {
    expect(joinLanguage({ a: ['k'] }, [['v']])).toEqual({ a: { k: 'v' } });
    expect(joinLanguage({ a: ['k'], b: ['x'] }, [[null], null])).toEqual({ a: {} });
    for (const [keys, values] of [[{ a: ['k'] }, [['v', 'w']]], [{ a: ['k'] }, []], [{ a: ['k'] }, [[1]]], [{ a: [1] }, [['v']]], [['a'], [['v']]], [{ a: ['k'] }, { 0: ['v'] }], [null, []]] as const)
      expect(() => joinLanguage(keys, values), JSON.stringify([keys, values])).toThrow();
  });
});
