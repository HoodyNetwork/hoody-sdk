// Vitest: Billing > Documents, the documents list (documents/fixtures.ts: 29 documents, more than one page of 20). The view
// bar names the fourth view; the list pages on the server (the request carries page and limit, the count is the server's
// total); the number search, the kind and status filters run on the server and the search text never reaches the address;
// an older number shows masked; an empty account and a failed read say so, and Try again reads again.
import { renderPage, screen, userEvent, waitFor, within } from '@app/testing';
import { resetChanges } from '@core/changes';
import { beforeEach, describe, expect, it } from 'vitest';
import { docRules, docsSent, resetDocsFixture } from './documents/fixtures';
import page from './page';
import s from './strings.en.json';

const T = { timeout: 20000 };
const PATH = '/billing?view=documents';
const lists = () => docsSent.filter((x) => x.route === 'list');
const lastList = () => lists()[lists().length - 1]!.query;
const search = () => screen.findByPlaceholderText(s['doc.search'], undefined, T);
const table = () => screen.findByRole('grid', { name: s['doc.list.title'] }, T).catch(() => screen.findByRole('table', { name: s['doc.list.title'] }, T));

beforeEach(() => {
  resetChanges();
  resetDocsFixture();
});

describe('Documents: the list', { timeout: 90_000 }, () => {
  it('the view bar offers Documents, and the list reads its first page from the server', async () => {
    await renderPage(page, { path: PATH });
    expect(await screen.findByRole('radio', { name: s['view.documents'] }, T).catch(() => screen.findByRole('tab', { name: s['view.documents'] }, T))).toBeTruthy();
    const grid = await table();
    await within(grid).findByText('INV-20261217-000001', undefined, T);
    expect(lastList()).toMatchObject({ page: '1', limit: '20', sort_by: 'issue_date', sort_order: 'desc' });
    // The server total, not the rows on this page.
    await screen.findByText(/29 documents/, undefined, T);
  });

  it('an older document number shows with its ending masked', async () => {
    await renderPage(page, { path: PATH });
    const grid = await table();
    await within(grid).findByText('INV-20261217-000001', undefined, T);
    // Sorted newest first, the older document sits on a later page: ask for it by number.
    const box = await search();
    await userEvent.type(box, '1734400000000');
    await within(grid).findByText('INV-1734400000000-…C3D4', undefined, T);
    expect(within(grid).queryByText(/A1B2C3D4/)).toBeNull();
  });

  it('an older number as the API once issued it (a lowercase hex ending) reads in the list, masked', async () => {
    await renderPage(page, { path: PATH, rules: docRules({ extra: true }) });
    const grid = await table();
    await within(grid).findByText('INV-20261217-000001', undefined, T);
    await userEvent.type(await search(), '1772442900000');
    await within(grid).findByText('INV-1772442900000-…eeee', undefined, T);
    expect(within(grid).queryByText(/eeeeeeee/)).toBeNull();
  });

  it('an older number is found by its lowercase hex ending too (the API matches number search without regard to case)', async () => {
    await renderPage(page, { path: PATH, rules: docRules({ extra: true }) });
    const grid = await table();
    await within(grid).findByText('INV-20261217-000001', undefined, T);
    await userEvent.type(await search(), 'eeeeeeeeeeee');
    await within(grid).findByText('INV-1772442900000-…eeee', undefined, T);
  });

  it('the number search goes to the server and never into the address', async () => {
    const r = await renderPage(page, { path: PATH });
    const grid = await table();
    await within(grid).findByText('INV-20261217-000001', undefined, T);
    const box = await search();
    await userEvent.type(box, 'rcpt-2026121');
    await waitFor(() => expect(lastList().filter).toBe(JSON.stringify({ invoice_number: { like: 'RCPT-2026121' } })), T);
    await waitFor(() => expect(within(grid).queryByText('INV-20261217-000001')).toBeNull(), T);
    expect(JSON.stringify(r.router.state.location.search)).not.toMatch(/rcpt/i);
    expect(r.router.state.location.href).not.toMatch(/rcpt/i);
  });

  it('the kind filter is a server query', async () => {
    await renderPage(page, { path: `${PATH}&dockind=credit_note` });
    const grid = await table();
    await within(grid).findByText('CN-20261215-000001', undefined, T);
    expect(lastList().document_kind).toBe('credit_note');
    expect(within(grid).queryByText('INV-20261217-000001')).toBeNull();
  });

  it('the status filter is a server query', async () => {
    await renderPage(page, { path: `${PATH}&docstatus=void` });
    const grid = await table();
    await within(grid).findByText('INV-20261208-000003', undefined, T);
    expect(JSON.parse(lastList().filter ?? '{}')).toEqual({ status: 'void' });
  });

  it('the second page is asked of the server', async () => {
    await renderPage(page, { path: `${PATH}&docpage=2` });
    const grid = await table();
    await waitFor(() => expect(lastList().page).toBe('2'), T);
    await within(grid).findByText(/^RCPT-/, undefined, T).catch(async () => within(grid).findAllByText(/^RCPT-/, undefined, T));
  });

  it('nothing yet: the empty state', async () => {
    await renderPage(page, { state: 'documents-empty', path: PATH });
    await screen.findByText(s['doc.empty.title'], undefined, T);
  });

  it('a failed read says so and Try again reads again', async () => {
    await renderPage(page, { state: 'documents-error', path: PATH });
    const before = await waitFor(() => {
      expect(lists().length).toBeGreaterThan(0);
      return lists().length;
    }, T);
    const retry = await screen.findByRole('button', { name: /try again|retry/i }, T);
    await userEvent.click(retry);
    await waitFor(() => expect(lists().length).toBeGreaterThan(before), T);
  });
});
