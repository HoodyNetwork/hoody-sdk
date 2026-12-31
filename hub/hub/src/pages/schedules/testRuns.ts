// Test helper: the editor's "When" choice is the Hub's own list (a button that opens it), never a stack of radios.
import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import strings from './strings.en.json';

type Kind = 'every' | 'hourly' | 'daily' | 'weekdays' | 'weekly' | 'monthly' | 'reboot' | 'custom';

/** The button that opens the list (its name holds the picked kind, then the label). */
export const runsButton = async (): Promise<HTMLElement> => screen.findByRole('button', { name: new RegExp(`${strings['e.when']}$`) });

/** Opens the list and picks a kind. */
export async function pickRuns(kind: Kind): Promise<void> {
  await userEvent.click(await runsButton());
  await userEvent.click(await screen.findByRole('option', { name: strings[`ed.k.${kind}`] }));
}
