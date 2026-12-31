// Test helper: the fields of the New computer window, found as a person finds them. The server and the computer to copy are
// pickers: a button that says the choice and its label, and a list of options once it is pressed.
import { screen, userEvent, waitFor, within } from '@app/testing';
import infoTip from '../../kit/overlays/InfoTip.strings.en.json';
import strings from './strings.en.json';

const T = { timeout: 20_000 };
const esc = (x: string) => x.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/** The name's text field (its row and group carry the same label). */
export const nameField = (d: HTMLElement) => within(d).getByRole('textbox', { name: strings['field.name'] }) as HTMLInputElement;

/** A picker's button, by its label; the label's own help button ("About Project") is not it. */
const called = (label: string) => new RegExp(`^(?!${esc(infoTip['info.about'].replace('{{subject}}', label))}$)(.*\\s)?${esc(label)}$`, 's');
export const picker = (d: HTMLElement, label: string) => within(d).getByRole('button', { name: called(label) });
export const findPicker = (d: HTMLElement, label: string) => within(d).findByRole('button', { name: called(label) }, T);

/** Opens a place of Make it yours by its entry in the menu at the side. */
export const toPlace = (d: HTMLElement, label: string | RegExp) => userEvent.click(within(within(d).getByRole('navigation', { name: strings['create.mine'] })).getByRole('button', { name: label }));
/** The realms' entry, inside a realm and in All realms. */
export const REALMS = new RegExp(`^(${strings['create.realms']}|${strings['create.realmsMore']})$`);

/** Opens a picker and gives its list. */
export async function openList(d: HTMLElement, label: string): Promise<HTMLElement> {
  await userEvent.click(await findPicker(d, label));
  return screen.findByRole('listbox', { name: label }, T);
}

/** What a picker's list offers: each row's text, whether it is the chosen one and whether it is off. The list is closed again. */
export async function rowsOf(d: HTMLElement, label: string): Promise<{ text: string; on: boolean; off: boolean }[]> {
  const list = await openList(d, label);
  const rows = within(list).queryAllByRole('option').map((o) => ({ text: o.textContent ?? '', on: o.getAttribute('aria-selected') === 'true', off: o.getAttribute('aria-disabled') === 'true' }));
  await userEvent.keyboard('{Escape}');
  await waitFor(() => { if (screen.queryByRole('listbox', { name: label })) throw new Error('the list is still open'); }, T);
  return rows;
}
export const optionsOf = async (d: HTMLElement, label: string) => (await rowsOf(d, label)).map((r) => r.text);

/** Picks the option whose text holds `name`. */
export async function pickOption(d: HTMLElement, label: string, name: string): Promise<void> {
  const list = await openList(d, label);
  await userEvent.click(within(list).getByRole('option', { name: new RegExp(esc(name)) }));
}
