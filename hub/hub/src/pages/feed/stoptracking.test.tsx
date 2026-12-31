// A new Feed was asked for and its answer got lost; then the page was left and opened again. "Stop tracking" ends the notice there
// too, and the same answers can be sent again.
import { afterEach, beforeEach, expect, it } from 'vitest';
import { act, renderPage, screen, userEvent, waitFor, within } from '@app/testing';
import { answers, reply } from '@core';
import { dropDecks } from './data';
import { resetFixtureServer } from './fixtures';
import page from './page';
import { routes } from './routes';
import { cardStands, onScreen } from './testRig';

const clean = () => { dropDecks(); resetFixtureServer(); };
beforeEach(clean);
afterEach(clean);

const SLOW = { timeout: 8000 };
const BAND = 'This may have gone through';
const press = async (name: string | RegExp) => { await screen.findByRole('button', { name }, SLOW); await cardStands(); await userEvent.click(screen.getByRole('button', { name })); };
const answerAll = async () => {
  await press(/^acme-api/);
  await press('A page people can open');
  await press('No hurry');
};

it('asked for in an earlier visit, never made: Stop tracking ends it, and the same can be asked for again', async () => {
  let sent = 0;
  const lost = reply(routes.create, () => { sent += 1; return answers.lost(); });
  const { router } = await renderPage(page, { state: 'two', path: '/feed?begin=1', rules: [lost] });
  await answerAll();
  await screen.findByText(BAND, undefined, SLOW);
  await act(() => router.navigate({ href: '/feed' }));
  await expect.poll(onScreen, SLOW).not.toBeNull();
  await act(() => router.navigate({ href: '/feed?begin=1' }));
  await screen.findByText(BAND, undefined, SLOW);
  await userEvent.click(screen.getByRole('button', { name: 'Stop tracking' }));
  await userEvent.click(within(await screen.findByRole('alertdialog')).getByRole('button', { name: 'Stop tracking anyway' }));
  await waitFor(() => expect(screen.queryByText(BAND)).toBeNull(), SLOW);
  expect(sent).toBe(1);
  // The first two answers stand; the last one asks again.
  await press('No hurry');
  await waitFor(() => expect(sent).toBe(2), SLOW);
}, 60000);
