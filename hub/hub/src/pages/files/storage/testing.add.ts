// How a test goes through the Add storage window: choose a service, fill its fields, name the folder, Connect.
import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import strings from './strings.en.json';

export const dlg = () => screen.getByRole('dialog');
const press = async (name: string) => userEvent.click(await waitFor(() => within(dlg()).getByRole('button', { name })));

/** Step 1: the service's own tile, or the search for every other one (`nth`: which of two rows of the same name). */
export async function choose(name: string, nth = 0) {
  const tile = within(dlg()).queryByRole('button', { name });
  if (tile) { await userEvent.click(tile); return; }
  await userEvent.click(within(dlg()).getByRole('button', { name: /SFTP or Nextcloud/ }));
  await userEvent.type(await screen.findByRole('combobox'), name);
  await userEvent.click((await screen.findAllByRole('option', { name }))[nth]!);
}
/** The fields that are not needed to connect. */
export const more = () => press(strings['add.more']);
export const next = () => press(strings['add.next']);
/** Step 2 to the end: the suggested folder name stays. */
export async function connect() {
  await next();
  await press(strings['connect.go']);
}
