// Vitest: observeLogResize (activityScroll.ts) hears the box the thread scrolls in, beside the log column and the dock. A
// thread opened with its rows already read (a Bot switched back to) is drawn before its box has its height; the box made
// shorter after that, with nothing else changing size, must still bring a reader at the end to the end (ActivityLog's
// follow rule answers each call). No layout here: only a real browser can show the geometry itself.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { observeLogResize } from './activityScroll';

const observed: Element[] = [];
let fire: (() => void) | null = null;
class FakeObserver {
  constructor(cb: () => void) {
    fire = cb;
  }
  observe(el: Element) {
    observed.push(el);
  }
  unobserve() {}
  disconnect() {
    observed.length = 0;
  }
}
const real = globalThis.ResizeObserver;
let page: HTMLElement;

beforeEach(() => {
  observed.length = 0;
  fire = null;
  (globalThis as { ResizeObserver: unknown }).ResizeObserver = FakeObserver;
  page = document.createElement('div');
  document.body.append(page);
});
afterEach(() => {
  (globalThis as { ResizeObserver: unknown }).ResizeObserver = real;
  page.remove();
});

/** The tab: [data-activity] > (the thread's box > the log column) + the dock. `scrolls`: the box scrolls (overflow auto). */
const tab = (scrolls: boolean) => {
  const act = document.createElement('div');
  act.setAttribute('data-activity', '');
  const box = document.createElement('div');
  if (scrolls) box.style.overflowY = 'auto';
  const col = document.createElement('div');
  box.append(col);
  const dock = document.createElement('div');
  dock.setAttribute('data-say-dock', '');
  act.append(box, dock);
  page.append(act);
  return { box, col, dock };
};

describe('observeLogResize hears the thread\'s own box', () => {
  it('the log column, the dock and the box it scrolls in', () => {
    const { box, col, dock } = tab(true);
    const on = vi.fn();
    const stop = observeLogResize(col, on);
    expect(observed).toEqual([col, dock, box]);
    // A new size of the box alone (its height set after the log was drawn) asks the log again.
    fire?.();
    expect(on).toHaveBeenCalledTimes(1);
    stop?.();
    expect(observed).toEqual([]);
  });

  it('a log in the page\'s one scroll (no box of its own) observes the column and the dock only', () => {
    const { col, dock } = tab(false);
    observeLogResize(col, vi.fn());
    expect(observed).toEqual([col, dock]);
  });

  it('the Board tile\'s log (no Activity tab around it) keeps live\'s rule: its scrolling box is not observed', () => {
    // tile.tsx: ActivityLog in the tile's own scrolling .tileLog, with no [data-activity] and no dock.
    const tile = document.createElement('div');
    tile.style.overflowY = 'auto';
    const col = document.createElement('div');
    tile.append(col);
    page.append(tile);
    observeLogResize(col, vi.fn());
    expect(observed).toEqual([col]);
  });
});
