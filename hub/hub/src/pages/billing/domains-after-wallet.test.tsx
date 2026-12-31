// Vitest: the wallet's forecast says of each domain whether the wallet pays for it, as the API answered. After money has
// arrived that answer is asked for again together with the balance: an earlier one would still say that the new balance
// does not cover the domain.
// eslint-disable-next-line no-restricted-imports -- a test harness for the hooks, not page code
import { QueryClientProvider } from '@tanstack/react-query';
import { act, render, screen } from '@testing-library/react';
import { beforeEach, expect, it } from 'vitest';
import { queryClient } from '@core/query';
import { boot, onFetch, settle } from '@core/test/env';
import { type WalletRead, useBalance, walletChanged, walletCredited } from './data';
import { useOwnDomains } from './domains.data';

const flush = async (): Promise<void> => {
  for (let i = 0; i < 30; i++) await settle();
};

let wallet: WalletRead = { isLoading: false, refetch: () => undefined };
function Probe() {
  const b = useBalance();
  const { rows } = useOwnDomains(true);
  wallet = b;
  return <p data-testid="seen">{`${b.data ? b.data.general : 'pending'} ${rows.map((r) => `${r.host} ${r.covered}`).join()}`}</p>;
}

let general = '5.00';
let coverage = 'covers_nothing';
beforeEach(() => {
  boot();
  queryClient.clear();
  general = '5.00';
  coverage = 'covers_nothing';
  onFetch((c) =>
    c.url.includes('/wallet/balances')
      ? { status: 200, body: { statusCode: 200, data: { general_balance: general, referral_credit: '0.00' } } }
      : c.url.includes('/domains')
        ? { status: 200, body: { statusCode: 200, data: { items: [{ id: 'd1', name: 'ada.dev', status: 'active', expires_at: '2027-02-01T09:00:00Z', renewal: { will_renew: true, renews_at: '2027-01-04T09:00:00Z', charge_cents: 1699, renew_lead_days: 28, wallet_coverage: coverage } }] } } }
        : { status: 200, body: { data: [] } },
  );
});

it.each([
  ['a verified credit', () => walletCredited(wallet)],
  ['a wallet that changed', () => walletChanged(wallet)],
])('%s: the domains are read again with the balance', async (_what, change) => {
  render(<QueryClientProvider client={queryClient}><Probe /></QueryClientProvider>);
  await act(flush);
  expect(screen.getByTestId('seen').textContent).toBe('5.00 ada.dev false');
  general = '70.00';
  coverage = 'covers_term';
  await act(async () => { await change(); await flush(); });
  expect(screen.getByTestId('seen').textContent).toBe('70.00 ada.dev true');
});
