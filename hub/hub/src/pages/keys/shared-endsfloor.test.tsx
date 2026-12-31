// Vitest: Ends measures its formatted dates with the canvas font metrics so wide digits (such as "0") are never
// clipped. jsdom has no canvas: this file installs a stand-in canvas whose "0" is wider than other glyphs before
// anything is measured (the kit keeps the first canvas it gets for the module's life).
import { afterEach, describe, expect, it, vi } from 'vitest';
import { act, renderPage, screen, userEvent, waitFor } from '@app/testing';
import { fitWidth } from '@kit';
import { sharedServer, shares } from './fixtures';
import { SHARE_ACTION_WIDTH, SHARE_MADE_FLOOR, SHARE_STATE_WIDTH } from './share-logic';
import page from './page';
import strings from './strings.en.json';

/** The Shared table's pinned columns other than Ends, at their floors: Made, State and the ⋯ menu. The list switch is
 *  these plus Ends' widest date; 1 px below it the list takes over. */
const SWITCH_FLOORS = SHARE_MADE_FLOOR + SHARE_STATE_WIDTH + SHARE_ACTION_WIDTH;

const ZERO = 9;
const GLYPH = 7;
const canvas = { font: '', measureText: (text: string) => ({ width: [...text].reduce((n, c) => n + (c === '0' ? ZERO : GLYPH), 0) }) };
vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockImplementation((() => canvas) as unknown as HTMLCanvasElement['getContext']);

let measured = 0;
afterEach(() => {
  vi.unstubAllGlobals();
  measured = 0;
});

/** Future date on the 20th of next month, so monthDay() endLabel includes "0" (e.g. "Jan 20"). */
function nextZeroDay(): string {
  const d = new Date();
  return new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 20, 12, 0, 0)).toISOString();
}

const endsGrid = () => [...document.querySelectorAll('table')].find((t) => [...t.querySelectorAll('thead th')].some((th) => th.textContent?.trim().startsWith(strings['share.colEnds'])));
const heads = (t: Element) => [...t.querySelectorAll('thead th')].map((th) => th.textContent?.trim() ?? '');
const endsCells = (t: Element) => {
  const at = heads(t).findIndex((h) => h.startsWith(strings['share.colEnds']));
  return [...t.querySelectorAll('tbody tr')].map((tr) => tr.children[at]?.textContent?.trim() ?? '').filter(Boolean);
};
const expectList = (why: string) => {
  expect(endsGrid(), `${why}: no table shows Ends`).toBeUndefined();
  const items = [...document.querySelectorAll('.listMeta > .listItem')].filter(
    (i) => i.querySelector('.listLabel')?.textContent === strings['share.colEnds'],
  );
  expect(items.length, `${why}: the list shows Ends`).toBeGreaterThan(0);
  for (const i of items) expect(i.querySelector('time')?.getAttribute('datetime'), `${why}: time element has ISO datetime`).toBeTruthy();
};

describe('Shared: Ends fits wide zero digits without clipping', () => {
  const shareWithZeros = () => ({ ...shares[0]!, expires_at: nextZeroDay() });

  it('at the list switch, Ends holds its wide-zero formatted date and switches to the list 1 px below', async () => {
    sharedServer.reset([shareWithZeros()]);
    type Seen = (e: { contentRect: { width: number } }[]) => void;
    let room = 1200;
    const seen = new Set<Seen>();
    vi.stubGlobal(
      'ResizeObserver',
      class {
        constructor(private cb: Seen) {}
        observe() {
          measured += 1;
          seen.add(this.cb);
          this.cb([{ contentRect: { width: room } }]);
        }
        unobserve() {}
        disconnect() {
          seen.delete(this.cb);
        }
      },
    );
    const settle = () =>
      act(async () => {
        await new Promise((r) => setTimeout(r, 30));
      });
    await renderPage(page, { state: 'sharedServer', realm: 'all', path: '/keys/shared' });
    await screen.findAllByRole('button', { name: /^More for the / }, { timeout: 10000 });
    await waitFor(() => expect(measured).toBeGreaterThan(0));
    await settle();
    const wideGrid = endsGrid()!;
    const texts = endsCells(wideGrid);
    expect(texts.length).toBe(1);
    const widest = fitWidth(texts);
    expect(widest, '0 is wider than 1 on the stand-in canvas').toBeGreaterThan(fitWidth(texts.map((x) => x.replace(/0/g, '1'))));

    const edge = SWITCH_FLOORS + widest;
    room = edge;
    await act(async () => {
      for (const cb of [...seen]) cb([{ contentRect: { width: edge } }]);
    });
    await settle();
    const grid = endsGrid();
    expect(grid, `a table at ${edge} px, Ends shown`).toBeDefined();
    const at = heads(grid!).findIndex((h) => h.startsWith(strings['share.colEnds']));
    const width = Number.parseFloat((grid!.querySelectorAll('colgroup col')[at] as HTMLElement).style.width);
    expect(width, 'Ends holds its formatted date with wide zeros').toBeGreaterThanOrEqual(widest);

    room = edge - 1;
    await act(async () => {
      for (const cb of [...seen]) cb([{ contentRect: { width: edge - 1 } }]);
    });
    await settle();
    expectList(`across all realms at ${edge - 1} px`);
  }, 45000);

  it('hiding optional columns via View options keeps Ends at its full measured width until the switch', async () => {
    // From six shares on: a shorter list has no bar above it, and so no View options.
    sharedServer.reset(Array.from({ length: 6 }, (_, i) => ({ ...shareWithZeros(), id: `${i}`.padStart(24, 'c'), alias: `hoody share ${'abcdefghijk'}${'abcdef'[i]}` })));
    type Seen = (e: { contentRect: { width: number } }[]) => void;
    let room = 1200;
    const seen = new Set<Seen>();
    vi.stubGlobal(
      'ResizeObserver',
      class {
        constructor(private cb: Seen) {}
        observe() {
          measured += 1;
          seen.add(this.cb);
          this.cb([{ contentRect: { width: room } }]);
        }
        unobserve() {}
        disconnect() {
          seen.delete(this.cb);
        }
      },
    );
    const settle = () =>
      act(async () => {
        await new Promise((r) => setTimeout(r, 30));
      });
    await renderPage(page, { state: 'sharedServer', realm: 'all', path: '/keys/shared' });
    await screen.findAllByRole('button', { name: /^More for the / }, { timeout: 10000 });
    await settle();
    const widest = fitWidth(endsCells(endsGrid()!));
    // Realm is the one optional column across realms; Made, Ends, State and the menu are pinned and not offered.
    await userEvent.click(screen.getByRole('button', { name: /view options/i }));
    for (const label of [strings['share.colMade'], strings['share.colEnds'], strings['share.colState']]) {
      expect(screen.queryByRole('menuitemcheckbox', { name: label }), `${label} cannot be hidden`).toBeNull();
    }
    await userEvent.click(await screen.findByRole('menuitemcheckbox', { name: strings['share.colRealm'] }));
    await userEvent.keyboard('{Escape}');
    await settle();
    const edge = SWITCH_FLOORS + widest;
    for (const [at, inTable] of [
      [edge, true],
      [edge - 1, false],
    ] as const) {
      room = at;
      await act(async () => {
        for (const cb of [...seen]) cb([{ contentRect: { width: at } }]);
      });
      await settle();
      if (!inTable) {
        expectList(`optional columns hidden, at ${at} px`);
        continue;
      }
      const grid = endsGrid();
      expect(grid, `a table at ${at} px`).toBeDefined();
      const idx = heads(grid!).findIndex((h) => h.startsWith(strings['share.colEnds']));
      const width = Number.parseFloat((grid!.querySelectorAll('colgroup col')[idx] as HTMLElement).style.width);
      expect(width).toBeGreaterThanOrEqual(widest);
    }
  }, 60000);
});
