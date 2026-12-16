// Servers tab, Subscriptions on a narrow table: columns drop by priority, and the renewal date outlives the place.
// Place came in beside the plan's size, room and computers; with a lower number than Renews it pushed the date out
// first, so a paying customer on a small window saw where the server is but not when it renews.
import { act, cleanup, renderPage, screen, userEvent, within } from '@app/testing';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import page from './page';
import strings from './strings.en.json';

const T = { timeout: 20000 };
const WIDTHS = [1300, 1100, 1000, 900, 820, 760, 700, 640, 580, 520, 460, 400, 340];

type Cb = (entries: { target: Element; contentRect: { width: number } }[]) => void;
const observers: { cb: Cb; el?: Element }[] = [];
const realObserver = (globalThis as { ResizeObserver?: unknown }).ResizeObserver;
beforeEach(() => {
  observers.length = 0;
  (globalThis as { ResizeObserver?: unknown }).ResizeObserver = class {
    private o: { cb: Cb; el?: Element };
    constructor(cb: Cb) {
      this.o = { cb };
      observers.push(this.o);
    }
    observe(el: Element) {
      this.o.el = el;
    }
    unobserve() {}
    disconnect() {
      this.o.el = undefined;
    }
  };
});
afterEach(() => {
  cleanup();
  (globalThis as { ResizeObserver?: unknown }).ResizeObserver = realObserver;
});

/** Every measured box reads this wide. */
function width(w: number) {
  act(() => {
    for (const o of observers) if (o.el) o.cb([{ target: o.el, contentRect: { width: w } }]);
  });
}

describe('Servers: Subscriptions on a narrow table', () => {
  it('the renewal date is never dropped while Place still shows, and Place goes first', async () => {
    await renderPage(page, { state: 'paidOnly', path: '/computers/servers' });
    await userEvent.click(await screen.findByRole('radio', { name: 'List' }, T));
    const table = () => screen.findByRole('table', { name: strings['srv.subs'] }, T);
    await within(await table()).findByText('Frankfurt', undefined, T);
    const seen: { width: number; place: boolean; renews: boolean }[] = [];
    for (const w of WIDTHS) {
      width(w);
      const heads = within(await table()).queryAllByRole('columnheader').map((h) => h.textContent?.trim() ?? '');
      // Where the rows have become list rows there is no header to read.
      if (!heads.length) continue;
      seen.push({ width: w, place: heads.includes(strings['srv.col.place']), renews: heads.includes(strings['srv.sub.renews']) });
    }
    // The wide table shows both.
    expect(seen[0]).toMatchObject({ place: true, renews: true });
    // No width shows Place without Renews.
    expect(seen.filter((x) => x.place && !x.renews)).toEqual([]);
    // Some narrower width has dropped Place and kept Renews.
    expect(seen.filter((x) => !x.place && x.renews).length, JSON.stringify(seen)).toBeGreaterThan(0);
  }, 120_000);
});
