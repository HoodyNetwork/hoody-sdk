// What the menu says of buying a domain: nothing until the API says that buying is switched on; then the lowest first year of all endings on
// sale, and whether every year after it costs the same.
import { act, cleanup, render } from '@testing-library/react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import type { Tld } from './logic';
import { useBuying } from './buying';

const read = vi.hoisted(() => ({ data: undefined as unknown, purchase: true as boolean | null | undefined }));
vi.mock('./data', () => ({ useTlds: () => ({ data: read.data }), useLimits: () => ({ data: read.purchase === undefined ? undefined : { purchase: read.purchase } }) }));

const NOW = Date.parse('2026-12-30T12:00:00Z');
const tld = (name: string, registerCents: number | null, renewCents: number | null, off?: { cents: number; endsAt: string }) => ({
  tld: name, registerCents, renewCents, discount: off ? { registerCents: off.cents, listRegisterCents: registerCents, endsAt: off.endsAt } : null,
}) as unknown as Tld;
let said: ReturnType<typeof useBuying>;
function Says() {
  said = useBuying();
  return null;
}
const lowest = (data: Tld[] | undefined) => {
  read.data = data;
  render(<Says />);
  return said;
};

beforeEach(() => { vi.useFakeTimers({ now: NOW }); read.purchase = true; });
afterEach(() => { cleanup(); vi.useRealTimers(); });

it.each([[false], [null], [undefined]])('buying is off, or nobody knows (%s): nothing is said, not even a price', (purchase) => {
  read.purchase = purchase;
  expect(lowest([tld('com', 1899, 1899)])).toBeNull();
});

it('buying is on and no price is known, or nothing is on sale: no price', () => {
  expect(lowest(undefined)).toEqual({ price: '', firstOnly: false });
  expect(lowest([tld('com', null, 1899)])).toEqual({ price: '', firstOnly: false });
});

it('takes the lowest first year; the same every year after it', () => {
  expect(lowest([tld('com', 1899, 1899), tld('link', 899, 899), tld('gone', null, 100)])).toEqual({ price: '$8.99', firstOnly: false });
});

it('a first year that is cheaper than those after it is said as one, and so is one whose renewal is not known', () => {
  expect(lowest([tld('com', 1899, 1899), tld('xyz', 1499, 1499, { cents: 199, endsAt: '2027-01-20T00:00:00Z' })])).toEqual({ price: '$1.99', firstOnly: true });
  expect(lowest([tld('com', 1899, null)])).toEqual({ price: '$18.99', firstOnly: true });
});

it('a discount that ends while the menu stands open is not offered any longer', () => {
  expect(lowest([tld('com', 1899, 1899), tld('xyz', 1999, 1999, { cents: 199, endsAt: '2026-12-30T12:05:00Z' })])?.price).toBe('$1.99');
  act(() => { vi.advanceTimersByTime(6 * 60_000); });
  expect(said).toEqual({ price: '$18.99', firstOnly: false });
});
