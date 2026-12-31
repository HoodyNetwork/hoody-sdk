// Vitest: Buy a plan's layout (the plan, its price and the review body in the drawer's zones). The money
// flow is untouched (confirmGate, the consent, the requests); these pin only where each fact now sits:
// - no fake wizard: the subtitle names the plan and its price, never "1 Review 2 Confirm";
// - the blocked Band sits above What you get, not between the specs and the price;
// - a disabled Confirm says why in the footer, as visible text, the first failing gate in confirmGate's order, unless
//   a Band already says it (the footer never repeats a Band's fact); the reasoned Confirm is described by it either way;
// - blocked and short at once keep both facts (the blocked Band, the shortfall with Add funds), each once.
import { describe, expect, it, vi } from 'vitest';
import { renderPage, screen, userEvent, within } from '@app/testing';
import { type CheckoutQuote, type CheckoutState, confirmReason, initialCheckout, planInSubtitle } from './checkout-logic';
import { resetUnknownCheckouts } from './data';
import { cents } from './logic';
import { MORE, PAY, lineOf, findPriced } from './order/order.testing';
import order from './order/strings.en.json';
import page from './page';
import strings from './strings.en.json';

// The first window of a file loads its parts: 8 s were measured on a test computer, later ones 1 to 2 s.
vi.setConfig({ testTimeout: 60000 });

const BUY = '/billing?checkout=buy&plan=fam-plus';

async function openBuy(state?: string) {
  resetUnknownCheckouts();
  await renderPage(page, { state, path: BUY });
  const dialog = await screen.findByRole('dialog', undefined, { timeout: 20000 });
  const confirm = await findPriced(dialog, PAY.buy);
  return { dialog, confirm };
}

/** Confirm as drawn now: the reasoned one (aria-disabled, no action) and the real one are different elements. */
const confirmNow = (dialog: HTMLElement) => within(dialog).getByRole('button', { name: PAY.buy });
/** The ids of the words a screen reader hears with Confirm. */
const describedIds = (dialog: HTMLElement) => (confirmNow(dialog).getAttribute('aria-describedby') ?? '').split(' ').filter(Boolean);
/** The words a screen reader hears with Confirm. */
const described = (dialog: HTMLElement) => describedIds(dialog).map((id) => document.getElementById(id)?.textContent ?? '').join(' ');
/** Where `text` is shown: every element with it, but the reasoned Confirm's own description (not drawn; it is spoken). */
const shownText = (dialog: HTMLElement, text: string) => within(dialog).queryAllByText(text).filter((el) => !describedIds(dialog).includes(el.id));
/** The footer's visible text: without the reasoned Confirm's description. */
const footText = (dialog: HTMLElement) => {
  const foot = dialog.querySelector('footer')!.cloneNode(true) as HTMLElement;
  for (const id of describedIds(dialog)) foot.querySelector(`#${CSS.escape(id)}`)?.remove();
  return foot.textContent ?? '';
};
/** The footer's reason line, when it is drawn. */
const footLine = (dialog: HTMLElement) => dialog.querySelector('footer #billing-checkout-reason');

const quote = (o: Partial<CheckoutQuote> = {}): CheckoutQuote => ({
  chargeCents: 2500,
  balanceCents: 4000,
  blocked: null,
  warnings: [],
  notes: [],
  lines: [{ label: 'co.plan', cents: 2500 }],
  ...o,
});
const review = (q: CheckoutQuote, consent = false): CheckoutState => ({ ...initialCheckout, phase: 'review', quote: q, consent });

describe('confirmReason: the footer reason, in confirmGate order, banned first', () => {
  it('suspended comes before everything else', () => {
    expect(confirmReason(review(quote({ blocked: { k: 'buy.noRoom' } })), true)).toEqual({ k: 'mkt.suspended' });
  });
  it('while quoting there is no reason line', () => {
    expect(confirmReason({ ...initialCheckout, phase: 'quoting' }, false)).toBeNull();
  });
  it('blocked says the blocked word itself, before the balance, the shortfall and the consent', () => {
    expect(confirmReason(review(quote({ blocked: { k: 'buy.limit', v: { max: 3 } }, balanceCents: 100 })), false)).toEqual({ k: 'buy.limit', v: { max: 3 } });
  });
  it('an unreadable balance comes next', () => {
    expect(confirmReason(review(quote({ balanceCents: null })), false)).toEqual({ k: 'mkt.balanceUnavailable' });
  });
  it('a shortfall names the gate number (charge minus balance)', () => {
    expect(confirmReason(review(quote({ balanceCents: 1820 }), true), false)).toEqual({ k: 'buy.short', v: { amount: cents(680) } });
  });
  it('the consent comes last', () => {
    expect(confirmReason(review(quote()), false)).toEqual({ k: 'consent' });
  });
  it('nothing when Confirm can act', () => {
    expect(confirmReason(review(quote(), true), false)).toBeNull();
  });
});

describe('planInSubtitle: the plan and its price on every step that shows the review body', () => {
  it('buy: review, quoting, posting and reconciling', () => {
    for (const p of ['review', 'quoting', 'posting', 'reconciling'] as const) expect(planInSubtitle('buy', p)).toBe(true);
  });
  it('buy after the send has an outcome, and every other kind, keep their own subtitle', () => {
    for (const p of ['checking', 'unknown', 'done', 'already', 'failed', 'not_found', 'banned', 'quote_error'] as const) expect(planInSubtitle('buy', p)).toBe(false);
    for (const k of ['pay', 'upgrade', 'rent', 'reserve'] as const) expect(planInSubtitle(k, 'review')).toBe(false);
  });
});

describe('Buy a plan drawer', () => {
  it('has no fake wizard: the head names the plan and what it is, the button its price', async () => {
    const { dialog } = await openBuy();
    expect(dialog.querySelector('[aria-current="step"]')).toBeNull();
    expect(within(dialog).queryByText(strings['co.steps.confirm'])).toBeNull();
    expect(within(dialog).getByRole('heading', { name: 'Get Plus' })).toBeInTheDocument();
    // What kind of server it is; its figures stand in the list right below.
    expect(dialog.querySelector('header')).toHaveTextContent(order['line.plan']);
    const list = within(dialog).getByRole('list', { name: order.get });
    for (const fact of [/12 computers/, /6 GB RAM/, /75 GB storage/, /Bot links/, /free subdomains/, /Hoody AI/]) expect(list).toHaveTextContent(fact);
    expect(confirmNow(dialog)).toHaveAccessibleName('Get Plus for $10.00');
  });

  it('a disabled Confirm says why in the footer, and the reason follows the gate', async () => {
    const { dialog } = await openBuy();
    await userEvent.click(within(dialog).getByRole('checkbox')); // it opens ticked
    expect(confirmNow(dialog)).toHaveAttribute('aria-disabled', 'true');
    expect(footLine(dialog)?.textContent).toBe(strings.consent);
    expect(shownText(dialog, strings.consent)).toEqual([footLine(dialog)]);
    expect(described(dialog)).toContain(strings.consent);
    await userEvent.click(within(dialog).getByRole('checkbox'));
    expect(confirmNow(dialog)).toBeEnabled();
    expect(confirmNow(dialog)).not.toHaveAttribute('aria-disabled');
    expect(within(dialog).queryByText(strings.consent)).toBeNull();
  });

  it('blocked: the Band sits above What you get, and the footer leaves its word to it', async () => {
    const { dialog } = await openBuy('quote-noroom');
    expect(confirmNow(dialog)).toHaveAttribute('aria-disabled', 'true');
    const [band, ...more] = shownText(dialog, strings['buy.noRoom']);
    expect(more).toHaveLength(0);
    expect(band!.closest('footer')).toBeNull();
    expect(footText(dialog)).not.toContain(strings['buy.noRoom']);
    expect(footLine(dialog)).toBeNull();
    // Confirm still says it to a screen reader, with its name.
    expect(described(dialog)).toContain(strings['buy.noRoom']);
    const facts = within(dialog).getByRole('button', { name: MORE });
    expect(band!.compareDocumentPosition(facts) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });

  it('short: the row says by how much, beside Add funds; the footer says to add it first, and leads there too', async () => {
    const { dialog } = await openBuy('wallet-short');
    const first = strings['buy.addFirst'].replace('{{amount}}', cents(120));
    expect(within(dialog).getByRole('checkbox')).toBeChecked();
    expect(footLine(dialog)?.textContent).toBe(first);
    // Said while the box is unticked as well: money comes first.
    await userEvent.click(within(dialog).getByRole('checkbox'));
    expect(footLine(dialog)?.textContent).toBe(first);
    await userEvent.click(within(dialog).getByRole('checkbox'));
    expect(confirmNow(dialog)).toHaveAttribute('aria-disabled', 'true');
    const wallet = lineOf(dialog, order.wallet)!;
    expect(wallet).toHaveTextContent(order['wallet.missing'].replace('{{amount}}', cents(120)));
    expect(wallet.parentElement).toHaveAttribute('data-bad');
    expect(within(wallet).getByRole('button', { name: strings.addFunds })).toBeInTheDocument();
    expect(footLine(dialog)?.textContent).toBe(first);
    expect(described(dialog)).toContain(first);
    // The line leads to Add funds, where the purchase waits.
    await userEvent.click(within(dialog).getByRole('button', { name: first }));
    expect((await within(dialog).findAllByRole('button', { name: strings['co.backToCheckout'] })).length).toBeGreaterThan(0);
  });

  it('blocked and short at once keep both facts', async () => {
    const { dialog } = await openBuy('quote-noroom-short');
    expect(confirmNow(dialog)).toHaveAttribute('aria-disabled', 'true');
    expect(shownText(dialog, strings['buy.noRoom'])).toHaveLength(1);
    expect(shownText(dialog, strings['buy.noRoom'])[0]!.closest('footer')).toBeNull();
    expect(footText(dialog)).not.toContain(strings['buy.noRoom']);
    expect(lineOf(dialog, order.wallet)).toHaveTextContent(cents(120));
    expect(within(dialog).getAllByRole('button', { name: strings.addFunds }).length).toBeGreaterThan(0);
  });
});
