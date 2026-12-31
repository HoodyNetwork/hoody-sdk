// Vitest, in the fixture states: the Exec folder the scripts page shows. ?exec= picks it, a quiet "Folder N" tag says so, and a
// small window from the page's "..." menu opens another. Only numbered folders open; a bad value is explained, never guessed.
import { describe, expect, it, vi } from 'vitest';
import { act, renderPage, screen, userEvent, within } from '@app/testing';
import page from './page';
import strings from './strings.en.json';

const search = (router: { state: { location: { search: unknown } } }) => router.state.location.search as Record<string, unknown>;
const table = () => screen.findByRole('table', { name: strings.title }, { timeout: 5000 });
/** The page's own "..." has a name of its own; the rows, the computers and an open script have theirs. */
const openWindow = async () => {
  await userEvent.click(await screen.findByRole('button', { name: strings['menu.page'] }));
  await userEvent.click(await screen.findByRole('menuitem', { name: `${strings['folder.other']}…` }));
  await screen.findByRole('dialog', { name: strings['folder.other'] });
};
const field = () => screen.getByRole('textbox', { name: strings['folder.number'] });
const go = () => screen.getByRole('button', { name: strings['folder.go'] });
const noWindow = () => vi.waitFor(() => expect(screen.queryByRole('textbox', { name: strings['folder.number'] })).toBeNull());

describe('the script folder', () => {
  it('nothing of it stands on the page in folder 1: it is an entry of the page\'s menu, and the window says what a folder is', async () => {
    await renderPage(page);
    await within(await table()).findAllByRole('row', { name: /Weather lookup/ });
    expect(screen.queryByText('Folder 1')).toBeNull();
    expect(screen.queryByRole('button', { name: 'Advanced' })).toBeNull();
    expect(screen.queryByText(strings['folder.number'])).toBeNull();
    await openWindow();
    expect(screen.getByText(strings['folder.help'])).toBeInTheDocument();
    expect((field() as HTMLInputElement).value).toBe('');
    expect(screen.queryByRole('button', { name: strings['folder.back'] })).toBeNull();
  });

  it('opening folder 3 puts it in the address and closes the window; anything but 1 to 9999 is refused with a reason', async () => {
    const { router } = await renderPage(page, { state: 'folder3' });
    await table();
    await openWindow();
    // Letters do not go in; a number out of range stays as typed.
    for (const [v, stands] of [['10000', '10000'], ['0', '0'], ['abc', '']] as const) {
      await userEvent.clear(field());
      await userEvent.type(field(), v);
      await userEvent.click(go());
      expect(field()).toHaveValue(stands);
      expect(await screen.findByText(strings['folder.invalid'])).toBeInTheDocument();
      expect(search(router).exec).toBeUndefined();
    }
    await userEvent.clear(field());
    await userEvent.type(field(), '3{Enter}');
    await vi.waitFor(() => expect(String(search(router).exec)).toBe('3'));
    await noWindow();
  });

  it('on a phone the folder and the way back stand on the page, not behind the "..."', async () => {
    const real = window.matchMedia;
    window.matchMedia = ((q: string) => ({ ...real.call(window, q), media: q, matches: /width < 768px/.test(q), addEventListener: () => undefined, removeEventListener: () => undefined })) as typeof window.matchMedia;
    try {
      await renderPage(page, { state: 'folder3', path: '/scripts?exec=3' });
      const line = await screen.findByText('Folder 3', {}, { timeout: 5000 });
      expect(line.closest('header')).toBeNull();
      expect(screen.getByRole('button', { name: strings['folder.back'] })).toBeInTheDocument();
    } finally {
      window.matchMedia = real;
    }
  });

  it("?exec=3 shows that folder's own scripts only, with its line and what it serves, and Back returns to folder 1", async () => {
    const { router } = await renderPage(page, { state: 'folder3', path: '/scripts?exec=3' });
    const t = await table();
    await within(t).findAllByRole('row', { name: /Open bug count/ });
    expect(within(t).queryAllByRole('row', { name: /Weather lookup/ })).toEqual([]);
    expect(screen.getByText('Folder 3')).toBeInTheDocument();
    expect(await screen.findByText(strings['folder.exclusive'])).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: strings['folder.back'] }));
    await vi.waitFor(() => expect(search(router).exec).toBeUndefined());
    await within(await table()).findAllByRole('row', { name: /Weather lookup/ });
    expect(screen.queryByText('Folder 3')).toBeNull();
  });

  it('opening a script of folder 3 keeps the folder in the address', async () => {
    const { router } = await renderPage(page, { state: 'folder3', path: '/scripts?exec=3' });
    const t = await table();
    await within(t).findAllByRole('row', { name: /Open bug count/ });
    const row = within(t).getAllByRole('row').find((r) => /Open bug count/.test(r.textContent ?? ''));
    if (!row) throw new Error('no row');
    row.focus();
    await userEvent.keyboard('{Enter}');
    await vi.waitFor(() => expect(String(search(router).sel ?? '')).toMatch(/~open-bugs\.ts$/));
    expect(String(search(router).exec)).toBe('3');
  });

  it('an address with a folder the page cannot open says so at once; closed, the address is folder 1\'s again', async () => {
    const { router } = await renderPage(page, { path: '/scripts?exec=shop' });
    expect(await screen.findByText(strings['folder.bad'].replace('{{name}}', 'shop'))).toBeInTheDocument();
    expect(screen.queryByText(/^Folder \d/)).toBeNull();
    await userEvent.click(screen.getByRole('button', { name: 'Cancel' }));
    await noWindow();
    expect(search(router).exec).toBeUndefined();
    await within(await table()).findAllByRole('row', { name: /Weather lookup/ });
  });

  it('an address changed to a folder the page cannot open says so then too, and another number opens from there', async () => {
    const { router } = await renderPage(page, { state: 'folder3' });
    await within(await table()).findAllByRole('row', { name: /Weather lookup/ });
    await act(async () => { await router.navigate({ to: '/scripts' as never, search: { exec: 'shop' } as never }); });
    expect(await screen.findByText(strings['folder.bad'].replace('{{name}}', 'shop'))).toBeInTheDocument();
    await userEvent.type(field(), '3{Enter}');
    await vi.waitFor(() => expect(String(search(router).exec)).toBe('3'));
    await noWindow();
  });

  it('folder 1 never reads the exclusive marker, and shows no exclusive line', async () => {
    await renderPage(page, { state: 'folder3' });
    await table();
    expect(screen.queryByText(strings['folder.exclusive'])).toBeNull();
  });

  it('with no computer on: the entry stands in the menu, off, and says why; folder 3 still has its way back', async () => {
    const { router } = await renderPage(page, { state: 'noComputers', path: '/scripts?exec=3' });
    // Until the computers are read, the usual page stands there with the same menu.
    await screen.findByText(/^No computer(s yet| selected|s in this realm)$/, undefined, { timeout: 8000 });
    await userEvent.click(await screen.findByRole('button', { name: strings['menu.page'] }));
    const entry = await screen.findByRole('menuitem', { name: new RegExp(`^${strings['folder.other']}`) });
    expect(entry).toHaveAttribute('aria-disabled', 'true');
    expect(screen.getByText(strings['folder.off'])).toBeInTheDocument();
    await userEvent.keyboard('{Escape}');
    await userEvent.click(screen.getByRole('button', { name: strings['folder.back'] }));
    await vi.waitFor(() => expect(search(router).exec).toBeUndefined());
  });
});
