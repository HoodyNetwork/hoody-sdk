// "Show all realms" inside a new email address, with the shell around the page and core's real switch: the form opens again
// with the typed words, so the switch asks about no unsaved changes. While work runs the shell asks first and the form would
// close with the switch: then the words are named, and Stay keeps them.
import { QueryClientProvider } from '@tanstack/react-query';
import { createMemoryHistory, RouterProvider } from '@tanstack/react-router';
import { act, cleanup, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, expect, it } from 'vitest';
import { bootFixtureCore, capture, holdLeave, queryClient, switchLosses } from '@core';
import overlays from '@kit/overlays/strings.en.json';
import { pageReady } from '@shell/preload';
import shell from '@shell/strings.en.json';
import mail from '../pages/mail/page';
import words from '../pages/mail/strings.en.json';
import { loadCoreRules } from './fixtures';
import { buildRouter } from './router';

const WAIT = { timeout: 8000 };
const LONG = { timeout: 40_000 };
const form = () => screen.findByRole('dialog', { name: new RegExp(words['addr.newAlias']) }, WAIT);
const name = (d: HTMLElement) => within(d).getByRole('textbox', { name: words['addr.local'] }) as HTMLInputElement;
let end: (() => void) | undefined;
afterEach(() => {
  end?.();
  end = undefined;
  cleanup();
});

/** Types an address into New alias, in one realm's view, and presses Show all realms. `running`: while an upload runs. */
async function typeAndPress(running = false) {
  await pageReady(mail);
  bootFixtureCore({ rules: await loadCoreRules([mail.id], null) });
  queryClient.clear();
  const router = buildRouter([mail], { queryClient, shell: true, history: createMemoryHistory({ initialEntries: ['/mail/addresses?new=alias'] }) });
  await act(async () => {
    render(<QueryClientProvider client={queryClient}><RouterProvider router={router} /></QueryClientProvider>);
    await router.load();
  });
  const d = await form();
  await userEvent.type(name(d), 'desk');
  expect(switchLosses()).toEqual([overlays.unsavedLoss]);
  if (running) end = holdLeave('upload');
  await userEvent.click(await within(d).findByRole('button', { name: words['realm.showAll'] }, WAIT));
}

it('switches with no question, and the form opens again with what was typed', LONG, async () => {
  const before = capture().realm;
  expect(before).not.toBe('all');
  await typeAndPress();
  await waitFor(() => expect(capture().realm).toBe('all'), WAIT);
  expect(screen.queryByText(overlays.unsavedLoss)).toBeNull();
  await waitFor(async () => expect(name(await form()).value).toBe('desk'), WAIT);
});

it('while an upload runs: the question names the words too, and Stay keeps them', LONG, async () => {
  const before = capture().realm;
  await typeAndPress(true);
  const ask = await screen.findByRole('alertdialog', { name: shell['leave.title'] }, WAIT);
  expect(within(ask).getByText(overlays.unsavedLoss)).toBeInTheDocument();
  await userEvent.click(within(ask).getByRole('button', { name: shell['leave.stay'] }));
  await waitFor(() => expect(screen.queryByRole('alertdialog')).toBeNull(), WAIT);
  expect(capture().realm).toBe(before);
  expect(name(await form()).value).toBe('desk');
  expect(switchLosses()).toEqual([overlays.unsavedLoss]);
});
