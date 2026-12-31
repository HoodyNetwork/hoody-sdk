// drawn: whether a question opens from the address is known only to the drawn page
// A question about a Feed stands in the address (?win=) and belongs to the computer and realm it was asked on. On another computer
// Forward opens nothing, though a Feed there has the same id.
import { capture, fixtureWorld } from '@core';
import { setTarget } from '@core/ctx';
import { act, renderPage, screen, userEvent, waitFor } from '@app/testing';
import { afterEach, beforeEach, expect, test } from 'vitest';
import { dropDecks } from './data';
import { resetFixtureServer } from './fixtures';
import page from './page';
import strings from './strings.en.json';
import { moreButton } from './testRig';

beforeEach(() => { dropDecks(); resetFixtureServer(); });
afterEach(() => { dropDecks(); resetFixtureServer(); });
const SOON = { timeout: 8000 };
const question = () => screen.queryByRole('alertdialog');

test('Delete asked on one computer: Forward opens it there again, and not on another one', async () => {
  const { router } = await renderPage(page, { state: 'blog', path: '/feed' });
  await expect.poll(moreButton, SOON).not.toBeNull();
  await userEvent.click(moreButton()!);
  await userEvent.click(await screen.findByRole('menuitem', { name: new RegExp(`^${strings['set.deleteDo']}`) }, SOON));
  await waitFor(() => expect(question()).not.toBeNull(), SOON);
  const asked = router.state.location.searchStr;
  await act(async () => { router.history.back(); });
  await waitFor(() => expect(question()).toBeNull(), SOON);
  await act(async () => { router.history.forward(); });
  await waitFor(() => expect(question()).not.toBeNull(), SOON);
  await act(async () => { router.history.back(); });
  await waitFor(() => expect(question()).toBeNull(), SOON);
  const here = capture().target!;
  const other = fixtureWorld.computers.find((c) => c.id !== here.container.id && c.status === 'running')!;
  await act(async () => { setTarget({ project: here.project, container: { id: other.id, server_name: other.server_name ?? 's' } }); });
  await expect.poll(moreButton, SOON).not.toBeNull();
  await act(async () => { router.history.forward(); });
  await waitFor(() => expect(router.state.location.searchStr).toBe(asked), SOON);
  await expect.poll(moreButton, SOON).not.toBeNull();
  expect(question()).toBeNull();
}, 40_000);
