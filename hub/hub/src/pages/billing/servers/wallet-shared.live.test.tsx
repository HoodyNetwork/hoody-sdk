// Vitest: Bare metal's own reads follow a change made elsewhere on the page, through the real core. A wallet change
// (walletChanged: a purchase completed, a credit verified, a bonus granted) reads Bare metal's balance again too, so
// its header and order footer never keep the earlier balance until their own 30 s refresh. A reservation bought in this tab
// (reservationsChanged) starts the mounted reservations walk again, so it shows without a reload.
// eslint-disable-next-line no-restricted-imports -- a test harness for the hooks, not page code
import { QueryClientProvider } from '@tanstack/react-query';
import { act, render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it } from 'vitest';
import { queryClient } from '@core/query';
import { boot, onFetch, settle } from '@core/test/env';
import { useBalance as useBillingBalance, walletChanged } from '../data';
import { reservationsChanged, useBalance, useReservations } from './data';

const flush = async (): Promise<void> => {
  for (let i = 0; i < 30; i++) await settle();
};

function BalanceProbe() {
  const b = useBalance();
  return <p data-testid="market">{b.data ? String(b.data.general) : b.isError ? 'error' : 'pending'}</p>;
}
const billing = { refetch: (): unknown => undefined };
function BillingProbe() {
  const b = useBillingBalance();
  billing.refetch = b.refetch;
  return <p data-testid="billing">{b.data ? b.data.general : 'pending'}</p>;
}
function ResProbe() {
  const r = useReservations();
  return <p data-testid="res">{r.data ? r.data.rows.map((x) => x.id).join(',') || 'none' : 'pending'}</p>;
}
const mount = (ui: React.ReactNode) => render(<QueryClientProvider client={queryClient}>{ui}</QueryClientProvider>);

let general = '5.00';
let reservations: unknown[] = [];
beforeEach(() => {
  boot();
  queryClient.clear();
  general = '5.00';
  reservations = [];
  onFetch((c) =>
    c.url.includes('/wallet/balances')
      ? { status: 200, body: { statusCode: 200, data: { general_balance: general, referral_credit: '0.00' } } }
      : c.url.includes('/reservations')
        ? { status: 200, body: { statusCode: 200, data: reservations, total: reservations.length } }
        : { status: 200, body: { data: [] } },
  );
});

describe('one wallet for Billing and Bare metal', () => {
  it('a wallet change on Bare metal (a verified credit, a completed rent) reads its own balance again at once', async () => {
    // Bare metal is shown: its balance read and Billing's (the return band, the checkout drawer) are both mounted.
    mount(
      <>
        <BalanceProbe />
        <BillingProbe />
      </>,
    );
    await act(flush);
    expect(screen.getByTestId('market').textContent).toBe('500');
    general = '20.00';
    act(() => walletChanged(billing));
    await act(flush);
    expect(screen.getByTestId('billing').textContent).toBe('20.00');
    // Not after its own 30 s refresh: now, so the header and the order footer never judge on the earlier balance.
    expect(screen.getByTestId('market').textContent).toBe('2000');
  });
});

describe('a reservation bought here shows in the mounted walk', () => {
  it('an empty walk starts again on reservationsChanged and lists the new reservation', async () => {
    mount(<ResProbe />);
    await act(flush);
    expect(screen.getByTestId('res').textContent).toBe('none');
    reservations = [{ id: 'r-new', state: 'pending', days: 30, created_at: new Date().toISOString(), offer_snapshot: {} }];
    act(() => reservationsChanged());
    await act(flush);
    expect(screen.getByTestId('res').textContent).toBe('r-new');
  });
});
