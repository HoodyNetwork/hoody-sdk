// Vitest: the Bare metal view's logic (the Bare metal view under Plans & billing).
import { describe, expect, it } from 'vitest';
import { countryFlag } from '@kit';
import { listings, reservations } from './fixtures';
import { bareFromCents, coresPair, delivery, fromDollars, fromTerm, machinesIn, money, oneOfEach, overdue, rowOf, shortfall, termFor, units, type Listing, type Term } from './logic';

describe('bare metal logic', () => {
  it('the Cores / threads cell: both when they differ, the cores alone otherwise, "— / 8" with threads only, empty with neither', () => {
    expect(coresPair({ cores: 4, threads: 8 })).toBe('4 / 8');
    expect(coresPair({ cores: 4, threads: 4 })).toBe('4');
    expect(coresPair({ cores: 4, threads: null })).toBe('4');
    expect(coresPair({ cores: null, threads: 8 })).toBe('— / 8');
    expect(coresPair({ cores: null, threads: null })).toBe('');
  });
  it('prices from the cheapest first payment', () => {
    expect(fromTerm(listings[2]!)?.totalCents).toBe(22800);
    expect(fromTerm({ terms: [] })).toBeNull();
    expect(fromDollars(listings[2]!)).toBe(228);
    expect(fromDollars({ terms: [] })).toBeNull();
  });
  it('the price filter value keeps the cents: $9.99 is under 10 and $10.49 is over it', () => {
    const at = (totalCents: number) => fromDollars({ terms: [{ ...fromTerm(listings[2]!)!, totalCents }] });
    expect(at(999)).toBe(9.99);
    expect(at(999)!).toBeLessThan(10);
    expect(at(1049)).toBe(10.49);
    expect(at(1049)!).toBeGreaterThan(10);
    expect(at(1000)).toBe(10);
  });
  it('picks the term by days, else the shortest', () => {
    expect(termFor(listings[0]!, '90')?.days).toBe(90);
    expect(termFor(listings[0]!, 'x')?.days).toBe(30);
    expect(termFor({ terms: [] }, '30')).toBeNull();
  });
  it('words for money, delivery, flags and balance', () => {
    expect(money(3900)).toBe('$39');
    expect(money(3950)).toBe('$39.50');
    expect(delivery(0)).toEqual({ k: 'now' });
    expect(delivery(72)).toEqual({ k: 'days', n: 3 });
    expect(delivery(null)).toEqual({ k: 'unknown' });
    expect(countryFlag('DE')).not.toBe('');
    expect(countryFlag('xx1')).toBe('');
    expect(shortfall(1000, 2500)).toEqual({ ok: false, shortBy: 1500 });
    expect(shortfall(null, 2500)).toBeNull();
  });
  it('marks only pending reservations past their date overdue', () => {
    const now = Date.now();
    expect(reservations.filter((r) => overdue(r, now)).map((r) => r.id)).toEqual(['r02']);
  });
});

describe('oneOfEach', () => {
  const [a, b] = [listings[0]!, listings[1]!];
  const stock = (id: string, over: Partial<Listing> = {}): Listing => ({ ...a, id, name: `server ${id}`, stockLeft: null, ...over });
  it('puts equal machines on one row with their number, where the first of them stood', () => {
    const rows = oneOfEach([stock('1'), b, stock('2', { datacenter: 'another hall' }), stock('3')]);
    expect(rows.map((l) => [units(l), l.stockLeft])).toEqual([[3, 3], [1, b.stockLeft]]);
    expect(rows[0]!.same).toEqual(['1', '2', '3']);
    expect(rows[0]!.same).toContain(rows[0]!.id);
    expect(rows[1]).toBe(b);
    expect(machinesIn(rows)).toBe(4);
  });
  it('keeps machines apart that differ in the price, the place, the disks or the code', () => {
    const t = a.terms[0]!;
    const all = [stock('1'), stock('2', { terms: [{ ...t, totalCents: t.totalCents + 1 }] }), stock('3', { city: 'Elsewhere' }), stock('4', { disks: [] }), stock('5', { terms: a.terms.map((x) => ({ ...x, code: { percentOff: 5, listCents: 1, renewCents: 1, today: true, name: null } })) })];
    expect(oneOfEach(all)).toEqual(all);
  });
  it('adds up the numbers the rows give, never mixes in a sold one, and invents none for a pre-order', () => {
    expect(oneOfEach([stock('1', { stockLeft: 2 }), stock('2'), stock('3', { stockLeft: 0 })]).map((l) => l.stockLeft)).toEqual([3, 0]);
    expect(oneOfEach([stock('1', { kind: 'offer' }), stock('2', { kind: 'offer' })]).map((l) => l.stockLeft)).toEqual([null]);
  });
  it('offers the same machine while it is there, and finds the row of each', () => {
    const all = ['1', '2', '3', '4'].map((id) => stock(id));
    const [row] = oneOfEach(all);
    const other = all.find((l) => l.id !== row!.id)!;
    expect(oneOfEach([...all].reverse())[0]!.id).toBe(row!.id);
    expect(oneOfEach(all.filter((l) => l !== other))[0]!.id).toBe(row!.id);
    expect(oneOfEach(all.filter((l) => l.id !== row!.id))[0]!.id).not.toBe(row!.id);
    expect(rowOf([row!], other.id)).toBe(row);
    // The one it offers is rented: the row of those left is still its row, down to the last.
    expect(rowOf(oneOfEach(all.filter((l) => l.id !== row!.id)), row!.id)).toMatchObject({ stockLeft: 3 });
    oneOfEach(all);
    expect(rowOf(oneOfEach([other]), row!.id)).toBe(other);
    // One that is listed apart from its former equals is no longer one of them.
    oneOfEach([row!, { ...other, city: 'Elsewhere' }]);
    expect(rowOf([other], row!.id)).toBeUndefined();
    expect(rowOf([row!], 'gone')).toBeUndefined();
    expect(rowOf([row!], undefined)).toBeUndefined();
  });
});

describe('bareFromCents', () => {
  const term = (days: number, priceCents: number | null, totalCents = priceCents ?? 0): Term => ({ days, priceCents, feeCents: null, totalCents, holdDays: null });
  it('is the cheapest 30-day rental of a buyable listing, never a setup fee or another term', () => {
    expect(bareFromCents([{ terms: [term(30, 3900), term(90, 9000)] }, { terms: [term(30, 2900, 4900)] }, { terms: [] }])).toBe(2900);
  });
  it('is null when no listing is priced by the month', () => {
    expect(bareFromCents([{ terms: [term(90, 9000)] }, { terms: [term(30, null, 100)] }, { terms: [] }])).toBeNull();
    expect(bareFromCents([])).toBeNull();
  });
});
