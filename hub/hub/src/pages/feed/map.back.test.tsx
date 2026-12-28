// Vitest: Back from a question of the Map goes to the list and keeps what was written: Change opens the question with it again.
import { afterEach, beforeEach, expect, it } from 'vitest';
import { renderPage, screen, userEvent, within } from '@app/testing';
import overlay from '@kit/overlays/strings.en.json';
import { dropDecks } from './data';
import { engineOf, resetFixtureServer } from './fixtures';
import page from './page';
import strings from './strings.en.json';

const start = () => { dropDecks(); resetFixtureServer(); };
beforeEach(start);
afterEach(start);

const WAIT = { timeout: 5000 };
const field = () => screen.findByRole('textbox', { name: strings['map.value'].replace('{{question}}', 'Price') }, WAIT);

it('Back to the list and Change once more: the words are there', async () => {
  await renderPage(page, { state: 'played', path: '/feed?sheet=map' });
  const map = await screen.findByRole('dialog', { name: strings['map.title'] }, WAIT);
  const change = async () => userEvent.click(await within(map).findByRole('button', { name: strings['map.changeWhat'].replace('{{question}}', 'Price') }, WAIT));
  await change();
  await userEvent.clear(await field());
  await userEvent.type(await field(), '12 € for two');
  await userEvent.click(within(map).getByRole('button', { name: overlay.back.replace('{{title}}', strings['map.title']) }));
  await expect.poll(() => screen.queryByRole('textbox')).toBeNull();
  await change();
  expect(await field()).toHaveValue('12 € for two');
  // Nothing was decided by it.
  expect(engineOf('played')?.feeds[0]?.places.find((p) => p.id === 'price')?.value).not.toBe('12 € for two');
});
