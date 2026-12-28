// Vitest: an archive in the computer's top folder. No name there can be told free (its listing leaves entries out), so every
// extract would be refused before it is sent: Extract here is off and says why, in the row's menu and inside the archive.
import { beforeAll, beforeEach, expect, it } from 'vitest';
import { renderPage, screen, userEvent, within } from '@app/testing';
import { answers, reply } from '@core';
import archive from './Archive.strings.en.json';
import { addFile, resetFiles } from './fixtures';
import page from './page';
import { findRoutes } from './ro.routes';
import files from './strings.en.json';

const WAIT = { timeout: 15_000 };
beforeAll(async () => { await import('./view'); }, 120_000);
beforeEach(() => { resetFiles(); });

const menuOf = async (folder: string): Promise<void> => {
  await renderPage(page, { path: `/files?files=old&a=atlas.00a1&ap=${encodeURIComponent(folder)}`, state: 'archive' });
  const row = await screen.findByRole('row', { name: /backup\.zip/ }, WAIT);
  await userEvent.click(within(row).getByRole('button', { name: /actions|more/i }));
};

it('in the top folder Extract here is off with its reason', async () => {
  addFile('/backup.zip', 1000);
  await menuOf('/');
  const item = await screen.findByRole('menuitem', { name: new RegExp(`^${archive['action.extract']}`) }, WAIT);
  expect(item).toHaveAttribute('aria-disabled', 'true');
  expect(document.body.textContent).toContain(archive['extract.offTop']);
}, 60_000);

it('an archive that Find opened from the top folder lies in its own folder: Extract here is offered, inside it too', async () => {
  addFile('/home/backup.zip', 1000);
  const found = answers.ok({ path: '/home', count: 1, entries: [{ name: '/home/backup.zip', is_dir: false, size: 1000, modified: Date.now() }] });
  await renderPage(page, { path: '/files?files=old&a=atlas.00a1&ap=%2F', state: 'archive', rules: findRoutes.map((rt) => reply(rt, found)) });
  await userEvent.click((await screen.findAllByRole('button', { name: files['action.find'] }, WAIT))[0]!);
  const inHome = files['find.title'].replace('{{folder}}', '/home');
  await userEvent.click(await screen.findByRole('button', { name: inHome }, WAIT));
  await userEvent.type(await screen.findByRole('searchbox', { name: files['find.field'] }, WAIT), 'backup{Enter}');
  await userEvent.click(await screen.findByRole('button', { name: files['find.previewOne'].replace('{{name}}', 'backup.zip') }, WAIT));
  const preview = await screen.findByRole('dialog', { name: /backup\.zip/ }, WAIT);
  expect(within(preview).getByRole('button', { name: archive['action.extract'] })).toBeEnabled();
  expect(document.body.textContent).not.toContain(archive['extract.offTop']);
  await userEvent.click(within(preview).getByRole('button', { name: archive['action.look'] }));
  expect(await screen.findByRole('button', { name: archive['action.extract'] }, WAIT)).toBeEnabled();
}, 60_000);

it('control: in a folder it is offered', async () => {
  addFile('/tmp/backup.zip', 1000);
  await menuOf('/tmp');
  const item = await screen.findByRole('menuitem', { name: `${archive['action.extract']}…` }, WAIT);
  expect(item).not.toHaveAttribute('aria-disabled', 'true');
}, 60_000);
