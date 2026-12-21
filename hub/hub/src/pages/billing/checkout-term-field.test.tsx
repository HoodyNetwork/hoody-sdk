// Vitest: Buy a plan's billing-term choice (the redesign). 2 to TERM_SEGMENTS_MAX terms are one segmented row, each
// term's offer as its second line; more are a Select; Change billing term keeps its radios. A term the API refuses
// (409 BILLING_TERM_NOT_AVAILABLE) is no choice any more: the pick moves to a term still sold, the refused one stays in
// view off and marked "No longer offered", and the refusal is a warning. An upgrade's warnings are one warn notice.
import { render, screen as rtl } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { renderPage, screen, userEvent, within } from '@app/testing';
import { resetUnknownCheckouts } from './data';
import page from './page';
import { TermField } from './parts/TermField';
import { TERM_RADIO_MAX, TERM_SEGMENTS_MAX } from './parts/termPicker';
import strings from './strings.en.json';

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

describe('Buy a plan: the term row in the drawer', () => {
  it('sits above the money it changes, and What you get comes after the money', async () => {
    resetUnknownCheckouts();
    await renderPage(page, { state: 'plans-terms', path: BUY });
    const dialog = await screen.findByRole('dialog');
    await within(dialog).findByLabelText(strings['co.summary'], undefined, { timeout: 20000 });
    const terms = within(dialog).getByRole('radiogroup', { name: strings['buy.termLabel'] });
    const summary = within(dialog).getByLabelText(strings['co.summary']);
    const facts = within(dialog).getByRole('button', { name: strings['co.whatYouGet'] });
    expect(terms.compareDocumentPosition(summary) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(summary.compareDocumentPosition(facts) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(within(terms).getByRole('radio', { name: strings['term.yearly'] })).toHaveAttribute('aria-checked', 'true');
  });

  it('a refused term: the pick moves to a term still sold, the refused one stays off, the Band is a warning', async () => {
    resetUnknownCheckouts();
    await renderPage(page, { state: 'checkout-term-refused', path: BUY });
    const dialog = await screen.findByRole('dialog');
    await within(dialog).findByRole('button', { name: strings['buy.confirm'] }, { timeout: 20000 });
    await within(dialog).findByLabelText(strings['co.summary'], undefined, { timeout: 20000 });
    await userEvent.click(within(dialog).getByRole('checkbox'));
    // Ticking the box swaps the reasoned (closed) Confirm for the live one: read it again.
    const confirm = within(dialog).getByRole('button', { name: strings['buy.confirm'] });
    expect(confirm).not.toHaveAttribute('aria-disabled', 'true');
    await userEvent.click(confirm);
    const gone = await within(dialog).findByText(strings['buy.termGone'], undefined, { timeout: 20000 });
    expect(gone.closest('[data-band="notice"]')?.querySelector('[data-tone="warn"], [data-band-tone="warn"], [class*="warn"]')).not.toBeNull();
    const terms = within(dialog).getByRole('radiogroup', { name: strings['buy.termLabel'] });
    const yearly = within(terms).getByRole('radio', { name: strings['term.yearly'] });
    expect(yearly).toBeDisabled();
    expect(yearly).toHaveAttribute('aria-checked', 'false');
    expect(within(terms).getByRole('radio', { name: strings['term.monthly'] })).toHaveAttribute('aria-checked', 'true');
  }, 60000);
});

describe('Upgrade: what to know before paying sits inside the summary card', () => {
  it('the fall back, the downtime and the one-way warning sit inside the upgrade summary card', async () => {
    resetUnknownCheckouts();
    await renderPage(page, { state: 'checkout-upgrade-fallback', path: '/billing?checkout=upgrade&sub=a1b2c3d4e5f60718293a4b01&plan=fam-pro' });
    const dialog = await screen.findByRole('dialog');
    await within(dialog).findByRole('button', { name: strings['up.confirm'] }, { timeout: 20000 });
    const card = within(dialog).getByRole('group', { name: strings['up.to'] });
    expect(card.textContent).toContain(strings['up.downtime'].replace('{{server}}', 'Swift Otter'));
    expect(card.textContent).toContain(strings['up.oneWay'].replace('{{server}}', 'Swift Otter'));
    expect(card.textContent).toMatch(/monthly/i);
    expect(dialog.querySelectorAll('[data-notice="warn"]')).toHaveLength(0);
  });
});
