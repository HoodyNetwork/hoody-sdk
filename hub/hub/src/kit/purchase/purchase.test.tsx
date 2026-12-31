// Vitest: the shared purchase parts. PlaceChoice is one dropdown: closed it says the place chosen now, open it lists every
// place however many there are, Automatic first, and it never gives back a full place. PurchasePay says the price first,
// then the wallet before and after; a short wallet has no "after". PurchaseDone names a place only when it is given one.
import { cleanup, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { createRef } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { PlaceChoice, PlaceFact, type PlaceOption } from './PlaceChoice';
import { PurchaseDone, PurchaseItem, PurchasePay } from './Purchase';
import { ReasonLine } from './ReasonLine';

afterEach(cleanup);

const place = (i: number, o: Partial<PlaceOption> = {}): PlaceOption => ({ value: `p${i}`, code: 'DE', name: `Town ${i}`, country: 'Germany', ...o });
const choice = (places: PlaceOption[], o: Partial<Parameters<typeof PlaceChoice>[0]> = {}) => (
  <PlaceChoice question="Where should it be?" hint="For good." auto={{ value: 'auto', name: 'Automatic', line: 'Right now: Town 0.' }} places={places} value="auto" onChange={() => undefined} fullLabel="Full" {...o} />
);
const QUESTION = 'Where should it be?';
const field = () => screen.getByRole('button', { name: /Where should it be\?$/ });
const list = () => screen.queryByRole('listbox', { name: QUESTION });
const options = () => within(list()!).getAllByRole('option');
const option = (name: RegExp) => within(list()!).getByRole('option', { name });
const open = async (user: ReturnType<typeof userEvent.setup>) => {
  await user.click(field());
  await waitFor(() => expect(list()).not.toBeNull());
};

describe('PlaceChoice', () => {
  it.each([1, 6, 12])('%i places: one field that says the choice, and a list of every place with Automatic first and picked', async (n) => {
    render(choice(Array.from({ length: n }, (_, i) => place(i))));
    expect(field()).toHaveAccessibleName(/^Automatic\s*Where should it be\?$/);
    expect(field()).toHaveAccessibleDescription('For good.');
    // Closed, no place is in the page but the chosen one.
    expect(list()).toBeNull();
    expect(screen.queryByText('Town 0')).toBeNull();
    await open(userEvent.setup());
    expect(options()).toHaveLength(n + 1);
    expect(options()[0]).toHaveTextContent(/^Automatic\s*Right now: Town 0\.$/);
    expect(options()[0]).toHaveAttribute('aria-selected', 'true');
    expect(options().filter((o) => o.getAttribute('aria-selected') === 'true')).toHaveLength(1);
    options().slice(1).forEach((o, i) => expect(o).toHaveAccessibleName(new RegExp(`^Town ${i}\\s*Germany$`)));
  });

  it('a press on a place chooses it and closes the list; the one chosen already is not reported again', async () => {
    const onChange = vi.fn();
    render(choice([place(0), place(1), place(2, { name: 'Singapore', country: undefined })], { onChange }));
    const user = userEvent.setup();
    await open(user);
    await user.click(option(/^Singapore/));
    expect(onChange.mock.calls).toEqual([['p2']]);
    await waitFor(() => expect(list()).toBeNull());
    await open(user);
    // A place picked before does not move up: Automatic stays first.
    expect(options()[0]).toHaveTextContent(/^Automatic/);
    await user.click(option(/^Automatic/));
    await waitFor(() => expect(list()).toBeNull());
    expect(onChange).toHaveBeenCalledTimes(1);
  });

  it('the keys alone: an arrow opens the list, the arrows walk it, Enter chooses; on a full place Enter does nothing', async () => {
    const onChange = vi.fn();
    render(choice([place(0), place(1, { full: true })], { onChange }));
    const user = userEvent.setup();
    await user.tab();
    expect(field()).toHaveFocus();
    await user.keyboard('{ArrowDown}');
    await waitFor(() => expect(list()).toHaveFocus());
    const at = () => document.getElementById(list()!.getAttribute('aria-activedescendant')!);
    expect(at()).toHaveAccessibleName(/^Automatic/);
    await user.keyboard('{ArrowDown}{ArrowDown}');
    expect(at()).toHaveAccessibleName(/^Town 1/);
    await user.keyboard('{Enter}');
    expect(onChange).not.toHaveBeenCalled();
    expect(list()).not.toBeNull();
    await user.keyboard('{ArrowUp}{Enter}');
    expect(onChange.mock.calls).toEqual([['p0']]);
    await waitFor(() => expect(list()).toBeNull());
  });

  it.each([
    ['its word', undefined, 'Full'],
    ['its reason when the page gives one', (p: PlaceOption) => `${p.name} has no room.`, 'Town 1 has no room.'],
  ])('a full place stays in the list with %s, and a press on it chooses nothing', async (_, fullWhy, says) => {
    const onChange = vi.fn();
    render(choice([place(0), place(1, { full: true }), place(2)], { onChange, fullWhy }));
    const user = userEvent.setup();
    await open(user);
    const full = option(/^Town 1/);
    expect(full).toHaveAttribute('aria-disabled', 'true');
    expect(full).toHaveTextContent(says);
    expect(options().filter((o) => o.getAttribute('aria-disabled') === 'true')).toEqual([full]);
    await user.click(full);
    expect(onChange).not.toHaveBeenCalled();
    // The list stays open: another place is one press away.
    await user.click(option(/^Town 2/));
    expect(onChange.mock.calls).toEqual([['p2']]);
  });

  it('the chosen place turned full: the field still names it, the list says it is full, and another can be chosen', async () => {
    const onChange = vi.fn();
    render(choice([place(0), place(1, { full: true })], { onChange, value: 'p1' }));
    const user = userEvent.setup();
    expect(field()).toHaveAccessibleName(/^Town 1\s*Where should it be\?$/);
    await open(user);
    const full = option(/^Town 1/);
    expect(full).toHaveAttribute('aria-selected', 'true');
    expect(full).toHaveAttribute('aria-disabled', 'true');
    expect(full).toHaveTextContent('Full');
    await user.click(option(/^Town 0/));
    expect(onChange.mock.calls).toEqual([['p0']]);
  });

  it('locked: the choice can be read and the list does not open', async () => {
    const onChange = vi.fn();
    render(choice([place(0)], { onChange, isDisabled: true }));
    expect(field()).toHaveTextContent('Automatic');
    expect(field()).toBeDisabled();
    await userEvent.setup().click(field());
    expect(list()).toBeNull();
    expect(onChange).not.toHaveBeenCalled();
  });

  it('what the page has to say and a list that could not be read stand under the field, with a Retry', async () => {
    const onRetry = vi.fn();
    render(choice([place(0)], { note: 'Town 1 filled up.', unread: { text: 'The places could not be read.', error: new Error('no answer'), retryLabel: 'Try again', onRetry } }));
    expect(screen.getByText('Town 1 filled up.')).toBeInTheDocument();
    expect(screen.getByText('The places could not be read.')).toBeInTheDocument();
    await userEvent.setup().click(screen.getByRole('button', { name: 'Try again' }));
    expect(onRetry).toHaveBeenCalledTimes(1);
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
