// Vitest: files and folders with `%` or `\` in their name. Each stands beside the one its decoded or slashed name would be
// (the folder odd%dir in fixtures.ts), which must never be the one that is opened, changed or deleted.
// drawn: which file a press on one of two look-alike rows really opens or renames is only known to the drawn page
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { renderPage, screen, userEvent, waitFor, within } from '@app/testing';
import { findDialog } from '@app/testing.either';
import { interpolate } from '@kit';
import { resetFiles, seen, sentChanges } from './fixtures';
import page from './page';
import strings from './strings.en.json';

const ODD = '/home/ada/odd%dir';
const at = (p: string) => `/files?a=atlas.00a1&ap=${encodeURIComponent(p)}`;
const FIND = '&win=files-a-find';
const table = async () => within(await screen.findByRole('region', { name: strings['pane.a'] })).findByRole('table', { name: interpolate(strings['table.label'], { name: 'atlas' }) });
const row = async (name: RegExp) => within(await table()).findByRole('row', { name });
async function rowAction(name: RegExp, action: string) {
  await userEvent.click(within(await row(name)).getByRole('button', { name: /actions|more/i }));
  await userEvent.click(await screen.findByRole('menuitem', { name: new RegExp(`^${action}`) }));
}
async function find(q: string) {
  await table();
  const d = await findDialog();
  await userEvent.type(within(d).getByRole('searchbox', { name: strings['find.field'] }), `${q}{Enter}`);
  return within(d).findByRole('list', { name: interpolate(strings['find.list'], { q }) });
}

beforeAll(async () => { await import('./view'); }, 120_000);
beforeEach(() => resetFiles());
afterEach(() => vi.restoreAllMocks());

describe('names with % and \\', () => {
  it('downloads 100%25.txt, not 100%.txt', async () => {
    const opened: string[] = [];
    vi.spyOn(window, 'open').mockImplementation((u) => { opened.push(String(u)); return null; });
    await renderPage(page, { path: at(ODD) });
    await rowAction(/100%25\.txt/, strings['action.download']);
    expect(opened).toHaveLength(1);
    expect(opened[0]).toMatch(/\/api\/v1\/files\/home\/ada\/odd%25dir\/100%2525\.txt\?download=1$/);
  });

  it('renames 100%25.txt to a name with %, and leaves 100%.txt alone', async () => {
    await renderPage(page, { path: at(ODD) });
    await rowAction(/100%25\.txt/, strings['action.rename']);
    const d = await findDialog();
    const field = within(d).getByRole('textbox', { name: strings['name.label'] });
    await userEvent.clear(field);
    await userEvent.type(field, 'a\\c.txt');
    expect(within(d).getByText(strings['name.chars'])).toBeInTheDocument();
    await userEvent.clear(field);
    await userEvent.type(field, '50%.txt');
    await userEvent.click(within(d).getByRole('button', { name: strings['action.rename'] }));
    expect(await row(/50%\.txt/)).toBeInTheDocument();
    expect(await row(/100%\.txt/)).toBeInTheDocument();
    expect(within(await table()).queryByRole('row', { name: /100%25\.txt/ })).toBeNull();
    expect(sentChanges.length).toBeGreaterThan(0);
  });

  it('a search that names two items alike opens neither, and says why', async () => {
    await renderPage(page, { path: at(ODD) + FIND });
    const list = await find('b.txt');
    expect(within(list).getAllByText('a/b.txt')).toHaveLength(2);
    expect(within(list).getAllByText(strings['find.twin'])).toHaveLength(2);
    expect(within(list).queryByRole('button', { name: interpolate(strings['find.previewOne'], { name: 'a/b.txt' }) })).toBeNull();
  });

  it('a search inside a folder with \\ leads into that folder', async () => {
    const { router } = await renderPage(page, { path: at(`${ODD}/a\\b`) + FIND });
    const list = await find('right');
    await userEvent.click(within(list).getByRole('button', { name: interpolate(strings['find.previewOne'], { name: 'right.txt' }) }));
    await waitFor(() => expect(router.state.location.search).toMatchObject({ ap: `${ODD}/a\\b`, asel: 'right.txt' }));
    expect(seen).not.toContain(`atlas:${ODD}/a/b`);
  });
});
