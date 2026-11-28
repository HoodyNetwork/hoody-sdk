// Vitest: a reservation's ledger adds up like the order footer's: one line with cents gives every line cents ($27.00,
// $0.99, $27.99), never a mix of "$27" and "$0.99".
import { describe, expect, it } from 'vitest';
import { reservationMoney } from './logic';

describe('reservation ledger', () => {
  it('a whole-dollar rental beside a fractional fee: every line shows cents', () => {
    expect(reservationMoney({ rentalCents: 2700, setupFeeCents: 99 }, 2799)).toEqual({ rental: '$27.00', setup: '$0.99', paid: '$27.99' });
  });
  it('whole dollars throughout stay whole; an amount not sent is empty', () => {
    expect(reservationMoney({ rentalCents: 2700, setupFeeCents: 300 }, 3000)).toEqual({ rental: '$27', setup: '$3', paid: '$30' });
    expect(reservationMoney({ rentalCents: null, setupFeeCents: 99 }, null)).toEqual({ rental: '', setup: '$0.99', paid: '' });
  });
});
