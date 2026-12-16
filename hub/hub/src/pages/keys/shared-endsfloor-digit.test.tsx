// Vitest: Ends' measured width follows whichever digit is widest, not always "0".
// Here "7" is the widest glyph (10 px) and "0" is as narrow as the rest (7 px): a separate file because the kit keeps
// the first canvas it gets for the module's life.
import { afterEach, describe, expect, it, vi } from 'vitest';
import { act, renderPage, screen, waitFor } from '@app/testing';
import { fitWidth } from '@kit';
import { sharedServer, shares } from './fixtures';
import { SHARE_ACTION_WIDTH, SHARE_MADE_FLOOR, SHARE_STATE_WIDTH } from './share-logic';
import page from './page';
import strings from './strings.en.json';

/** The Shared table's pinned columns other than Ends, at their floors: Made, State and the ⋯ menu. The list switch is
 *  these plus Ends' widest date; 1 px below it the list takes over. */
const SWITCH_FLOORS = SHARE_MADE_FLOOR + SHARE_STATE_WIDTH + SHARE_ACTION_WIDTH;

const SEVEN = 10;
const GLYPH = 7;
const canvas = { font: '', measureText: (text: string) => ({ width: [...text].reduce((n, c) => n + (c === '7' ? SEVEN : GLYPH), 0) }) };
vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockImplementation((() => canvas) as unknown as HTMLCanvasElement['getContext']);

let measured = 0;
afterEach(() => {
  vi.unstubAllGlobals();
  measured = 0;
});

/** Future date on the 17th of next month, so monthDay() endLabel includes "7" (e.g. "Jan 17"). */
function nextSevenDay(): string {
  const d = new Date();
  return new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 17, 12, 0, 0)).toISOString();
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

describe("Shared: Ends' width follows the widest digit", () => {
  it('with "7" widest, Ends at its switch holds the formatted date with sevens and switches to the list 1 px below', async () => {
    sharedServer.reset([{ ...shares[0]!, expires_at: nextSevenDay() }]);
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
    const texts = endsCells(endsGrid()!);
    const sevens = fitWidth(texts);
    const zeros = fitWidth(texts.map((x) => x.replace(/7/g, '0')));
    expect(sevens, 'the stand-in makes 7 wider than 0').toBeGreaterThan(zeros);

    const edge = SWITCH_FLOORS + sevens;
    room = edge;
    await act(async () => {
      for (const cb of [...seen]) cb([{ contentRect: { width: edge } }]);
    });
    await settle();
    const grid = endsGrid();
    expect(grid, `a table at ${edge} px, Ends shown`).toBeDefined();
    const at = heads(grid!).findIndex((h) => h.startsWith(strings['share.colEnds']));
    const width = Number.parseFloat((grid!.querySelectorAll('colgroup col')[at] as HTMLElement).style.width);
    expect(width, 'Ends holds the date with wide sevens').toBeGreaterThanOrEqual(sevens);

    room = edge - 1;
    await act(async () => {
      for (const cb of [...seen]) cb([{ contentRect: { width: edge - 1 } }]);
    });
    await settle();
    expectList(`across all realms at ${edge - 1} px`);
  }, 45000);
});
