// Test helpers for the Inbox's feed rows. Where a row's notice leads and Mark read are in
// the row's ⋯ menu, and the row checkboxes come with the view menu's "Select rows". A test file hands in the
// kit's words (only test files import that table): `inboxTestkit(kitStrings)`.
import { expect } from 'vitest';
import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import tableStrings from '@kit/data/DataTable.strings.en.json';
import messageStrings from '@kit/data/MessageRows.strings.en.json';
import strings from './strings.en.json';

/** The Inbox's "Mark all read (26)" in the list's toolbar: with this number, or with any. */
export const markAllName = (n?: number): RegExp => new RegExp(`^Mark all read \\(${n === undefined ? '' : `${n}\\)$`}`);
/** The same button while a search, a filter or the newest-only list hides some unread notices. */
export const markInboxName = (n: number): string => messageStrings['messages.markAllOf'].replace('{{label}}', strings.readAllInbox).replace('{{n}}', String(n));

/** Mark all read, and yes to its question (asked for more than 20 unread, or while some are out of sight). */
export async function pressMarkAll(n?: number): Promise<void> {
  const T = { timeout: 10000 };
  await userEvent.click(await screen.findByRole('button', { name: markAllName(n) }, T));
  await sayYesToAll();
}
/** The server notice that is open: one that waits opens under its row, a resolved one in a window. */
export const openTalk = () =>
  waitFor(() => {
    const at = screen.queryByRole('dialog') ?? document.querySelector('li button[aria-expanded="true"]')?.closest('li');
    if (!at) throw new Error('no server notice is open');
    return at;
  }, { timeout: 10000 });
export { onAPhone } from '@app/testing.phone';
/** Yes to the question Mark all read asks. */
export async function sayYesToAll(): Promise<void> {
  const ask = await screen.findByRole('alertdialog', { name: strings['readAllAsk.title'] }, { timeout: 10000 });
  await userEvent.click(within(ask).getByRole('button', { name: strings.readAll }));
}

/** The kit words the helpers look controls up by. */
interface KitWords {
  'listDetail.detail': string;
  'table.rowActions': string;
  'table.selectRow': string;
  'table.view': string;
}

export function inboxTestkit(kitStrings: KitWords) {
  const T = { timeout: 8000 };

  /** The reading pane, whatever it shows. */
  const paneNow = (): HTMLElement | null => screen.queryByRole('region', { name: kitStrings['listDetail.detail'] });
  /** The reading pane while it holds an opened notice, else null: with none open the same region shows one by itself (`data-at-rest`). */
  const openNow = (): HTMLElement | null => {
    const pane = paneNow();
    const title = pane && within(pane).queryAllByRole('heading', { level: 2 })[0]?.textContent;
    return pane && title && !pane.querySelector('[data-at-rest]') ? pane : null;
  };
  /** The opened notice, once it is there. */
  const openNotice = () =>
    waitFor(() => {
      const pane = openNow();
      if (!pane) throw new Error('no notice is open');
      return pane;
    }, T);
  /** The words of the ⋯ menu of notice `id`: where it leads, Mark read. */
  async function menuOf(id: string): Promise<string[]> {
    await closeMenu();
    await userEvent.click(within(await rowOf(id)).getByRole('button', { name: kitStrings['table.rowActions'] }));
    const words = within(await screen.findByRole('menu')).getAllByRole('menuitem').map((m) => m.textContent ?? '');
    await closeMenu();
    return words;
  }

  /** The feed. */
  const feedTable = () => screen.findByRole('table', {}, T);
  /** The feed's notice rows, in order (group heads left out). */
  const noticeRows = (table: HTMLElement) => Array.from(table.querySelectorAll<HTMLElement>('tr[data-row-id]'));
  const rowId = (row: HTMLElement) => row.getAttribute('data-row-id') as string;
  /** The row of notice `id`, looked up again (a list answer redraws the rows). */
  const rowOf = (id: string) =>
    waitFor(() => {
      const r = document.querySelector<HTMLElement>(`tr[data-row-id="${id}"]`);
      if (!r) throw new Error(`no row ${id}`);
      return r;
    }, T);
  /** The ids of the first rows drawn, once the feed has them. */
  async function firstRowIds(n = 3): Promise<string[]> {
    const table = await feedTable();
    await waitFor(() => expect(noticeRows(table).length).toBeGreaterThanOrEqual(n), T);
    return noticeRows(table).slice(0, n).map(rowId);
  }

  async function closeMenu() {
    if (!screen.queryByRole('menu')) return;
    await userEvent.keyboard('{Escape}');
    await waitFor(() => expect(screen.queryByRole('menu')).toBeNull());
  }
  /** Mark read in the ⋯ menu of notice `id` (the menu is left open, on that item). */
  async function readItem(id: string): Promise<HTMLElement> {
    await closeMenu();
    await userEvent.click(within(await rowOf(id)).getByRole('button', { name: kitStrings['table.rowActions'] }));
    return within(await screen.findByRole('menu')).getByRole('menuitem', { name: new RegExp(`^${strings.read}`) });
  }
  /** Press Mark read for notice `id`. */
  async function pressRead(id: string) {
    await userEvent.click(await readItem(id));
  }
  /** Whether Mark read is held off for notice `id`, and the words it gives for it. */
  async function readHeld(id: string): Promise<{ held: boolean; text: string }> {
    const item = await readItem(id);
    const out = { held: item.getAttribute('aria-disabled') === 'true', text: item.textContent ?? '' };
    await closeMenu();
    return out;
  }

  /** Start picking rows (the view menu's command), unless the feed already shows its checkboxes. */
  async function selectRows() {
    const table = await feedTable();
    if (within(table).queryAllByRole('checkbox', { name: kitStrings['table.selectRow'] }).length > 0) return;
    await closeMenu();
    await userEvent.click(screen.getByRole('button', { name: kitStrings['table.view'] }));
    await userEvent.click(within(await screen.findByRole('menu')).getByRole('menuitem', { name: tableStrings['select.start'] }));
    await waitFor(() => expect(within(table).queryAllByRole('checkbox', { name: kitStrings['table.selectRow'] }).length).toBeGreaterThan(0));
  }
  /** Pick the rows of these notices. */
  async function pickRows(ids: readonly string[]) {
    await selectRows();
    for (const id of ids) await userEvent.click(within(await rowOf(id)).getByRole('checkbox', { name: kitStrings['table.selectRow'] }));
  }
  /** The bulk bar's Mark read (the reading pane's button has the same name, also while the pane shows a notice by itself). */
  const bulkReadButtons = () => screen.queryAllByRole('button', { name: strings.read }).filter((b) => !b.closest('table') && !paneNow()?.contains(b));
  async function bulkReadButton() {
    await waitFor(() => expect(bulkReadButtons().length).toBe(1));
    return bulkReadButtons()[0] as HTMLElement;
  }

  return { paneNow, openNow, openNotice, menuOf, feedTable, noticeRows, rowId, rowOf, firstRowIds, closeMenu, readItem, pressRead, readHeld, selectRows, pickRows, bulkReadButtons, bulkReadButton };
}
