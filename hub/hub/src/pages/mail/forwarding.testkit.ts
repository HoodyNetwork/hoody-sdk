// What the tests of Forwarding share. On the web the rules and the forwarding addresses stand on one page, each a list
// with its own name: a handful of rules as drawn ways, the addresses as rows under them. No tab, and no table until there are many.
import { expect } from 'vitest';
import { screen, userEvent, waitFor, within } from '@app/testing';
import strings from './strings.en.json';

const WAIT = { timeout: 8000 };
const LISTS = { rule: strings['fwd.rulesTitle'], address: strings['fwd.tab.destinations'] } as const;

/** The rule or the forwarding address that shows this text. */
export async function fwdLine(kind: keyof typeof LISTS, text: string): Promise<HTMLElement> {
  const find = () => within(screen.getByRole('list', { name: LISTS[kind] })).getAllByRole('listitem').find((x) => (x.textContent ?? '').includes(text));
  await waitFor(() => expect(find()).toBeTruthy(), WAIT);
  return find()!;
}

/** Its menu, open. */
export async function fwdMenu(kind: keyof typeof LISTS, text: string): Promise<HTMLElement> {
  await userEvent.click(within(await fwdLine(kind, text)).getByRole('button', { name: /^More for / }));
  return screen.findByRole('menu', undefined, WAIT);
}

/** Presses one of its actions: the button in the line where it has one, or the entry of its menu. */
export async function fwdPress(kind: keyof typeof LISTS, text: string, action: string): Promise<void> {
  const inline = within(await fwdLine(kind, text)).queryByRole('button', { name: action });
  if (inline) return userEvent.click(inline);
  return userEvent.click(within(await fwdMenu(kind, text)).getByRole('menuitem', { name: new RegExp(action) }));
}
