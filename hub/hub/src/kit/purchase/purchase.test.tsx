// Vitest: the shared purchase parts. PlaceChoice keeps every place in view however many there are, names each radio as
// it is read ("Frankfurt, Germany"), and never gives back a full place. PurchasePay says the price first, then the
// wallet before and after; a short wallet has no "after". PurchaseDone names a place only when it is given one.
import { cleanup, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { createRef } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { installLanguage } from '../lang';
import { PlaceChoice, PlaceFact, type PlaceOption } from './PlaceChoice';
import { PurchaseDone, PurchaseItem, PurchasePay } from './Purchase';
import { ReasonLine } from './ReasonLine';

afterEach(cleanup);

const place = (i: number, o: Partial<PlaceOption> = {}): PlaceOption => ({ value: `p${i}`, code: 'DE', name: `Town ${i}`, country: 'Germany', ...o });
const choice = (places: PlaceOption[], o: Partial<Parameters<typeof PlaceChoice>[0]> = {}) => (
  <PlaceChoice question="Where should it be?" hint="For good." auto={{ value: 'auto', name: 'Automatic', line: 'Right now: Town 0.' }} places={places} value="auto" onChange={() => undefined} fullLabel="Full" {...o} />
);
const radios = () => screen.getAllByRole('radio') as HTMLInputElement[];

describe('PlaceChoice', () => {
  it.each([1, 6, 12])('%i places: one named group with every place in view, Automatic first and picked', (n) => {
    render(choice(Array.from({ length: n }, (_, i) => place(i))));
    // The list is the titled group itself: named by the question, it reads the line under it. No second group of that name.
    const part = screen.getByRole('radiogroup', { name: 'Where should it be?' });
    expect(part).toHaveAccessibleDescription('For good.');
    expect(within(part).getAllByRole('radio')).toHaveLength(n + 1);
    expect(screen.queryByRole('group')).toBeNull();
    expect(radios()).toHaveLength(n + 1);
    expect(radios()[0]).toBeChecked();
    expect(radios()[0]).toHaveAccessibleName('Automatic');
    expect(radios()[0]).toHaveAccessibleDescription('Right now: Town 0.');
    expect(radios()[1]).toHaveAccessibleName('Town 0, Germany');
  });

  it('a press on a row and the arrow keys choose; a full place says Full and is never chosen', async () => {
    const onChange = vi.fn();
    render(choice([place(0), place(1, { full: true }), place(2, { name: 'Singapore', country: undefined })], { onChange }));
    const user = userEvent.setup();
    await user.click(screen.getByText('Town 0'));
    expect(onChange).toHaveBeenLastCalledWith('p0');
    const full = screen.getByRole('radio', { name: 'Town 1, Germany' });
    expect(full).toHaveAttribute('aria-disabled', 'true');
    expect(full).toHaveAccessibleDescription('Full');
    onChange.mockClear();
    await user.click(screen.getByText('Town 1'));
    expect(onChange).not.toHaveBeenCalled();
    await user.click(screen.getByRole('radio', { name: 'Singapore' }));
    expect(onChange).toHaveBeenLastCalledWith('p2');
  });

  it('a press on a full place says why in its own row and chooses nothing; another choice takes the answer away', async () => {
    const onChange = vi.fn();
    const places = [place(0), place(1, { full: true }), place(2, { full: true })];
    const o = { onChange, fullWhy: (p: PlaceOption) => `${p.name} has no room.` };
    const { rerender } = render(choice(places, o));
    const user = userEvent.setup();
    const answers = () => screen.getAllByRole('status').map((e) => e.textContent);
    // The two places that are full can answer, and say nothing before a press.
    expect(answers()).toEqual(['', '']);
    await user.click(screen.getByText('Town 1'));
    expect(answers()).toEqual(['Town 1 has no room.', '']);
    // On the word itself too.
    await user.click(screen.getAllByText('Full')[1]!);
    expect(answers()).toEqual(['', 'Town 2 has no room.']);
    // And on its radio, as a key or a screen reader does.
    await user.click(screen.getByRole('radio', { name: 'Town 1, Germany' }));
    expect(answers()).toEqual(['Town 1 has no room.', '']);
    expect(onChange).not.toHaveBeenCalled();
    expect(radios()[0]).toBeChecked();
    // Another choice takes it away for good: back on the first one it does not come back by itself.
    await user.click(screen.getByText('Town 0'));
    rerender(choice(places, { ...o, value: 'p0' }));
    expect(answers()).toEqual(['', '']);
    rerender(choice(places, { ...o, value: 'auto' }));
    expect(answers()).toEqual(['', '']);
  });

  it('Arabic: a place is read out with the Arabic comma', () => {
    installLanguage('ar', {}, ['en', 'ar']);
    try {
      render(choice([place(0, { name: 'Frankfurt', country: 'ألمانيا' })]));
      expect(radios()[1]).toHaveAccessibleName('Frankfurt، ألمانيا');
    } finally {
      installLanguage('en', null, []);
    }
  });

  it('the chosen place turned full: it says so and is off, and Tab still reaches the rows to choose another', async () => {
    const onChange = vi.fn();
    render(choice([place(0), place(1, { full: true })], { onChange, value: 'p1' }));
    const user = userEvent.setup();
    const full = screen.getByRole('radio', { name: 'Town 1, Germany' });
    expect(full).toBeChecked();
    expect(full).toHaveAttribute('aria-disabled', 'true');
    expect(full).toHaveAccessibleDescription('Full');
    await user.tab();
    expect(full).toHaveFocus();
    await user.click(screen.getByText('Town 0'));
    expect(onChange).toHaveBeenLastCalledWith('p0');
  });

  it('locked: nothing can be chosen, everything can still be read', async () => {
    const onChange = vi.fn();
    render(choice([place(0)], { onChange, isDisabled: true }));
    expect(radios().every((r) => r.disabled)).toBe(true);
    await userEvent.setup().click(screen.getByText('Town 0'));
    expect(onChange).not.toHaveBeenCalled();
  });
});

describe('PlaceFact', () => {
  it('the one place, said under its own words: nothing to choose, and Full when it is', () => {
    const { rerender } = render(<PlaceFact title="Its place" hint="For good." place={place(0)} fullLabel="Full" />);
    const fact = screen.getByRole('group', { name: 'Its place' });
    expect(fact).toHaveTextContent('For good.');
    expect(fact).toHaveTextContent('Town 0');
    expect(fact).toHaveTextContent('Germany');
    expect(fact).not.toHaveTextContent('Full');
    expect(screen.queryByRole('radio')).toBeNull();
    rerender(<PlaceFact title="Its place" place={place(0, { full: true })} fullLabel="Full" note="Nothing has room." />);
    expect(screen.getByRole('group', { name: 'Its place' })).toHaveTextContent('Full');
    expect(screen.getByText('Nothing has room.')).toBeInTheDocument();
  });
});

describe('the purchase blocks', () => {
  const rows = () => within(screen.getByLabelText('Price and wallet')).getAllByRole('term').map((d) => d.textContent);

  it('what you buy is named by the thing, under its own words', () => {
    render(<PurchaseItem icon="globe" name="ada.dev">With DNS.</PurchaseItem>);
    expect(screen.getByRole('group', { name: 'You buy' })).toHaveTextContent('ada.devWith DNS.');
  });

  it('the price, what it is for and what comes later, then the wallet before and after with the credit between', () => {
    render(<PurchasePay amount="$10.00" what="Plus in Frankfurt" then={[{ text: '$10.00 / month' }]} wallet={{ now: '$42.50', after: '$37.50' }} credit={[{ id: 'c', label: 'Referral credit', amount: '$5.00' }]} />);
    const pay = screen.getByRole('group', { name: 'You pay now' });
    expect(pay.textContent).toMatch(/^You pay now\$10\.00Plus in Frankfurt\$10\.00 \/ month/);
    expect(rows()).toEqual(['Wallet balance now', 'Referral credit', 'Wallet balance after']);
  });

  it('a short wallet: by how much and the way to add it, and no balance after', () => {
    render(<PurchasePay amount="$10.00" wallet={{ now: '$8.80', after: '$0.00' }} short={{ amount: '$1.20', action: <button type="button">Add funds</button> }} />);
    expect(rows()).toEqual(['Wallet balance now', 'Short by']);
    expect(document.querySelector('[data-short]')).toHaveTextContent('$1.20');
    expect(screen.getByRole('button', { name: 'Add funds' })).toBeEnabled();
  });

  it('no wallet amounts known: no wallet lines at all', () => {
    render(<PurchasePay amount="$18.99" />);
    expect(screen.queryByLabelText('Price and wallet')).toBeNull();
  });

  it('a later amount much above the first says why on a press; a plain one is text', () => {
    render(<PurchasePay amount="$2.99" then={[{ text: 'Then each year', amount: '$39.99', warn: 'Far more than the first year.' }, { text: 'After that', amount: '$41.00' }]} />);
    const pay = screen.getByRole('group', { name: 'You pay now' });
    expect(pay).toHaveTextContent('Then each year $39.99');
    expect(pay).toHaveTextContent('After that $41.00');
    expect(within(pay).getAllByRole('button')).toHaveLength(1);
  });

  it('done: what happened and was charged, and the place only when there is one', () => {
    const { rerender } = render(<PurchaseDone title="Plus is yours" lines={['$10.00 was charged.', 'Paid until Jan 11.']} place={{ code: 'DE', text: 'Your new server is in Frankfurt, Germany.' }} />);
    expect(screen.getByRole('group', { name: 'Done' })).toHaveTextContent('Your new server is in Frankfurt, Germany.');
    expect(screen.getByRole('heading', { name: 'Plus is yours' })).toBeInTheDocument();
    expect(screen.getByText('$10.00 was charged.')).toBeInTheDocument();
    expect(screen.getByText('Paid until Jan 11.')).toBeInTheDocument();
    rerender(<PurchaseDone title="Plus is yours" />);
    expect(screen.queryByText(/server is in/)).toBeNull();
  });
});

describe('ReasonLine', () => {
  it('with an action of its own, a press does that', async () => {
    const add = vi.fn();
    render(<ReasonLine id="why" onPress={add}>Add $1.20 to your wallet first.</ReasonLine>);
    await userEvent.setup().click(screen.getByRole('button', { name: 'Add $1.20 to your wallet first.' }));
    expect(add).toHaveBeenCalledTimes(1);
  });

  it('a press, or Enter on it, brings the agreement into view and focuses its box, without ticking it', async () => {
    const user = userEvent.setup();
    const box = createRef<HTMLDivElement>();
    render(<><div ref={box}><input type="checkbox" aria-label="I agree" /></div><ReasonLine id="why" box={box}>Tick the box first.</ReasonLine></>);
    const shown = vi.fn();
    box.current!.scrollIntoView = shown;
    const line = screen.getByRole('button', { name: 'Tick the box first.' });
    expect(line).toHaveAttribute('id', 'why');
    await user.click(line);
    expect(shown).toHaveBeenCalledTimes(1);
    expect(screen.getByRole('checkbox')).toHaveFocus();
    line.focus();
    await user.keyboard('{Enter}');
    expect(screen.getByRole('checkbox')).toHaveFocus();
    expect(screen.getByRole('checkbox')).not.toBeChecked();
  });
});
