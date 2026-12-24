// Buying a plan: every line with an amount, word for word, in every state that shows one. The expected lines
// are written out here, never worked out from the page's own code: a changed amount or sentence fails.
import { afterEach, describe, expect, it } from 'vitest';
import { cleanup, renderPage, screen, userEvent, waitFor, within } from '@app/testing';
import { linesOf, moneyLinesOf } from '@app/testing.lines';
import { resetUnknownCheckouts } from './data';
import page from './page';

afterEach(cleanup);

const PLUS = '?checkout=buy&plan=fam-plus';
const PRO = '?checkout=buy&plan=fam-pro';
const TICK = 'Tick the box to agree to the terms first.';
const NO_ROOM = 'No server of this size is free right now. Try again later.';
const HEAD = 'Plus · $10.00 / month';
const PAY = ['You pay now $10.00', 'Renews on <date> at $10.00 a month from your wallet.'];
const MONTH = [HEAD, ...PAY];
const foot = (reason: string, name = 'Plus', price = '$10.00') => `Cancel Buy ${name} for ${price} ${reason}`;
/** The footer's reason where it can be pressed is a line of its own too. */
const short = (amount: string, name?: string, price?: string) => {
  const first = `Add ${amount} to your wallet first.`;
  return [foot(first, name, price), first];
};

async function open(path: string, state?: string): Promise<HTMLElement> {
  resetUnknownCheckouts();
  await renderPage(page, { ...(state ? { state } : {}), path: `/billing${path}` });
  const dialog = await screen.findByRole('dialog', undefined, { timeout: 20000 });
  await waitFor(() => {
    expect(dialog.textContent).toMatch(/\$\d/);
    expect(dialog.textContent).not.toMatch(/Checking the price|Reading the locations/);
  }, { timeout: 20000 });
  return dialog;
}

describe('buy a plan: the amounts of the review', () => {
  const CASES: [name: string, state: string | undefined, path: string, lines: string[]][] = [
    ['the wallet covers it', undefined, PLUS, [...MONTH, 'Wallet balance now: $42.50', 'Wallet balance after: $32.50', foot(TICK)]],
    ['the wallet is short', 'wallet-short', PLUS, [...MONTH, 'Wallet balance now: $8.80', 'Short by: $1.20', ...short('$1.20')]],
    ['no room', 'quote-noroom', PLUS, [...MONTH, 'Wallet balance now: $42.50', 'Wallet balance after: $32.50', foot(NO_ROOM)]],
    ['no room, and the wallet is short', 'quote-noroom-short', PLUS, [...MONTH, 'Wallet balance now: $8.80', 'Short by: $1.20', foot(NO_ROOM)]],
    ['the server limit is reached', 'quote-limit', PLUS, [HEAD]],
    ['a plan with terms, monthly', 'plans-terms', `${PLUS}&term=1`, [...PAY, 'Wallet balance now: $42.50', 'Wallet balance after: $32.50', foot(TICK)]],
    ['a plan with terms, yearly', 'plans-terms', `${PLUS}&term=12`, [
      'You pay now $100.00', 'Paid until <date> ($8.33/mo).', "Renews yearly from your wallet ($100.00 at today's rate).",
      'Plan (12 months): $120.00', 'Savings (2 months free): −$20.00', 'Wallet balance now: $42.50', 'Short by: $57.50', ...short('$57.50', 'Plus', '$100.00'),
    ]],
    ['a bigger plan, quarterly', 'checkout-terms-medium', `${PRO}&term=3`, [
      'You pay now $71.25', 'Paid until <date> ($23.75/mo).', "Renews quarterly from your wallet ($71.25 at today's rate).",
      'Plan (3 months): $75.00', 'Savings (5% off): −$3.75', 'Wallet balance now: $42.50', 'Short by: $28.75', ...short('$28.75', 'Pro', '$71.25'),
    ]],
    ['a bigger plan, yearly', 'checkout-terms-medium', `${PRO}&term=12`, [
      'You pay now $250.00', 'Paid until <date> ($20.83/mo).', "Renews yearly from your wallet ($250.00 at today's rate).",
      'Plan (12 months): $300.00', 'Savings (2 months free): −$50.00', 'Wallet balance now: $42.50', 'Short by: $207.50', ...short('$207.50', 'Pro', '$250.00'),
    ]],
    ['referral credit pays all of it', 'checkout-referral-covers', PLUS, [
      ...MONTH, 'Wallet balance now: $5.00', 'Referral credit (used first): $10.00', 'Wallet balance after: $5.00', foot(TICK),
    ]],
    ['referral credit pays a part, still short', 'checkout-referral-partial', PLUS, [
      ...MONTH, 'Wallet balance now: $5.00', 'Referral credit (used first): $4.00', 'Short by: $1.00', ...short('$1.00'),
    ]],
    ['referral credit first, the wallet the rest', 'checkout-referral-split', PLUS, [
      ...MONTH, 'Wallet balance now: $10.00', 'Referral credit (used first): $5.00', 'Wallet balance after: $5.00', foot(TICK),
    ]],
    ['referral credit not readable', 'checkout-referral-malformed', PLUS, [...MONTH, 'Wallet balance now: $5.00', 'Short by: $5.00', ...short('$5.00')]],
    ['wallet balance not readable', 'checkout-referral-nogeneral', PLUS, [...MONTH, foot('Couldn’t read your balance.')]],
  ];
  it.each(CASES)('%s', async (_name, state, path, lines) => {
    const dialog = await open(path, state);
    await waitFor(() => expect(moneyLinesOf(dialog)).toEqual(lines), { timeout: 10000 });
  }, 60_000);
});

describe('buy a plan: the amounts of the answer', () => {
  const send = async (state: string): Promise<HTMLElement> => {
    const dialog = await open(PLUS, state);
    const user = userEvent.setup();
    await user.click(within(dialog).getByRole('checkbox', { name: /^I understand/ }));
    await user.click(within(dialog).getByRole('button', { name: /^Buy Plus/ }));
    return dialog;
  };
  const CASES: [name: string, state: string, lines: string[]][] = [
    ['bought', 'send-done', ['Charged $10.00 to your wallet on <date>.']],
    ['bought with referral credit', 'checkout-referral-split', ['Charged $10.00 to your wallet on <date>.']],
    ['made earlier', 'send-already', ['This request was already made on <date> and charged $10.00 then. Nothing new was charged now.']],
    ['charged, the setup failed', 'send-setup-failed', ['Setup failed We charged $10.00 to your wallet, but setting up your server failed. Give support this reference.']],
    ['the price moved', 'send-requote', [
      HEAD, 'The price changed to $14.00. Nothing was charged. Review the new total, then confirm again.', ...PAY,
      'Wallet balance now: $42.50', 'Wallet balance after: $32.50', foot(TICK),
    ]],
    // The refusal names the newer balance: the wallet shows that one, the one the missing amount is counted from.
    ['the wallet was too low at the press', 'send-funds', [...MONTH, 'Wallet balance now: $8.80', 'Short by: $1.20', ...short('$1.20')]],
    // The refusal names none: the balance read before is proven wrong, so none is said until it is read again.
    ['the wallet was too low at the press, and no newer balance is known', 'send-funds-bare', [...MONTH, foot(TICK)]],
  ];
  it.each(CASES)('%s', async (_name, state, lines) => {
    const dialog = await send(state);
    await waitFor(() => expect(moneyLinesOf(dialog)).toEqual(lines), { timeout: 20000 });
  }, 60_000);

  it('not confirmed: no amount and no word of a charge, only Check again', async () => {
    const dialog = await send('send-unknown');
    await within(dialog).findByRole('button', { name: 'Check again' }, { timeout: 20000 });
    expect(moneyLinesOf(dialog)).toEqual([]);
    expect(linesOf(dialog)).toContain("We couldn't confirm Plus This may have gone through. Check again looks up the purchase without sending it again.");
  }, 60_000);
});
