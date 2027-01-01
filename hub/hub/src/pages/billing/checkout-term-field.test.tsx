// Vitest: Buy a plan's billing-term choice (the redesign). 2 to TERM_SEGMENTS_MAX terms are one segmented row, each
// term's offer as its second line; more are a Select; Change billing term keeps its radios. A term the API refuses
// (409 BILLING_TERM_NOT_AVAILABLE) is no choice any more: the pick moves to a term still sold, the refused one stays in
// view off and marked "No longer offered", and the refusal is a warning. An upgrade's warnings are one warn notice.
import { render, screen as rtl } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { renderPage, screen, userEvent, within } from '@app/testing';
import { resetUnknownCheckouts } from './data';
import must from './getserver/strings.en.json';
import { MORE, PAY, lineOf, findPriced } from './order/order.testing';
import order from './order/strings.en.json';
import page from './page';
import { TermField } from './parts/TermField';
import { TERM_RADIO_MAX, TERM_SEGMENTS_MAX } from './parts/termPicker';
import strings from './strings.en.json';
import './view'; // the page and its windows load on demand: loaded here, a busy computer's first window is not late
import './windows';

const term = (termMonths: number, freeMonths = 0, discountPercent = 0) => ({ term: { termMonths, freeMonths, discountPercent } });
const noop = () => undefined;

describe('TermField looks', () => {
  it('segments: 2 to TERM_SEGMENTS_MAX terms are one radio row, the offer under each name (its description)', () => {
    expect(TERM_SEGMENTS_MAX).toBe(4);
    render(<TermField label="Billing term" segments choices={[term(1), term(3, 0, 5), term(12, 2)]} value={12} onChange={noop} disabled={false} />);
    const group = rtl.getByRole('radiogroup', { name: 'Billing term' });
    const yearly = rtl.getByRole('radio', { name: strings['term.yearly'] });
    expect(yearly).toHaveAttribute('aria-checked', 'true');
    expect(yearly).toHaveAccessibleDescription(strings['term.free_other'].replace('{{count}}', '2'));
    expect(rtl.getByRole('radio', { name: strings['term.quarterly'] })).toHaveAccessibleDescription(strings['term.off'].replace('{{pct}}', '5'));
    // A segmented row (toggle buttons), not the radio inputs of a RadioGroup.
    expect(group.querySelector('input[type="radio"]')).toBeNull();
  });

  it('segments: more than TERM_SEGMENTS_MAX terms are a Select', () => {
    render(<TermField label="Billing term" segments choices={[term(1), term(3), term(6), term(12), term(24)]} value={1} onChange={noop} disabled={false} />);
    expect(rtl.queryByRole('radiogroup', { name: 'Billing term' })).toBeNull();
    expect(rtl.getByRole('button', { name: /Billing term/ })).toHaveTextContent(strings['term.monthly']);
  });

  it('without segments (Change billing term): the radios, up to TERM_RADIO_MAX', () => {
    render(<TermField label="Billing term" choices={[term(1), term(12, 2)]} value={1} onChange={noop} disabled={false} />);
    expect(TERM_RADIO_MAX).toBe(5);
    expect(rtl.getByRole('radiogroup', { name: 'Billing term' }).querySelectorAll('input[type="radio"]')).toHaveLength(2);
  });

  it('a gone term is off and says "No longer offered"; a press on it chooses nothing', async () => {
    const picks: number[] = [];
    render(<TermField label="Billing term" segments choices={[term(1), { ...term(12, 2), gone: true }]} value={1} onChange={(m) => picks.push(m)} disabled={false} />);
    const yearly = rtl.getByRole('radio', { name: strings['term.yearly'] });
    expect(yearly).toBeDisabled();
    expect(yearly).toHaveAccessibleDescription(strings['buy.termNoLonger']);
    await userEvent.click(yearly);
    expect(picks).toEqual([]);
  });

  it('focusRef moves the focus to the chosen segment', () => {
    const ref = { current: null as (() => void) | null };
    render(<TermField label="Billing term" segments choices={[term(1), term(12, 2)]} value={12} onChange={noop} disabled={false} focusRef={ref} />);
    ref.current?.();
    expect(document.activeElement).toBe(rtl.getByRole('radio', { name: strings['term.yearly'] }));
  });
});

const BUY = '/billing?checkout=buy&plan=fam-plus&term=12';
/** The tiles "How long"; a tile's name goes on with its price. */
const termsOf = (dialog: HTMLElement) => within(dialog).getByRole('radiogroup', { name: order.term });
const termOf = (dialog: HTMLElement, key: 'term.yearly' | 'term.monthly') => within(termsOf(dialog)).getByRole('radio', { name: new RegExp(`^${strings[key]}`) });

describe('Buy a plan: the term row in the drawer', () => {
  it('sits first, above the money it changes and what you get', async () => {
    resetUnknownCheckouts();
    await renderPage(page, { state: 'plans-terms', path: BUY });
    const dialog = await screen.findByRole('dialog', undefined, { timeout: 20000 });
    const total = await within(dialog).findByText(order.today, undefined, { timeout: 20000 });
    const facts = within(dialog).getByRole('button', { name: MORE });
    expect(termsOf(dialog).compareDocumentPosition(total) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(termsOf(dialog).compareDocumentPosition(within(dialog).getByRole('list', { name: order.get })) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(termsOf(dialog).compareDocumentPosition(facts) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    // Each term says its own price and what it saves.
    expect(termOf(dialog, 'term.yearly')).toBeChecked();
    expect(termOf(dialog, 'term.yearly').closest('label')).toHaveTextContent(/\$100\.00 .*free/);
  }, 60000);

  it('a refused term: the pick moves to a term still sold, the refused one stays off, the Band is a warning', async () => {
    resetUnknownCheckouts();
    await renderPage(page, { state: 'checkout-term-refused', path: BUY });
    const dialog = await screen.findByRole('dialog', undefined, { timeout: 20000 });
    await within(dialog).findByText(order.today, undefined, { timeout: 20000 });
    expect(within(dialog).getByRole('checkbox')).toBeChecked();
    const confirm = within(dialog).getByRole('button', { name: PAY.buy });
    expect(confirm).not.toHaveAttribute('aria-disabled', 'true');
    await userEvent.click(confirm);
    const gone = await within(dialog).findByText(strings['buy.termGone'], undefined, { timeout: 20000 });
    expect(gone.closest('[data-band="notice"]')?.querySelector('[data-tone="warn"], [data-band-tone="warn"], [class*="warn"]')).not.toBeNull();
    const yearly = termOf(dialog, 'term.yearly');
    expect(yearly).toBeDisabled();
    expect(yearly).not.toBeChecked();
    expect(yearly.closest('label')).toHaveTextContent(strings['buy.termNoLonger']);
    expect(termOf(dialog, 'term.monthly')).toBeChecked();
  }, 60000);
});

describe('Upgrade: what to know before paying stands among the lines of the order', () => {
  it('the fall back to monthly, the stop and that there is no way back are each said before the consent', async () => {
    resetUnknownCheckouts();
    await renderPage(page, { state: 'checkout-upgrade-fallback', path: '/billing?checkout=upgrade&sub=a1b2c3d4e5f60718293a4b01&plan=fam-pro' });
    const dialog = await screen.findByRole('dialog');
    await findPriced(dialog, PAY.upgrade);
    const fallback = within(dialog).getByText(/doesn't offer yearly billing.*renews monthly \(\$25\.00/);
    expect(lineOf(dialog, order.ready)).toHaveTextContent(order['ready.up']);
    expect(dialog).toHaveTextContent(must['must.back.text']);
    expect(fallback.compareDocumentPosition(within(dialog).getByRole('checkbox')) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });
});
