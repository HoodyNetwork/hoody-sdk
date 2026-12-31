// For tests of a mailbox's settings: each area stands behind its tab.
import { screen, userEvent } from '@app/testing';

/** Opens an area by its tab's name, as a person does. */
export async function openArea(name: string): Promise<void> {
  await userEvent.click(await screen.findByRole('tab', { name }, { timeout: 15_000 }));
}
