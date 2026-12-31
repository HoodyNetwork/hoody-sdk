// What a person aims at stays where it is while the storage is still being read, and each way on leads where its words say.
// drawn: the order of the rows, and what a press opens, are only known to the drawn page
import { answers, computerHandle, fixtureWorld, reply } from '@core';
import { renderPage, screen, userEvent, waitFor, within } from '@app/testing';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { resetFiles } from '../fixtures';
import page from '../page';
import { storageRoutes } from '../storage/routes';

const HANDLE = computerHandle(fixtureWorld.computers.find((c) => c.name === 'atlas')!);
const HOME = `/files?a=${HANDLE}&ap=%2Fhome%2Fada`;

beforeEach(() => resetFiles());
afterEach(() => { vi.restoreAllMocks(); vi.unstubAllGlobals(); });

const places = () => screen.findByRole('navigation', { name: 'Places' });
const before = (a: Element, b: Element) => (a.compareDocumentPosition(b) & Node.DOCUMENT_POSITION_FOLLOWING) !== 0;

describe('while the storage is read', () => {
  it('the rows after it come with it, so none of them moves', async () => {
    let tell = (): void => {};
    const told = new Promise<void>((done) => { tell = done; });
    const rule = reply(storageRoutes.backends, (async () => { await told; return answers.ok({ items: [] }); }) as never);
    await renderPage(page, { state: 'placesNone', path: HOME, rules: [rule] });
    const list = within(await places());
    expect(await list.findByRole('link', { name: 'Home folder' })).toBeInTheDocument();
    await screen.findByText('notes.txt');
    expect(list.queryByRole('link', { name: 'Add a place' })).toBeNull();
    expect(list.queryByRole('link', { name: 'Shared folders' })).toBeNull();
    tell();
    expect(await list.findByRole('link', { name: 'Add a place' })).toBeInTheDocument();
    expect(list.getByRole('link', { name: 'Shared folders' })).toBeInTheDocument();
  });

  it('the invitation to connect a service stands under the files, not over them', async () => {
    await renderPage(page, { state: 'placesNone', path: HOME });
    const file = await screen.findByText('notes.txt');
    const words = await screen.findByText('Your files from elsewhere, as a folder here.');
    expect(before(file, words)).toBe(true);
  });
});

describe('Another service', () => {
  it('asks which one before it shows a field, and has all of them', async () => {
    await renderPage(page, { state: 'placesNone', path: `/files?a=${HANDLE}&place=add` });
    await userEvent.click(await screen.findByRole('button', { name: /^Another service/ }));
    const form = within(await screen.findByRole('dialog'));
    expect(form.queryAllByRole('textbox')).toHaveLength(0);
    await userEvent.click(form.getByRole('button', { name: /SFTP or Nextcloud/ }));
    await userEvent.type(await screen.findByRole('combobox'), 'Backblaze');
    await userEvent.click((await screen.findAllByRole('option', { name: 'Backblaze B2' }))[0]!);
    expect(await form.findByLabelText(/^Account/)).toBeInTheDocument();
  });
});

describe('a search without a hit', () => {
  it('has the folders below as its main button, once, with Clear filters beside it', async () => {
    await renderPage(page, { state: 'placesFive', path: HOME });
    await screen.findByText('notes.txt');
    const pane = within(screen.getByRole('region', { name: 'Left pane' }));
    await userEvent.type(pane.getByRole('searchbox'), 'README');
    const below = await pane.findAllByRole('button', { name: 'Look for README in the folders below too' });
    expect(below).toHaveLength(1);
    const clear = pane.getAllByRole('button', { name: 'Clear filters' }).at(-1)!;
    expect(before(below[0]!, clear)).toBe(true);
    await userEvent.click(clear);
    await waitFor(() => expect(pane.getByRole('searchbox')).toHaveValue(''));
    expect(await screen.findByText('notes.txt')).toBeInTheDocument();
  });

  it('with a hit the way below stays a line over the files', async () => {
    await renderPage(page, { state: 'placesFive', path: HOME });
    const pane = within(await screen.findByRole('region', { name: 'Left pane' }));
    await screen.findByText('notes.txt');
    await userEvent.type(pane.getByRole('searchbox'), 'notes');
    expect(await pane.findAllByRole('button', { name: 'Look for notes in the folders below too' })).toHaveLength(1);
    expect(screen.getByText('notes.txt')).toBeInTheDocument();
  });
});
