// Vitest: a kept place never holds an open window, also of a page that was not drawn yet: the list of the pages' windows
// (PAGE_WINDOWS) names every one a page opens by its address (useDrawerParam).
import { expect, it } from 'vitest';
import { PAGE_WINDOWS, placeOnly } from './windowParams';

const src = import.meta.glob(['../pages/**/*.{ts,tsx}', '!../pages/**/*.test.{ts,tsx}', '!../pages/**/*.spec.ts'], { query: '?raw', import: 'default', eager: true }) as Record<string, string>;

it('names every window of every page', () => {
  const missing: string[] = [];
  let seen = 0;
  for (const [file, text] of Object.entries(src)) {
    const page = /pages\/([^/]+)\//.exec(file)?.[1] ?? '';
    for (const [, name] of text.matchAll(/useDrawerParam\('([^']+)'/g)) {
      seen++;
      if (placeOnly(`/${page}?${name}=x`) !== `/${page}`) missing.push(`${page} ${name}`);
    }
  }
  expect(seen).toBeGreaterThan(30);
  expect(missing).toEqual([]);
});

it('takes the window out and leaves the place, before the page was drawn', () => {
  expect(placeOnly('/bots?sel=a&settings=model')).toBe('/bots?sel=a');
  expect(placeOnly('/billing?view=documents&docsel=7')).toBe('/billing?view=documents');
  // The same word may be a filter elsewhere.
  expect(placeOnly('/logs?settings=1')).toBe('/logs?settings=1');
  expect(placeOnly('/logs?win=24h&sheet=export')).toBe('/logs?win=24h');
  expect(Object.keys(PAGE_WINDOWS)).toContain('tunnels');
});
