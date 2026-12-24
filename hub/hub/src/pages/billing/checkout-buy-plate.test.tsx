// Vitest: Buy a plan's top plate. A calm Verdict says what the purchase does, the quote's own co.newServer note, and,
// when the person has one, that the free server stays; the term and the money follow it, and the plan's spec rows are
// the What you get section under the money. Each of those facts is said once: co.newServer leaves the
// notes list, the free-server line leaves the loose hint. Every other note still shows, under the money lines. The
// other checkouts keep their "What you get" section. The money is two Ledgers: the order
// (Plan, then Charged now as the total) and the wallet (its lines, then a "Short by" warn row with the gate's number and
// the strip: the short sentence and Add funds). The money flow is untouched.
import { describe, expect, it } from 'vitest';
import { renderPage, screen, userEvent, within } from '@app/testing';
import { formatStorage } from '@kit/format';
import { cents, day } from './logic';
import { resetUnknownCheckouts } from './data';
import page from './page';
import { walletAfter, walletNow } from './parts/BuyPlan';
import strings from './strings.en.json';

async function open(path: string, confirm: string | RegExp, state?: string) {
  resetUnknownCheckouts();
  await renderPage(page, { state, path: `/billing${path}` });
  const dialog = await screen.findByRole('dialog');
  await within(dialog).findByRole('button', { name: confirm }, { timeout: 20000 });
  return dialog;
}
const openBuy = (state?: string) => open('?checkout=buy&plan=fam-plus', /^Buy Plus/, state);

const valueOf = (facts: HTMLElement, label: string) => within(facts).getByText(label).parentElement?.querySelector('dd')?.textContent ?? null;
const fill = (key: string, v: Record<string, string | number>) => Object.entries(v).reduce((s, [k, x]) => s.replace(`{{${k}}}`, String(x)), key);

const openFacts = async (dialog: HTMLElement) => {
  const trigger = within(dialog).getByRole('button', { name: strings['co.whatYouGet'] });
  await userEvent.click(trigger);
  return { trigger, facts: dialog.querySelector<HTMLElement>('[data-disclosure-panel]')! };
};

describe('Buy a plan: the top plate and What you get', () => {
  it('a calm Verdict says what the purchase does, the term and the money come next, What you get after the money', async () => {
    const dialog = await openBuy();
    const plate = within(dialog).getByRole('group', { name: 'You buy' });
    expect(plate.textContent).toContain(strings['co.newServer']);
    // The plate is one sentence: no spec facts in it.
    expect(plate.querySelector('dt')).toBeNull();
    const { trigger, facts } = await openFacts(dialog);
    expect(valueOf(facts, strings['buy.resCpu'])).toBe('3');
    expect(valueOf(facts, strings['buy.resRam'])).toBe(formatStorage(6));
    expect(valueOf(facts, strings['buy.includedAi'])).toBe(strings['plans.aiMultStandard'].replace('{{n}}', '2'));
    // The plate, then what you pay, then what you get.
    const summary = within(dialog).getByLabelText('Price and wallet');
    expect(plate.compareDocumentPosition(summary) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(summary.compareDocumentPosition(trigger) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });

  it('says "adds a new server" once: the plate has it, the notes list does not', async () => {
    const dialog = await openBuy();
    expect((dialog.textContent ?? '').split(strings['co.newServer'])).toHaveLength(2);
    for (const li of dialog.querySelectorAll('li')) expect(li.textContent).not.toContain(strings['co.newServer']);
  });

  it('what is paid later stands with the price', async () => {
    const dialog = await openBuy();
    const summary = within(dialog).getByRole('group', { name: 'You pay now' });
    // The fixture's renewal is a calendar month from now, in the page's own date format.
    const next = new Date();
    next.setUTCMonth(next.getUTCMonth() + 1);
    const renew = within(dialog).getByText(fill(strings['co.renewsFromWallet'], { date: day(next.toISOString()) ?? '', price: '$10.00' }));
    expect(summary).toContainElement(renew);
  });

  it('the free server line sits in the plate, once', async () => {
    const dialog = await openBuy();
    const plate = within(dialog).getByRole('group', { name: 'You buy' });
    const head = strings.keepsFree.split('{{server}}')[0]!;
    expect(plate.textContent).toContain(head);
    expect((dialog.textContent ?? '').split(head)).toHaveLength(2);
  });

  it('a blocked Band still comes before the plate', async () => {
    const dialog = await openBuy('quote-noroom');
    // The reasoned Confirm also carries these words as its spoken description; the Band is the one drawn copy.
    const spoken = (within(dialog).getByRole('button', { name: /^Buy Plus/ }).getAttribute('aria-describedby') ?? '').split(' ');
    const [band, ...more] = within(dialog).getAllByText(strings['buy.noRoom']).filter((el) => !spoken.includes(el.id));
    expect(more).toHaveLength(0);
    const plate = within(dialog).getByRole('group', { name: 'You buy' });
    expect(band!.compareDocumentPosition(plate) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });

  it('short: the shortfall (Short by, Add funds) comes before What you get, so it is in view without scrolling', async () => {
    const dialog = await openBuy('wallet-short');
    const warn = dialog.querySelector<HTMLElement>('[data-ledger-tone="warn"]')!;
    const facts = within(dialog).getByRole('button', { name: strings['co.whatYouGet'] });
    expect(warn.compareDocumentPosition(facts) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });

  it('an upgrade keeps its What you get section and makes no plate', async () => {
    const dialog = await open('?checkout=upgrade&sub=a1b2c3d4e5f60718293a4b01&plan=fam-pro', strings['up.confirm']);
    expect(within(dialog).getByRole('button', { name: strings['co.whatYouGet'] })).toBeTruthy();
    expect(within(dialog).queryByRole('group', { name: 'You buy' })).toBeNull();
  });
});

describe('Buy a plan: one stacked money Ledger', () => {
  const rowOf = (list: HTMLElement, label: string) => [...list.querySelectorAll(':scope > div')].find((d) => d.querySelector('dt')?.textContent === label) ?? null;

  it('You pay now says the price once, for what and where; under it the wallet before and after, no Plan row that repeats it', async () => {
    const dialog = await openBuy();
    const pay = within(dialog).getByRole('group', { name: 'You pay now' });
    expect(pay.textContent!.split('$10.00').length - 1).toBe(2); // the price, and the renewal at the same price
    expect(pay).toHaveTextContent('Plus in Frankfurt, Germany (Automatic)');
    const order = within(dialog).getByLabelText('Price and wallet');
    expect(rowOf(order, strings['co.plan'])).toBeNull();
    expect(rowOf(order, 'Wallet balance now')!.textContent).toContain('$42.50');
    expect(rowOf(order, 'Wallet balance after')!.textContent).toContain('$32.50');
    expect(order.querySelector('[data-ledger-tone="warn"]')).toBeNull();
    expect(dialog.querySelector('[data-ledger-strip]')).toBeNull();
  });

  it('short: a Short by warn row with the gate number and inline Add funds, once (no duplicate strip)', async () => {
    const dialog = await openBuy('wallet-short');
    const ledger = within(dialog).getByLabelText('Price and wallet');
    const warn = ledger.querySelector<HTMLElement>('[data-ledger-tone="warn"]')!;
    expect(warn.querySelector('dt')?.textContent).toBe('Short by');
    expect(warn.querySelector('dd')?.textContent).toBe(cents(120));
    // A wallet that can't pay it has no "after".
    expect(rowOf(ledger, 'Wallet balance after')).toBeNull();
    expect(within(warn).getByRole('button', { name: strings.addFunds })).toBeEnabled();
    expect(within(dialog).getAllByRole('button', { name: strings.addFunds })).toHaveLength(1);
    expect(dialog.querySelector('[data-ledger-strip]')).toBeNull();
    await userEvent.click(within(dialog).getByRole('checkbox'));
    expect(within(dialog).getByRole('button', { name: /^Buy Plus/ })).toHaveAttribute('aria-disabled', 'true');
  });

  it('every money line of the quote is shown once, in order', async () => {
    const dialog = await openBuy('wallet-short');
    const labels = [...dialog.querySelectorAll('dl[aria-label] dt')]
      .map((d) => d.textContent ?? '')
      .filter((l) => [strings['co.plan'], strings['buy.chargeNow'], strings['buy.referral'], 'Wallet balance now', 'Wallet balance after', 'Short by'].includes(l));
    expect(labels).toEqual(['Wallet balance now', 'Short by']);
  });

  it('the wallet after: Referral credit goes first; nothing is said when the numbers do not add up or do not cover it', () => {
    const q = (chargeCents: number, balanceCents: number | null, general: number | null, credit?: number) => ({
      chargeCents, balanceCents, notes: [], blocked: null, warnings: [],
      lines: [{ label: 'buy.wallet' as const, cents: general }, ...(credit === undefined ? [] : [{ label: 'buy.referral' as const, cents: credit }])],
    });
    expect(walletAfter(q(1000, 4250, 4250))).toBe(3250);
    expect(walletAfter(q(1200, 1500, 500, 1000))).toBe(300);
    expect(walletAfter(q(800, 1500, 500, 1000))).toBe(500);
    expect(walletAfter(q(1000, 4250, 4000))).toBeNull();
    expect(walletAfter(q(1000, null, 4250))).toBeNull();
    expect(walletAfter(q(1000, 900, 900))).toBeNull();
    expect(walletAfter({ ...q(1000, 4250, 4250), lines: [{ label: 'buy.wallet', cents: 4250 }, { label: 'buy.referral', cents: null }] })).toBeNull();
  });

  it('the wallet now: the newest balance the server gave; no amount when it can\'t be split from Referral credit or was not read', () => {
    const q = (balanceCents: number | null, general: number | null, credit?: number | null) => ({
      chargeCents: 1000, balanceCents, notes: [], blocked: null, warnings: [],
      lines: [{ label: 'buy.wallet' as const, cents: general }, ...(credit === undefined ? [] : [{ label: 'buy.referral' as const, cents: credit }])],
    });
    expect(walletNow(q(4250, 4250))).toBe(4250);
    expect(walletNow(q(880, 4250))).toBe(880);
    expect(walletNow(q(1500, 1000, 500))).toBe(1000);
    expect(walletNow(q(880, 1000, 500))).toBeNull();
    expect(walletNow(q(1000, 1000, null))).toBeNull();
    expect(walletNow(q(null, 4250))).toBeNull();
  });
});

describe('the other checkouts: their own words', () => {
  it('the plan-gone body is a full sentence, not a lead-in to a list that is not there', () => {
    expect(strings['buy.goneBody']).toBe('Pick another plan from the plans on sale now.');
  });

  it.each([
    ['pay', '?checkout=pay&sub=a1b2c3d4e5f60718293a4b02', 'subs.payConfirm'],
    ['upgrade', '?checkout=upgrade&sub=a1b2c3d4e5f60718293a4b01&plan=fam-pro', 'up.confirm'],
  ] as const)('%s: the shortfall is said once in the ledger warn row with inline Add funds', async (_kind, path, confirm) => {
    const dialog = await open(path, strings[confirm], 'wallet-short');
    const warn = dialog.querySelector<HTMLElement>('[data-ledger-tone="warn"]')!;
    expect(warn.querySelector('dt')?.textContent).toBe(strings['buy.shortBy']);
    expect(within(warn).getByRole('button', { name: strings.addFunds })).toBeEnabled();
    expect(dialog.querySelector('[data-ledger-strip]')).toBeNull();
  });
});

describe('upgrade: back to Choose plan', () => {
  it('a plan picked in Choose plan offers Other plans, which goes back to the choice and sends nothing', async () => {
    resetUnknownCheckouts();
    await renderPage(page, { path: '/billing?checkout=upgrade&sub=a1b2c3d4e5f60718293a4b01' });
    const dialog = await screen.findByRole('dialog');
    const next = await within(dialog).findByRole('button', { name: strings['co.next'] }, { timeout: 20000 });
    expect(within(dialog).queryByRole('button', { name: strings['up.back'] })).toBeNull();
    const radios = within(dialog).queryAllByRole('radio');
    if (radios[0]) await userEvent.click(radios[0]);
    await userEvent.click(next);
    await within(dialog).findByRole('button', { name: strings['up.confirm'] }, { timeout: 20000 });
    await userEvent.click(within(dialog).getByRole('checkbox'));
    await userEvent.click(within(dialog).getByRole('button', { name: strings['up.back'] }));
    // Back on the choice: nothing went out, and the review's consent did not come along.
    expect(await within(dialog).findByRole('button', { name: strings['co.next'] })).toBeInTheDocument();
    expect(within(dialog).queryByRole('button', { name: strings['up.confirm'] })).toBeNull();
    expect(within(dialog).queryByText(strings['up.doneTitle'])).toBeNull();
    const radiosAgain = within(dialog).queryAllByRole('radio');
    if (radiosAgain[0]) await userEvent.click(radiosAgain[0]);
    await userEvent.click(within(dialog).getByRole('button', { name: strings['co.next'] }));
    await within(dialog).findByRole('button', { name: strings['up.confirm'] }, { timeout: 20000 });
    expect(within(dialog).getByRole('checkbox')).not.toBeChecked();
  });

  it('a plan named by the link (a plan card) keeps its frame: no Other plans', async () => {
    const dialog = await open('?checkout=upgrade&sub=a1b2c3d4e5f60718293a4b01&plan=fam-pro', strings['up.confirm']);
    expect(within(dialog).queryByRole('button', { name: strings['up.back'] })).toBeNull();
  });
});
