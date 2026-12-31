// A listing's delivery words count their hours: a server delivered within one hour read "within 1 hours".
import { expect, it } from 'vitest';
import { makeT } from '@kit/strings';
import { listingRules } from '@core';
import { deliveryOf, type Listing } from './logic';
import { deliveryLine, placeLine } from './parts/Detail.pure';
import { deliveryCell } from './parts/words';
import strings from './strings.en.json';

const t = makeT(strings);
const listing = (deliveryHours: number): Listing => ({ deliveryHours, setupMinutes: null, country: '', city: '' }) as unknown as Listing;

it('one hour is "1 hour"; more are "N hours"', () => {
  expect(deliveryLine(t, listing(1))).toBe('Delivered within 1 hour of payment.');
  expect(deliveryLine(t, listing(5))).toBe('Delivered within 5 hours of payment.');
  expect(placeLine(t, listing(1))).toBe('delivered in about 1 hour');
  expect(placeLine(t, listing(5))).toBe('delivered in about 5 hours');
});

it('only one in stock that is for sale is instant, and no setup comes after it', () => {
  const of = (kind: 'stock' | 'offer', terms: number) => ({ kind, terms: Array.from({ length: terms }, () => ({})), deliveryHours: 0, setupMinutes: 15, country: '', city: '' }) as unknown as Listing;
  expect(deliveryLine(t, of('stock', 1))).toBe(listingRules.instantPromise.review);
  expect(placeLine(t, of('stock', 1))).toBe(strings['header.delivery.now']);
  for (const l of [of('stock', 0), of('offer', 1)]) for (const said of [deliveryLine(t, l), placeLine(t, l), deliveryCell(t, deliveryOf(l))]) expect(said).not.toMatch(/instant|seconds|voucher/i);
  expect(deliveryLine(t, of('offer', 1))).toBe('Delivered within 1 hour of payment. Then about 15 minutes of setup.');
});
