// The time left: the words' ranges, where they come from, and that the line changes seldom and calmly. How often it was right is
// measured in eta.courses.test.ts.
import { describe, expect, it } from 'vitest';
import { calm, CALM, estimateOf, guessSpan, HOLD_MS, holds, LADDER, leftOf, PAST_MIN, pastSpan, RISE_MS, stepsSpan, trusted, type Left } from './eta';

describe('a range in words', () => {
  it('names round times only', () => {
    expect(leftOf({ lo: 9, hi: 12 }, 0)).toEqual({ kind: 'about', m: 10 });
    expect(leftOf({ lo: 12, hi: 22 }, 0)).toEqual({ kind: 'range', lo: 10, hi: 30 });
    // Seven to ten minutes in all, three of them gone: four to seven are left.
    expect(leftOf({ lo: 7, hi: 10 }, 3)).toEqual({ kind: 'about', m: 5 });
    expect(leftOf({ lo: 1, hi: 4 }, 0)).toEqual({ kind: 'range', lo: 1, hi: 5 });
    expect(leftOf({ lo: 5, hi: 8 }, 4.8)).toEqual({ kind: 'under', hi: 5 });
    expect(leftOf({ lo: 60, hi: Infinity }, 10)).toEqual({ kind: 'over', lo: 45 });
    for (let lo = 1; lo < 200; lo += 7) for (let k = 1.1; k < 6; k += 0.6) {
      const l = leftOf({ lo, hi: lo * k }, 0);
      if (l?.kind === 'range') { expect(LADDER).toContain(l.lo); expect(LADDER).toContain(l.hi); expect(l.lo).toBeLessThan(l.hi); }
      if (l?.kind === 'about') expect(LADDER).toContain(l.m);
    }
  });
  it('says nothing when the range is too wide to help, and "longer than usual" past its end, never zero', () => {
    expect(leftOf({ lo: 1, hi: 60 }, 0)).toBeNull();
    expect(leftOf({ lo: 0, hi: 60 }, 5)).toBeNull();
    expect(leftOf({ lo: 5, hi: 8 }, 8)).toEqual({ kind: 'late' });
    expect(leftOf({ lo: 5, hi: 8 }, 500)).toEqual({ kind: 'late' });
  });
  it('holds what it promised', () => {
    expect([2.9, 3, 8, 8.1].map((m) => holds({ kind: 'about', m: 5 }, m))).toEqual([false, true, true, false]);
    expect([9, 10, 20, 21].map((m) => holds({ kind: 'range', lo: 10, hi: 20 }, m))).toEqual([false, true, true, false]);
    expect(holds({ kind: 'under', hi: 2 }, 3)).toBe(false);
    expect(holds({ kind: 'over', lo: 60 }, 61)).toBe(true);
  });
});

describe('where it comes from', () => {
  it('from steps only after the first is done and while one is left', () => {
    expect(stepsSpan({ done: 0, total: 5, doneMin: 0, stepMin: 1 })).toBeNull();
    expect(stepsSpan({ done: 5, total: 5, doneMin: 10, stepMin: 1 })).toBeNull();
    const s = stepsSpan({ done: 4, total: 8, doneMin: 8, stepMin: 0 })!;
    expect(s.lo).toBeGreaterThan(8);
    expect(s.lo).toBeLessThan(16);
    expect(s.hi).toBeGreaterThan(16);
  });
  it('from earlier tasks only with enough of them, and then of those that took longer than this one has', () => {
    expect(pastSpan([5, 6, 7], 0)).toBeNull();
    expect(PAST_MIN).toBe(4);
    expect(pastSpan([5, 6, 7, 20], 0)).toEqual({ lo: 5, hi: 20 });
    expect(pastSpan([5, 6, 18, 20], 10)).toEqual({ lo: 18, hi: 20 });
    expect(leftOf(pastSpan([5, 6, 7, 20], 25)!, 25)).toEqual({ kind: 'late' });
  });
  it('from the model only when one level is clearly ahead', () => {
    expect(guessSpan([0, 0.3, 0.4, 0.3, 0])).toBeNull();
    expect(guessSpan([0, 0.1, 0.8, 0.1, 0])).toEqual({ lo: 5, hi: 15 });
    expect(guessSpan([1])).toBeNull();
  });
  it('from the steps alone once one is done: where they say too little, nothing older speaks for them', () => {
    // One of three is done after ten minutes, the second has run for eight: between 2 and 32 minutes are left.
    const wide = { done: 1, total: 3, doneMin: 10, stepMin: 8 };
    expect(leftOf(stepsSpan(wide)!, 18)).toBeNull();
    const facts = { ranMin: 18, past: [], levels: null, score: {} };
    // Said at the start, five to fifteen minutes in all: it would read "taking longer than usual".
    const levels = [0, 0.1, 0.8, 0.1, 0];
    expect(estimateOf({ ...facts, steps: null, levels })?.left).toEqual({ kind: 'late' });
    expect(estimateOf({ ...facts, steps: wide, levels })).toBeNull();
    // Earlier tasks of 19 and 20 minutes: a minute or two left, with a whole step still to come.
    const past = [17, 18, 19, 20];
    expect(estimateOf({ ...facts, steps: null, past })).toMatchObject({ from: 'past', left: { kind: 'range', lo: 1, hi: 2 } });
    expect(estimateOf({ ...facts, steps: wide, past })).toBeNull();
    // Every step is done: nothing says how long the end takes, least of all a guess from the start.
    expect(estimateOf({ ...facts, ranMin: 3, steps: { done: 3, total: 3, doneMin: 3, stepMin: 0 }, levels })).toBeNull();
    // Before the first one is done the steps say nothing yet, so nothing is contradicted.
    expect(estimateOf({ ...facts, ranMin: 1, steps: { done: 0, total: 3, doneMin: 0, stepMin: 1 }, levels })).toMatchObject({ from: 'guess' });
  });
  it('is hidden from the fourth judged range on when fewer than 6 of 10 were right', () => {
    expect(trusted(undefined)).toBe(true);
    expect(trusted({ hits: 0, total: 3 })).toBe(true);
    expect(trusted({ hits: 2, total: 4 })).toBe(false);
    expect(trusted({ hits: 6, total: 10 })).toBe(true);
    expect(trusted({ hits: 5, total: 10 })).toBe(false);
    expect(estimateOf({ ranMin: 0, steps: null, past: [1, 9, 60, 300], levels: null, score: {} })?.show ?? false).toBe(false);
  });
});

describe('calm', () => {
  const about = (m: number): Left => ({ kind: 'about', m });
  it('changes at most once a minute', () => {
    let c = calm(CALM, about(10), 0);
    c = calm(c, about(5), HOLD_MS - 1);
    expect(c.shown).toEqual(about(10));
    c = calm(c, about(5), HOLD_MS);
    expect(c.shown).toEqual(about(5));
  });
  it('goes up once, only after two minutes of the same news, and then says it takes longer', () => {
    let c = calm(CALM, about(5), 0);
    c = calm(c, about(10), 100_000);
    expect(c.shown).toEqual(about(5));
    c = calm(c, about(10), 100_000 + RISE_MS - 1);
    expect(c.shown).toEqual(about(5));
    c = calm(c, about(10), 100_000 + RISE_MS);
    expect(c.shown).toEqual(about(10));
    c = calm(c, about(20), 400_000);
    c = calm(c, about(20), 400_000 + RISE_MS);
    expect(c.shown).toEqual({ kind: 'late' });
  });
  it('a time nobody stands behind goes at once, and does not come back higher by a way around', () => {
    let c = calm(CALM, about(5), 0);
    c = calm(c, null, 1);
    expect(c.shown).toBeNull();
    c = calm(c, about(10), 2);
    expect(c.shown).toBeNull();
    c = calm(c, about(10), 1 + HOLD_MS);
    expect([c.shown, c.rises]).toEqual([about(10), 1]);
  });
  it('is the same object when nothing changed', () => {
    const c = calm(CALM, about(5), 0);
    expect(calm(c, about(5), 500_000)).toBe(c);
  });
});
