// For the tests of a key's end date: the field says the day and opens a calendar, where the day is typed or cleared.
import { screen, userEvent, waitFor, within } from '@app/testing';
import typed from '@kit/forms/DateTimeField.strings.en.json';
import pick from '@kit/pick/strings.en.json';
import strings from './strings.en.json';

/** The field itself: its text is the day in words, or what to do while there is none. */
export const expiryField = () => screen.getByRole('button', { name: new RegExp(strings['keyForm.expires']) });

const openDay = async () => {
  await userEvent.click(expiryField());
  return within(await screen.findByRole('dialog', { name: strings['keyForm.expires'] }));
};
const closed = () => waitFor(() => { if (screen.queryByRole('dialog', { name: strings['keyForm.expires'] })) throw new Error('the calendar is still open'); });

/** Another day (YYYY-MM-DD), typed above the calendar and taken with Enter. */
export async function typeExpiry(day: string): Promise<void> {
  const box = (await openDay()).getByRole('textbox', { name: typed['dt.date'] });
  await userEvent.clear(box);
  await userEvent.type(box, `${day}{Enter}`);
  await closed();
}

/** No day any more. */
export async function clearExpiry(): Promise<void> {
  await userEvent.click((await openDay()).getByRole('button', { name: pick.clear }));
  await closed();
}
