// What a person does with files here: several chosen on a phone keep to one row of buttons; Copy and Move ask for the folder where no
// other side is shown; one file open has its ways in one row, the text with all the room on a phone.
// drawn: which buttons stand in the header, and what a press on them opens, is only known to the drawn page
import { computerHandle, fixtureWorld } from '@core';
import { renderPage, screen, userEvent, waitFor, within } from '@app/testing';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { resetFiles, sentChanges } from '../fixtures';
import page from '../page';
import filesWords from '../strings.en.json';
import transferWords from '../Transfer.strings.en.json';
import words from './frame.strings.en.json';

const HANDLE = computerHandle(fixtureWorld.computers.find((c) => c.name === 'atlas')!);
const at = (path: string) => `/files?a=${HANDLE}&ap=${encodeURIComponent(path)}`;
const phone = () => vi.stubGlobal('matchMedia', (q: string) => ({ matches: /width|coarse|hover: none/.test(q), media: q, onchange: null, addListener: () => {}, removeListener: () => {}, addEventListener: () => {}, removeEventListener: () => {}, dispatchEvent: () => false }));
const plain = (s: string | null | undefined) => (s ?? '').replace(/[\u2066-\u2069]/g, '');
const rowOf = async (name: string) => (await screen.findByText(name, { selector: 'span' }, { timeout: 60_000 })).closest<HTMLElement>('tr')!;
const choose = async (name: string) => userEvent.click(within(await rowOf(name)).getByRole('checkbox'));

beforeEach(() => resetFiles());
afterEach(() => { vi.restoreAllMocks(); vi.unstubAllGlobals(); });

describe('several files on a phone', () => {
  it('one button and a menu with the rest, so Delete is no neighbour of Copy', async () => {
    phone();
    await renderPage(page, { state: 'placesFive', path: at('/srv/app') });
    await choose('server.js');
    await choose('package.json');
    expect(await screen.findByRole('button', { name: words['to.copy'] })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: words['to.move'] })).toBeNull();
    expect(screen.queryByRole('button', { name: filesWords['action.deleteSelected'] })).toBeNull();
    const more = screen.getAllByRole('button', { name: 'More' });
    await userEvent.click(more.at(-1)!);
    const menu = await screen.findByRole('menu');
    expect(within(menu).getByRole('menuitem', { name: new RegExp(`^${words['to.move']}`) })).toBeInTheDocument();
    expect(within(menu).getByRole('menuitem', { name: new RegExp(`^${filesWords['action.deleteSelected']}`) })).toBeInTheDocument();
  }, 90_000);
});

describe('Copy to where no other side is shown', () => {
  it('names the file, opens one folder above its own, refuses its own, and copies into the one chosen', async () => {
    await renderPage(page, { state: 'placesFive', path: at('/srv/app') });
    await userEvent.click(within(await rowOf('server.js')).getByRole('button', { name: /actions|more/i }));
    await userEvent.click(await screen.findByRole('menuitem', { name: new RegExp(`^${words['to.copy']}`) }));
    const ask = await screen.findByRole('dialog', { name: words['to.copyTitle'].replace('{{name}}', 'server.js') }, { timeout: 30_000 });
    await userEvent.click(await within(ask).findByText('app'));
    await waitFor(() => expect(within(ask).queryByText('media')).toBeNull());
    await userEvent.click(within(ask).getByRole('button', { name: 'Use this folder' }));
    expect(await within(ask).findByText(words['to.here'])).toBeInTheDocument();
    expect(sentChanges).toEqual([]);
    await userEvent.click(within(ask).getByRole('button', { name: 'Up one folder' }));
    await within(ask).findByText('media');
    // The reason was about the folder before.
    expect(within(ask).queryByText(words['to.here'])).toBeNull();
    await userEvent.click(within(ask).getByRole('button', { name: 'Use this folder' }));
    const go = await screen.findByRole('dialog', { name: /server\.js/ });
    expect(plain(go.textContent)).toContain('/srv/server.js');
    await userEvent.click(within(go).getByRole('button', { name: transferWords['copy.primary'] }));
    await waitFor(() => expect(sentChanges).toEqual(['copy:/srv/app/server.js>/srv/server.js']), { timeout: 5_000 });
  }, 90_000);
});

describe('one file open', () => {
  const open = async () => {
    await renderPage(page, { state: 'placesFive', path: at('/srv/app') });
    await userEvent.click(await screen.findByText('server.js', { selector: 'span' }, { timeout: 60_000 }));
    return screen.findByRole('dialog', { name: /server\.js/ }, { timeout: 30_000 });
  };

  it('every way to open it stands in one row under it, and only Close and Download at the end', async () => {
    const d = await open();
    const choose = await within(d).findByRole('button', { name: filesWords['ow.openWith'] });
    const row = choose.parentElement!;
    for (const way of ['action.view', 'action.edit'] as const) expect(row).toContainElement(within(d).getByRole('button', { name: filesWords[way] }));
    for (const name of [filesWords['action.download'], filesWords['preview.close']]) {
      const end = within(d).getAllByRole('button', { name }).at(-1)!;
      expect(row).not.toContainElement(end);
    }
  }, 90_000);

  it('on a phone the viewer and the editor are in the menu, and there is no title over the row', async () => {
    phone();
    const d = await open();
    expect(await within(d).findByRole('button', { name: filesWords['ow.openWith'] })).toBeInTheDocument();
    expect(within(d).queryByRole('button', { name: filesWords['action.view'] })).toBeNull();
    expect(within(d).queryByRole('heading', { name: filesWords['preview.ways'] })).toBeNull();
    await userEvent.click(within(d).getByRole('button', { name: filesWords['preview.ways'] }));
    const menu = await screen.findByRole('menu');
    expect(within(menu).getAllByRole('menuitem').map((x) => plain(x.textContent))).toEqual([expect.stringContaining(filesWords['action.view']), expect.stringContaining(filesWords['action.edit'])]);
  }, 90_000);
});
