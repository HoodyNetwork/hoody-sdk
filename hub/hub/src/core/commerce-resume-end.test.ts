// Vitest: the notes that lead back to a purchase after Add funds (buy and pay, rent and reserve). The purchase going
// through drops its own note and no other; the note itself never counts as a payment.
import { beforeEach, expect, it } from 'vitest';
import { clearMarketResume, clearResumeOf, marketResume, paymentsSettled, setMarketResume } from './commerce';

beforeEach(() => {
  clearMarketResume();
});

it('a rent that went through drops the note of that listing, not one of another listing or of a reserve', () => {
  setMarketResume({ kind: 'stock', id: 'st1' }, '30');
  clearResumeOf('rent', 'st2');
  expect(marketResume()).toMatchObject({ id: 'st1' });
  clearResumeOf('reserve', 'st1');
  expect(marketResume()).toMatchObject({ id: 'st1' });
  clearResumeOf('rent', 'st1');
  expect(marketResume()).toBeNull();
});

it('the note of a purchase not made yet holds no payment open', () => {
  setMarketResume({ kind: 'offer', id: 'of1' }, '30');
  expect(paymentsSettled()).toBe('settled');
});
