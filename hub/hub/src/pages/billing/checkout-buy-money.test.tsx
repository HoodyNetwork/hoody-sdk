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
/** Today, what the wallet says, then what comes after. */
const month = (...wallet: string[]) => ['Today: $10.00', ...wallet, 'Renews each month: $10.00'];
const COVERED = ['In your wallet: $42.50', 'Left after this: $32.50'];
/** Less than the smallest payment is missing: the receipt says so, and what becomes of the rest. */
const REST = 'The smallest card payment is $5.00. The rest stays in your wallet.';
const missing = (has: string, amount: string, rest?: string) => [`In your wallet: ${has}`, `Missing: ${amount}`, ...(rest ? [`Missing: ${rest}`] : [])];
const foot = (reason: string, name = 'Plus', price = '$10.00') => `Cancel Get ${name} for ${price} ${reason}`;
/** The agreement opens ticked: with the wallet covering it, nothing stands beside the button. */
const READY = 'Cancel Get Plus for $10.00';
/** With too little in the wallet the main button adds the money, and nothing beside it says so again. */
const short = (added: string) => `Cancel Add ${added}`;
/** The terms to choose from, each with its own price. */
/** As hoody.com sells it: the usual sample. */
const SOLD_TERMS = ['Monthly $10.00', 'Every 6 months $57.00 5% off', 'Yearly $108.00 10% off'];
const PLUS_TERMS =['Monthly $10.00', 'Yearly $100.00 2 months free'];
const PRO_TERMS = ['Monthly $25.00', 'Quarterly $71.25 5% off', 'Yearly $250.00 2 months free'];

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
    ['the wallet covers it', undefined, PLUS, [...SOLD_TERMS, ...month(...COVERED), READY]],
    ['the wallet is short', 'wallet-short', PLUS, [...month(...missing('$8.80', '$1.20', REST)), short('$5.00')]],
    ['no room', 'quote-noroom', PLUS, [...month(...COVERED), foot(NO_ROOM)]],
    ['no room, and the wallet is short', 'quote-noroom-short', PLUS, [...month(...missing('$8.80', '$1.20')), foot(NO_ROOM)]],
    ['the server limit is reached', 'quote-limit', PLUS, ['Plus · $10.00 / month PLUS']],
    ['a plan with terms, monthly', 'plans-terms', `${PLUS}&term=1`, [...PLUS_TERMS, ...month(...COVERED), READY]],
    ['a plan with terms, yearly', 'plans-terms', `${PLUS}&term=12`, [
      ...PLUS_TERMS, 'Plan (12 months): $120.00', 'Yearly · 2 months free: −$20.00', 'Today: $100.00',
      ...missing('$42.50', '$57.50'), 'Per month: $8.33', 'Renews each year: $100.00', short('$57.50'),
    ]],
    ['a bigger plan, quarterly', 'checkout-terms-medium', `${PRO}&term=3`, [
      ...PRO_TERMS, 'Plan (3 months): $75.00', 'Quarterly · 5% off: −$3.75', 'Today: $71.25',
      ...missing('$42.50', '$28.75'), 'Per month: $23.75', 'Renews every 3 months: $71.25', short('$28.75'),
    ]],
    ['a bigger plan, yearly', 'checkout-terms-medium', `${PRO}&term=12`, [
      ...PRO_TERMS, 'Plan (12 months): $300.00', 'Yearly · 2 months free: −$50.00', 'Today: $250.00',
      ...missing('$42.50', '$207.50'), 'Per month: $20.83', 'Renews each year: $250.00', short('$207.50'),
    ]],
    ['referral credit pays all of it', 'checkout-referral-covers', PLUS, [
      ...month('Referral credit, used first: $10.00', 'In your wallet: $5.00', 'Left after this: $5.00'), READY,
    ]],
    ['referral credit pays a part, still short', 'checkout-referral-partial', PLUS, [
      ...month('Referral credit, used first: $4.00', ...missing('$5.00', '$1.00', REST)), short('$5.00'),
    ]],
    ['referral credit first, the wallet the rest', 'checkout-referral-split', PLUS, [
      ...month('Referral credit, used first: $5.00', 'In your wallet: $10.00', 'Left after this: $5.00'), READY,
    ]],
    ['referral credit not readable', 'checkout-referral-malformed', PLUS, [...month(...missing('$5.00', '$5.00')), short('$5.00')]],
    ['wallet balance not readable', 'checkout-referral-nogeneral', PLUS, [...month(), foot('Couldn’t read your balance.')]],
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
    expect(within(dialog).getByRole('checkbox', { name: /^I understand/ })).toBeChecked();
    await user.click(within(dialog).getByRole('button', { name: /^Get Plus/ }));
    return dialog;
  };
  const CASES: [name: string, state: string, lines: string[]][] = [
    ['bought', 'send-done', ['Paid $10.00']],
    ['bought with referral credit', 'checkout-referral-split', ['Paid $10.00']],
    ['made earlier', 'send-already', [
      'This request was already made on <date> and charged $10.00 then. Nothing new was charged now.', 'Paid earlier $10.00',
    ]],
    ['charged, the setup failed', 'send-setup-failed', ['Setup failed We charged $10.00 to your wallet, but setting up your server failed. Give support this reference.']],
    ['the price moved', 'send-requote', [
      'The price changed to $14.00. Nothing was charged. Review the new total, then confirm again.', ...month(...COVERED), foot(TICK),
    ]],
    // The refusal names the newer balance: the wallet shows that one, the one the missing amount is counted from.
    ['the wallet was too low at the press', 'send-funds', [...month(...missing('$8.80', '$1.20', REST)), short('$5.00')]],
    // The refusal names none: the balance read before is proven wrong, so none is said until it is read again.
    ['the wallet was too low at the press, and no newer balance is known', 'send-funds-bare', [...month(), foot(TICK)]],
  ];
  it.each(CASES)('%s', async (_name, state, lines) => {
    const dialog = await send(state);
    await waitFor(() => expect(moneyLinesOf(dialog)).toEqual(lines), { timeout: 20000 });
  }, 60_000);

  it('not confirmed: no amount and no word of a charge, only Check again', async () => {
    const dialog = await send('send-unknown');
    await within(dialog).findByRole('button', { name: 'Check again' }, { timeout: 20000 });
    expect(moneyLinesOf(dialog)).toEqual([]);
    const said = linesOf(dialog).join('\n');
    expect(said).toContain('Your order for Plus was sent, but no answer came back.');
    expect(said).not.toMatch(/charged/i);
  }, 60_000);
});
