// Money in and out: the page behind Wallet & usage that lists every payment and only looks back.
import { act, renderPage, screen, userEvent, waitFor, within } from '@app/testing';
import { describe, expect, it } from 'vitest';
import words from './movements/strings.en.json';
import page from './page';

const path = '/billing?view=wallet&show=movements';
const list = () => screen.findByRole('table', { name: words.list }, { timeout: 10_000 });

describe('Money in and out', () => {
  it('lists every payment with its sign and its document, and shows no band of what is unpaid', async () => {
    await renderPage(page, { path, state: 'many' });
    const table = await list();
    expect(await within(table).findByText('New server: Plus')).toBeInTheDocument();
    expect(within(table).getAllByText('+$50.00').length).toBeGreaterThan(0);
    expect(within(table).getAllByText('\u2212$10.00').length).toBeGreaterThan(0);
    expect(within(table).getByRole('link', { name: 'Open INV-20261228-000004' })).toHaveAttribute('href', expect.stringContaining('docsel='));
    expect(document.querySelector('[data-band="held-server"]')).toBeNull();
  });

  it('every number opens its own document', async () => {
    const { router } = await renderPage(page, { path, state: 'many' });
    const links = within(await list()).getAllByRole('link', { name: /^Open (INV|RCPT)-/ });
    expect(links.length).toBeGreaterThan(9);
    for (const name of ['INV-20261228-000004', 'RCPT-20261228-000001']) {
      await userEvent.click(await screen.findByRole('link', { name: `Open ${name}` }, { timeout: 10_000 }));
      expect(await screen.findByRole('dialog', { name: new RegExp(name) }, { timeout: 10_000 })).toBeInTheDocument();
      await act(async () => { router.history.back(); });
      await list();
    }
  });

  it('closing a document comes back to the same list, still filtered', async () => {
    const { router } = await renderPage(page, { path: `${path}&mvkind=debit` });
    await userEvent.click(within(await list()).getAllByRole('link', { name: /^Open INV-/ })[0]!);
    const doc = await screen.findByRole('dialog', { name: /INV-/ }, { timeout: 10_000 });
    expect(router.state.location.search).toMatchObject({ view: 'wallet', show: 'movements', mvkind: 'debit' });
    await userEvent.click(within(doc).getAllByRole('button', { name: 'Close' })[0]!);
    await waitFor(() => expect(router.state.location.search).not.toHaveProperty('docsel'));
    expect(router.state.location.search).toMatchObject({ view: 'wallet', show: 'movements', mvkind: 'debit' });
    expect(await list()).toBeInTheDocument();
  });

  it('says on hover why a waiting and a failed payment are in no sum', async () => {
    await renderPage(page, { path, state: 'many' });
    const table = await list();
    expect(await within(table).findByText('+$100.00')).toHaveAttribute('title', words['off.pending']);
    expect(within(table).getAllByTitle(words['off.failed']).map((e) => e.textContent)).toContain('+$50.00');
  });

  it('asks the API for one kind only', async () => {
    await renderPage(page, { path: `${path}&mvkind=refund` });
    const table = await list();
    expect(await within(table).findByText('Domain registration: preview-lab.dev (refund)')).toBeInTheDocument();
    expect(within(table).queryByText('New server: Plus')).toBeNull();
  });

  it('with nothing yet offers Add funds and draws no empty table', async () => {
    const { router } = await renderPage(page, { path, state: 'documents-empty' });
    expect(await screen.findByText(words['empty.title'], {}, { timeout: 10_000 })).toBeInTheDocument();
    expect(screen.queryByRole('table', { name: words.list })).toBeNull();
    await userEvent.click(screen.getByText(words['empty.why']).parentElement!.querySelector('button')!);
    await waitFor(() => expect(router.state.location.search).toMatchObject({ sheet: 'funds' }));
  });

  it('says a failed read once, with a way to try again', async () => {
    await renderPage(page, { path, state: 'documents-error' });
    expect(await screen.findByText(words.failed, {}, { timeout: 15_000 })).toBeInTheDocument();
    expect(screen.queryByRole('table', { name: words.list })).toBeNull();
  });
});
