// In an open Bot: the restart that updates its computer. A block on top of the column at the right, or one row over the message box where
// there is no such column. It asks first, Later takes it away, and one that goes on or did not help stays, whatever else is shown.
import { beginRestart, fixtureWorld } from '@core';
import { fireEvent, renderPage, screen, waitFor, within } from '@app/testing';
import words from '@kit/states/RestartComputer.strings.en.json';
import { beforeAll, expect, it } from 'vitest';
import page from './page';
import strings from './strings.en.json';

beforeAll(async () => {
  await import('./view');
}, 30000);

const CHIEF = 'c-atlas~a1b2c3d4e5f60718293a4b5c~chief';
const TITLE = 'Restart atlas to update it';
const block = async () => {
  await renderPage(page, { path: `/bots?sel=${encodeURIComponent(CHIEF)}` });
  const side = await screen.findByRole('complementary', { name: strings['place.beside'] }, { timeout: 8000 });
  const title = await within(side).findByRole('heading', { name: TITLE }, { timeout: 8000 });
  return { side, title, part: title.closest('section')! };
};

it('stands first and once, says why, and Restart asks before anything is sent', async () => {
  const { side, part } = await block();
  expect(side.firstElementChild).toBe(part);
  expect(screen.getAllByText(new RegExp(TITLE))).toHaveLength(1);
  expect(part.textContent).toContain(words['update.why']);
  fireEvent.click(within(part).getByRole('button', { name: 'Restart atlas' }));
  expect(await screen.findByRole('alertdialog')).toBeVisible();
  expect(part.textContent).toContain(words['update.why']);
});

it('Later takes it away, and a restart that goes on brings it back', async () => {
  const { title, part } = await block();
  fireEvent.click(within(part).getByRole('button', { name: words['version.later'] }));
  await waitFor(() => expect(title.isConnected).toBe(false));
  const atlas = fixtureWorld.current;
  void beginRestart({ project: { id: atlas.project_id }, container: { id: atlas.id, server_name: atlas.server_name } }, 'restart', null);
  const again = await screen.findByRole('heading', { name: TITLE }, { timeout: 8000 });
  await waitFor(() => expect(again.closest('section')!.textContent).toMatch(/Restarting/));
});
