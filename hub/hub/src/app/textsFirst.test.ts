// Safari starts only when the pages' texts are there (app/textsFirst.ts); the other browsers do not wait for them, and a Hub whose
// translation is one part keeps the language its entry has set.
import fs from 'node:fs';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { HUB_LANGUAGE_KEY } from '@kit/lang';

type Tables = { default: Record<string, Record<string, string>> };
const FILE = 'pages/files/strings.en.json';
let come: (v: Tables) => void = () => undefined;

beforeEach(() => {
  vi.resetModules();
  window.localStorage.setItem(HUB_LANGUAGE_KEY, 'de');
});
afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
  for (const m of ['', '/pages', '/wait']) vi.doUnmock(`virtual:hub-languages${m}`);
  vi.resetModules();
  window.localStorage.clear();
});
const vendor = (name: string) => vi.spyOn(window.navigator, 'vendor', 'get').mockReturnValue(name);
const APPLE = 'Apple Computer, Inc.';

/** A build in two parts, in German, its second part on the way; `wait` stands in for the loader of lang-later.ts. */
function twoParts(wait: () => Promise<unknown> = () => import('./lang-later')) {
  vi.doMock('virtual:hub-languages', () => ({ default: { de: async () => ({ default: { 'kit/strings.en.json': { close: 'Schließen' } } }) } }));
  vi.doMock('virtual:hub-languages/pages', () => ({ default: { de: () => new Promise<Tables>((r) => { come = r; }) } }));
  vi.doMock('virtual:hub-languages/wait', () => ({ default: wait }));
}

describe('a build in two parts', () => {
  it('Safari: waits until the second part is laid', async () => {
    twoParts();
    vendor(APPLE);
    await import('./lang-boot');
    const { textsFirst } = await import('./textsFirst');
    let stands = false;
    const wait = textsFirst()!.then(() => { stands = true; });
    await new Promise((r) => setTimeout(r, 20));
    expect(stands).toBe(false);
    come({ default: { [FILE]: { open: 'Öffnen' } } });
    await wait;
    const { localized } = await import('@kit/lang');
    expect(localized(FILE, { open: 'Open' })).toEqual({ open: 'Öffnen' });
  });

  it.each(['Google Inc.', ''])('another browser (vendor "%s") does not wait', async (name) => {
    const wait = vi.fn(() => Promise.resolve());
    twoParts(wait);
    vendor(name);
    const { textsFirst } = await import('./textsFirst');
    expect(textsFirst()).toBeUndefined();
    expect(wait).not.toHaveBeenCalled();
  });

  it('Safari: a file that never arrives holds the start for the limit only, one that fails not at all', async () => {
    twoParts(() => new Promise(() => undefined));
    vendor(APPLE);
    const { textsFirst, TEXTS_WAIT_MS } = await import('./textsFirst');
    vi.useFakeTimers();
    let stands = false;
    void textsFirst()!.then(() => { stands = true; });
    await vi.advanceTimersByTimeAsync(TEXTS_WAIT_MS - 10);
    expect(stands).toBe(false);
    await vi.advanceTimersByTimeAsync(20);
    expect(stands).toBe(true);

    vi.resetModules();
    twoParts(() => Promise.reject(new TypeError('gone')));
    const again = await import('./textsFirst');
    await expect(again.textsFirst()).resolves.toBeUndefined();
  });
});

it('a translation in one part (the one-file Hub, dev, here): Safari waits for nothing, and the language already set stays', async () => {
  vendor(APPLE);
  const { installLanguage, hubLanguage, hubLanguagesBuilt, localized } = await import('@kit/lang');
  installLanguage('ar', { [FILE]: { open: 'فتح' } }, ['ar', 'de']);
  const { textsFirst } = await import('./textsFirst');
  expect(textsFirst()).toBeUndefined();
  await new Promise((r) => setTimeout(r, 20));
  expect([hubLanguage(), hubLanguagesBuilt()]).toEqual(['ar', ['en', 'ar', 'de']]);
  expect(localized(FILE, { open: 'Open' })).toEqual({ open: 'فتح' });
});

it('the start waits for it before it asks for any page', () => {
  const main = fs.readFileSync(path.join(import.meta.dirname, 'main.tsx'), 'utf8');
  const wait = main.indexOf('await textsFirst()');
  expect(wait).toBeGreaterThan(0);
  for (const later of ['adoptInjectedStyles();', 'lazy(() =>', 'discoverPages();', 'preloadFirstPage(visible)', 'bootCore([])']) expect(main.indexOf(later), later).toBeGreaterThan(wait);
});
