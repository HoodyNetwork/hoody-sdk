// visit.ts: since when the list runs, and what is kept for the next visit.
import { describe, expect, it } from 'vitest';
import { parsePrefs, resetArrangement } from '../logic';
import { FIRST_LOOK, LONGEST, SAME_VISIT, seenAfter, seenOf, visitOf } from './visit';

const NOW = Date.UTC(2026, 5, 18, 19, 58);
const MIN = 60_000;

describe('visitOf', () => {
  it('shows the last day on the first visit in this browser, and says no "since"', () => {
    expect(visitOf(undefined, NOW)).toEqual({ last: null, from: NOW - FIRST_LOOK });
  });

  it('begins where the last visit ended', () => {
    const at = NOW - 78 * MIN;
    expect(visitOf({ at, from: NOW - 500 * MIN }, NOW)).toEqual({ last: at, from: at });
  });

  it('keeps the start of the list when Home is opened again soon after', () => {
    const from = NOW - 78 * MIN;
    const again = seenAfter(visitOf({ at: from, from: null }, NOW), NOW);
    expect(visitOf(again, NOW + SAME_VISIT - 1)).toEqual({ last: from, from });
    expect(visitOf(again, NOW + SAME_VISIT)).toEqual({ last: NOW, from: NOW });
  });

  it('is still the first visit after a reload of the first visit', () => {
    const first = seenAfter(visitOf(undefined, NOW), NOW);
    expect(first).toEqual({ at: NOW, from: null });
    expect(visitOf(first, NOW + MIN).last).toBeNull();
  });

  it('never reaches back more than a week', () => {
    expect(visitOf({ at: NOW - 30 * LONGEST, from: null }, NOW)).toEqual({ last: NOW - LONGEST, from: NOW - LONGEST });
  });

  it('reads a mark in the future as none: the clock was set back', () => {
    expect(visitOf({ at: NOW + MIN, from: null }, NOW).last).toBeNull();
  });
});

describe('the stored field', () => {
  it('is read whole or not at all', () => {
    expect(seenOf({ at: NOW, from: null, more: 1 })).toEqual({ at: NOW, from: null });
    for (const bad of [null, 'x', {}, { at: '5', from: null }, { at: -1, from: null }, { at: NOW }, { at: NOW, from: NOW + 1 }, { at: 1.5, from: null }]) expect(seenOf(bad)).toBeUndefined();
  });

  it("stays through every change of Home's own settings", () => {
    const seen = { at: NOW, from: NOW - MIN };
    const prefs = parsePrefs({ order: ['a'], hidden: [], seen });
    expect(prefs.seen).toEqual(seen);
    expect(resetArrangement(prefs).seen).toEqual(seen);
    expect(parsePrefs({ order: [], hidden: [], seen: 'x' })).toEqual({ order: [], hidden: [] });
  });
});
