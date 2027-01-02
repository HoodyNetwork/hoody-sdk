// Vitest: the order of a plan. What one gets, then the fold "Everything in Plus", then the place and the receipt (Today, In
// your wallet, Left after this, Renews each month, the notes). The fold has every row of the plan and that this is a separate
// server; that the free one stays is a note of the receipt: each said once. A wallet that is short names what is missing on a
// line of its own, and the window's main button adds it. The money flow is untouched.
import { describe, expect, it, vi } from 'vitest';
import { renderPage, screen, userEvent, waitFor, within } from '@app/testing';
import { formatStorage } from '@kit/format';
import { day } from './logic';
import { resetUnknownCheckouts } from './data';
import { ADD, MORE, PAY, lineOf, placeLine, planSays, findPriced } from './order/order.testing';
import getWords from './getserver/strings.en.json';
import order from './order/strings.en.json';
import page from './page';
import { walletAfter, walletNow } from './parts/BuyPlan';
import strings from './strings.en.json';

// The first window of a file loads its parts: 8 s were measured on a test computer, later ones 1 to 2 s.
vi.setConfig({ testTimeout: 60000 });

async function open(path: string, confirm: string | RegExp, state?: string) {
  resetUnknownCheckouts();
  await renderPage(page, { state, path: `/billing${path}` });
  const dialog = await screen.findByRole('dialog', undefined, { timeout: 20000 });
  await findPriced(dialog, confirm);
  return dialog;
}
const openBuy = (state?: string) => open('?checkout=buy&plan=fam-plus', PAY.buy, state);

const openFacts = async (dialog: HTMLElement) => {
  const trigger = within(dialog).getByRole('button', { name: MORE });
  await userEvent.click(trigger);
  return { trigger, facts: dialog.querySelector<HTMLElement>('[data-disclosure-panel]')! };
};

describe('Buy a plan: the order and Everything in it', () => {
  it('every row of the plan is in the fold, the last row of the frame: under what one gets, the place and the money', async () => {
    const dialog = await openBuy();
    const { trigger, facts } = await openFacts(dialog);
    expect(planSays(facts, 'cores')).toContain('3');
    expect(planSays(facts, 'ram')).toBe(formatStorage(6));
    expect(planSays(facts, 'ai')).toBe(strings['plans.aiMultStandard'].replace('{{n}}', '2'));
    const total = within(dialog).getByText(order.today);
    expect(placeLine(dialog).compareDocumentPosition(total) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    const gets = within(dialog).getByRole('list', { name: order.get });
    for (const above of [gets, placeLine(dialog), total]) expect(above.compareDocumentPosition(trigger) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(dialog.querySelector('[data-window-broad]')!.lastElementChild!.contains(trigger)).toBe(true);
  });

  it('the fold compares with the other plans in place, and says no price of its own', async () => {
    const dialog = await openBuy();
    const { facts } = await openFacts(dialog);
    expect(planSays(facts, 'boturls')).toBe('25');
    expect(within(facts).getAllByRole('columnheader')).toHaveLength(2);
    expect(facts).not.toHaveTextContent('$');
    const compare = within(facts).getByRole('button', { name: /^Compare with Pro/ });
    expect(compare).toHaveAttribute('aria-expanded', 'false');
    const arrow = () => compare.querySelector('[data-glyph-mark] svg')?.getAttribute('data-px');
    expect(arrow()).not.toBe('down');
    await userEvent.click(compare);
    expect(arrow()).toBe('down');
    // What stays the same is an upgrade's: a new server has nothing yet.
    expect(dialog).not.toHaveTextContent(order['keep.what']);
    expect(compare).toHaveAttribute('aria-expanded', 'true');
    expect(within(facts).getAllByRole('columnheader').length).toBeGreaterThan(3);
    expect(within(facts).getByRole('button', { name: 'Get Pro' })).toBeInTheDocument();
    expect(facts).not.toHaveTextContent(strings.yourPlan);
    await userEvent.click(compare);
    expect(compare).toHaveAttribute('aria-expanded', 'false');
    expect(within(facts).getAllByRole('columnheader')).toHaveLength(2);
  });

  // The price row has cents only where one of its prices needs them (logic.ts priceShort).
  it.each([
    ['at the normal prices, though a code lowers them for a new server', 'codes', ['$10', '$25']],
    ['at the prices of the code it was bought with', 'codes-upgrade', ['$6', '$15']],
    ['at the price of the permanent discount, which an upgrade has too', 'member-upgrade', ['$10.00', '$22.50']],
    // A month of each, billed by the year: what that server pays and would pay.
    ['by the year for a server paid by the year', 'plans-terms', ['$9.00', '$20.83']],
  ])('an upgrade compares %s, and marks the plan one has', async (_, state, prices) => {
    const dialog = await open('?checkout=upgrade&sub=a1b2c3d4e5f60718293a4b01&plan=plan-pro-v2&exact=true', PAY.upgrade, state);
    const kept = [...dialog.querySelectorAll('dl > div')].filter((x) => x.querySelector('dt')?.textContent === order.keep);
    expect(kept.map((x) => x.querySelector('dd')?.textContent)).toEqual([order['keep.what']]);
    const { facts } = await openFacts(dialog);
    await userEvent.click(within(facts).getByRole('button', { name: /^Compare with Plus/ }));
    const heads = [...facts.querySelectorAll('thead th')].slice(1, 3).map((h) => h.textContent ?? '');
    expect(heads.map((h) => /\$[\d.]+/.exec(h)?.[0])).toEqual(prices);
    expect(heads.map((h) => h.includes(strings.yourPlan))).toEqual([true, false]);
  });

  it('a server on an older version that is no longer on sale: no plan on sale is called its plan', async () => {
    const dialog = await open('?checkout=upgrade&sub=a1b2c3d4e5f60718293a4b01&plan=plan-pro-v2&exact=true', PAY.upgrade, 'upgrade-old-plan');
    const { facts } = await openFacts(dialog);
    await userEvent.click(within(facts).getByRole('button', { name: /^Compare with Plus/ }));
    expect(facts).not.toHaveTextContent(strings.yourPlan);
    expect(facts.querySelectorAll('thead th')[2]).toHaveTextContent('$25');
  });

  it('an upgrade whose price could not be read names none for the plan asked for, never the normal one', async () => {
    resetUnknownCheckouts();
    await renderPage(page, { state: 'codes-unquoted', path: '/billing?checkout=upgrade&sub=a1b2c3d4e5f60718293a4b01&plan=plan-pro-v2&exact=true' });
    const dialog = await screen.findByRole('dialog', undefined, { timeout: 20000 });
    await within(dialog).findByRole('button', { name: MORE }, { timeout: 20000 });
    const { facts } = await openFacts(dialog);
    await userEvent.click(within(facts).getByRole('button', { name: /^Compare with Plus/ }));
    const heads = [...facts.querySelectorAll('thead th')].slice(1, 3).map((h) => h.textContent ?? '');
    expect(heads[0]).toContain('$10');
    expect(heads[1]).toContain(getWords['up.now']);
    expect(heads[1]).not.toContain(strings['plans.notListed']);
    expect(heads[1]).not.toContain('$');
  });

  it('the fold says once that this is a separate server; that the free one stays is in sight without it, once', async () => {
    const dialog = await openBuy();
    const head = order['note.free'].split('{{server}}')[0]!;
    await waitFor(() => expect(dialog.textContent).toContain(head));
    const { facts } = await openFacts(dialog);
    expect(facts.textContent).toContain(order.adds);
    for (const words of [order.adds, head]) expect((dialog.textContent ?? '').split(words)).toHaveLength(2);
  });

  it('what is paid later stands with the price', async () => {
    const dialog = await openBuy();
    // The fixture's renewal is a calendar month from now, in the page's own date format.
    const next = new Date();
    next.setUTCMonth(next.getUTCMonth() + 1);
    expect(lineOf(dialog, order.until)!.textContent).toBe(day(next.toISOString()));
    expect(lineOf(dialog, order['again.month'])!.textContent).toBe('$10.00');
    expect(dialog).toHaveTextContent(order['note.renew']);
  });

  it('a blocked Band comes before everything of the order', async () => {
    const dialog = await openBuy('quote-noroom');
    // The reasoned Confirm also carries these words as its spoken description; the Band is the one drawn copy.
    const spoken = (within(dialog).getByRole('button', { name: PAY.buy }).getAttribute('aria-describedby') ?? '').split(' ');
    const [band, ...more] = within(dialog).getAllByText(strings['buy.noRoom']).filter((el) => !spoken.includes(el.id));
    expect(more).toHaveLength(0);
    expect(band!.compareDocumentPosition(placeLine(dialog)) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });

  it('short: the fold above the money is closed at first, so what is missing and Add funds are in view', async () => {
    const dialog = await open('?checkout=buy&plan=fam-plus', ADD, 'wallet-short');
    expect(within(dialog).getByRole('button', { name: MORE })).toHaveAttribute('aria-expanded', 'false');
    expect(lineOf(dialog, order.missing)).toBeInTheDocument();
  });

  it('an upgrade has the fold too, and never says it is a separate server', async () => {
    const dialog = await open('?checkout=upgrade&sub=a1b2c3d4e5f60718293a4b01&plan=fam-pro', PAY.upgrade, 'many');
    const { facts } = await openFacts(dialog);
    expect(planSays(facts, 'cores')).toContain('6');
    expect(dialog).not.toHaveTextContent(order.adds);
  });
});

describe('Buy a plan: the money', () => {
  it('Today says the price once; under it the wallet before and after, no Plan row that repeats it', async () => {
    const dialog = await openBuy();
    expect(lineOf(dialog, order.today)!.textContent).toBe('$10.00');
    expect(lineOf(dialog, strings['co.plan'])).toBeNull();
    expect(lineOf(dialog, order.wallet)!.textContent).toBe('$42.50');
    expect(lineOf(dialog, order.left)!.textContent).toBe('$32.50');
    expect(lineOf(dialog, order.missing)).toBeNull();
  });

  it('short: what is missing (the gate number) has its own line, and one button adds it', async () => {
    const dialog = await open('?checkout=buy&plan=fam-plus', ADD, 'wallet-short');
    expect(lineOf(dialog, order.wallet)!.textContent).toBe('$8.80');
    expect(lineOf(dialog, order.missing)!.textContent).toBe('$1.20');
    // A wallet that can't pay it has nothing left after it.
    expect(lineOf(dialog, order.left)).toBeNull();
    expect(within(dialog).getAllByRole('button', { name: ADD })).toHaveLength(1);
    expect(within(dialog).getByRole('button', { name: ADD })).toBeEnabled();
    expect(within(dialog).queryByRole('button', { name: strings.addFunds })).toBeNull();
    expect(within(dialog).getByRole('checkbox')).toBeChecked();
    expect(within(dialog).queryByRole('button', { name: PAY.buy })).toBeNull();
  });

  it('every line of the money is there once, in order', async () => {
    const dialog = await open('?checkout=buy&plan=fam-plus', ADD, 'wallet-short');
    const labels = [order.today, order.wallet, order.missing, order.until, order['again.month']];
    // Every row of the receipt, so one too many shows here too; and none of them again elsewhere in the window.
    const names = (el: Element) => [...el.querySelectorAll('dl > div > dt')].map((d) => d.textContent ?? '');
    expect(names(lineOf(dialog, order.today)!.closest('dl')!.parentElement!)).toEqual(labels);
    expect(names(dialog).filter((x) => labels.includes(x))).toEqual(labels);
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
    ['pay', '?checkout=pay&sub=a1b2c3d4e5f60718293a4b02', PAY.pay],
    ['upgrade', '?checkout=upgrade&sub=a1b2c3d4e5f60718293a4b01&plan=fam-pro', PAY.upgrade],
  ] as const)('%s: what is missing has its own line, and the main button adds it instead of paying', async (_kind, path, confirm) => {
    const dialog = await open(path, ADD, 'wallet-short');
    expect(lineOf(dialog, order.missing)).toHaveTextContent(/^\$\d+\.\d\d$/);
    expect(within(dialog).getByRole('button', { name: ADD })).toBeEnabled();
    expect(within(dialog).queryByRole('button', { name: confirm })).toBeNull();
  });
});

describe('upgrade: back to Choose plan', () => {
  it('a plan picked in Choose plan offers Other plans, which goes back to the choice and sends nothing', async () => {
    resetUnknownCheckouts();
    await renderPage(page, { state: 'many', path: '/billing?checkout=upgrade&sub=a1b2c3d4e5f60718293a4b01' });
    const dialog = await screen.findByRole('dialog', undefined, { timeout: 20000 });
    const next = await within(dialog).findByRole('button', { name: strings['co.next'] }, { timeout: 20000 });
    expect(within(dialog).queryByRole('button', { name: strings['up.back'] })).toBeNull();
    const radios = within(dialog).queryAllByRole('radio');
    if (radios[0]) await userEvent.click(radios[0]);
    await userEvent.click(next);
    await within(dialog).findByRole('button', { name: PAY.upgrade }, { timeout: 20000 });
    // Unticked by the person: it stays so for the next choice too.
    expect(within(dialog).getByRole('checkbox')).toBeChecked();
    await userEvent.click(within(dialog).getByRole('checkbox'));
    await userEvent.click(within(dialog).getByRole('button', { name: strings['up.back'] }));
    // Back on the choice: nothing went out.
    expect(await within(dialog).findByRole('button', { name: strings['co.next'] })).toBeInTheDocument();
    expect(within(dialog).queryByRole('button', { name: PAY.upgrade })).toBeNull();
    expect(within(dialog).queryByText(strings['up.doneTitle'])).toBeNull();
    const radiosAgain = within(dialog).queryAllByRole('radio');
    if (radiosAgain[0]) await userEvent.click(radiosAgain[0]);
    await userEvent.click(within(dialog).getByRole('button', { name: strings['co.next'] }));
    await within(dialog).findByRole('button', { name: PAY.upgrade }, { timeout: 20000 });
    expect(within(dialog).getByRole('checkbox')).not.toBeChecked();
  });

  it('a plan named by the link (a plan card) keeps its frame: no Other plans', async () => {
    const dialog = await open('?checkout=upgrade&sub=a1b2c3d4e5f60718293a4b01&plan=fam-pro', PAY.upgrade, 'many');
    expect(within(dialog).queryByRole('button', { name: strings['up.back'] })).toBeNull();
  });
});
