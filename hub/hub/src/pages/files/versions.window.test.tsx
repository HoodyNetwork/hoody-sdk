// Earlier versions has an address like every other window of a pane: opened from the preview, from its row and from a link, and Back closes it.
import { beforeAll, beforeEach, expect, it } from 'vitest';
import { act, renderPage, screen, userEvent, waitFor, within } from '@app/testing';
import { resetFiles } from './fixtures';
import page from './page';
import versions from './Versions.strings.en.json';

const WAIT = { timeout: 20_000 };
const ADA = `/files?a=atlas.00a1&ap=${encodeURIComponent('/home/ada')}`;
const theWindow = () => screen.findByRole('dialog', { name: new RegExp(versions.title) }, WAIT);
const row = () => screen.findByRole('row', { name: /^(?!meeting).*\bnotes\.txt/ }, WAIT);

beforeAll(async () => { await import('./view'); }, 120_000);
beforeEach(() => resetFiles());

it('opens from the preview, and closing it leaves the folder', async () => {
  const { router } = await renderPage(page, { path: `${ADA}&win=files-a-preview&asel=notes.txt` });
  await userEvent.click(await screen.findByRole('button', { name: versions.title }, WAIT));
  expect(await theWindow()).toBeInTheDocument();
  await act(async () => { await new Promise((done) => { setTimeout(done, 300); }); });
  expect(screen.getByRole('dialog', { name: new RegExp(versions.title) })).toBeInTheDocument();
  expect(router.state.location.search).toMatchObject({ win: 'files-a-versions', asel: 'notes.txt' });
  await userEvent.keyboard('{Escape}');
  await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
  expect((router.state.location.search as Record<string, string>).win).toBeUndefined();
}, 60_000);

it('opened from its row, Back closes it', async () => {
  const { router } = await renderPage(page, { path: ADA });
  await userEvent.click(within(await row()).getByRole('button', { name: /actions|more/i }));
  await userEvent.click(await screen.findByRole('menuitem', { name: new RegExp(`^${versions.title}`) }));
  await theWindow();
  act(() => router.history.back());
  await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
}, 60_000);

it('a link opens it', async () => {
  await renderPage(page, { path: `${ADA}&win=files-a-versions&asel=notes.txt` });
  expect(await theWindow()).toBeInTheDocument();
}, 60_000);

it('a link to a file that has none opens nothing', async () => {
  await renderPage(page, { path: `${ADA}&win=files-a-versions&asel=todo.md` });
  await row();
  expect(screen.queryByRole('dialog')).toBeNull();
}, 60_000);
