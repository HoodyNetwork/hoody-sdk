// Vitest: text typed in a Files dialog does not go with one Esc. Download from a link, New folder, Rename and Extract here
// ask first once something was typed, and close at once while nothing was.
import { beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { cleanup, renderPage, screen, userEvent, waitFor, within } from '@app/testing';
import archive from './Archive.strings.en.json';
import { clearExtractResultsForTest } from './data';
import { addFile, resetFiles } from './fixtures';
import { resetLinksForTest } from './link/data';
import ls from './link/link.strings.en.json';
import page from './page';
import strings from './strings.en.json';
import us from './Upload.strings.en.json';

const WAIT = { timeout: 15_000 };
const DISCARD = 'Discard';

beforeAll(async () => { await import('./view'); }, 120_000);
beforeEach(() => { cleanup(); resetFiles(); resetLinksForTest(); clearExtractResultsForTest(); });

async function start(state: string): Promise<void> {
  await renderPage(page, { path: '/files?a=atlas.00a1&ap=%2Ftmp', state });
  await waitFor(() => expect(screen.getByRole('button', { name: us['action.upload'] })).toBeEnabled(), WAIT);
}
async function rowItem(file: string, item: string): Promise<HTMLElement> {
  const row = await screen.findByRole('row', { name: new RegExp(file.replace('.', '\\.')) }, WAIT);
  await userEvent.click(within(row).getByRole('button', { name: /actions|more/i }));
  await userEvent.click(await screen.findByRole('menuitem', { name: item }, WAIT));
  return screen.findByRole('dialog', {}, WAIT);
}
const linkDialog = async (): Promise<HTMLElement> => {
  await start('linkRunning');
  await userEvent.click((await screen.findAllByRole('button', { name: strings['action.more'] }))[0]!);
  await userEvent.click(await screen.findByRole('menuitem', { name: `${ls.action}…` }));
  return screen.findByRole('dialog');
};
const newFolder = async (): Promise<HTMLElement> => {
  await start('linkRunning');
  await userEvent.click((await screen.findAllByRole('button', { name: strings['action.newFolder'] }))[0]!);
  return screen.findByRole('dialog');
};
const rename = async (): Promise<HTMLElement> => {
  addFile('/tmp/plan.txt', 10);
  await start('linkRunning');
  return rowItem('plan.txt', strings['action.rename']);
};
const extract = async (): Promise<HTMLElement> => {
  addFile('/tmp/backup.zip', 1000);
  await start('archive');
  return rowItem('backup.zip', `${archive['action.extract']}…`);
};

const CASES: readonly [string, () => Promise<HTMLElement>, string, string][] = [
  ['Download from link', linkDialog, ls['field.link'], 'https://downloads.example/a.iso'],
  ['New folder', newFolder, strings['name.label'], 'Quarterly reports'],
  ['Rename', rename, strings['name.label'], '-old'],
  ['Extract here', extract, archive['extract.field'], '-two'],
];
describe.each(CASES)('%s', (_name, open, field, text) => {
  it('asks before typed text goes', async () => {
    const d = await open();
    await waitFor(() => expect(within(d).getByLabelText(field)).toBeEnabled(), WAIT);
    await userEvent.type(within(d).getByLabelText(field), text);
    await userEvent.keyboard('{Escape}');
    await userEvent.click(await screen.findByRole('button', { name: DISCARD }, WAIT));
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull(), WAIT);
  }, 60_000);

  it('closes at once while nothing was typed', async () => {
    const d = await open();
    await waitFor(() => expect(within(d).getByLabelText(field)).toBeEnabled(), WAIT);
    await userEvent.keyboard('{Escape}');
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull(), WAIT);
  }, 60_000);
});
