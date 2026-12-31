// New folder found in the search (page.ts `commands`): its address opens the form itself, not just the list of files, once.
import { beforeAll, beforeEach, expect, it } from 'vitest';
import { renderPage, screen, userEvent, waitFor } from '@app/testing';
import { resetFiles } from './fixtures';
import page from './page';
import strings from './strings.en.json';

const WAIT = { timeout: 20_000 };
beforeAll(async () => { await import('./view'); }, 120_000);
beforeEach(() => resetFiles());

it('the command New folder opens the form with its name field, and a closed form stays closed', async () => {
  const to = page.commands?.find((c) => c.id === 'newFolder')?.to;
  expect(to).toBeDefined();
  const { router } = await renderPage(page, { path: to! });
  const name = { name: strings['name.label'] };
  expect(await screen.findByRole('textbox', name, WAIT)).toBeInTheDocument();
  expect(router.state.location.search).not.toHaveProperty('new');
  await userEvent.keyboard('{Escape}');
  await waitFor(() => expect(screen.queryByRole('textbox', name)).toBeNull());
  expect(router.state.location.search).not.toHaveProperty('win');
}, 60_000);
