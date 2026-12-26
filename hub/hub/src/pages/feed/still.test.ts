// When a press counts, with the time turned by hand.
import { describe, expect, it } from 'vitest';
import { SKIP_AGAIN_MS, STILL_MS, createGate } from './still';

describe('when a press counts', () => {
  it('250 ms after the card stands, not before and not while it moves', () => {
    const g = createGate();
    expect(g.open(0)).toBe(false);
    g.stands(400);
    expect([g.open(100), g.open(400), g.open(400 + STILL_MS - 1), g.open(400 + STILL_MS)]).toEqual([false, false, false, true]);
    g.stands(Infinity);
    expect(g.open(10_000)).toBe(false);
  });
  it('a second Skip: 600 ms after the first one that counted; one that did not does not begin the wait anew', () => {
    const g = createGate();
    g.stands(0);
    expect(g.skip(1000)).toBe(true);
    g.stands(1240);
    expect([g.skip(1300), g.skip(1500), g.skip(1000 + SKIP_AGAIN_MS - 1)]).toEqual([false, false, false]);
    // An answer does not wait for the longer one.
    expect(g.open(1240 + STILL_MS)).toBe(true);
    expect(g.skip(1000 + SKIP_AGAIN_MS)).toBe(true);
  });
  it('the later of the two counts', () => {
    const g = createGate();
    g.stands(0);
    g.skip(1000);
    g.stands(1500);
    expect(g.skip(1000 + SKIP_AGAIN_MS)).toBe(false);
    expect(g.skip(1500 + STILL_MS)).toBe(true);
  });
});
