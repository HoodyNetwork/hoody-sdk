// For the tests: on the web the facts of one part of "About this name" stand in its Details window, behind the row's dots.
import { screen, userEvent, waitFor } from '@app/testing';
import strings from './strings.en.json';

/** Opens the Details of a part ("Renewal", "Owner", "Registration", "Nameservers") and gives its window. */
export async function detailsOf(part: string): Promise<HTMLElement> {
  const user = userEvent.setup();
  await user.click(await screen.findByRole('button', { name: strings['about.more'].replace('{{part}}', part) }, { timeout: 12000 }));
  await user.click(await screen.findByRole('menuitem', { name: new RegExp(`^${strings['about.details']}`) }, { timeout: 12000 }));
  return screen.findByRole('dialog', { name: part }, { timeout: 12000 });
}

/** Closes the Details window again. */
export async function closeDetails(part: string): Promise<void> {
  await userEvent.keyboard('{Escape}');
  await waitFor(() => { if (screen.queryByRole('dialog', { name: part })) throw new Error(`${part} is still open`); });
}
