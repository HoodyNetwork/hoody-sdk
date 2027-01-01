// For tests only: what the order window's parts are called, and how its place is read and picked. Its pay button names the
// thing and the price ("Pay $10.00"), so a test finds it by its first words. A test that says the button is NOT there must
// use these names too: an old name is never there and proves nothing.
import { screen, userEvent, waitFor, within } from '@app/testing';
import { expect } from 'vitest';
import strings from './strings.en.json';

export const PAY = {
  buy: /^Get (?!this machine)/,
  rent: /^Get this machine/,
  reserve: /^Get this machine/,
  pay: /^Pay( \$|$)/,
  upgrade: /^Upgrade( for|$)/,
} as const;

/** With too little in the wallet the window's main button adds the money instead of buying ("Add $5.00"). */
export const ADD = /^Add \$\d/;

/** The pay button once its price is read. Until then it says the thing alone ("Get Plus"), and nothing of the order is final. */
export async function findPriced(dialog: HTMLElement, name: string | RegExp): Promise<HTMLElement> {
  await waitFor(() => expect(within(dialog).getByRole('button', { name })).toHaveAccessibleName(/\$/), { timeout: 20000 });
  return within(dialog).getByRole('button', { name });
}

/** The fold with every plan row ("Everything in Plus") or every hardware fact ("Everything in it"). */
export const MORE = new RegExp(`^${strings.every.split('{{')[0]}`);

/** What the opened fold says of a plan, by the row of the comparison. */
export const planSays = (fold: HTMLElement, row: string): string | null =>
  fold.querySelector(`tr[data-row-id="${row}"] td:last-child`)?.textContent ?? null;

/** The receipt: the steps that begin with what was paid ("Paid $10.00"). */
export async function findPaid(amount: string): Promise<HTMLElement> {
  const steps = await screen.findByRole('list', { name: strings['done.steps'] }, { timeout: 20000 });
  expect(words(steps.querySelector('li')!)).toMatch(new RegExp(`^${strings['done.paid']}\\s*${amount.replace(/[$.]/g, '\\$&')}$`));
  return steps;
}

/** The value of one line of the window ("In your wallet"), its button left in. */
export const lineOf = (dialog: HTMLElement, name: string): HTMLElement | null =>
  (([...dialog.querySelectorAll('dl > div')].find((d) => words(d.querySelector('dt')!) === name)?.querySelector('dd') as HTMLElement | undefined) ?? null);

/** The field says its choice before its name ("Helsinki Where"); "Where" alone is the line's explanation. */
const FIELD = /.+Where$/;
/** What is read out, piece by piece: without hidden pictures (a flag is letters too), and with a gap between two pieces. */
const said = (el: Node): string[] =>
  [...el.childNodes].flatMap((n) => (n instanceof Element ? (n.getAttribute('aria-hidden') === 'true' ? [] : said(n)) : [n.textContent ?? '']));
const words = (el: Element) => said(el).join(' ').replace(/[\u2066-\u2069\u200e\u200f]/g, '').replace(/\s+/g, ' ').trim();

/** The dropdown of the places; null where there is nothing to choose. */
export const placeField = (dialog: HTMLElement) => within(dialog).queryByRole('button', { name: FIELD });
/** What the place says now ("Automatic, now Frankfurt", "Helsinki"). */
export const placeNow = (dialog: HTMLElement) => words(placeField(dialog)!).replace(/\s*Where$/, '');
/** The line of the place, with what it says under the field. */
export const placeLine = (dialog: HTMLElement) =>
  [...dialog.querySelectorAll('dl > div')].find((d) => words(d.querySelector('dt')!) === strings.where) as HTMLElement;

async function open(dialog: HTMLElement) {
  await userEvent.click(placeField(dialog)!);
  const list = await screen.findByRole('listbox', { name: strings.where });
  return within(list).getAllByRole('option');
}

/** Opens the list, reads every place and whether it can be chosen, and closes it again. */
export async function places(dialog: HTMLElement): Promise<{ text: string; off: boolean; on: boolean }[]> {
  const rows = (await open(dialog)).map((o) => ({ text: words(o), off: o.getAttribute('aria-disabled') === 'true', on: o.getAttribute('aria-selected') === 'true' }));
  await userEvent.keyboard('{Escape}');
  await waitFor(() => expect(screen.queryByRole('listbox', { name: strings.where })).toBeNull());
  return rows;
}

/** Presses one place in the list. One that is full stays unchosen and leaves the list open: it is closed here. */
export async function pressPlace(dialog: HTMLElement, name: RegExp) {
  const rows = await open(dialog);
  const row = rows.slice(1).find((o) => name.test(words(o))) ?? rows.find((o) => name.test(words(o)));
  expect(row, `a place that matches ${name}`).toBeTruthy();
  await userEvent.click(row!);
  if (screen.queryByRole('listbox', { name: strings.where })) await userEvent.keyboard('{Escape}');
  await waitFor(() => expect(screen.queryByRole('listbox', { name: strings.where })).toBeNull());
}

/** Picks a place and waits until the price has been read for it: the consent is asked again. */
export async function choosePlace(dialog: HTMLElement, name: RegExp) {
  await pressPlace(dialog, name);
  await within(dialog).findByRole('checkbox', undefined, { timeout: 20000 });
}
