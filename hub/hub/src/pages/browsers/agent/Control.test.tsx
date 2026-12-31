// What the two ends of a private take over do: "Hand back" opens the page again, so that agents can read it; "Keep this page private"
// leaves it as it is. What the first one costs is said before the press.
// drawn: the two buttons differ only in what is sent after the browser came back, so they have to be pressed on the page itself
import { act, renderPage, screen, waitFor } from '@app/testing';
import { answers, reply } from '@core';
import { expect, it } from 'vitest';
import page from '../page';
import { routes } from '../data';
import bar from '../strings.en.json';
import strings from './strings.en.json';

const LONG = { timeout: 15_000 };
async function takeOver() {
  const state = { opened: 0 };
  await renderPage(page, {
    path: '/browsers?sel=atlas.0000000000a1:1',
    rules: [reply(routes.visit, () => { state.opened++; return answers.ok({ instanceGeneration: 'gen_1234567890abcdef', tabId: 1 }); })],
  });
  await press(strings.take);
  await screen.findByRole('button', { name: strings.keepPrivate }, LONG);
  return state;
}
const press = async (name: string) => {
  const button = await screen.findByRole('button', { name }, LONG);
  await waitFor(() => expect(button).toBeEnabled(), LONG);
  act(() => button.click());
};

it('hands the browser back and opens the page again, and says before what is lost', async () => {
  const state = await takeOver();
  expect(screen.getByText(bar.private, { exact: false })).toBeVisible();
  expect(state.opened).toBe(0);
  await press(strings.give);
  await screen.findByRole('button', { name: strings.take }, LONG);
  await waitFor(() => expect(state.opened).toBe(1), LONG);
}, 60_000);

it('keeps the page private: nothing is opened', async () => {
  const state = await takeOver();
  await press(strings.keepPrivate);
  await screen.findByRole('button', { name: strings.take }, LONG);
  // A whole further round on the same browser: a page opened by the first one would have been asked for by now.
  await press(strings.take);
  await screen.findByRole('button', { name: strings.keepPrivate }, LONG);
  expect(state.opened).toBe(0);
  await press(strings.give);
  await waitFor(() => expect(state.opened).toBe(1), LONG);
}, 60_000);
