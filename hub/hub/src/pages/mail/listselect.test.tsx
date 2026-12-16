// The mail list: rows picked in one folder are not carried into another; switching folders starts with nothing picked.
import { describe, expect, it } from 'vitest';
import { act, cleanup, renderPage, screen, userEvent, waitFor } from '@app/testing';
import tableStrings from '@kit/data/DataTable.strings.en.json';
import page from './page';
import strings from './strings.en.json';

const WAIT = { timeout: 8000 };
const rowBoxes = () => screen.queryAllByRole('checkbox').filter((c) => c.closest('tr[data-row-id]') !== null);
const checked = () => rowBoxes().filter((c) => (c as HTMLInputElement).checked || c.getAttribute('aria-checked') === 'true');
async function startSelecting() {
  await userEvent.click(await screen.findByRole('button', { name: tableStrings['select.start'] }, WAIT));
  await waitFor(() => expect(rowBoxes().length).toBeGreaterThan(1), WAIT);
}

describe('mail list selection and folders', () => {
  it('a row picked in Inbox is no longer picked after going to Sent and back', async () => {
    await renderPage(page, { path: '/mail' });
    await startSelecting();
    await userEvent.click(rowBoxes()[0]!);
    await waitFor(() => expect(checked().length).toBeGreaterThan(0), WAIT);
    await userEvent.click(screen.getByRole('tab', { name: new RegExp(strings['box.sent']) }));
    await userEvent.click(await screen.findByRole('tab', { name: new RegExp(strings['box.inbox']) }, WAIT));
    await screen.findByRole('button', { name: tableStrings['select.start'] }, WAIT);
    expect(checked()).toEqual([]);
    cleanup();
  });

  it('Back to the folder before does not bring back a pick made there', async () => {
    const r = await renderPage(page, { path: '/mail' });
    await startSelecting();
    await userEvent.click(rowBoxes()[0]!);
    await waitFor(() => expect(checked().length).toBeGreaterThan(0), WAIT);
    await act(async () => { await r.router.navigate({ href: '/mail?box=sent' } as never); });
    await act(async () => { r.router.history.back(); });
    await waitFor(() => expect(r.router.state.location.search).not.toHaveProperty('box'), WAIT);
    await screen.findByRole('button', { name: tableStrings['select.start'] }, WAIT);
    expect(checked()).toEqual([]);
    cleanup();
  });
});
