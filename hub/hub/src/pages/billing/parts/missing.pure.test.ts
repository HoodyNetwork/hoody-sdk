// The amount that is named must be enough in whatever order the payments of one moment are made, and not a cent more than that.
import { describe, expect, it } from 'vitest';
import { type Payment, stillNeeded } from './missing.pure';

const usd = (n: number, domain = false): Payment => ({ cents: n * 100, ...(domain ? { domain } : {}) });
const need = (asked: Payment, others: readonly Payment[], own: number, credit = 0) => stillNeeded(asked, others, own * 100, credit * 100) / 100;

describe('several payments at one moment', () => {
  it('counts a dearer one that the added money would let go first', () => {
    expect(need(usd(30), [usd(30), usd(60)], 50)).toBe(70);
    expect(need(usd(60), [usd(30), usd(30)], 50)).toBe(70);
  });
  it('counts a domain that is paid by the same wallet', () => {
    expect(need(usd(60), [usd(17, true)], 50)).toBe(27);
  });
  it('one that the wallet can\'t pay takes nothing from those it can', () => {
    expect(need(usd(10), [usd(100)], 50)).toBe(0);
    expect(need(usd(100), [usd(10)], 50)).toBe(60);
  });
  it('two rentals that are tried again need both amounts', () => {
    expect(need(usd(60), [usd(60)], 50)).toBe(70);
  });
  it('alone it needs only its own price, and all that is missing from before', () => {
    expect(need(usd(60), [], 50)).toBe(10);
    expect(need(usd(60), [], 60)).toBe(0);
    expect(need(usd(60), [], -20)).toBe(80);
    expect(need(usd(0), [usd(60)], 0)).toBe(0);
  });
  it('referral credit pays servers, never a domain', () => {
    expect(need(usd(10), [], 0, 10)).toBe(0);
    expect(need(usd(10, true), [], 0, 10)).toBe(10);
    // The domain takes the wallet's own money only, the server the credit first.
    expect(need(usd(20), [usd(10, true)], 10, 10)).toBe(10);
  });
  it('with more sums than can be gone through all the others count', () => {
    const many = Array.from({ length: 40 }, (_, i) => ({ cents: 1000 + i * i * 7 }));
    expect(stillNeeded({ cents: 500 }, many, 0)).toBe(500 + many.reduce((n, x) => n + x.cents, 0));
  });
});

/** Every order of these payments. */
const orders = <T,>(all: readonly T[]): T[][] => (all.length ? all.flatMap((x, i) => orders(all.filter((_, j) => j !== i)).map((rest) => [x, ...rest])) : [[]]);
/** Whether `asked` is paid when the wallet is asked in this order and passes over what it can't pay. */
const isPaid = (order: readonly Payment[], asked: Payment, own: number, credit: number): boolean => {
  for (const x of order) {
    const gift = x.domain ? 0 : Math.min(credit, x.cents);
    if (x.cents - gift > own) { if (x === asked) return false; continue; }
    if (x === asked) return true;
    own -= x.cents - gift;
    credit -= gift;
  }
  return false;
};

it('is enough in every order, and a cent less is not', () => {
  // A small fixed sequence instead of chance: a failure can be repeated.
  let seed = 1229;
  const next = (n: number): number => (seed = (seed * 48271) % 2147483647) % n;
  for (let round = 0; round < 1500; round++) {
    const all: Payment[] = Array.from({ length: 1 + next(5) }, () => ({ cents: 1 + next(12), domain: next(4) === 0 }));
    const own = next(25), credit = next(3) ? 0 : next(12);
    const every = orders(all);
    for (const asked of all) {
      const add = stillNeeded(asked, all.filter((x) => x !== asked), own, credit);
      const say = JSON.stringify({ all, asked, own, credit, add });
      expect(every.every((o) => isPaid(o, asked, own + add, credit)), say).toBe(true);
      if (add > 0) expect(every.every((o) => isPaid(o, asked, own + add - 1, credit)), say).toBe(false);
    }
  }
});
