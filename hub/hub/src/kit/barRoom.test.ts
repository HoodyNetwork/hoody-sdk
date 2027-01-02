// Vitest: --bar-room is what a kept gutter takes from a box, --bar-own what a bar takes that stands there, measured. The sizes are
// given here (this DOM has no layout); what a browser really draws is read in scrollroom.spec.ts.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { startBarRoom } from './barRoom';

const root = document.documentElement;
const room = () => root.style.getPropertyValue('--bar-room');
const own = () => root.style.getPropertyValue('--bar-own');
const probes = () => [...document.querySelectorAll<HTMLElement>('[data-bar-probe]')];
/** What the browser would answer: the probe's own width, and what a bar leaves inside it; `insideOwn` in the probe that has a bar,
 *  where that is something else. */
let whole = 64;
let inside = 64;
let insideOwn: number | undefined;
let told: Array<() => void> = [];
const changed = () => { for (const tell of told) tell(); };
let watching = 0;

beforeEach(() => {
  whole = 64;
  inside = 64;
  insideOwn = undefined;
  told = [];
  watching = 0;
  vi.stubGlobal('ResizeObserver', class {
    constructor(cb: () => void) { told.push(cb); }
    observe() { watching++; }
    unobserve() {}
    disconnect() { watching--; }
  });
  vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockImplementation(function rect(this: HTMLElement) {
    const left = this.parentElement?.getAttribute('data-bar-probe') === 'own' ? (insideOwn ?? inside) : inside;
    return { width: this.hasAttribute('data-bar-probe') ? whole : left } as DOMRect;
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
    expect(own()).toBe(said);
    end();
  });

  it('a browser that keeps nothing free, though its bar takes room (Safari): both are said as they are', () => {
    insideOwn = 57;
    const end = startBarRoom();
    expect([room(), own()]).toEqual(['0px', '7px']);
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
    expect(probes()).toHaveLength(2);
    for (const probe of probes()) expect(probe).toHaveAttribute('aria-hidden', 'true');
    expect(watching).toBe(2);
    end();
    expect(probes()).toEqual([]);
    expect(watching).toBe(0);
    expect([room(), own()]).toEqual(['', '']);
  });
});
