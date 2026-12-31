// drawn: each payment has one visible balance and only the first shortfall has a sign.
import { render, screen, within } from '@app/testing';
import { makeT, SR_ONLY } from '@kit';
import type * as Kit from '@kit';
import { formatShortDate } from '@kit/format';
import { expect, it, vi } from 'vitest';
import type * as Data from '../data';
import type { ServerRow } from '../inventory';
import billing from '../strings.en.json';
import { AccountSummary } from './AccountSummary';
import s from './Statement.module.css';

vi.mock('@kit', async (orig) => ({ ...(await orig<typeof Kit>()), useGo: () => () => undefined }));
vi.mock('../data', async (orig) => ({ ...(await orig<typeof Data>()), useBalance: () => ({ isError: false, isPending: false, data: { general: '42.50', referral: '0.00' } }) }));

const now = Date.parse('2026-12-29T12:00:00Z');
const show = (priceCents: number) => {
  const rental = {
    id: 'r1', kind: 'metal', host: 'Swift Otter', chip: { k: 'servers.chipActive' }, priceCents, paidThrough: '2027-01-11T12:00:00Z',
    renew: { on: true, needsConfirm: false, nextAt: '2027-01-10T12:00:00Z', termDays: 20 },
  } as unknown as ServerRow;
  return render(<AccountSummary t={makeT(billing)} now={now} upcoming={[rental]} />);
};

it('shows each payment and its balance in one row and marks only the first shortfall', () => {
  show(2500);
  const rows = within(screen.getByRole('list', { name: 'The next 60 days' })).getAllByRole('listitem');
  expect(rows).toHaveLength(3);
  const dates = ['2027-01-10', '2027-01-30', '2027-02-19'].map((day) => formatShortDate(day + 'T12:00:00Z'));
  ['$17.50 left', '$7.50 short', '$32.50 short'].forEach((state, i) => {
    for (const text of [dates[i]!, 'Swift Otter', '−$25.00', state]) {
      const cell = within(rows[i]!).getByText(text);
      expect(cell).toBeVisible();
      expect(cell).not.toHaveClass(SR_ONLY);
    }
  });
  expect(rows.map((r) => r.querySelectorAll(`.${s.state} svg`).length)).toEqual([0, 1, 0]);
});

it('says what the wallet holds and what is missing', () => {
  const { container } = show(2500);
  expect(container).toHaveTextContent('Your $42.50 covers Swift Otter');
  expect(container.querySelector(`.${s.need}`)).toHaveTextContent('servers need $32.50 more until');});

it('marks no payment when the wallet covers every one', () => {
  const { container } = show(1000);
  expect(container.querySelectorAll(`.${s.state} svg`)).toHaveLength(0);
  expect(container.querySelector(`.${s.need}`)).toBeNull();
});
