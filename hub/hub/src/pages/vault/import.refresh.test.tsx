// Vitest: an import refreshes the page's list and counts ONCE, when its rows are done, not after every row. Each row
// already reads a fresh list of its own (the duplicate check); a list and a count read after every save as well were
// about four requests a row, and spent the vault's rate limit (429 waits) on a long import.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { renderPage, screen, userEvent, waitFor, within } from '@app/testing';
import { resetChanges } from '@core/changes';
import page from './page';
import strings from './strings.en.json';
import { requestLog, resetFixtureVaults } from './fixtures';

beforeEach(() => {
  resetChanges();
  resetFixtureVaults();
  requestLog.length = 0;
  vi.stubGlobal('isSecureContext', true);
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

const NAMES = ['ROW_ONE', 'ROW_TWO', 'ROW_THREE', 'ROW_FOUR', 'ROW_FIVE'];

async function importRows() {
  await renderPage(page, { state: 'import', path: '/vault' });
  await userEvent.click(await screen.findByRole('button', { name: strings['action.more'] }));
  await userEvent.click(await screen.findByRole('menuitem', { name: strings['action.import'] }));
  const dlg = await screen.findByRole('dialog', { name: 'Import into Personal' });
  await userEvent.click(within(dlg).getByLabelText(strings['import.paste']));
  await userEvent.paste(NAMES.map((n, i) => `${n}=fixture-import-${i}`).join('\n'));
  await userEvent.click(within(dlg).getByRole('button', { name: strings['import.read'] }));
  const go = await within(dlg).findByRole('button', { name: `Send ${NAMES.length} entries` });
  const from = requestLog.length;
  await userEvent.click(go);
  await waitFor(() => expect(within(dlg).queryByRole('button', { name: strings['import.stop'] })).toBeNull(), { timeout: 20_000 });
  // Each row's pill, plus the result plate's "Confirmed saved" count: the read-back is done.
  await waitFor(() => expect(within(dlg).getAllByText(strings['import.st.confirmed']).length).toBeGreaterThanOrEqual(NAMES.length), { timeout: 20_000 });
  return requestLog.slice(from);
}

describe('Import: one refresh of the page at the end', () => {
  it('five rows: five PUTs, one count read, and list reads only for the rows themselves, the refresh and the read-back', async () => {
    const sent = await importRows();
    const puts = sent.filter((r) => r.method === 'PUT');
    const stats = sent.filter((r) => r.method === 'GET' && r.path === '/vault/stats');
    const lists = sent.filter((r) => r.method === 'GET' && r.path === '/vault/keys');
    expect(puts.map((r) => decodeURIComponent(r.path.split('/').pop()!))).toEqual(NAMES);
    // The counts are read again once, after the last row (they were read after every row).
    expect(stats).toHaveLength(1);
    // One fresh list per row (its duplicate check), the page's one refresh, and the dialog's read-back.
    expect(lists.length).toBeLessThanOrEqual(NAMES.length + 2);
    // The refresh comes after the last PUT, never between rows.
    const lastPut = sent.lastIndexOf(puts.at(-1)!);
    expect(sent.indexOf(stats[0]!)).toBeGreaterThan(lastPut);
  }, 40_000);
});
