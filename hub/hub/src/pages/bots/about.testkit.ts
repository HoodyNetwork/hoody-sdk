// For the tests of an open Bot: what it is set to and where it runs stand behind its job in the head line ("About Chief").
// eslint-disable-next-line no-restricted-imports -- a helper of this page's tests, not page code
import { screen, userEvent, within } from '@app/testing';
import strings from './strings.en.json';

export const botHead = async (bot = 'Chief') => (await screen.findByRole('heading', { level: 2, name: bot })).closest('header') as HTMLElement;

/** Opened as a person does; the card with its lines. */
export async function openAbout(bot = 'Chief'): Promise<HTMLElement> {
  const name = strings['place.about'].replace('{{bot}}', bot);
  await userEvent.click(within(await botHead(bot)).getByRole('button', { name: (said) => said.startsWith(name) }));
  return screen.findByRole('dialog', { name });
}
