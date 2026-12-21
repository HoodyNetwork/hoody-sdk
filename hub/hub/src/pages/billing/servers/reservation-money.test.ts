// Vitest: a reservation's ledger adds up like the order footer's: one line with cents gives every line cents ($27.00,
// $0.99, $27.99), never a mix of "$27" and "$0.99". In a right-to-left language each amount reads left to right.
import { afterEach, describe, expect, it } from 'vitest';
import { installLanguage } from '@kit/lang';
import { money, reservationMoney } from './logic';

describe('reservation ledger', () => {
  // The right-to-left case installs Arabic: English again after every test, whatever the order.
  afterEach(() => {
    installLanguage('en', null, []);
  });
  it('a whole-dollar rental beside a fractional fee: every line shows cents', () => {
    expect(reservationMoney({ rentalCents: 2700, setupFeeCents: 99 }, 2799)).toEqual({ rental: '$27.00', setup: '$0.99', paid: '$27.99' });
  });
  it('whole dollars throughout stay whole; an amount not sent is empty', () => {
    expect(reservationMoney({ rentalCents: 2700, setupFeeCents: 300 }, 3000)).toEqual({ rental: '$27', setup: '$3', paid: '$30' });
    expect(reservationMoney({ rentalCents: null, setupFeeCents: 99 }, null)).toEqual({ rental: '', setup: '$0.99', paid: '' });
  });
  // It switches the Hub's language; afterEach puts English back.
  it('right to left: every amount is isolated (LRI…PDI), as billing\'s are; an amount not sent stays empty', () => {
    installLanguage('ar', {}, ['ar']);
    expect(money(3900)).toBe('⁦$39⁩');
    expect(money(3950)).toBe('⁦$39.50⁩');
    expect(money(null)).toBe('');
    expect(reservationMoney({ rentalCents: 2700, setupFeeCents: 99 }, 2799)).toEqual({ rental: '⁦$27.00⁩', setup: '⁦$0.99⁩', paid: '⁦$27.99⁩' });
  });
});
