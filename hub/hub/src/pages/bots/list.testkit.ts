// For the tests of the list of all Bots: its address (the page's plain address is the first page, which has no table), and the list drawn as
// cards, the remembered choice beside the table it opens on. The choice is set once the page is up: a render starts with clean storage.
// eslint-disable-next-line no-restricted-imports -- a helper of this page's tests, not page code
import { act, renderPage, screen } from '@app/testing';
import { localSetting } from '@core';
import { vi, type MockInstance } from 'vitest';

export const ALL_BOTS = '/bots?view=all';
type Of = Parameters<typeof renderPage>;

export const listAs = (how: 'cards' | 'list' | null) => act(async () => void localSetting('hub.v3.table.present.bots').set(how));

/** All Bots as cards. Give the choice back in afterEach: `forgetCards`. */
export async function renderCards(page: Of[0], options: Of[1] = {}) {
  const drawn = await renderPage(page, { path: ALL_BOTS, ...options });
  await listAs('cards');
  return drawn;
}

const NARROW = 360;
let wide: MockInstance | null = null;
/** All Bots in a page too narrow for the table (a phone, a small window): two lines for each Bot. The page measures the shell's main
 *  region and the list its own box; in a test there is no such region, and no box has a width. Give both back in afterEach: `forgetNarrow`. */
export async function renderNarrow(page: Of[0], options: Of[1] = {}) {
  if (!wide) {
    wide = vi.spyOn(HTMLElement.prototype, 'clientWidth', 'get').mockReturnValue(NARROW);
    vi.stubGlobal('ResizeObserver', class {
      constructor(private said: (e: { contentRect: { width: number } }[]) => void) {}
      observe() { this.said([{ contentRect: { width: NARROW } }]); }
      unobserve() {}
      disconnect() {}
    });
    document.body.appendChild(Object.assign(document.createElement('div'), { id: 'hub-main' }));
  }
  const drawn = await renderPage(page, { path: ALL_BOTS, ...options });
  await listAs('list');
  await screen.findAllByRole('row', undefined, { timeout: 10_000 });
  return drawn;
}
export const forgetNarrow = () => {
  if (wide) {
    wide.mockRestore();
    vi.unstubAllGlobals();
    document.getElementById('hub-main')?.remove();
    wide = null;
  }
  forgetCards();
};
/** The Bots of the narrow list, each with its two lines. */
export const narrowRows = () => [...document.querySelectorAll<HTMLElement>('td[class*="listCell"]')];
export const narrowRow = (name: string): HTMLElement => {
  const row = narrowRows().find((td) => td.querySelector('[class*="listPrimary"]')?.textContent?.trim() === name);
  if (!row) throw new Error(`no row named ${name} in the narrow list: ${narrowRows().map((td) => td.textContent).join(' | ')}`);
  return row;
};

/** Gives back the choice of `renderCards`. */
export const forgetCards =() => void localSetting('hub.v3.table.present.bots').set(null);
