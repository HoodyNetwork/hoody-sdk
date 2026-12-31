// What the tests of Share a folder do with its folder field: a path is typed in the kit's folder chooser and taken.
import pickStrings from '../../../kit/pick/folder.strings.en.json';
import { screen, userEvent, waitFor, within } from '@app/testing';
import { expect } from 'vitest';
import strings from './strings.en.json';

const WAIT = { timeout: 8000 };
const FIELD = { name: new RegExp(strings['new.folder']) };

/** The closed folder field of the dialog, or null once the form is gone. */
export const folderField = (dialog: HTMLElement): HTMLElement | null => within(dialog).queryByRole('button', FIELD);

/** Types a full path ("/srv/data") and takes it, also where the computer's folders can't be listed. */
export async function typeFolder(dialog: HTMLElement, path: string): Promise<void> {
  await userEvent.click(within(dialog).getByRole('button', FIELD));
  const box = () => screen.queryByRole('combobox', { name: new RegExp(pickStrings.search, 'i') });
  await waitFor(() => expect(box()).not.toBeNull(), WAIT);
  await userEvent.clear(box()!);
  await userEvent.type(box()!, path);
  const anyway = () => screen.queryByRole('button', { name: pickStrings.anyway });
  // Enter does nothing until the folder has answered. Where it can't be listed there is no row for the typed path: Enter takes what is typed.
  await waitFor(async () => {
    if (box() !== null && anyway() === null) await userEvent.type(box()!, '{Enter}');
    expect(box() === null || anyway() !== null).toBe(true);
  }, WAIT);
  const button = anyway();
  if (button) await userEvent.click(button);
  await waitFor(() => expect(box()).toBeNull(), WAIT);
}
