// A link's ?lang=: public/auth/fouc.js (the first script of the Hub page, of the one-file Hub and of every sign-in
// page) stores it and takes it out of the address; the Hub then reads what was stored (kit/lang.ts resolveLanguage).
// This file runs the real script against a stand-in page and checks the two agree, case by case.
import foucSource from '../../../public/auth/fouc.js?raw';
import { describe, expect, it } from 'vitest';
import { FOLLOW_BROWSER_LANGUAGE, HUB_LANGUAGES, HUB_LANGUAGE_KEY, HUB_LANGUAGE_LINK_KEY, linkLanguage, resolveLanguage } from '@kit/lang';

interface Start {
  /** The address, e.g. 'https://x.test/auth/home?lang=fr#/account'. */
  href: string;
  store?: Record<string, string>;
  browser?: string[];
  /** Run with the browser step on (it is off: `followBrowser` in fouc.js, FOLLOW_BROWSER_LANGUAGE in the Hub). */
  follow?: boolean;
  /** Storage that refuses every write. */
  readOnly?: boolean;
}
interface Ran {
  /** The address after the script (replaceState applied). */
  href: string;
  replaced: number;
  store: Record<string, string>;
  /** The sign-in pages' code, and what <html> was given. */
  code: string;
  lang: string;
  dir: string | undefined;
}

/** Runs fouc.js once, as a page load at `href`. */
function run({ href, store = {}, browser = ['en-US'], readOnly = false, follow = false }: Start): Ran {
  let url = new URL(href);
  const kept = { ...store };
  let replaced = 0;
  const location = { get href() { return url.href; }, get search() { return url.search; }, get pathname() { return url.pathname; }, get hash() { return url.hash; }, get protocol() { return url.protocol; } };
  const history = {
    state: null,
    replaceState(_s: unknown, _t: string, to: string) {
      replaced++;
      url = new URL(to, url.href);
    },
  };
  const localStorage = {
    getItem: (k: string) => (Object.hasOwn(kept, k) ? kept[k] : null),
    setItem: (k: string, v: string) => {
      if (readOnly) throw new Error('refused');
      kept[k] = String(v);
    },
    removeItem: (k: string) => { delete kept[k]; },
  };
  const el: { lang: string; dir?: string; dataset: Record<string, string>; style: { setProperty(): void }; setAttribute(): void } = { lang: 'en', dataset: {}, style: { setProperty() {} }, setAttribute() {} };
  const win: { _hoodyInitialLang?: string } = {};
  new Function('location', 'history', 'localStorage', 'navigator', 'document', 'window', 'matchMedia', follow ? FOLLOWING : (foucSource as string))(location, history, localStorage, { languages: browser }, { documentElement: el }, win, () => ({ matches: true }));
  return { href: url.href, replaced, store: kept, code: win._hoodyInitialLang ?? '', lang: el.lang, dir: el.dir };
}

const SWITCH = 'var followBrowser = false;';
/** fouc.js with its browser step on. */
const FOLLOWING = (foucSource as string).replace(SWITCH, 'var followBrowser = true;');
const ALL = HUB_LANGUAGES.map((l) => l.tag);
const SIGN_IN: Record<string, string> = { 'pt-BR': 'br', 'zh-Hans': 'zh' };
/** What the Hub resolves on the page the script left. */
const hub = (r: Ran, browser: string[] = ['en-US'], follow?: boolean) =>
  resolveLanguage({ stored: r.store[HUB_LANGUAGE_KEY], link: new URL(r.href).searchParams.get('lang'), storedLink: r.store[HUB_LANGUAGE_LINK_KEY], browser }, ALL, follow);

describe('a link sets the language and leaves the address', () => {
  it('the value is stored as the link\'s, the pair goes, and every other part stays as typed', () => {
    const r = run({ href: 'https://x.test/auth/home?source=website&lang=fr&hoody=localhost:5173&a=%20b&%68oody=dev#/account?tab=keys' });
    expect(r.href).toBe('https://x.test/auth/home?source=website&hoody=localhost:5173&a=%20b&%68oody=dev#/account?tab=keys');
    expect(r.replaced).toBe(1);
    expect(r.store).toEqual({ [HUB_LANGUAGE_LINK_KEY]: 'fr' });
    expect([r.code, r.lang, hub(r)]).toEqual(['fr', 'fr', 'fr']);
    // Alone in the query: no "?" is left behind.
    expect(run({ href: 'https://x.test/auth/login?lang=de' }).href).toBe('https://x.test/auth/login');
    // Written twice: the first is read, both go.
    const twice = run({ href: 'https://x.test/auth/login?lang=de&x=1&lang=fr' });
    expect([twice.href, twice.store[HUB_LANGUAGE_LINK_KEY]]).toEqual(['https://x.test/auth/login?x=1', 'de']);
  });

  it('only the language fields are cut: empty fields, order, encoded values and a bare "#" stay; an encoded key is the language too', () => {
    const r = run({ href: 'https://x.test/auth/login?source=website&&state=demo%2f&%6cang=fr&code=demo%2B&#' });
    expect(r.href).toBe('https://x.test/auth/login?source=website&&state=demo%2f&code=demo%2B&#');
    expect([r.store['hub.v3.lang_link'], r.code, r.replaced]).toEqual(['fr', 'fr', 1]);
    expect(run({ href: 'https://x.test/auth/login?a=1&&lang=es&&b=2' }).href).toBe('https://x.test/auth/login?a=1&&&b=2');
    expect(run({ href: 'https://x.test/auth/login?lang=es&#/x' }).href).toBe('https://x.test/auth/login?#/x');
    // Written three ways: the first that reads "lang" is taken, all three go.
    const many = run({ href: 'https://x.test/auth/login?l%61ng=de&x=1&lang=fr&%6Cang=es&la+ng=it' });
    expect([many.href, many.store['hub.v3.lang_link']]).toEqual(['https://x.test/auth/login?x=1&la+ng=it', 'de']);
  });

  it.each(HUB_LANGUAGES.map((l) => l.tag))('%s: any case, _ for -, and the Hub agrees with the sign-in pages', (tag) => {
    for (const v of [tag, tag.toUpperCase(), tag.replace('-', '_')]) {
      const r = run({ href: `https://x.test/auth/signup?lang=${v}`, browser: ['nl'] });
      expect(r.store[HUB_LANGUAGE_LINK_KEY], v).toBe(tag);
      expect(r.href).toBe('https://x.test/auth/signup');
      expect(r.code).toBe(SIGN_IN[tag] ?? tag);
      expect(hub(r, ['nl'])).toBe(tag);
      expect(r.dir).toBe(tag === 'ar' ? 'rtl' : undefined);
    }
  });

  it('the sign-in codes br and zh name the Hub\'s pt-BR and zh-Hans', () => {
    expect(run({ href: 'https://x.test/auth/login?lang=br' })).toMatchObject({ code: 'br', lang: 'pt-BR', store: { [HUB_LANGUAGE_LINK_KEY]: 'pt-BR' }, href: 'https://x.test/auth/login' });
    expect(run({ href: 'https://x.test/auth/login?lang=zh' })).toMatchObject({ code: 'zh', store: { [HUB_LANGUAGE_LINK_KEY]: 'zh-Hans' }, href: 'https://x.test/auth/login' });
  });

  it('a choice made in the menu beats a later link; the link is still kept and stripped', () => {
    const r = run({ href: 'https://x.test/auth/home?lang=de', store: { [HUB_LANGUAGE_KEY]: 'ko' } });
    expect([r.code, hub(r), r.href]).toEqual(['ko', 'ko', 'https://x.test/auth/home']);
    expect(r.store).toEqual({ [HUB_LANGUAGE_KEY]: 'ko', [HUB_LANGUAGE_LINK_KEY]: 'de' });
  });

  it('a link beats an earlier link, and an earlier link beats the browser on a later page without one', () => {
    const r = run({ href: 'https://x.test/auth/home?lang=ja', store: { [HUB_LANGUAGE_LINK_KEY]: 'de' }, browser: ['it'] });
    expect([r.code, hub(r, ['it']), r.store[HUB_LANGUAGE_LINK_KEY]]).toEqual(['ja', 'ja', 'ja']);
    const later = run({ href: 'https://x.test/auth/2fa', store: r.store, browser: ['it'] });
    expect([later.code, hub(later, ['it']), later.replaced]).toEqual(['ja', 'ja', 0]);
  });

  it('sign-in to Hub: the link on the sign-in page is the Hub\'s language after the round trip, with no pair anywhere', () => {
    const login = run({ href: 'https://x.test/auth/login?lang=tr&source=website', browser: ['en-US'] });
    expect(login.href).toBe('https://x.test/auth/login?source=website');
    // An OAuth provider's way back and the Hub page carry no lang; storage does.
    const callback = run({ href: 'https://x.test/auth/callback?code=abc&state=xyz', store: login.store });
    const home = run({ href: 'https://x.test/auth/home', store: callback.store });
    expect([callback.code, home.code, hub(home)]).toEqual(['tr', 'tr', 'tr']);
  });

  it('no link, nothing stored: English, whatever the browser asks for, on the sign-in pages and in the Hub', () => {
    expect((foucSource as string).split(SWITCH)).toHaveLength(2);
    expect(FOLLOW_BROWSER_LANGUAGE).toBe(false);
    for (const browser of [['fr-FR', 'fr'], ['fr-CA', 'en'], ['pt-PT'], ['zh-CN'], ['ar'], ['nl', 'sv'], []]) {
      const r = run({ href: 'https://x.test/auth/login', browser });
      expect([r.code, r.lang, r.dir, hub(r, browser), r.replaced], browser.join()).toEqual(['en', 'en', undefined, 'en', 0]);
      expect(r.store).toEqual({});
    }
  });

  it('with the browser step on (it is off): the browser\'s language, as the Hub reads it; else English', () => {
    for (const [browser, tag] of [[['fr-CA', 'en'], 'fr'], [['pt-PT'], 'pt-BR'], [['zh-TW', 'ko'], 'ko'], [['zh-CN'], 'zh-Hans'], [['nl', 'sv'], 'en'], [['en-GB', 'de'], 'en'], [[], 'en']] as const) {
      const r = run({ href: 'https://x.test/auth/login', browser: [...browser], follow: true });
      expect([r.code, hub(r, [...browser], true)], browser.join()).toEqual([SIGN_IN[tag] ?? tag, tag]);
      expect(r.store).toEqual({});
    }
    // A link and the menu still come first.
    const linked = run({ href: 'https://x.test/auth/2fa', store: { [HUB_LANGUAGE_LINK_KEY]: 'de' }, browser: ['it'], follow: true });
    expect([linked.code, hub(linked, ['it'], true)]).toEqual(['de', 'de']);
  });

  it('a value that is not a language: nothing stored, nothing put on the page, and the pair leaves the address', () => {
    for (const v of ['xx', 'fr-FR', 'english', '%3Cb%3E', 'constructor', '__proto__', '', 'fr%20', 'x'.repeat(40)]) {
      const href = `https://x.test/auth/login?lang=${v}&a=1`;
      const r = run({ href, browser: ['de'] });
      expect([r.href, r.replaced, r.store, r.code, r.lang], v).toEqual(['https://x.test/auth/login?a=1', 1, {}, 'en', 'en']);
      expect(linkLanguage(new URL(href).searchParams.get('lang'))).toBeNull();
    }
  });

  it('a code the sign-in pages once had (bs da no pl ru th zht) is like any unknown value: English, nothing stored, stripped', () => {
    for (const v of ['bs', 'da', 'no', 'pl', 'ru', 'th', 'zht', 'zh-TW']) {
      const href = `https://x.test/auth/login?lang=${v}`;
      const r = run({ href, browser: ['ru', 'pl'] });
      expect([r.href, r.replaced, r.code, r.lang, hub(r)], v).toEqual(['https://x.test/auth/login', 1, 'en', 'en', 'en']);
      expect(r.store).toEqual({});
      // A choice or an earlier link stays what decides.
      const chosen = run({ href, store: { [HUB_LANGUAGE_KEY]: 'fr' } });
      expect([chosen.code, hub(chosen), chosen.store], v).toEqual(['fr', 'fr', { [HUB_LANGUAGE_KEY]: 'fr' }]);
    }
  });

  it('a page opened as a file keeps the pair (its storage does not outlive a reload) and stores nothing', () => {
    const href = 'file:///home/ada/hoody-hub.html?hoody=localhost:5173&lang=ar#/account';
    const r = run({ href });
    expect([r.href, r.replaced, r.store, r.code, r.dir, hub(r)]).toEqual([href, 0, {}, 'ar', 'rtl', 'ar']);
    // A file page's address is never rewritten here, whatever the value.
    const legacy = 'file:///home/ada/hoody-hub.html?lang=ru';
    const l = run({ href: legacy });
    expect([l.href, l.replaced, l.store, l.code, hub(l)]).toEqual([legacy, 0, {}, 'en', 'en']);
  });

  it('storage that refuses the write: the pair stays in the address and still decides', () => {
    const href = 'https://x.test/auth/home?lang=es';
    const r = run({ href, readOnly: true });
    expect([r.href, r.replaced, r.code, hub(r)]).toEqual([href, 0, 'es', 'es']);
  });

  it('a stored value that is not exactly a Hub tag is no choice', () => {
    const r = run({ href: 'https://x.test/auth/login', store: { [HUB_LANGUAGE_KEY]: 'FR', [HUB_LANGUAGE_LINK_KEY]: 'br' }, browser: ['it'] });
    expect([r.code, hub(r, ['it'])]).toEqual(['en', 'en']);
  });
});
