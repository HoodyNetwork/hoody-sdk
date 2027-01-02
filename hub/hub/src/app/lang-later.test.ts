// A built Hub's translation in two parts (vite.config.mts hubLanguages): the first drawing waits for its own texts only, a
// page's strings wait for the second part, and a second part that does not come leaves those pages in English.
import fs from 'node:fs';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { DIRECT_READERS, directTexts, inStart, languageParts, languageTables, languageTags } from '../../scripts/lang-tables';
import { bootStrings } from '../../scripts/page-boot-strings';
import { HUB_LANGUAGE_KEY } from '@kit/lang';

type Tables = Record<string, Record<string, string>>;
type Loader = () => Promise<{ default: Tables }>;
const SRC = path.join(import.meta.dirname, '..');
const EN = { title: 'Files', open: 'Open' };
const FILE = 'pages/files/strings.en.json';

/** A fresh load in German: `first` and `second` stand in for the two parts. */
function load(first: Loader, second?: Loader) {
  vi.resetModules();
  vi.doMock('virtual:hub-languages', () => ({ default: { de: first } }));
  vi.doMock('virtual:hub-languages/pages', () => ({ default: second ? { de: second } : {} }));
  window.localStorage.setItem(HUB_LANGUAGE_KEY, 'de');
}
const first: Loader = async () => ({ default: { 'kit/strings.en.json': { close: 'Schließen' }, [FILE]: { title: 'Dateien' } } });

beforeEach(() => window.localStorage.clear());
afterEach(() => {
  vi.restoreAllMocks();
  vi.doUnmock('virtual:hub-languages');
  vi.doUnmock('virtual:hub-languages/pages');
  vi.resetModules();
  window.localStorage.clear();
});

describe('a translation in two parts', () => {
  it('the start stands with the first part, while the second is on its way; a page waits for the second', async () => {
    let come: (v: { default: Tables }) => void = () => undefined;
    const second = vi.fn(() => new Promise<{ default: Tables }>((r) => { come = r; }));
    load(first, second);
    const boot = await import('./lang-boot');
    // Both were asked for together, and the start waited for the first only.
    expect(second).toHaveBeenCalledTimes(1);
    expect(boot.localized('kit/strings.en.json', { close: 'Close' })).toEqual({ close: 'Schließen' });
    expect(boot.localized(FILE, { title: 'Files' })).toEqual({ title: 'Dateien' });

    let stands = false;
    const page = import('./lang-later').then((m) => { stands = true; return m; });
    await new Promise((r) => setTimeout(r, 20));
    expect(stands).toBe(false);
    come({ default: { [FILE]: { title: 'Dateien', open: 'Öffnen' } } });
    expect((await page).localized(FILE, EN)).toEqual({ title: 'Dateien', open: 'Öffnen' });
    // What the first part brought is still there.
    expect(boot.localized('kit/strings.en.json', { close: 'Close' })).toEqual({ close: 'Schließen' });
  });

  it('a second part that fails: the page opens, its own texts in English, nothing thrown', async () => {
    load(first, () => Promise.reject(new TypeError('Failed to fetch dynamically imported module')));
    const later = await import('./lang-later');
    expect(later.localized(FILE, EN)).toEqual({ title: 'Dateien', open: 'Open' });
    expect(later.localized('pages/mail/strings.en.json', { a: 'A' })).toEqual({ a: 'A' });
    // Known as incomplete, so that choosing German again loads the page anew (kit/chooseLanguage.ts).
    const { hubLanguage, languagePartly } = await import('@kit/lang');
    expect([hubLanguage(), languagePartly()]).toEqual(['de', true]);
  });

  it('one wait for both: a first part that comes late leaves a stalled second one only the rest of the time', async () => {
    vi.useFakeTimers();
    try {
      load(() => new Promise((r) => { setTimeout(() => void first().then(r), 7500); }), () => new Promise(() => undefined));
      let stands = false;
      const page = import('./lang-later').then((m) => { stands = true; return m; });
      await vi.waitFor(() => expect(vi.getTimerCount()).toBeGreaterThanOrEqual(3), { timeout: 10_000 });
      await vi.advanceTimersByTimeAsync(7600);
      expect(stands).toBe(false);
      await vi.advanceTimersByTimeAsync(500);
      vi.useRealTimers();
      expect((await page).localized(FILE, EN)).toEqual({ title: 'Dateien', open: 'Open' });
    } finally {
      vi.useRealTimers();
    }
  }, 30_000);

  it('a first part that fails: English everywhere, and no page waits for the second', async () => {
    load(() => Promise.reject(new TypeError('gone')), () => new Promise(() => undefined));
    const later = await import('./lang-later');
    expect(later.localized(FILE, EN)).toBe(EN);
  });

  it('English asks for neither part and waits for nothing', async () => {
    const [a, b] = [vi.fn(), vi.fn()];
    load(a as unknown as Loader, b as unknown as Loader);
    window.localStorage.clear();
    const later = await import('./lang-later');
    expect([a.mock.calls.length, b.mock.calls.length]).toEqual([0, 0]);
    expect(later.localized(FILE, EN)).toBe(EN);
  });
});

describe('what each part holds', () => {
  it('no text is lost: the two parts together are the whole translation, in every language', () => {
    for (const tag of languageTags(SRC)) {
      const { start, pages } = languageParts(SRC, tag, bootStrings);
      expect({ ...start, ...pages }, tag).toEqual(languageTables(SRC, tag));
      expect(Object.keys(pages).filter(inStart), tag).toEqual([]);
      expect(Object.keys(pages).every((f) => f.startsWith('pages/')), tag).toBe(true);
    }
  });

  it('what the shell reads straight from a page’s texts is in the first part: the search window waits for no second one', () => {
    const texts = directTexts(SRC);
    // A place's name and the word for "on", as the search window reads them.
    expect(texts).toContainEqual(['pages/computers/strings.en.json', 'goto.files']);
    expect(texts).toContainEqual(['pages/ai/strings.en.json', 'connect.planNote']);
    expect(texts.length).toBeGreaterThanOrEqual(14);
    for (const tag of languageTags(SRC)) {
      const whole = languageTables(SRC, tag);
      const { start } = languageParts(SRC, tag, bootStrings);
      for (const [file, key] of texts) expect(start[file]?.[key], `${tag} ${file} ${key}`).toBe(whole[file]?.[key]);
    }
    expect(languageParts(SRC, 'de', bootStrings).start['pages/computers/strings.en.json']?.['goto.files']).toBeTruthy();
  });

  it('nobody else reads a page’s text directly: whoever does goes into DIRECT_READERS, or waits like the search’s index', () => {
    const readers: string[] = [];
    const walk = (dir: string): void => {
      for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
        const p = path.join(dir, e.name);
        if (e.isDirectory()) walk(p);
        else if (/\.tsx?$/.test(e.name) && !/\.test\.tsx?$/.test(e.name) && /import\s*\{[^}]*\btranslated\b[^}]*\}\s*from\s*'[^']*\/lang'/.test(fs.readFileSync(p, 'utf8'))) readers.push(path.relative(SRC, p).split(path.sep).join('/'));
      }
    };
    walk(SRC);
    expect(readers.sort()).toEqual([...DIRECT_READERS, 'shell/search/deep.ts'].sort());
  });

  it('the first part has the landing pages, the shell and every page’s title, not the pages’ own texts', () => {
    const { start, pages } = languageParts(SRC, 'de', bootStrings);
    for (const f of ['kit/strings.en.json', 'shell/strings.en.json', 'pages/home/strings.en.json', 'pages/plans/strings.en.json', 'pages/bots/parts/pitch.strings.en.json', 'pages/noserver/pitch.strings.en.json']) {
      expect(start[f], f).toBeDefined();
      expect(pages[f], f).toBeUndefined();
    }
    const files = start['pages/files/strings.en.json']!;
    expect(files.title).toBe(pages['pages/files/strings.en.json']!.title);
    expect(Object.keys(files).length).toBeLessThan(Object.keys(pages['pages/files/strings.en.json']!).length / 4);
  });
});
