// Vitest: --bar-room is what a kept gutter takes from a box, measured. The sizes are given here (this DOM has no layout);
// what a browser really draws is read in scrollroom.spec.ts.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { startBarRoom } from './barRoom';

const root = document.documentElement;
const room = () => root.style.getPropertyValue('--bar-room');
const probe = () => document.querySelector<HTMLElement>('[data-bar-probe]');
/** What the browser would answer: the probe's own width, and what a bar leaves inside it. */
let whole = 64;
let inside = 64;
let changed: () => void = () => {};
let watching = 0;

beforeEach(() => {
  whole = 64;
  inside = 64;
  watching = 0;
  vi.stubGlobal('ResizeObserver', class {
    constructor(cb: () => void) { changed = cb; }
    observe() { watching++; }
    unobserve() {}
    disconnect() { watching = 0; }
  });
  vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockImplementation(function rect(this: HTMLElement) {
    return { width: this.hasAttribute('data-bar-probe') ? whole : inside } as DOMRect;
  });
});
afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

describe('startBarRoom', () => {
  it.each([[57, '7px'], [58.4, '5.6px'], [47, '17px'], [64, '0px']])('a bar that leaves %d of 64 px takes %s', (left, said) => {
    inside = left;
    const end = startBarRoom();
    expect(room()).toBe(said);
    end();
  });

  it('measures again when the bar changes, and keeps the last measure while the page is not drawn', () => {
    inside = 57;
    const end = startBarRoom();
    inside = 47;
    changed();
    expect(room()).toBe('17px');
    whole = 0;
    inside = 0;
    changed();
    expect(room()).toBe('17px');
    end();
  });

  it('is out of the way of a screen reader, and leaves nothing behind', () => {
    const end = startBarRoom();
    expect(probe()).toHaveAttribute('aria-hidden', 'true');
    expect(watching).toBe(1);
    end();
    expect(probe()).toBeNull();
    expect(watching).toBe(0);
    expect(room()).toBe('');
  });
});
