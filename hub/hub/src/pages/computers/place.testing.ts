// For tests: the rows of a computer's place "Programs & addresses" (parts/inside/programs), found as a person finds them.
import { screen, userEvent, waitFor, within } from '@app/testing';
import strings from './parts/inside/programs/strings.en.json';

/** The first render of a file pays the page's cold start. */
export const SLOW = { timeout: 20_000 };
export const PLACE = '/computers?sel=atlas.00a1&tab=programs';

/** The place's own words; a row's name in them is {{name}}. */
export const words = strings;

/** The row called `name`: a program, a port's process, or an address. */
export async function placeRow(name: string): Promise<HTMLElement> {
  const row = (await screen.findByRole('button', { name, expanded: undefined }, SLOW)).closest('li');
  if (!row) throw new Error(`no row ${name}`);
  return row;
}

/** That row, unfolded. */
export async function unfoldedRow(name: string): Promise<HTMLElement> {
  const row = await placeRow(name);
  const button = within(row).getByRole('button', { name });
  if (button.getAttribute('aria-expanded') !== 'true') await userEvent.click(button);
  await waitFor(() => { if (button.getAttribute('aria-expanded') !== 'true') throw new Error(`${name} did not unfold`); });
  return row;
}

/** One entry of the menu of a short address, pressed. `row`: the row it stands in. */
export async function pressInAddressMenu(row: string, address: string, entry: string): Promise<void> {
  await userEvent.click(await within(await unfoldedRow(row)).findByRole('button', { name: strings['address.more'].replace('{{name}}', address) }));
  await userEvent.click(await screen.findByRole('menuitem', { name: `${entry}…` }));
}

/** The list of what runs behind Hoody's own programs, unfolded. */
export async function hoodyRows(): Promise<HTMLElement> {
  const own = await screen.findByRole('button', { name: strings['group.system'] }, SLOW);
  if (own.getAttribute('aria-expanded') !== 'true') await userEvent.click(own);
  const behind = await screen.findByRole('button', { name: strings['kit.runs'] }, SLOW);
  if (behind.getAttribute('aria-expanded') !== 'true') await userEvent.click(behind);
  return screen.findByRole('group', { name: strings['kit.runs'] });
}
