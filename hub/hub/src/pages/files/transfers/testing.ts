// For tests only: Transfers as the web draws it. Its line is in the Hub's menu (shell/AreasFiles.tsx), which a page test does not
// draw, so a test goes there by the same address; and a transfer's row is found by its name and where it goes.
import { act, renderPage as render, screen, userEvent, waitFor, within } from '@app/testing';
import { expect } from 'vitest';
import ls from '../link/link.strings.en.json';
import { tabHref } from '../places/places.pure';
import xs from './transfers.strings.en.json';

type Page = Awaited<ReturnType<typeof render>>;
let now: Page | null = null;

/** The kit's renderPage; the page drawn last is the one openTab moves. */
export const renderPage: typeof render = async (...a) => { now = await render(...a); return now; };

/** What the menu's line does: the address of this page with that tab. */
export async function openTab(tab: 'transfers' | 'pc'): Promise<void> {
  const r = now!.router;
  await act(async () => { r.history.push(tabHref(r.state.location.search as Record<string, string>, tab)); await r.load(); });
}
export const toTransfers = () => openTab('transfers');

/** By the folder's notice of its link downloads. Its button is drawn anew when the notice turns from "running" to "needs you", which a
 *  lost answer does right after the window closes: a press that met the old one is made again. */
export async function seeTransfers(): Promise<void> {
  await screen.findByRole('button', { name: ls['notice.open'] }, { timeout: 8000 });
  await waitFor(async () => {
    const see = screen.queryByRole('button', { name: ls['notice.open'] });
    if (see) await userEvent.click(see);
    expect(screen.getByRole('heading', { level: 1, name: xs.title })).toBeInTheDocument();
  }, { timeout: 8000, interval: 300 });
}

/** The window of Download from a link stays open after a press; its Close is there once the computer has answered. */
export async function closeLink(d: HTMLElement): Promise<void> {
  const close = () => within(d).getAllByRole('button', { name: ls.close }).at(-1)!;
  await waitFor(() => { expect(within(d).queryByRole('button', { name: 'Cancel' })).toBeNull(); expect(close()).toBeEnabled(); }, { timeout: 8000 });
  await userEvent.click(close());
  await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull(), { timeout: 8000 });
}

/** The button of a row's menu. */
export const MORE = /^More for /;

/** Every row of the thing `name` that is drawn now. */
export function rowsNow(name: string): HTMLElement[] {
  const list = screen.queryByRole('list', { name: xs.title });
  return list ? [...list.querySelectorAll<HTMLElement>('li')].filter((li) => [...li.querySelectorAll('bdi')].some((x) => x.textContent === name)) : [];
}

/** The row of `name` (a download, or another `what`), once it is drawn; it says that it goes to `folder` on `computer`. */
export async function rowFor(name: string, timeout = 8000, what: 'download' | 'copy' = 'download', folder = 'tmp', computer = 'atlas'): Promise<HTMLElement> {
  const words = xs['row.to'].replace('{{what}}', xs[`what.${what}`]).replace('{{to}}', folder).replace('{{computer}}', computer);
  return waitFor(() => {
    const row = rowsNow(name).find((li) => [...li.querySelectorAll('span')].some((x) => x.textContent === words));
    if (!row) throw new Error(`no row "${name}", "${words}"`);
    return row;
  }, { timeout });
}
