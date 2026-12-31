// What a person does with files here: several chosen on a phone keep to one row of buttons; Copy and Move ask for the folder where no
// other side is shown; one file open has its ways in one row, the text with all the room on a phone.
// drawn: which buttons stand in the header, and what a press on them opens, is only known to the drawn page
import { computerHandle, fixtureWorld } from '@core';
import { act, renderPage, screen, userEvent, waitFor, within } from '@app/testing';
import { toastQueue } from '@kit/states/Toast.store';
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
    // Its own folder is marked, not taken: the button is off and says why, before anything is pressed.
    await userEvent.click(await within(ask).findByRole('option', { name: /^app/ }));
    const own = within(ask).getByRole('button', { name: words['to.choose'].replace('{{name}}', 'app') });
    expect(own).toHaveAccessibleDescription(words['to.here']);
    await userEvent.click(own);
    expect(screen.getByRole('dialog', { name: words['to.copyTitle'].replace('{{name}}', 'server.js') })).toBeInTheDocument();
    expect(sentChanges).toEqual([]);
    // Another one marked: the reason was about its own. Then the folder above, by its path.
    await userEvent.click(within(ask).getByRole('option', { name: /^media/ }));
    expect(within(ask).queryByRole('button', { name: words['to.choose'].replace('{{name}}', 'app') })).toBeNull();
    await userEvent.type(within(ask).getByRole('combobox'), '/srv/');
    await userEvent.click(await within(ask).findByRole('button', { name: words['to.choose'].replace('{{name}}', 'srv') }));
    const go = await screen.findByRole('dialog', { name: /server\.js/ });
    expect(plain(go.textContent)).toContain('/srv/server.js');
    await userEvent.click(within(go).getByRole('button', { name: transferWords['copy.primary'] }));
    await waitFor(() => expect(sentChanges).toEqual(['copy:/srv/app/server.js>/srv/server.js']), { timeout: 5_000 });
  }, 90_000);
});

describe('a finished copy or move', () => {
  const UNKNOWN = 'This may have gone through';
  const said = () => toastQueue().visibleToasts.map((x) => x.content);
  const titles = () => said().map((x) => plain(x.title));
  const begin = async (row: string, act: 'to.copy' | 'to.move', go: 'copy.primary' | 'move.primary', above = 'media') => {
    await userEvent.click(within(await rowOf(row)).getByRole('button', { name: /actions|more/i }));
    await userEvent.click(await screen.findByRole('menuitem', { name: new RegExp(`^${words[act]}`) }));
    const ask = await screen.findByRole('dialog', {}, { timeout: 30_000 });
    await within(ask).findByText(above);
    await userEvent.click(within(ask).getByRole('button', { name: new RegExp(`^${words['to.choose'].replace('{{name}}', '')}`) }));
    await userEvent.click(await screen.findByRole('button', { name: transferWords[go] }));
  };
  const pendingCopy = async (state: 'transferLost' | 'transferNone', close = true) => {
    const r = await renderPage(page, { state, path: at('/srv/app') });
    await begin('server.js', 'to.copy', 'copy.primary');
    const dialog = screen.getByRole('dialog');
    await within(dialog).findByText(/may have gone through/i);
    if (close) {
      await userEvent.click(within(dialog).getByRole('button', { name: (n, el) => n === transferWords.close && !el.hasAttribute('data-dialog-close') }));
      await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
      // The closed window says that the answer is still missing, never that it was made.
      await waitFor(() => expect(titles()).toEqual([UNKNOWN]));
    } else expect(said()).toEqual([]);
    return r;
  };
  beforeEach(() => { for (const x of toastQueue().visibleToasts) toastQueue().close(x.key); });

  it('is said with its name and its folder, which is not on screen, and the button opens that folder', async () => {
    await renderPage(page, { path: at('/srv/app') });
    await begin('server.js', 'to.copy', 'copy.primary');
    await waitFor(() => expect(said()).toHaveLength(1), { timeout: 8_000 });
    expect(plain(said()[0]!.title)).toBe('Copied server.js to /srv');
    expect(said()[0]!.action!.label).toBe(words['made.open']);
    act(() => { said()[0]!.action!.onAction(); });
    await rowOf('media');
  }, 90_000);

  it('a move says that it moved', async () => {
    await renderPage(page, { path: at('/home/ada/projects/site') });
    await begin('deploy.sh', 'to.move', 'move.primary', 'site');
    await waitFor(() => expect(said()).toHaveLength(1), { timeout: 8_000 });
    expect(plain(said()[0]!.title)).toBe('Moved deploy.sh to /home/ada/projects');
  }, 90_000);

  for (const close of [true, false]) {
    it(`Check again proves a lost copy once with its dialog ${close ? 'closed' : 'open'}`, async () => {
      await pendingCopy('transferLost', close);
      const controls = close ? screen : within(screen.getByRole('dialog'));
      await userEvent.click(await controls.findByRole('button', { name: /check again/i }));
      await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull(), { timeout: 8_000 });
      await waitFor(() => expect(titles().filter((x) => x !== UNKNOWN)).toEqual(['Copied server.js to /srv']), { timeout: 8_000 });
      // A window that is open when the copy is proved closes without a word of doubt.
      if (!close) expect(titles()).not.toContain(UNKNOWN);
    }, 90_000);
  }

  it('Check again on Transfers says it too, and the button opens the folder', async () => {
    const r = await pendingCopy('transferLost');
    await act(async () => { r.router.history.push(`/files?a=${HANDLE}&ap=%2Fsrv&tab=transfers`); await r.router.load(); });
    await userEvent.click(await screen.findByRole('button', { name: /check again/i }));
    await waitFor(() => expect(titles().filter((x) => x !== UNKNOWN)).toEqual(['Copied server.js to /srv']), { timeout: 8_000 });
    act(() => { said().find((x) => plain(x.title) !== UNKNOWN)!.action!.onAction(); });
    await rowOf('media');
  }, 90_000);

  it('a check that finds nothing there proves nothing: the line stays and no notice comes', async () => {
    await pendingCopy('transferNone');
    const check = await screen.findByRole('button', { name: /check again/i });
    await userEvent.click(check);
    await waitFor(() => expect(screen.getByRole('button', { name: /check again/i })).toBeEnabled(), { timeout: 8_000 });
    expect(screen.getByText(/may have gone through/i)).toBeInTheDocument();
    expect(titles()).toEqual([UNKNOWN]);
  }, 90_000);

  it('stopping tracking leaves no success notice', async () => {
    await pendingCopy('transferNone');
    await userEvent.click(await screen.findByRole('button', { name: transferWords['held.stop'] }));
    const confirm = await screen.findByRole('alertdialog', { name: transferWords['held.stopTitle'] });
    await userEvent.click(within(confirm).getByRole('button', { name: transferWords['held.stop'] }));
    await screen.findByText(/was not checked/i);
    expect(titles()).toEqual([UNKNOWN]);
  }, 90_000);

  it('several are counted', async () => {
    await renderPage(page, { path: at('/srv/app') });
    await choose('server.js');
    await choose('package.json');
    await userEvent.click(await screen.findByRole('button', { name: words['to.copy'] }));
    const ask = await screen.findByRole('dialog', {}, { timeout: 30_000 });
    await within(ask).findByText('media');
    await userEvent.click(within(ask).getByRole('button', { name: new RegExp(`^${words['to.choose'].replace('{{name}}', '')}`) }));
    await userEvent.click(await screen.findByRole('button', { name: transferWords['copy.primary'] }));
    await waitFor(() => expect(said()).toHaveLength(1), { timeout: 8_000 });
    expect(plain(said()[0]!.title)).toBe('Copied 2 items to /srv');
  }, 90_000);

  it('on a phone the two sides take turns, so what went to the other one is said', async () => {
    phone();
    await renderPage(page, { path: `${at('/srv/app')}&b=${HANDLE}&bp=%2Ftmp&panes=two` });
    await userEvent.click(within(await rowOf('server.js')).getByRole('button', { name: /actions|more/i }));
    await userEvent.click(await screen.findByRole('menuitem', { name: /^Copy to .*tmp/ }));
    await userEvent.click(await screen.findByRole('button', { name: transferWords['copy.primary'] }));
    await waitFor(() => expect(said().map((x) => plain(x.title))).toEqual(['Copied server.js to /tmp']), { timeout: 8_000 });
  }, 90_000);

  it('with the other folder beside this one nothing more is said: the file shows up there', async () => {
    await renderPage(page, { path: `${at('/srv/app')}&b=${HANDLE}&bp=%2Ftmp` });
    await userEvent.click(within(await rowOf('server.js')).getByRole('button', { name: /actions|more/i }));
    await userEvent.click(await screen.findByRole('menuitem', { name: /^Copy to .*tmp/ }));
    await userEvent.click(await screen.findByRole('button', { name: transferWords['copy.primary'] }));
    await waitFor(() => expect(sentChanges).toEqual(['copy:/srv/app/server.js>/tmp/server.js']), { timeout: 5_000 });
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull(), { timeout: 8_000 });
    expect(said()).toEqual([]);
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
