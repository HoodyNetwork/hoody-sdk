// What turning auto-renew on says before it sends: what is paid now, what later and from where.
// drawn: the question changes while it is open, and only a second press may send; both exist only in the drawn dialog
import { render, screen, userEvent, waitFor } from '@app/testing';
import { makeT } from '@kit';
import { describe, expect, it, vi } from 'vitest';
import { inventory, type PlanRow } from '../inventory';
import billing from '../strings.en.json';
import type { RawSub } from '../types';
import { TurnOnDialog } from './TurnOnDialog';

const t = makeT(billing);
const now = Date.parse('2026-12-29T12:00:00Z');
const sub = (over: Partial<RawSub>, months = 1, cents = 1000): RawSub => ({
  id: 'a1b2c3d4e5f60718293a4b01', state: 'active', server_id: '6612aa0b0c0d0e0f10111213', server_name: 'n12', auto_renew: false, paid_through: '2027-01-19T12:00:00Z',
  terms: {
    termMonths: months, nextTermMonths: null, planTerms: [],
    renewal: { termMonths: months, billedMonths: months, freeMonths: 0, discountPercent: 0, listCents: cents, chargeCents: cents, savingsCents: 0, effectiveCentsPerMonth: 1000, fallsBackToMonthly: false },
  },
  ...over,
});
const OVER = { paid_through: '2026-12-29T06:00:00Z', hold_stop_at: '2026-12-30T06:00:00Z' };
/** `beside`: another server that the same wallet pays. */
function ask(raw: RawSub, wallet: number | null, beside: RawSub[] = []) {
  const onConfirm = vi.fn(), onRetry = vi.fn(() => Promise.resolve()), onAddFunds = vi.fn();
  const box = (x: RawSub, stale = false, has = wallet) => <TurnOnDialog t={t} sub={x} name="Swift Otter" now={now} wallet={has} stale={stale} onClose={() => undefined} onConfirm={onConfirm} onRetry={onRetry} onAddFunds={onAddFunds}
    row={inventory([x, ...beside], [], [], { servers: [] }, has, now).rows.find((r) => r.id === x.id) as PlanRow} />;
  const r = render(box(raw));
  return { dialog: screen.getByRole('alertdialog'), onConfirm, onRetry, onAddFunds, again: (next: RawSub, stale = false, has = wallet) => { r.rerender(box(next, stale, has)); } };
}
const press = (name: string) => userEvent.click(screen.getByRole('button', { name }));

describe('turning auto-renew on', () => {
  it('paid time over: the price is taken now, and the button says it', async () => {
    const { dialog, onConfirm } = ask(sub(OVER), 5000);
    expect(dialog).toHaveTextContent('Swift Otter: $10.00 is taken from your wallet within about a minute.');
    expect(dialog).toHaveTextContent('After that your wallet pays $10.00/mo, until you turn it off.');
    expect(onConfirm).not.toHaveBeenCalled();
    await press('Turn on, pay $10.00 now');
    expect(onConfirm).toHaveBeenCalledTimes(1);
  });

  it('not due: nothing before its day, then the price', () => {
    const { dialog } = ask(sub({}), 5000);
    expect(dialog).toHaveTextContent(/nothing is charged before Jan 19(, 2027)?\. From then on your wallet pays \$10\.00\/mo/);
    expect(screen.getByRole('button', { name: 'Turn on' })).toBeInTheDocument();
  });

  it('due with too little in the wallet: the price and what is missing', () => {
    const { dialog } = ask(sub(OVER, 1, 1000), 400);
    expect(dialog).toHaveTextContent('Swift Otter is due now and costs $10.00, paid from your wallet.');
    expect(dialog).toHaveTextContent('Your wallet is $6.00 short.');
    expect(screen.queryByRole('button', { name: /pay \$/ })).toBeNull();
  });

  it('a yearly renewal that is due, and the wallet covers one month: that month is paid now, and the button says it', () => {
    const { dialog } = ask({ ...sub(OVER, 12, 10000), plan: { price_cents_per_month: 1000 } } as RawSub, 4250);
    expect(dialog).toHaveTextContent('Swift Otter costs $100.00 for its whole term, and your wallet holds less. So one month is paid now, $10.00');
    expect(dialog).toHaveTextContent('To keep the longer term, add $57.50 first.');
    expect(screen.getByRole('button', { name: 'Turn on, pay $10.00 now' })).toBeInTheDocument();
  });

  const other = sub({ ...OVER, id: 'a1b2c3d4e5f60718293a4b02', server_id: '6612aa0b0c0d0e0f10111214', auto_renew: true }, 1, 3000);
  it('another server due as well: what is missing counts both, and nothing is said to be paid for sure', () => {
    const { dialog } = ask(sub(OVER, 1, 3000), 4000, [other]);
    expect(dialog).toHaveTextContent('$30.00 is taken from your wallet within about a minute, if it holds enough.');
    expect(dialog).toHaveTextContent('Your wallet is $20.00 short for everything that is due now');
    expect(screen.getByRole('button', { name: 'Turn on' })).toBeInTheDocument();
  });

  it('a yearly renewal, one month covered, and another server due: that month is not promised either', () => {
    const { dialog } = ask({ ...sub(OVER, 12, 10000), plan: { price_cents_per_month: 1000 } } as RawSub, 3500, [other]);
    expect(dialog).not.toHaveTextContent('one month is paid now');
    expect(dialog).toHaveTextContent(billing['switch.whenDueLonger']);
    expect(screen.getByRole('button', { name: 'Turn on' })).toBeInTheDocument();
  });

  it('money that starts to be missing while it was open is shown, and only a second press sends', async () => {
    const soon = sub({ paid_through: '2026-12-31T12:00:00Z' }, 1, 1000);
    const { dialog, onConfirm, again } = ask(soon, 5000);
    again(soon, false, 400);
    await press('Turn on');
    expect(onConfirm).not.toHaveBeenCalled();
    expect(dialog).toHaveTextContent('Your wallet is $6.00 short for that payment.');
    expect(dialog).not.toHaveTextContent(billing['servers.renewPriceMoved']);
    await press('Turn on');
    expect(onConfirm).toHaveBeenCalledTimes(1);
  });

  it('money is missing: Add funds stands right there and sends nothing; with enough there is no such button', async () => {
    const { onConfirm, onAddFunds, again } = ask(sub(OVER, 1, 1000), 400);
    await press('Add funds');
    expect(onAddFunds).toHaveBeenCalledTimes(1);
    expect(onConfirm).not.toHaveBeenCalled();
    again(sub(OVER, 1, 1000), false, 5000);
    expect(screen.queryByRole('button', { name: 'Add funds' })).toBeNull();
  });

  it('a wallet that is not read is not taken for a full one', () => {
    expect(ask(sub(OVER), null).dialog).toHaveTextContent('within about a minute, if it holds enough.');
  });

  it('a price that can\'t be read, or is an older answer: says so, reads again, and asks only once it is there', async () => {
    const { dialog, onConfirm, onRetry, again } = ask({ ...sub(OVER), terms: null }, 5000);
    expect(dialog).toHaveTextContent('We couldn\'t read what Swift Otter costs');
    await press('Try again');
    expect(onRetry).toHaveBeenCalledTimes(1);
    again(sub(OVER));
    await waitFor(() => expect(screen.getByRole('button', { name: 'Turn on, pay $10.00 now' })).toBeEnabled());
    again(sub(OVER), true);
    await press('Try again');
    expect(onRetry).toHaveBeenCalledTimes(2);
    expect(onConfirm).not.toHaveBeenCalled();
  });

  it('a price that moved while it was open is shown, and only a second press sends', async () => {
    const { dialog, onConfirm, again } = ask(sub(OVER), 5000);
    again(sub(OVER, 1, 1200));
    await press('Turn on, pay $12.00 now');
    expect(onConfirm).not.toHaveBeenCalled();
    expect(dialog).toHaveTextContent(billing['servers.renewPriceMoved']);
    await press('Turn on, pay $12.00 now');
    expect(onConfirm).toHaveBeenCalledTimes(1);
  });
});
